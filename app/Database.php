<?php
declare(strict_types=1);

final class Database
{
    private const DIR = __DIR__.'/../var';
    public const READY = self::DIR.'/mariadb.ready';

    public static function connect(): PDO
    {
        $path = self::DIR.'/database.json';
        if (is_link(self::DIR) || is_link($path) || !is_file($path)
            || (fileperms($path) & 0777) !== 0600 || fileowner($path) !== fileowner(self::DIR)) {
            throw new RuntimeException('Configuração privada do banco inválida.');
        }
        $c = json_decode(file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
        foreach (['database','user'] as $key) {
            if (!preg_match('/^[a-zA-Z0-9_]{1,64}$/D', $c[$key] ?? '')) throw new RuntimeException();
        }
        if (!is_string($c['password'] ?? null) || strlen($c['password']) < 24) throw new RuntimeException();
        $server = 'host=localhost';
        // Instâncias de desenvolvimento isoladas podem escutar apenas no loopback.
        if (isset($c['local_port'])) {
            if (!is_int($c['local_port']) || $c['local_port'] < 1 || $c['local_port'] > 65535) throw new RuntimeException();
            $server = 'host=127.0.0.1;port='.$c['local_port'];
        }
        $db = new PDO('mysql:'.$server.';dbname='.$c['database'].';charset=utf8mb4', $c['user'], $c['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_TIMEOUT => 5,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::MYSQL_ATTR_MULTI_STATEMENTS => false,
            PDO::MYSQL_ATTR_LOCAL_INFILE => false,
        ]);
        if (stripos($db->getAttribute(PDO::ATTR_SERVER_VERSION), 'MariaDB') === false) {
            throw new RuntimeException('Servidor MariaDB esperado.');
        }
        $db->exec("SET SESSION sql_mode='STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION'");
        return $db;
    }

    public static function check(PDO $db): void
    {
        $db->query('SELECT seq,id,owner,key_version,wrapped_key,sealed,revision,created_at,updated_at FROM project_vault LIMIT 0');
    }

    public static function ready(): bool
    {
        return !is_link(self::READY) && is_file(self::READY);
    }
}
