<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/core.php';
sessionOpen();
if (isset($_SESSION['auth']) && checkLogin()) redirect('/');
try {
    unset($_SESSION['notice'], $_SESSION['noticeKind']);
    unset($_SESSION['resume']);
    $id=$_GET['projeto'] ?? null;
    $area=$_GET['area'] ?? null;
    if (is_string($id) && preg_match('/^[a-f0-9]{32}$/D',$id) && in_array($area,['house','land','study'],true)) {
        $_SESSION['resume']=[$id,$area];
    }
    redirect(quati()->start($_SESSION));
} catch (Throwable $error) {
    loginError($error, 'entrada');
    redirect('/');
}
