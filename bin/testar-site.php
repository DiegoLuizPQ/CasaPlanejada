<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
const SITE = 'https://casaplanejada.goootech.net';

// Nunca registrar conteúdo, cookies, códigos, state, Location ou cabeçalhos arbitrários.
function checkPage(string $path, int $expected, bool $fresh = false, bool $asset = false): array
{
    $headers = [];
    $url = SITE.$path;
    if ($fresh) $url .= (str_contains($url, '?') ? '&' : '?').'deploy='.bin2hex(random_bytes(10));
    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_ENCODING => $fresh ? 'identity' : '',
        CURLOPT_HTTPHEADER => $fresh ? ['Cache-Control: no-cache, no-store', 'Pragma: no-cache'] : [],
        CURLOPT_HEADERFUNCTION => static function ($ch, string $line) use (&$headers): int {
            if (preg_match('/^(X-App-Version|X-Projects-Ready|X-Keys-Ready|Age|X-Cache|CF-Cache-Status|Content-Type|Content-Encoding):\s*([^\r\n]*)/i', $line, $m)) {
                $headers[strtolower($m[1])] = trim($m[2]);
            }
            return strlen($line);
        },
    ]);
    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    if ($asset) return [$body, $status, $headers, curl_errno($curl)];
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

function assetPath(string $file): string
{
    $digest = hash_file('sha256', dirname(__DIR__).'/public/assets/'.$file);
    if (!$digest) throw new RuntimeException('Arquivo de referência ausente.');
    return '/assets/'.pathinfo($file, PATHINFO_FILENAME).'.'.$digest.'.'.pathinfo($file, PATHINFO_EXTENSION);
}

function checkAssets(): bool
{
    $ok = true;
    foreach (['site.css', 'site.js', 'editor.js', 'visita.js'] as $file) {
        $local = file_get_contents(dirname(__DIR__).'/public/assets/'.$file);
        if ($local === false || $local === '') throw new RuntimeException('Arquivo local ausente.');
        $path = assetPath($file);
        $allowed = $file === 'site.css' ? ['text/css'] : ['text/javascript', 'application/javascript', 'application/x-javascript'];
        foreach ([false, true] as $fresh) {
            [$body, $status, $headers, $errno] = checkPage($path, 200, $fresh, true);
            $mime = strtolower(trim(explode(';', $headers['content-type'] ?? '')[0]));
            $encoding = strtolower($headers['content-encoding'] ?? 'identity');
            $cache = strtoupper($headers['cf-cache-status'] ?? $headers['x-cache'] ?? '');
            if (!in_array($cache, ['HIT','MISS','STALE','DYNAMIC','BYPASS','EXPIRED','REVALIDATED'], true)) $cache = '-';
            if (!in_array($encoding, ['identity','gzip','br','deflate','zstd'], true)) $encoding = '?';
            if (!preg_match('~^[a-z0-9.+-]{1,24}/[a-z0-9.+-]{1,48}$~D', $mime)) $mime = '?';
            $match = $status === 200 && $errno === 0 && in_array($mime, $allowed, true) && $body === $local;
            $label = $fresh ? 'revalidação' : 'normal';
            echo "ASSET $file $label HTTP=$status cURL=$errno tipo=$mime codificacao=$encoding cache=$cache";
            echo ' bytes='.strlen((string)$body).'/'.strlen($local).' '.($match ? 'OK' : 'DIVERGENTE').PHP_EOL;
            if (!$match) {
                $ok = false;
                echo "URL $path | sha256 recebido=".hash('sha256', (string)$body).PHP_EOL;
            }
        }
    }
    return $ok;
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
            foreach (['site.css'=>'href', 'site.js'=>'src'] as $file=>$attr) {
                if (!str_contains($body, $attr.'="'.assetPath($file).'"')) {
                    echo "HTML $label não aponta para a versão esperada de $file.\n";
                    $ok = false;
                }
            }
        } else {
            if (($headers['x-projects-ready'] ?? '') !== '1') $ok = false;
            if (is_file(dirname(__DIR__).'/var/vault.probe') && ($headers['x-keys-ready'] ?? '') !== '1') $ok = false;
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
    if (!checkAssets()) return false;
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
    if (($params['scope'] ?? '') !== 'openid email profile goootech:avatar goootech:session') {
        fwrite(STDERR, "Escopos OIDC inesperados.\n");
        exit(1);
    }
    return true;
}

if (($argv[1] ?? '') === '--recursos') {
    foreach ([0, 2, 4] as $delay) {
        if ($delay) sleep($delay);
        if (checkAssets()) exit(0);
    }
    fwrite(STDERR, "Recursos não confirmados. Publicação bloqueada antes da ativação.\n");
    exit(1);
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
