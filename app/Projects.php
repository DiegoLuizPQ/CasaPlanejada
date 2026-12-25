<?php
declare(strict_types=1);

require_once __DIR__.'/Database.php';
require_once __DIR__.'/ProjectVault.php';
require_once __DIR__.'/Planning.php';

final class ProjectConflict extends RuntimeException {}

final class Projects
{
    private PDO $db;
    private string $owner;

    public function __construct(array $account)
    {
        foreach (['issuer','sub'] as $key) {
            if (!is_string($account[$key] ?? null) || $account[$key] === '') throw new LogicException();
        }
        $this->owner = hash('sha256', json_encode([$account['issuer'],$account['sub']], JSON_THROW_ON_ERROR));
        $this->db = Database::connect();
    }

    public function list(): array
    {
        $statement = $this->db->prepare('SELECT * FROM project_vault WHERE owner=? ORDER BY updated_at DESC,seq DESC');
        $statement->execute([$this->owner]);
        $items = [];
        $vault = new ProjectVault();
        while ($row = $statement->fetch()) {
            $doc = $vault->open($row);
            $items[] = ['id'=>$row['id'],'revision'=>$row['revision'],'updated_at'=>$row['updated_at'],
                'name'=>$doc['name'],'description'=>$doc['description']];
        }
        return $items;
    }

    private function row(string $id): array
    {
        if (!preg_match('/^[a-f0-9]{32}$/D',$id)) throw new ProjectConflict();
        $q = $this->db->prepare('SELECT * FROM project_vault WHERE owner=? AND id=?');
        $q->execute([$this->owner,$id]);
        return $q->fetch() ?: throw new ProjectConflict();
    }

    public function view(string $id): array
    {
        $r = $this->row($id);
        return ['id'=>$id,'revision'=>$r['revision']] + (new ProjectVault())->open($r);
    }

    private static function field(mixed $value, int $limit): string
    {
        if (!is_string($value) || strlen($value) > $limit * 4 + 1000 || !preg_match('/\A[^\x00-\x08\x0b\x0c\x0e-\x1f\x7f]*\z/uD', $value)) {
            throw new InvalidArgumentException('Confira os dados do projeto.');
        }
        $text = preg_replace('/^\s+|\s+$/u', '', str_replace(["\r\n","\r"], "\n", $value));
        if (preg_match_all('/./us', $text) > $limit) throw new InvalidArgumentException('O texto ultrapassou o limite de caracteres.');
        return $text;
    }

    public function change(array $input, ?array &$result=null): string
    {
        if (!Database::ready()) throw new RuntimeException('Gravação temporariamente indisponível.');
        $action = $input['action'] ?? '';
        if (!in_array($action,['create','edit','delete','note','plan'],true)) throw new InvalidArgumentException('Ação inválida.');
        if ($action === 'create' || $action === 'edit') {
            $name = self::field($input['name'] ?? null,100);
            $description = self::field($input['description'] ?? '',500);
            if ($name === '' || str_contains($name,"\n")) throw new InvalidArgumentException('Informe o nome do projeto.');
        }
        if ($action === 'create') {
            $now = time();
            $r = (new ProjectVault())->seal(['id'=>bin2hex(random_bytes(16)), 'owner'=>$this->owner,
                'revision'=>1, 'created_at'=>$now, 'updated_at'=>$now], ProjectVault::document($name,$description));
            $this->db->prepare('INSERT INTO project_vault (id,owner,revision,created_at,updated_at,key_version,wrapped_key,sealed)
                VALUES (:id,:owner,:revision,:created_at,:updated_at,:key_version,:wrapped_key,:sealed)')->execute($r);
            return 'Projeto criado.';
        }
        $id = $input['id'] ?? null;
        $revision = $input['revision'] ?? null;
        if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/D',$id) ||
            !is_string($revision) || !preg_match('/^[1-9][0-9]{0,18}$/D',$revision) || (string)(int)$revision !== $revision) {
            throw new InvalidArgumentException('Projeto inválido.');
        }
        $row = $this->row($id);
        if ((string)$row['revision'] !== $revision) throw new ProjectConflict();
        $vault = new ProjectVault();
        $doc = $vault->open($row);
        $params = [$this->owner,$id,(int)$revision];
        if ($action === 'delete') {
            $statement = $this->db->prepare('DELETE FROM project_vault WHERE owner=? AND id=? AND revision=CAST(? AS UNSIGNED)');
            $statement->execute($params);
        } else {
            $before=$doc;
            if ($action === 'plan') {
                Planning::change($doc,$input);
            } elseif ($action === 'note') {
                $section = $input['section'] ?? '';
                if (!in_array($section,ProjectVault::SECTIONS,true)) throw new InvalidArgumentException('Área inválida.');
                $text=self::field($input['note'] ?? null,4000);
                // Sem construção informada, manter as anotações gerais das versões anteriores.
                if (array_key_exists('house',$input) && $input['house']!=='') {
                    if ($section!=='house' || !is_string($input['house'])) throw new InvalidArgumentException('Construção inválida.');
                    $index=array_search($input['house'],array_column($doc['houses'],'id'),true);
                    if ($index===false) throw new ProjectConflict();
                    $doc['houses'][$index]['note']=$text;
                } else {
                    $key=$section==='land' && ($input['scope']??'')==='study'?'study':$section;
                    $doc['notes'][$key]=$text;
                }
            } else {
                $doc['name'] = $name;
                $doc['description'] = $description;
            }
            Planning::snapshot($doc,$before,$row);
            $row['updated_at'] = time();
            ++$row['revision'];
            $r = $vault->seal($row,$doc);
            $statement = $this->db->prepare('UPDATE project_vault SET key_version=?,wrapped_key=?,sealed=?,updated_at=?,revision=revision+1
                WHERE owner=? AND id=? AND revision=CAST(? AS UNSIGNED)');
            $statement->execute([$r['key_version'],$r['wrapped_key'],$r['sealed'],$r['updated_at'],...$params]);
        }
        if ($statement->rowCount() !== 1) throw new ProjectConflict();
        if (in_array($action,['note','plan'],true)) {
            $result=['revision'=>(string)$row['revision']]+Planning::client($doc,$input['section'] ?? 'house');
        }
        return match ($action) {
            'plan'=>'Projeto salvo.',
            'edit'=>'Projeto atualizado.', 'delete'=>'Projeto excluído.', 'note'=>'Anotações salvas.',
        };
    }
}
