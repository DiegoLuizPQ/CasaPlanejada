<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/core.php';
header('Content-Type: application/json; charset=utf-8');
sessionOpen();
echo json_encode(['version' => VERSION, 'login' => checkLogin() ? substr(hash('sha256', $_SESSION['csrf']), 0, 32) : '']);
