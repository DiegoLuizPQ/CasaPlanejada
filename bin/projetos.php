<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit(1);
ini_set('display_errors','0');
ini_set('zend.exception_ignore_args','1');
require dirname(__DIR__).'/app/Projects.php';
umask(0077);
try {
    $mode = $argv[1] ?? '--check';
    $db = Database::connect();
    if ($mode === '--install') {
        if (Database::ready() || file_exists(__DIR__.'/../var/projects.sqlite') || $db->query('SHOW TABLES')->fetchColumn() !== false) {
            throw new RuntimeException('Destino ocupado ou origem pendente.');
        }
        (new ProjectVault())->fingerprint();
        $db->exec(file_get_contents(__DIR__.'/schema-130.sql'));
    } elseif ($mode !== '--check' && $mode !== '--verify-locked') throw new InvalidArgumentException();
    Database::check($db);
    if ($mode === '--check' && !Database::ready()) throw new RuntimeException('Ativação pendente.');
    $engine=$db->query("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_vault'")->fetchColumn();
    if ($engine !== 'InnoDB') throw new RuntimeException();
    if ($mode === "--install" && !fclose(fopen(Database::READY, "xb"))) throw new RuntimeException();
    $vault = new ProjectVault();
    $vault->fingerprint();
    $count = 0;
    foreach ($db->query('SELECT * FROM project_vault ORDER BY seq') as $row) {
        $vault->open($row);
        ++$count;
    }
    echo "MARIADB_OK | InnoDB | projetos=$count | CIFRA_OK\n";
} catch (Throwable $error) {
    fwrite(STDERR, "Falha na conferência do MariaDB. Verifique credenciais privadas, permissões, estrutura e ativação. ".get_class($error)." (".(int)$error->getCode().").\n");
    exit(1);
}
