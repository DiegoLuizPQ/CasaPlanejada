<?php
declare(strict_types=1);

require_once __DIR__.'/Database.php';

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
        $statement = $this->db->prepare('SELECT id,name,description,revision,updated_at FROM projects
            WHERE owner=? ORDER BY updated_at DESC,seq DESC');
        $statement->execute([$this->owner]);
        return $statement->fetchAll();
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

    public function change(array $input): string
    {
        if (!Database::ready()) throw new RuntimeException('Gravação temporariamente indisponível.');
        $action = $input['action'] ?? '';
        if (!in_array($action,['create','edit','delete'],true)) throw new InvalidArgumentException('Ação inválida.');
        if ($action !== 'delete') {
            $name = self::field($input['name'] ?? null,100);
            $description = self::field($input['description'] ?? '',500);
            if ($name === '' || str_contains($name,"\n")) throw new InvalidArgumentException('Informe o nome do projeto.');
        }
        if ($action === 'create') {
            $now = time();
            $this->db->prepare('INSERT INTO projects (id,owner,name,description,created_at,updated_at)
                VALUES (?,?,?,?,?,?)')->execute([bin2hex(random_bytes(16)), $this->owner, $name, $description, $now, $now]);
            return 'Projeto criado.';
        }
        $id = $input['id'] ?? null;
        $revision = $input['revision'] ?? null;
        if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/D',$id) ||
            !is_string($revision) || !preg_match('/^[1-9][0-9]{0,18}$/D',$revision) || (string)(int)$revision !== $revision) {
            throw new InvalidArgumentException('Projeto inválido.');
        }
        $params = [$this->owner,$id,(int)$revision];
        if ($action === 'edit') {
            $statement = $this->db->prepare('UPDATE projects SET name=?,description=?,updated_at=?,revision=revision+1
                WHERE owner=? AND id=? AND revision=CAST(? AS UNSIGNED)');
            $statement->execute([$name,$description,time(),...$params]);
        } else {
            $statement = $this->db->prepare('DELETE FROM projects WHERE owner=? AND id=? AND revision=CAST(? AS UNSIGNED)');
            $statement->execute($params);
        }
        if ($statement->rowCount() !== 1) throw new ProjectConflict();
        return $action === 'edit' ? 'Projeto atualizado.' : 'Projeto excluído.';
    }
}
