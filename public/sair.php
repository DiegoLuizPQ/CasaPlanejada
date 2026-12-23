<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/core.php';
sessionOpen();
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !isset($_SESSION['csrf'])
    || !is_string($_POST['csrf'] ?? null) || !hash_equals($_SESSION['csrf'], $_POST['csrf'])) {
    http_response_code(403);
    exit('Atualize a página e tente sair novamente.');
}
resetLogin('Você saiu do CasaPlanejada. Sua conta pode continuar conectada no Quati.');
redirect('/');
