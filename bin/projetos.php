<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit(1);
require dirname(__DIR__).'/app/Database.php';
umask(0077);
try {
    $mode = $argv[1] ?? '--check';
    $db = Database::connect();
    if ($mode === '--install' || $mode === '--prepare') {
        if (Database::ready() || ($mode === '--install' && file_exists(__DIR__.'/../var/projects.sqlite'))
            || $db->query('SHOW TABLES')->fetchColumn() !== false) {
            throw new RuntimeException('Destino ocupado ou origem pendente.');
        }
        $db->exec('CREATE TABLE projects (
            seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
            owner CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            name VARCHAR(100) NOT NULL CHECK (CHAR_LENGTH(name) BETWEEN 1 AND 100),
            description VARCHAR(500) NOT NULL,
            revision BIGINT UNSIGNED NOT NULL DEFAULT 1 CHECK (revision > 0),
            created_at BIGINT NOT NULL,
            updated_at BIGINT NOT NULL,
            INDEX projects_owner (owner,updated_at,seq)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin');
    } elseif ($mode !== '--check') throw new InvalidArgumentException();
    Database::check($db);
    if ($mode === '--check' && !Database::ready()) throw new RuntimeException('Ativação pendente.');
    $engine=$db->query("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='projects'")->fetchColumn();
    if ($engine !== 'InnoDB') throw new RuntimeException();
    if ($mode === "--install" && !fclose(fopen(Database::READY, "xb"))) throw new RuntimeException();
    echo 'MARIADB_OK | InnoDB | projetos='.(int)$db->query('SELECT COUNT(*) FROM projects')->fetchColumn().PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, "Falha na conferência do MariaDB. Verifique credenciais privadas, permissões, estrutura e ativação. ".get_class($error)." (".(int)$error->getCode().").\n");
    exit(1);
}
