<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit;
umask(0077);
$path = dirname(__DIR__) . '/var';
$origin = rtrim($argv[1] ?? '', '/');
if (!preg_match('#^https://[a-z0-9.-]+(:[0-9]+)?$#D', $origin) || !filter_var($origin, FILTER_VALIDATE_URL)) {
    fwrite(STDERR, "Uso: php bin/configurar.php https://seu-dominio\n");
    exit(1);
}
if (!is_dir($path) && !mkdir($path, 0700)) exit(1);
$client = [
    'client_id' => 'casaplanejada-web',
    'name' => 'CasaPlanejada',
    'redirect_uris' => [$origin.'/oidc/callback.php'],
    'secret_env' => 'CASAPLANEJADA_OIDC_SECRET',
];
$config = [
    'origin' => $origin,
    'issuer' => 'https://quati.goootech.net',
    'client' => $client['client_id'],
    'secret' => bin2hex(random_bytes(32)),
    'session_key' => bin2hex(random_bytes(32)),
];
foreach (['config' => $config, 'client' => $client] as $name => $values) {
    $file = @fopen("$path/$name.json", 'xb');
    if (!$file) {
        fwrite(STDERR, "Não foi possível criar $name.json. Confira permissões e arquivos existentes.\n");
        exit(1);
    }
    $json = json_encode($values, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
    if (fwrite($file, $json) !== strlen($json)) exit(1);
    fclose($file);
}
echo "Configuração criada. Registre no Quati o retorno {$client['redirect_uris'][0]}\n";
require __DIR__.'/projetos.php';
