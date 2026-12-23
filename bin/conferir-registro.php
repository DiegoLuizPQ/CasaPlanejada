<?php
declare(strict_types=1);

// Apenas leitura por padrão. Alterações são limitadas à foto e à continuidade de casaplanejada-web. Saída 3 indica que o registro ainda pode ser criado.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');
try {
    $root = realpath($argv[1] ?? '');
    $var = dirname(__DIR__).'/var/';
    $local = json_decode(file_get_contents($var.'config.json'), true, 8, JSON_THROW_ON_ERROR);
    $client = json_decode(file_get_contents($var.'client.json'), true, 8, JSON_THROW_ON_ERROR);
    $id = 'casaplanejada-web';
    $origin = 'https://casaplanejada.goootech.net';
    $redirect = $origin.'/oidc/callback.php';
    if ($local['origin'] !== $origin || $local['issuer'] !== 'https://quati.goootech.net'
        || $local['client'] !== $id || !preg_match('/^[a-f0-9]{64}$/D', $local['secret'])
        || $client['client_id'] !== $id || $client['redirect_uris'] !== [$redirect]
        || $client['secret_env'] !== 'CASAPLANEJADA_OIDC_SECRET' || $client['name'] !== 'CasaPlanejada') {
        throw new RuntimeException();
    }
    if (!$root || !is_file($root.'/bin/register-oidc-client') || !chdir($root)) throw new RuntimeException();
    require $root.'/oidc/vendor/autoload.php';
    require $root.'/config/environment.php';
    if (rtrim($_SERVER['APP_ORIGIN'] ?? '', '/') !== $local['issuer'] || ($_SERVER['SSO_ENABLED'] ?? '') !== '1') {
        throw new RuntimeException();
    }
    putenv('SIMPLESAMLPHP_CONFIG_DIR='.$root.'/oidc/config');
    $cfg = SimpleSAML\Configuration::getInstance();
    $prefix = $cfg->getOptionalString('database.prefix', '');
    if (!preg_match('/^[a-zA-Z0-9_]*$/D', $prefix)) throw new RuntimeException();
    $options = $cfg->getOptionalArray('database.driver_options', []);
    $options[PDO::ATTR_ERRMODE] = PDO::ERRMODE_EXCEPTION;
    $pdo = new PDO($cfg->getString('database.dsn'), $cfg->getOptionalString('database.username', ''),
        $cfg->getOptionalString('database.password', ''), $options);
    $action = $argv[2] ?? '--check';
    if (!in_array($action, ['--check', '--grant-avatar', '--remove-avatar', '--require-avatar', '--grant-session', '--require-session', '--remove-session', '--avatar-state', '--grant-if-basic'], true)) throw new RuntimeException();
    $query = $pdo->prepare("SELECT id, secret, redirect_uri, scopes, is_enabled, is_confidential, expires_at, auth_source
        FROM {$prefix}oidc_client WHERE id = ?");
    $query->execute([$id]);
    $row = $query->fetch(PDO::FETCH_ASSOC);
    if (!$row) { echo "Cliente ainda não cadastrado.\n"; exit(3); }
    $scopes = json_decode($row['scopes'], true, 16, JSON_THROW_ON_ERROR);
    sort($scopes);
    $basic = ['email', 'openid', 'profile'];
    $photo = ['email', 'goootech:avatar', 'openid', 'profile'];
    $session = ['email', 'goootech:avatar', 'goootech:session', 'openid', 'profile'];
    $callbacks = json_decode($row['redirect_uri'], true, 16, JSON_THROW_ON_ERROR);
    if ($row['id'] !== $id || !$row['is_enabled'] || !$row['is_confidential']
        || $row['auth_source'] !== 'quati-portal' || (array)$callbacks !== [$redirect]
        || !in_array($scopes, [$basic, $photo, $session], true) || !hash_equals($local['secret'], (string)$row['secret'])
        || ($row['expires_at'] && new DateTimeImmutable($row['expires_at']) <= new DateTimeImmutable())) {
        fwrite(STDERR, "Cadastro divergente. Nenhum dado substituído. Confira a instalação original.\n");
        exit(1);
    }
    if ($action === '--avatar-state') {
        echo $scopes === $session ? "session\n" : ($scopes === $photo ? "avatar\n" : "basic\n");
        exit(0);
    }
    if ($action === '--grant-if-basic') {
        if ($scopes !== $basic) throw new RuntimeException();
        $action = '--grant-avatar';
    }
    if ($action === '--require-avatar' && $scopes === $basic) throw new RuntimeException();
    if ($action === '--require-session' && $scopes !== $session) throw new RuntimeException();
    if ($action === '--grant-session' && ($scopes === $basic || !App\Service\OidcContinuityPolicy::enabled())) throw new RuntimeException();
    if ($action === '--remove-avatar' && $scopes === $session) throw new RuntimeException();
    if (($action === '--grant-session' && $scopes === $photo) || ($action === '--remove-session' && $scopes === $session)
        || ($action === '--grant-avatar' && $scopes === $basic) || ($action === '--remove-avatar' && $scopes === $photo)) {
        $values = json_decode($row['scopes'], true, 16, JSON_THROW_ON_ERROR);
        if ($action === '--grant-session') {
            $values[] = 'goootech:session';
        } elseif ($action === '--remove-session') {
            $values = array_values(array_diff($values, ['goootech:session']));
        } elseif ($action === '--grant-avatar') {
            $values[] = 'goootech:avatar';
        } else {
            $values = array_values(array_diff($values, ['goootech:avatar']));
        }
        $change = $pdo->prepare("UPDATE {$prefix}oidc_client SET scopes = ?
            WHERE id = ? AND secret = ? AND scopes = ? AND redirect_uri = ? AND is_enabled = 1 AND is_confidential = 1
            AND auth_source = ? AND (expires_at = ? OR (expires_at IS NULL AND ? IS NULL))");
        $change->execute([json_encode($values, JSON_THROW_ON_ERROR), $id, $row['secret'], $row['scopes'], $row['redirect_uri'],
            $row['auth_source'], $row['expires_at'], $row['expires_at']]);
        if ($change->rowCount() !== 1) throw new RuntimeException();
        echo "Escopo do CasaPlanejada atualizado.\n";
    }
    echo "OK · registro confidencial, credencial, retorno e permissões do CasaPlanejada.\n";
} catch (Throwable $e) {
    fwrite(STDERR, "Falha ao conferir registro local: ".get_class($e).' ('.(int)$e->getCode().").\n");
    exit(1);
}
