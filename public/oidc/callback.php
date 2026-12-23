<?php
declare(strict_types=1);
require dirname(__DIR__, 2).'/app/core.php';
sessionOpen();
if (isset($_SESSION['auth'])) redirect('/');
try {
    quati()->finish($_SESSION, $_GET);
    if (!session_regenerate_id(true)) throw new RuntimeException('Falha de sessão');
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
} catch (Throwable $error) {
    loginError($error, 'retorno');
}
redirect('/');
