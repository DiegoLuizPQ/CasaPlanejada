<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');
const ROOT = __DIR__.'/..';
require_once __DIR__.'/toasts.php';
$version = trim(file_get_contents(ROOT.'/VERSION.txt'));
if (!preg_match('/^\d+\.\d+\.\d+$/D', $version)) {
    http_response_code(503);
    exit('Confira VERSION.txt.');
}
define('VERSION', $version);
header('Cache-Control: private, no-store, max-age=0');
header('Referrer-Policy: no-referrer');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('X-App-Version: '.VERSION);
header("Content-Security-Policy: default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self'");

function asset(string $file): string
{
    // No Hestia os recursos são publicados em outra raiz, antes da troca do PHP.
    // Com public/ servido diretamente (desenvolvimento), use os arquivos do próprio clone.
    if (in_array($file, ['site.css', 'site.js', 'editor.js', 'visita.js'], true)
        && realpath($_SERVER['DOCUMENT_ROOT'] ?? '') !== realpath(ROOT.'/public')) {
        $hash = hash_file('sha256', ROOT.'/public/assets/'.$file);
        if ($hash === false) throw new RuntimeException('Recurso indisponível.');
        return '/assets/'.pathinfo($file, PATHINFO_FILENAME).'.'.$hash.'.'.pathinfo($file, PATHINFO_EXTENSION);
    }
    return '/assets/'.$file.'?v='.VERSION;
}

function escape(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function redirect(string $url): never
{
    header('Location: '.$url, true, 303);
    exit;
}

function sessionOpen(): void
{
    if (is_dir(ROOT.'/var/sessions') && session_save_path(ROOT.'/var/sessions') === false) {
        throw new RuntimeException('Diretório de sessões indisponível');
    }
    ini_set('session.gc_maxlifetime', '3660');
    ini_set('session.gc_probability', '1');
    ini_set('session.gc_divisor', '100');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.use_trans_sid', '0');
    session_cache_limiter('');
    session_name('__Host-casaplanejada');
    session_set_cookie_params(['path'=>'/', 'secure'=>true, 'httponly'=>true, 'samesite'=>'Lax']);
    if (!session_start()) throw new RuntimeException('Falha de sessão');
}

function resetLogin(string $notice, string $kind = 'error'): void
{
    $_SESSION = [];
    flashToast($kind, $notice);
    session_regenerate_id(true);
}

function quati(): Quati
{
    if (!is_file(ROOT.'/var/config.json') || !is_file(ROOT.'/vendor/autoload.php')) {
        throw new RuntimeException('Configuração pendente');
    }
    require_once ROOT.'/vendor/autoload.php';
    require_once __DIR__.'/Quati.php';
    $config = json_decode(file_get_contents(ROOT.'/var/config.json'), true, 8, JSON_THROW_ON_ERROR);
    if ('https://'.($_SERVER['HTTP_HOST'] ?? '') !== $config['origin']) {
        throw new RuntimeException('Domínio incorreto');
    }
    return new Quati($config);
}

function loginError(Throwable $error, string $step): void
{
    error_log('CasaPlanejada '.$step.' '.get_class($error).' '.(int)$error->getCode());
    resetLogin($error instanceof LoginRequired
        ? 'Não foi possível confirmar o acesso. Entre novamente pelo Quati.'
        : 'O acesso pelo Quati está indisponível agora. Tente novamente em instantes.');
}

function checkLogin(bool $force = false, bool $activity = false, bool $poll = false): bool
{
    if (!isset($_SESSION['auth'])) return false;
    if (isset($_SESSION['auth']['idle']) && $_SESSION['auth']['idle'] <= time()) {
        resetLogin('Sua sessão expirou. Entre novamente pelo Quati.', 'warning');
        return false;
    }
    // Um clique pode iniciar outra navegação enquanto o Quati gira a credencial.
    // Conclua a gravação da sessão mesmo se o navegador já tiver cancelado o fetch.
    ignore_user_abort(true);
    try {
        quati()->validateProfile($_SESSION['auth'], $force, $activity, $poll);
        return true;
    } catch (Throwable $error) {
        loginError($error, 'sessao');
        return false;
    }
}
