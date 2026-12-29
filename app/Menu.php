<?php
declare(strict_types=1);

// Contrato conta-v1. A publicação importa do Quati só o modelo sem dados.
// Um arquivo adulterado nunca é interpretado como PHP, JS ou HTML da conta.
final class MenuQuati
{
    public const HTML = 'a276fea5125e70e9f6748fdbb5bd23a4275faabf78be229624468e418fef4c66';

    public static function assets(): void
    {
        echo '<link rel="stylesheet" href="/assets/quati-c4a796815d2ca871ab6ade13d48b14cc8071dc07789a2a252965c8c46fe33ffa.css" integrity="sha256-xKeWgV0sqHGrat4T1IsUzIBx3Ad4miolKWXIxG/jP/o=">',
             '<script defer src="/assets/quati-0a3104a28d3a4b61151c61ff812193c478bacc064f0d669853468a7e1656981e.js" integrity="sha256-CjEEoo06S2EVHGH/gSGTxHi6zAZPDWaYU0aKfhZWmB4="></script>';
    }

    public static function render(string $dir, array $user, string $csrf): void
    {
        $template = @file_get_contents($dir.'/menu-'.self::HTML.'.html');
        $escape = static fn(string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        if (!is_string($template) || !hash_equals(self::HTML, hash('sha256', $template))) {
            echo '<form method="post" action="/sair.php"><input type="hidden" name="csrf" value="',
                $escape($csrf), '"><button type="submit">Sair</button></form>';
            return;
        }
        echo strtr($template, [
            '{{name}}' => $escape($user['name'] ?: 'Sua conta'),
            '{{email}}' => $escape($user['email']),
            '{{csrf}}' => $escape($csrf),
        ]);
    }
}
