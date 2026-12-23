<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
const SITE = 'https://casaplanejada.goootech.net';

// Nunca registrar conteúdo, cookies, códigos, state, Location ou cabeçalhos arbitrários.
function checkPage(string $path, int $expected, bool $fresh = false): array
{
    $headers = [];
    $url = SITE.$path;
    if ($fresh) $url .= '?deploy='.bin2hex(random_bytes(10));
    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_HTTPHEADER => $fresh ? ['Cache-Control: no-cache, no-store', 'Pragma: no-cache'] : [],
        CURLOPT_HEADERFUNCTION => static function ($ch, string $line) use (&$headers): int {
            if (preg_match('/^(X-App-Version|Age|X-Cache|CF-Cache-Status):\s*([^\r\n]*)/i', $line, $m)) {
                $headers[strtolower($m[1])] = trim($m[2]);
            }
            return strlen($line);
        },
    ]);
    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    if ($status !== $expected || $body === false) {
        fwrite(STDERR, "Falha HTTPS em $path (HTTP $status, cURL ".curl_errno($curl).").\n");
        exit(1);
    }
    return [$body, curl_getinfo($curl, CURLINFO_REDIRECT_URL), $headers];
}

function versionLabel(mixed $v): string
{
    return is_string($v) && preg_match('/^\d{1,8}\.\d{1,8}\.\d{1,8}$/D', $v) ? $v : '?';
}

function publishedVersions(string $version, bool $fresh): bool
{
    $ok = true;
    $label = $fresh ? 'revalidação' : 'normal';
    foreach (['/', '/estado.php'] as $path) {
        [$body, , $headers] = checkPage($path, 200, $fresh);
        if ($path === '/') {
            preg_match('/<html\b[^>]*\bdata-version="([^"]+)"/i', $body, $match);
            $actual = versionLabel($match[1] ?? null);
        } else {
            $state = json_decode($body, true);
            if (($state['login'] ?? null) !== '') {
                fwrite(STDERR, "Resposta anônima inválida em /estado.php.\n");
                exit(1);
            }
            $actual = versionLabel($state['version'] ?? null);
        }
        $header = isset($headers['x-app-version']) ? versionLabel($headers['x-app-version']) : '-';
        $age = $headers['age'] ?? '';
        if (!preg_match('/^\d{1,10}$/D', $age)) $age = '-';
        $cache = strtoupper($headers['cf-cache-status'] ?? $headers['x-cache'] ?? '');
        if (!in_array($cache, ['HIT','MISS','STALE','DYNAMIC','BYPASS','EXPIRED','REVALIDATED'], true)) $cache = '-';
        echo "$label $path | corpo=$actual X-App-Version=$header Age=$age cache=$cache\n";
        if ($actual !== $version || ($header !== '-' && $header !== $version)) $ok = false;
    }
    return $ok;
}

function checkRelease(string $version): bool
{
    $normal = publishedVersions($version, false);
    $fresh = publishedVersions($version, true);
    if (!$normal || !$fresh) {
        if (!$normal && $fresh) echo "A URL comum diverge da consulta com revalidação.\n";
        return false;
    }
    foreach (['site.css','site.js'] as $file) {
        $local = file_get_contents(dirname(__DIR__).'/public/assets/'.$file);
        if (checkPage('/assets/'.$file.'?v='.$version, 200)[0] !== $local) {
            echo "Recurso público divergente: $file.\n";
            return false;
        }
    }
    checkPage('/foto.php', 401);
    [, $redirect] = checkPage('/entrar.php', 303);
    [$address, $query] = array_pad(explode('?', (string)$redirect, 2), 2, '');
    parse_str($query, $params);
    if ($address !== 'https://quati.goootech.net/oidc/module.php/oidc/authorization'
        || ($params['client_id'] ?? '') !== 'casaplanejada-web'
        || ($params['redirect_uri'] ?? '') !== SITE.'/oidc/callback.php'
        || ($params['response_type'] ?? '') !== 'code'
        || ($params['code_challenge_method'] ?? '') !== 'S256' || empty($params['state']) || empty($params['nonce'])
        || empty($params['code_challenge']) || isset($params['client_secret'])) {
        fwrite(STDERR, "Redirecionamento para o Quati divergente.\n");
        exit(1);
    }
    if (($params['scope'] ?? '') === 'openid email profile') {
        echo "A página está atualizada, mas /entrar.php ainda pede o perfil anterior.\n";
        return false;
    }
    if (($params['scope'] ?? '') !== 'openid email profile goootech:avatar') {
        fwrite(STDERR, "Escopos OIDC inesperados.\n");
        exit(1);
    }
    return true;
}

$version = versionLabel(trim(file_get_contents(dirname(__DIR__).'/VERSION.txt')));
if ($version === '?') exit(1);
$deploy = ($argv[1] ?? '') === '--publicacao';
$needed = $deploy ? 2 : 1;
$success = 0;
foreach ($deploy ? [0, 2, 3, 5, 8, 10, 2] : [0] as $index => $delay) {
    if ($delay) sleep($delay);
    echo 'Conferência '.($index + 1)." | esperado $version\n";
    $success = checkRelease($version) ? $success + 1 : 0;
    if ($success === $needed) {
        echo "OK · HTTPS, página $version, estado, CSS/JS, foto protegida e OIDC.\n";
        exit(0);
    }
}
fwrite(STDERR, "Publicação não confirmada. Compare as versões acima com o disco e a raiz do domínio.\n");
exit(1);
