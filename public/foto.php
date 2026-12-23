<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/core.php';
header('Cross-Origin-Resource-Policy: same-origin');
header('Vary: Cookie');
if ($_SERVER['REQUEST_METHOD'] !== 'GET' || ($_SERVER['QUERY_STRING'] ?? '') !== ''
    || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin') {
    http_response_code(400);
    exit;
}
sessionOpen();
$auth = $_SESSION['auth'] ?? null;
session_write_close();
if (!$auth || ($auth['idle'] ?? 0) <= time()) {
    http_response_code(401);
    exit;
}
try {
    $image = quati()->avatar($auth);
} catch (Throwable) {
    $image = null;
}
if ($image === null) {
    http_response_code(204);
    exit;
}
header('Content-Type: image/jpeg');
echo $image;
