<?php
declare(strict_types=1);

// Mantém a mensagem textual compatível com sessões anteriores e com uma reversão.
function flashToast(string $kind, string $message): void
{
    $_SESSION['notice'] = $message;
    $_SESSION['noticeKind'] = $kind;
}

function takeToasts(): array
{
    $message = $_SESSION['notice'] ?? '';
    $kind = $_SESSION['noticeKind'] ?? 'info';
    unset($_SESSION['notice'], $_SESSION['noticeKind']);
    return $message === '' ? [] : [[$kind, $message]];
}

function renderToasts(array $messages): void
{
    if (!$messages) return;
    $icons = [
        'success' => 'm5 12 4.5 4.5L19 7',
        'info' => 'M12 16v-5m0-4v.2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
        'warning' => 'M12 9v4m0 3v.2M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3z',
        'error' => 'M12 7.5v5m0 3.5v.2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
    ];
    ?>
    <div class="toasts">
        <?php foreach ($messages as [$kind, $message]):
            if (!isset($icons[$kind])) $kind = 'info';
            $urgent = $kind === 'error' || $kind === 'warning';
        ?>
        <div class="toast" data-kind="<?= $kind ?>">
            <span class="toast-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="<?= $icons[$kind] ?>"/></svg></span>
            <span class="toast-text" role="<?= $urgent ? 'alert' : 'status' ?>" aria-atomic="true"><?= escape($message) ?></span>
            <button type="button" aria-label="Fechar aviso" hidden>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
            </button>
        </div>
        <?php endforeach ?>
    </div>
    <?php
}

// Mantém HTTP 403 e não mostra dados da conta nem repete um POST inválido.
function rejectForm(string $message): never
{
    http_response_code(403);
    session_write_close();
    ?>
    <!doctype html>
    <html lang="pt-BR">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Ação não concluída | CasaPlanejada</title>
        <link rel="stylesheet" href="/fontes.php?v=<?= VERSION ?>">
        <link rel="stylesheet" href="<?= asset('site.css') ?>">
        <script defer src="<?= asset('site.js') ?>"></script>
    </head>
    <body>
        <main class="wrap request-error">
            <h1>Ação não concluída</h1>
            <a class="button small" href="/">Voltar ao CasaPlanejada</a>
        </main>
        <?php renderToasts([['error', $message]]) ?>
    </body>
    </html>
    <?php
    exit;
}
