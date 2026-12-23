<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit(1);
require dirname(__DIR__).'/app/Projects.php';
if (!extension_loaded('pdo_sqlite')) {
    fwrite(STDERR, "PDO SQLite ausente no PHP ".PHP_MAJOR_VERSION.'.'.PHP_MINOR_VERSION." (CLI). Verifique também o PHP-FPM do domínio.\n");
    exit(1);
}
try {
    Projects::install();
    echo "OK · SQLite privado, estrutura e integridade dos projetos.\n";
} catch (Throwable $error) {
    fwrite(STDERR, "Falha ao preparar os projetos: ".get_class($error)." (".(int)$error->getCode().").\n");
    exit(1);
}
