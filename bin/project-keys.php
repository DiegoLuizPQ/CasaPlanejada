<?php
declare(strict_types=1);

// Uma conexão local por processo. O systemd entrega o chaveiro somente a este serviço.
if (PHP_SAPI !== 'cli') exit(1);
ini_set('display_errors','0');
ini_set('log_errors','0');
ini_set('zend.exception_ignore_args','1');
try {
    $dir = getenv('CREDENTIALS_DIRECTORY');
    if (!$dir || !extension_loaded('sodium')) throw new RuntimeException();
    $ring = json_decode(file_get_contents($dir.'/keyring'),true,8,JSON_THROW_ON_ERROR);
    $active = $ring['active'];
    if (!is_int($active) || $active < 1) throw new RuntimeException();
    $keys = [];
    foreach ($ring['keys'] as $v => $hex) {
        $keys[$v] = sodium_hex2bin($hex);
        if (!is_int($v) || $v < 1 || strlen($keys[$v]) !== 32) throw new RuntimeException();
    }
    unset($hex,$ring);
    if (!isset($keys[$active])) throw new RuntimeException();
    while (($line = fgets(STDIN, 768)) !== false) {
        $req = json_decode($line,true,4,JSON_THROW_ON_ERROR);
        if ($req === ['ping']) {
            $reply = [$active,hash('sha256',$keys[$active])];
        } else {
            [$op,$id,$owner,$version,$payload] = $req;
            if (!is_string($id) || !is_string($owner) || !preg_match('/^[a-f0-9]{32}$/D',$id)
                || !preg_match('/^[a-f0-9]{64}$/D',$owner) || !is_int($version)) throw new RuntimeException();
            $v = $op === 'wrap' ? $active : $version;
            if (!isset($keys[$v])) throw new RuntimeException();
            $aad = "CasaPlanejada/key/1|$v|$id|$owner";
            $data = sodium_hex2bin($payload);
            if ($op === 'wrap' && $version === 0 && strlen($data) === 32) {
                $nonce = random_bytes(24);
                $out = $nonce.sodium_crypto_aead_xchacha20poly1305_ietf_encrypt($data,$aad,$nonce,$keys[$v]);
            } elseif ($op === 'open' && strlen($data) === 72) {
                $out = sodium_crypto_aead_xchacha20poly1305_ietf_decrypt(substr($data,24),$aad,substr($data,0,24),$keys[$v]);
                if ($out === false || strlen($out) !== 32) throw new RuntimeException();
            } else throw new RuntimeException();
            $reply = [$v,sodium_bin2hex($out)];
            sodium_memzero($out);
            sodium_memzero($data);
            unset($payload);
        }
        $response = json_encode($reply, JSON_THROW_ON_ERROR)."\n";
        if (fwrite(STDOUT,$response) !== strlen($response) || !fflush(STDOUT)) throw new RuntimeException();
        sodium_memzero($response);
        unset($req,$line,$reply);
    }
} catch (Throwable) {
    // Não enviar dados de entrada, chaves, argumentos ou exceções para o diário.
    exit(1);
}
