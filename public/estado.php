<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/core.php';
header('Content-Type: application/json; charset=utf-8');
require ROOT.'/app/Database.php';
try {
    Database::check(Database::connect());
    if (is_file(ROOT.'/var/vault.probe')) {
        require ROOT.'/app/ProjectVault.php';
        if (!hash_equals(trim(file_get_contents(ROOT.'/var/vault.probe')), (new ProjectVault())->fingerprint())) {
            throw new RuntimeException();
        }
        header('X-Keys-Ready: 1');
    }
    header('X-Projects-Ready: 1');
} catch (Throwable $error) {
    http_response_code(503);
    exit('{}');
}
sessionOpen();
$activity = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($activity && (!isset($_SESSION['csrf']) || !is_string($_POST['csrf'] ?? null)
    || !hash_equals($_SESSION['csrf'], $_POST['csrf'])
    || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin'
    || ($_SERVER['HTTP_ORIGIN'] ?? 'https://'.$_SERVER['HTTP_HOST']) !== 'https://'.$_SERVER['HTTP_HOST'])) {
    http_response_code(403);
    exit('{}');
}
$logged = checkLogin(false, $activity, !$activity);
echo json_encode(['version'=>VERSION, 'login'=>$logged ? substr(hash('sha256', $_SESSION['csrf']), 0, 32) : '',
    'remaining'=>$logged ? max(0, $_SESSION['auth']['idle'] - time()) : 0]);
