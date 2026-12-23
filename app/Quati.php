<?php
declare(strict_types=1);

use Firebase\JWT\JWK;
use Firebase\JWT\JWT;

final class LoginRequired extends RuntimeException {}

final class Quati
{
    public function __construct(private readonly array $config)
    {
        foreach (['origin', 'issuer'] as $field) {
            if (!preg_match('#^https://[a-z0-9.-]+(:[0-9]+)?$#D', $config[$field])) {
                throw new RuntimeException('Origem inválida');
            }
        }
        if (strlen($config['secret']) < 32 || strlen(hex2bin($config['session_key'])) !== 32) {
            throw new RuntimeException('Configuração incompleta');
        }
    }

    private static function base64url(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }

    private function request(string $url, ?array $form = null, ?string $token = null): array
    {
        if (!str_starts_with($url, $this->config['issuer'].'/')) {
            throw new RuntimeException('Origem do endpoint divergente');
        }
        $curl = curl_init($url);
        $headers = ['Accept: application/json'];
        if ($token !== null) $headers[] = 'Authorization: Bearer '.$token;
        curl_setopt_array($curl, [
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_TIMEOUT => 15,
        ]);
        if ($form !== null) {
            // Autenticação do cliente confidencial usada pelo Quati na troca do código.
            curl_setopt_array($curl, [
                CURLOPT_HTTPAUTH => CURLAUTH_BASIC,
                CURLOPT_USERPWD => $this->config['client'].':'.$this->config['secret'],
                CURLOPT_POSTFIELDS => http_build_query($form),
            ]);
        }
        $body = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        if ($token !== null && in_array($status, [401, 403], true)) {
            throw new LoginRequired();
        }
        if ($status !== 200 || $body === false) {
            throw new RuntimeException('Serviço de identidade indisponível', $status);
        }
        return json_decode($body, true, 32, JSON_THROW_ON_ERROR);
    }

    private function discover(): array
    {
        $issuer = $this->config['issuer'];
        $data = $this->request($issuer.'/oidc/module.php/oidc/.well-known/openid-configuration');
        if (($data['issuer'] ?? null) !== $issuer) throw new RuntimeException('Emissor inválido');
        foreach (['authorization_endpoint', 'token_endpoint', 'jwks_uri', 'userinfo_endpoint'] as $key) {
            if (!str_starts_with($data[$key] ?? '', $issuer.'/')) throw new RuntimeException('Endpoint inválido');
        }
        if (!in_array('refresh_token', $data['grant_types_supported'] ?? [], true)
            || !in_array('goootech:session', $data['scopes_supported'] ?? [], true)) {
            throw new RuntimeException('Continuidade indisponível no Quati.');
        }
        return $data;
    }

    public function start(array &$session): string
    {
        $metadata = $this->discover();
        $flow = [
            'state' => bin2hex(random_bytes(32)),
            'nonce' => bin2hex(random_bytes(32)),
            'verifier' => self::base64url(random_bytes(64)),
            'created' => time(),
            'metadata' => $metadata,
        ];
        $session['flow'] = $flow;
        return $metadata['authorization_endpoint'].'?'.http_build_query([
            'response_type' => 'code', 'scope' => 'openid email profile goootech:avatar goootech:session',
            'client_id' => $this->config['client'], 'redirect_uri' => $this->config['origin'].'/oidc/callback.php',
            'state' => $flow['state'], 'nonce' => $flow['nonce'],
            'code_challenge_method' => 'S256',
            'code_challenge' => self::base64url(hash('sha256', $flow['verifier'], true)),
        ], '', '&', PHP_QUERY_RFC3986);
    }

    public function finish(array &$session, array $query): void
    {
        $flow = $session['flow'] ?? null;
        unset($session['flow']);
        if (!$flow || time() - $flow['created'] > 600 || !is_string($query['state'] ?? null)
            || !hash_equals($flow['state'], $query['state']) || isset($query['error'])
            || !is_string($query['code'] ?? null) || $query['code'] === ''
            || ($query['iss'] ?? $this->config['issuer']) !== $this->config['issuer']) {
            throw new LoginRequired();
        }
        $meta = $flow['metadata'];
        $requestedAt = time();
        $tokens = $this->request($meta['token_endpoint'], [
            'grant_type' => 'authorization_code', 'code' => $query['code'],
            'client_id' => $this->config['client'],
            'code_verifier' => $flow['verifier'], 'redirect_uri' => $this->config['origin'].'/oidc/callback.php',
        ]);
        if (strtolower($tokens['token_type'] ?? '') !== 'bearer'
            || !is_string($tokens['access_token'] ?? null) || !preg_match('~^[a-zA-Z0-9._+/=-]+$~D', $tokens['access_token'])
            || !is_int($tokens['expires_in'] ?? null) || $tokens['expires_in'] < 1
            || !is_string($tokens['id_token'] ?? null)) throw new LoginRequired();
        $subject = $this->verify($tokens['id_token'], $this->request($meta['jwks_uri']), $flow, $tokens['access_token']);
        $auth = [
            'issuer' => $this->config['issuer'], 'sub' => $subject,
            'endpoint' => $meta['userinfo_endpoint'], 'activity' => 0,
        ];
        $auth['renewal'] = $meta['token_endpoint'];
        $this->credentials($auth, $tokens, $requestedAt);
        $this->validateProfile($auth);
        $session['auth'] = $auth;
    }

    private function verify(string $jwt, array $jwks, array $flow, string $accessToken): string
    {
        $allowed = array_filter($jwks['keys'], static fn(array $k) =>
            ($k['kty'] ?? '') === 'RSA' && ($k['alg'] ?? 'RS256') === 'RS256' && ($k['use'] ?? 'sig') === 'sig');
        $keys = JWK::parseKeySet(['keys' => $allowed], 'RS256');
        $claims = JWT::decode($jwt, $keys);
        if (property_exists($claims, 'at_hash') && (!is_string($claims->at_hash)
            || !hash_equals(self::base64url(substr(hash('sha256', $accessToken, true), 0, 16)), $claims->at_hash))) {
            throw new LoginRequired();
        }
        $client = $this->config['client'];
        if (($claims->iss ?? null) !== $this->config['issuer']
            || !in_array($claims->aud ?? null, [$client, [$client]], true)
            || ($claims->azp ?? $client) !== $client
            || !is_int($claims->exp ?? null) || $claims->exp <= time()
            || !is_int($claims->iat ?? null) || $claims->iat < $flow['created'] - 60 || $claims->iat > time()
            || !is_string($claims->sub ?? null) || $claims->sub === ''
            || !is_string($claims->nonce ?? null) || !hash_equals($flow['nonce'], $claims->nonce)) {
            throw new LoginRequired();
        }
        return $claims->sub;
    }

    private function seal(string $token): string
    {
        $nonce = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        return $nonce.sodium_crypto_secretbox($token, $nonce, hex2bin($this->config['session_key']));
    }

    private function accessToken(array $auth): string
    {
        if ($auth['issuer'] !== $this->config['issuer'] || $auth['expires'] <= time()) throw new LoginRequired();
        return $this->open($auth['token']);
    }

    private function credentials(array &$auth, array $tokens, int $start): void
    {
        $absolute = $tokens['session_expires_at'] ?? null;
        $idle = $tokens['idle_deadline'] ?? null;
        $refresh = $tokens['refresh_token'] ?? null;
        if (!is_int($absolute) || !is_int($idle) || $idle <= time() || $idle > $absolute
            || !is_string($refresh) || $refresh === '' || strlen($refresh) > 16384
            || strtolower($tokens['token_type'] ?? '') !== 'bearer'
            || !is_string($tokens['access_token'] ?? null) || !preg_match('~^[a-zA-Z0-9._+/=-]+$~D', $tokens['access_token'])
            || !is_int($tokens['expires_in'] ?? null) || $tokens['expires_in'] < 1) throw new LoginRequired();
        $auth['absolute'] = min($auth['absolute'] ?? $start + 43200, $absolute);
        $auth['idle'] = min($auth['idle'] ?? $start + 3600, $idle, $auth['absolute']);
        $auth['expires'] = min($start + min(300, $tokens['expires_in']), $auth['absolute']);
        $auth['refreshUntil'] = min($start + 3600, $auth['absolute']);
        $auth['token'] = $this->seal($tokens['access_token']);
        $auth['refresh'] = $this->seal($refresh);
        $auth['checked'] = 0;
    }

    private function rotate(array &$auth): void
    {
        // O lock da sessão PHP serializa abas e requisições. Não repetir em caso de resposta ambígua.
        $start = time();
        $previous = $this->open($auth['refresh']);
        unset($auth['refresh']);
        $tokens = $this->request($auth['renewal'], [
            'grant_type'=>'refresh_token', 'client_id'=>$this->config['client'], 'refresh_token'=>$previous,
        ]);
        if (($tokens['refresh_token'] ?? null) === $previous) throw new LoginRequired();
        $this->credentials($auth, $tokens, $start);
    }

    private function active(array &$auth): void
    {
        // O Quati permite um desafio por família a cada 30 segundos.
        if (time() - $auth['activity'] < 31) return;
        $url = $this->config['issuer'].'/oidc/module.php/quati/activity';
        $payload = ['access_token'=>$this->accessToken($auth)];
        $challenge = $this->request($url.'-challenge', $payload)['challenge'] ?? null;
        if (!is_string($challenge) || !preg_match('/^[a-f0-9]{64}$/D', $challenge)) throw new LoginRequired();
        $now = time();
        $deadline = $this->request($url, $payload + ['challenge'=>$challenge])['idle_deadline'] ?? null;
        if (!is_int($deadline) || $deadline <= time()) throw new LoginRequired();
        $auth['activity'] = time();
        $auth['idle'] = min($deadline, $now + 3600, $auth['absolute']);
        // O refresh anterior pode vencer antes do novo prazo de inatividade.
        if ($auth['refreshUntil'] < $auth['idle']) $this->rotate($auth);
    }

    private function open(string $sealed): string
    {
        $n = SODIUM_CRYPTO_SECRETBOX_NONCEBYTES;
        $token = sodium_crypto_secretbox_open(substr($sealed, $n), substr($sealed, 0, $n),
            hex2bin($this->config['session_key']));
        if ($token === false) throw new LoginRequired();
        return $token;
    }

    public function avatar(array $auth): ?string
    {
        $token = $this->accessToken($auth);
        $curl = curl_init($this->config['issuer'].'/oidc/module.php/quati/avatar');
        $image = '';
        curl_setopt_array($curl, [
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 2, CURLOPT_TIMEOUT => 5,
            CURLOPT_HTTPHEADER => ['Accept: image/jpeg', 'Authorization: Bearer '.$token],
            CURLOPT_WRITEFUNCTION => static function ($curl, string $chunk) use (&$image): int {
                if (strlen($image) + strlen($chunk) > 1048576) return 0;
                $image .= $chunk;
                return strlen($chunk);
            },
        ]);
        if (!curl_exec($curl) || curl_getinfo($curl, CURLINFO_RESPONSE_CODE) !== 200
            || curl_getinfo($curl, CURLINFO_CONTENT_TYPE) !== 'image/jpeg') return null;
        $info = @getimagesizefromstring($image);
        return $info && $info[2] === IMAGETYPE_JPEG && $info[0] === 384 && $info[1] === 384 ? $image : null;
    }

    public function validateProfile(array &$auth, bool $force = false, bool $activity = false, bool $poll = false): void
    {
        if ($auth['issuer'] !== $this->config['issuer'] || ($auth['idle'] ?? 0) <= time()
            || ($auth['absolute'] ?? 0) <= time() || !isset($auth['refresh'])) throw new LoginRequired();
        if ($auth['expires'] <= time() + 15) {
            if ($poll) return; // A consulta passiva não usa um token vencido nem consome refresh.
            $this->rotate($auth);
        }
        if ($activity) $this->active($auth);
        if (!$force && time() - $auth['checked'] < 60) return;
        $info = $this->request($auth['endpoint'], null, $this->accessToken($auth));
        if (($info['sub'] ?? null) !== $auth['sub'] || ($info['email_verified'] ?? false) !== true
            || !is_string($info['email'] ?? null) || $info['email'] === '') throw new LoginRequired();
        $auth['email'] = $info['email'];
        $auth['name'] = trim($info['name'] ?? '');
        $auth['checked'] = time();
    }
}
