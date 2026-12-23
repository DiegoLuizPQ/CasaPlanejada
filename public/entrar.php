<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/core.php';
sessionOpen();
if (isset($_SESSION['auth']) && checkLogin()) redirect('/');
try {
    unset($_SESSION['notice'], $_SESSION['noticeKind']);
    redirect(quati()->start($_SESSION));
} catch (Throwable $error) {
    loginError($error, 'entrada');
    redirect('/');
}
