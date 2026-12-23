<?php
declare(strict_types=1);

// Leitura administrativa local. Saída 3 indica que o registro ainda pode ser criado.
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
    $query = $pdo->prepare("SELECT id, secret, redirect_uri, scopes, is_enabled, is_confidential, expires_at, auth_source
        FROM {$prefix}oidc_client WHERE id = ?");
    $query->execute([$id]);
    $row = $query->fetch(PDO::FETCH_ASSOC);
    if (!$row) { echo "Cliente ainda não cadastrado.\n"; exit(3); }
    $scopes = json_decode($row['scopes'], true, 16, JSON_THROW_ON_ERROR);
    sort($scopes);
    $callbacks = json_decode($row['redirect_uri'], true, 16, JSON_THROW_ON_ERROR);
    if ($row['id'] !== $id || !$row['is_enabled'] || !$row['is_confidential']
        || $row['auth_source'] !== 'quati-portal' || (array)$callbacks !== [$redirect]
        || $scopes !== ['email', 'openid', 'profile'] || !hash_equals($local['secret'], (string)$row['secret'])
        || ($row['expires_at'] && new DateTimeImmutable($row['expires_at']) <= new DateTimeImmutable())) {
        fwrite(STDERR, "Cadastro divergente. Nenhum dado substituído. Confira a instalação original.\n");
        exit(1);
    }
    echo "OK · registro confidencial, credencial, retorno e permissões do CasaPlanejada.\n";
} catch (Throwable $e) {
    fwrite(STDERR, "Falha ao conferir registro local: ".get_class($e).' ('.(int)$e->getCode().").\n");
    exit(1);
}
