<?php
declare(strict_types=1);
require dirname(__DIR__, 2).'/app/core.php';
sessionOpen();
if (isset($_SESSION['auth'])) redirect('/');
try {
    quati()->finish($_SESSION, $_GET);
    if (!session_regenerate_id(true)) throw new RuntimeException('Falha de sessão');
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    $resume=$_SESSION['resume'] ?? null;
    unset($_SESSION['resume']);
    if ($resume) {
        require ROOT.'/app/Projects.php';
        try {
            (new Projects($_SESSION['auth']))->view($resume[0]);
            redirect('/?projeto='.$resume[0].'&area='.$resume[1]);
        } catch (Throwable) {
            // Para outra conta ou projeto indisponível, ir à lista sem revelar dados.
        }
    }
} catch (Throwable $error) {
    loginError($error, 'retorno');
}
redirect('/');
