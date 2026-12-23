<?php
declare(strict_types=1);

final class ProjectConflict extends RuntimeException {}

final class Projects
{
    private const DB = __DIR__.'/../var/projects.sqlite';
    private PDO $db;
    private string $owner;

    private static function connect(bool $create): PDO
    {
        if (is_link(self::DB) || is_link(dirname(self::DB))) throw new RuntimeException('Destino inválido.');
        $db = new PDO('sqlite:'.self::DB, null, null, [
            PDO::SQLITE_ATTR_OPEN_FLAGS => PDO::SQLITE_OPEN_READWRITE | ($create ? PDO::SQLITE_OPEN_CREATE : 0),
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_TIMEOUT => 5,
        ]);
        $db->exec('PRAGMA secure_delete = ON');
        return $db;
    }

    public static function install(): void
    {
        if (PHP_SAPI !== 'cli') throw new RuntimeException();
        umask(0077);
        $db = self::connect(true);
        if (!chmod(self::DB, 0600)) throw new RuntimeException();
        $db->beginTransaction();
        $db->exec('CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY NOT NULL,
            owner TEXT NOT NULL,
            name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
            description TEXT NOT NULL CHECK(length(description) <= 500),
            revision INTEGER NOT NULL DEFAULT 1,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        )');
        $db->exec('CREATE INDEX IF NOT EXISTS projects_owner ON projects(owner, updated_at DESC)');
        $db->query('SELECT id,owner,name,description,revision,created_at,updated_at FROM projects LIMIT 0');
        $db->commit();
        if ($db->query('PRAGMA quick_check')->fetchColumn() !== 'ok') throw new RuntimeException();
    }

    public function __construct(array $account)
    {
        foreach (['issuer','sub'] as $key) {
            if (!is_string($account[$key] ?? null) || $account[$key] === '') throw new LogicException();
        }
        $this->owner = hash('sha256', json_encode([$account['issuer'],$account['sub']], JSON_THROW_ON_ERROR));
        $this->db = self::connect(false);
    }

    public function list(): array
    {
        $statement = $this->db->prepare('SELECT id,name,description,revision,updated_at FROM projects
            WHERE owner=? ORDER BY updated_at DESC,rowid DESC');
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
            !is_string($revision) || !preg_match('/^[1-9][0-9]*$/D',$revision)) {
            throw new InvalidArgumentException('Projeto inválido.');
        }
        $params = [$this->owner,$id,$revision];
        if ($action === 'edit') {
            $statement = $this->db->prepare('UPDATE projects SET name=?,description=?,updated_at=?,revision=revision+1
                WHERE owner=? AND id=? AND revision=?');
            $statement->execute([$name,$description,time(),...$params]);
        } else {
            $statement = $this->db->prepare('DELETE FROM projects WHERE owner=? AND id=? AND revision=?');
            $statement->execute($params);
        }
        if ($statement->rowCount() !== 1) throw new ProjectConflict();
        return $action === 'edit' ? 'Projeto atualizado.' : 'Projeto excluído.';
    }
}
