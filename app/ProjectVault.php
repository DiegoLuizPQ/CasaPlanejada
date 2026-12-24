<?php
declare(strict_types=1);

final class KeyService
{
    private $socket;
    private $duplex;
    private $child;

    public function __construct()
    {
        // O ensaio de CLI utiliza o próprio agente por pipes, sem porta TCP.
        if (PHP_SAPI === 'cli' && getenv('CASA_KEYS_TEST') && str_starts_with(getenv('CASA_KEYS_TEST'),'/')) {
            $this->child = proc_open([PHP_BINARY,__DIR__.'/../bin/project-keys.php'],
                [['pipe','r'],['pipe','w'],['file','/dev/null','a']],$pipes,null,
                ['CREDENTIALS_DIRECTORY'=>getenv('CASA_KEYS_TEST'),'PHPRC'=>getenv('PHPRC') ?: '',
                 'LD_LIBRARY_PATH'=>getenv('LD_LIBRARY_PATH') ?: '']);
            [$this->socket,$this->duplex] = $pipes;
        } else {
            $this->socket = @stream_socket_client('unix:///run/casaplanejada-keys.sock',$code,$error,3);
            if (!$this->socket) throw new RuntimeException('Serviço de chaves indisponível.');
            $this->duplex = $this->socket;
            stream_set_timeout($this->socket,5);
        }
    }

    public function __destruct()
    {
        if (is_resource($this->socket)) fclose($this->socket);
        if (is_resource($this->duplex)) fclose($this->duplex);
        if (is_resource($this->child)) proc_close($this->child);
    }

    public function request(#[SensitiveParameter] array $args): array
    {
        $line = json_encode($args, JSON_THROW_ON_ERROR)."\n";
        if (@fwrite($this->socket,$line) !== strlen($line)) throw new RuntimeException('Falha no cofre.');
        $raw = fgets($this->duplex,512);
        if (!$raw) throw new RuntimeException('Chave indisponível ou inválida.');
        $response = json_decode($raw,true,4,JSON_THROW_ON_ERROR);
        if (!is_int($response[0] ?? null) || $response[0] < 1 || !is_string($response[1] ?? null)) throw new RuntimeException();
        return $response;
    }
}

final class ProjectVault
{
    public const SECTIONS = ['house','land','study'];
    private KeyService $keys;

    public function __construct()
    {
        $this->keys = new KeyService();
    }

    public function fingerprint(): string
    {
        [$version,$digest] = $this->keys->request(['ping']);
        if (!preg_match('/^[a-f0-9]{64}$/D',$digest)) throw new RuntimeException();
        return "$version.$digest";
    }

    public static function document(string $name,string $description): array
    {
        return ['schema'=>1,'name'=>$name,'description'=>$description,
            'unit'=>'mm','axes'=>['x','y','z'],'houses'=>[],'lands'=>[],'studies'=>[],
            'notes'=>array_fill_keys(self::SECTIONS,'')];
    }

    private function aad(array $r): string
    {
        return json_encode(['CasaPlanejada/document/1',$r['id'],$r['owner'],(string)$r['revision'],
            (string)$r['created_at'],(string)$r['updated_at']], JSON_THROW_ON_ERROR);
    }

    private function key(array $r): string
    {
        [$v,$hex] = $this->keys->request(['open',$r['id'],$r['owner'],(int)$r['key_version'],sodium_bin2hex($r['wrapped_key'])]);
        if ($v !== (int)$r['key_version'] || strlen($hex)!==64) throw new RuntimeException();
        return sodium_hex2bin($hex);
    }

    public function seal(array $r, #[SensitiveParameter] array $doc): array
    {
        $key = isset($r['wrapped_key']) ? $this->key($r) : random_bytes(32);
        try {
            [$version,$wrapped] = $this->keys->request(['wrap',$r['id'],$r['owner'],0,sodium_bin2hex($key)]);
            if (strlen($wrapped)!==144) throw new RuntimeException();
            $nonce = random_bytes(24);
            $data = json_encode($doc,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
            $blob = $nonce.sodium_crypto_aead_xchacha20poly1305_ietf_encrypt($data,$this->aad($r),$nonce,$key);
            return ['key_version'=>$version,'wrapped_key'=>sodium_hex2bin($wrapped),'sealed'=>$blob] + $r;
        } finally { sodium_memzero($key); }
    }

    public function open(array $r): array
    {
        $key = $this->key($r);
        try {
            $blob = $r['sealed'];
            $raw = sodium_crypto_aead_xchacha20poly1305_ietf_decrypt(substr($blob,24),$this->aad($r),substr($blob,0,24),$key);
            if ($raw === false) throw new RuntimeException('Falha de autenticação do projeto.');
            $doc = json_decode($raw,true,32,JSON_THROW_ON_ERROR);
            if (($doc['schema'] ?? null) !== 1 || !is_string($doc['name'] ?? null) || !is_string($doc['description'] ?? null)
                || ($doc['unit'] ?? null) !== 'mm' || array_keys($doc['notes'] ?? []) !== self::SECTIONS) throw new RuntimeException();
            return $doc;
        } finally { sodium_memzero($key); }
    }
}
