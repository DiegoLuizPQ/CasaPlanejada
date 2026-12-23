<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
const SITE = 'https://casaplanejada.goootech.net';
function checkPage(string $path, int $expected): array
{
    $curl = curl_init(SITE.$path);
    curl_setopt_array($curl, [
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 30, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
    ]);
    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    if ($status !== $expected || $body === false) {
        fwrite(STDERR, "Falha HTTPS em $path (HTTP $status, cURL ".curl_errno($curl).").\n");
        exit(1);
    }
    return [$body, curl_getinfo($curl, CURLINFO_REDIRECT_URL)];
}
$version = trim(file_get_contents(dirname(__DIR__).'/VERSION.txt'));
if (!str_contains(checkPage('/', 200)[0], 'data-version="'.$version.'"')) {
    fwrite(STDERR, "Página inicial ou versão incorreta. Confira a raiz no Hestia e o cache.\n");
    exit(1);
}
foreach (['site.css','site.js'] as $file) {
    $local = file_get_contents(dirname(__DIR__).'/public/assets/'.$file);
    if (checkPage('/assets/'.$file.'?v='.$version, 200)[0] !== $local) {
        fwrite(STDERR, "Recurso publicado divergente: $file.\n");
        exit(1);
    }
}
checkPage('/foto.php', 401);
$state = json_decode(checkPage('/estado.php', 200)[0], true);
if (($state['login'] ?? null) !== '' || ($state['version'] ?? '') !== $version) {
    fwrite(STDERR, "Sessão anônima inesperada.\n");
    exit(1);
}
[, $redirect] = checkPage('/entrar.php', 303);
[$address, $query] = array_pad(explode('?', (string)$redirect, 2), 2, '');
parse_str($query, $params);
if ($address !== 'https://quati.goootech.net/oidc/module.php/oidc/authorization'
    || ($params['client_id'] ?? '') !== 'casaplanejada-web'
    || ($params['redirect_uri'] ?? '') !== SITE.'/oidc/callback.php'
    || ($params['response_type'] ?? '') !== 'code' || ($params['scope'] ?? '') !== 'openid email profile goootech:avatar'
    || ($params['code_challenge_method'] ?? '') !== 'S256' || empty($params['state']) || empty($params['nonce'])
    || empty($params['code_challenge']) || isset($params['client_secret'])) {
    fwrite(STDERR, "Redirecionamento para o Quati divergente. Confira PHP-FPM e acesso ao provedor.\n");
    exit(1);
}
echo "OK · HTTPS, página $version, CSS, sessão anônima e redirecionamento OIDC.\n";
