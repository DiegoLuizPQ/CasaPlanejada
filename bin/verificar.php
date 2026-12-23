<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit;
$base = dirname(__DIR__);
require $base.'/vendor/autoload.php';
require $base.'/app/Quati.php';
try {
    $config = json_decode(file_get_contents($base.'/var/config.json'), true, 8, JSON_THROW_ON_ERROR);
    $client = json_decode(file_get_contents($base.'/var/client.json'), true, 8, JSON_THROW_ON_ERROR);
    $session = [];
    $address = (new Quati($config))->start($session);
    parse_str(parse_url($address, PHP_URL_QUERY), $params);
    if ($params['client_id'] !== $client['client_id'] || [$params['redirect_uri']] !== $client['redirect_uris']) {
        throw new RuntimeException();
    }
    echo "Configuração e descoberta válidas. Retorno: ".$params['redirect_uri']."\n";
    echo "O registro do cliente e o login ainda precisam de validação pelo navegador.\n";
} catch (Throwable $error) {
    fwrite(STDERR, "Confira configuração, provedor, DNS e TLS. ".get_class($error)." (".(int)$error->getCode().")\n");
    exit(1);
}
