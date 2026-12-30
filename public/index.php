<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/core.php';
sessionOpen();
require ROOT.'/app/Projects.php';
function projectPath(string $id, string $section='house'): string
{
    if (!preg_match('/^[a-f0-9]{32}$/D',$id) || !in_array($section,ProjectVault::SECTIONS,true)) return '/';
    return '/?projeto='.$id.'&area='.$section;
}
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (($_POST['mode'] ?? '')==='workspace') {
        require ROOT.'/app/workspace-api.php';
        exit;
    }
    if (!isset($_SESSION['auth'], $_SESSION['csrf']) || !is_string($_POST['csrf'] ?? null)
        || !hash_equals($_SESSION['csrf'], $_POST['csrf'])) {
        rejectForm('Sessão inválida. Volte ao site e entre novamente.');
    }
    if (!checkLogin(true, true)) redirect('/');
    $return = ($_POST['action'] ?? '') === 'note' && is_string($_POST['id'] ?? null) && is_string($_POST['section'] ?? null)
        ? projectPath($_POST['id'],$_POST['section']) : '/';
    try {
        flashToast('success', (new Projects($_SESSION['auth']))->change($_POST));
    } catch (InvalidArgumentException $error) {
        flashToast('warning', $error->getMessage());
    } catch (ProjectConflict) {
        flashToast('warning', 'Esse projeto mudou ou já foi excluído. Confira a lista atualizada.');
    } catch (Throwable $error) {
        error_log('CasaPlanejada projetos write '.get_class($error).' '.(int)$error->getCode());
        flashToast('error', 'Não foi possível salvar. Tente novamente.');
    }
    redirect($return);
}
$navigation = ($_SERVER['HTTP_SEC_FETCH_USER'] ?? '') === '?1'
    && in_array($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '', ['same-origin', 'none'], true);
$logged = checkLogin(false, $navigation);
$account = $_SESSION['auth'] ?? [];
$toasts = takeToasts();
$csrf = $_SESSION['csrf'] ?? '';
$current = null;
$section = $_GET['area'] ?? 'house';
if ($logged) {
    try {
        $service = new Projects($account);
        if (isset($_GET['projeto'])) {
            if (!is_string($_GET['projeto']) || !in_array($section,ProjectVault::SECTIONS,true)) throw new ProjectConflict();
            if ($section==='study') $section='land';
            $current = $service->view($_GET['projeto']);
        } else $projects = $service->list();
    } catch (ProjectConflict) {
        flashToast('warning','Projeto indisponível.');
        redirect('/');
    } catch (Throwable $error) {
        error_log('CasaPlanejada projetos read '.get_class($error).' '.(int)$error->getCode());
        http_response_code(503);
        $projects = null;
        $toasts[] = ['error', 'Não foi possível carregar seus projetos. Tente novamente.'];
    }
}

session_write_close();

function icon(string $id): void
{
    static $paths = [
        'cube' => 'M12 2 2 7v10l10 5 10-5V7ZM2 7l10 5 10-5M12 12v10',
        'panels' => 'M3 4h18v16H3zM12 4v16M3 13h9m3-3 2-2m-2 6 3-3',
        'layers' => 'm2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
        'plus' => 'M5 12h14M12 5v14',
        'close' => 'm6 6 12 12M18 6 6 18',
        'edit' => 'm16 4 4 4m-2-6 4 4L8 20l-6 2 2-6Z',
        'trash' => 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
        'arrow' => 'M4 12h16m-7-7 7 7-7 7',
        'user' => 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4.5 21a7.5 7 0 0 1 15 0',
        'exit' => 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
        'menu' => 'M3 6h18M3 12h18M3 18h18',
        'plan' => 'M3 3h18v18H3zM3 12h5m4 0h9M12 3v9m3 0v4m0 3v2M7 3v4H3',
        'land' => 'm2 9 10-5 10 5-10 5zM2 13l10 5 10-5M2 17l10 5 10-5',
        'power' => 'M13 2 4 14h7l-1 8 10-13h-8z',
        'water' => 'M12 2C10 6 5 10 5 15a7 7 0 1 0 14 0c0-5-5-9-7-13ZM8.5 15a3.5 3.5 0 0 0 3.5 3.5',
        'lock' => 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
        'down' => 'M12 3v18m-7-7 7 7 7-7',
    ];
    echo '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'.$paths[$id].'"/></svg>';
}
function brand(): void
{
    ?><a class="brand" href="#inicio" aria-label="CasaPlanejada, início"><img src="<?= asset('logo.svg') ?>" width="40" height="44" alt=""><span>Casa<b>Planejada</b></span></a><?php
}
$features = [
    ['land','Terreno','Marque os recuos junto às divisas. Mova e gire a casa, a garagem e a área de lazer para ver o que cabe.'],
    ['plan','Planta 2D','Ajuste as medidas dos cômodos e escolha entre 20 tipos de abertura, de uma passagem livre a um portão.'],
    ['panels','Acabamentos','Experimente uma meia parede na cozinha, uma porta de vidro de correr ou uma cobertura só com colunas.'],
    ['cube','Visita 3D','Gire a maquete, esconda a laje para ver os cômodos por cima e entre na casa para conferir os caminhos.'],
];
?>
<!doctype html>
<html lang="pt-BR" data-version="<?= VERSION ?>" data-login="<?= $logged ? substr(hash('sha256', $csrf), 0, 32) : '' ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CasaPlanejada | <?= $logged ? ($current ? 'Projeto' : 'Meus projetos') : 'Planta 2D e visita 3D' ?></title>
<meta name="theme-color" content="#fcfaf4">
<meta name="description" content="Planeje seu terreno, desenhe a planta em 2D e explore a casa em 3D. Teste portas, paredes de vidro e a circulação em primeira pessoa no PC.">
<?php if (!$logged): ?>
<link rel="canonical" href="https://casaplanejada.goootech.net/">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:url" content="https://casaplanejada.goootech.net/">
<meta property="og:title" content="CasaPlanejada | Planta 2D e visita 3D">
<meta property="og:description" content="Veja o que cabe no terreno e percorra os ambientes da sua planta em primeira pessoa no PC.">
<meta property="og:image" content="https://casaplanejada.goootech.net<?= asset('maquete-3d.webp') ?>">
<meta property="og:image:alt" content="Maquete de exemplo com a casa e três anexos vistos de cima.">
<?php endif ?>
<link rel="icon" href="/favicon.ico?v=<?= VERSION ?>" sizes="any">
<link rel="icon" type="image/svg+xml" href="<?= asset('favicon.svg') ?>">
<link rel="apple-touch-icon" href="<?= asset('icon-180.png') ?>">
<link rel="manifest" href="/manifest.php?v=<?= VERSION ?>">
<link rel="stylesheet" href="/fontes.php?v=<?= VERSION ?>">
<link rel="stylesheet" href="<?= asset('site.css') ?>">
<?php if (!$logged || $current): ?><script defer src="<?= asset('editor.js') ?>"></script><?php endif ?>
<script defer src="<?= asset('site.js') ?>"></script>
<?php if ($logged) { require ROOT.'/app/Menu.php'; MenuQuati::assets(); } ?>
</head>
<body id="inicio"<?php if ($logged): ?> class="workspace" data-remaining="<?= max(0, $account['idle'] - time()) ?>"<?php endif ?>>
<header><div class="wrap bar">
<?php brand() ?>
<?php if (!$logged): ?>
<nav id="nav" aria-label="Principal">
    <a href="#inicio" aria-current="location">Início</a>
    <a href="#planejamento">Como funciona</a>
    <a href="#visita-3d">Visita 3D</a>
    <a href="#duvidas">Dúvidas</a>
</nav>
<?php else: ?>
<?php MenuQuati::render(ROOT.'/var', $account, $csrf); ?>
<?php endif ?>
<?php if (!$logged): ?>
<a class="button small" href="/entrar.php"><?php icon('user') ?> Entrar</a>
<button id="menu" aria-controls="nav" aria-expanded="false" aria-label="Abrir menu"><?php icon('menu') ?></button>
<?php endif ?>
</div></header>
<main>
<?php if ($logged): ?>
<?php require ROOT.($current ? '/app/workspace-view.php' : '/app/projects-view.php') ?>
<?php else: ?>
<section class="wrap hero">
<div class="intro">
    <div class="kicker">Planejamento gratuito</div>
    <h1>Da planta 2D<br><em>à visita 3D.<svg aria-hidden="true" viewBox="0 0 380 18" preserveAspectRatio="none"><path d="M2 15Q148 -5 377 8Q378 9 374 10Q183 3 4 17Z"/></svg></em></h1>
    <p>Desenhe sua casa, encaixe a garagem no terreno e explore a maquete. No computador, caminhe pelos cômodos e abra as portas como se estivesse lá.</p>
    <div class="hint"><?php icon('lock') ?> Cada projeto tem sua própria chave de criptografia.</div>
</div>
<div class="showcase" data-example>
    <div class="illustration"><img src="<?= asset('casa.webp') ?>" width="1536" height="1024" alt="Aquarela de uma casa com telhado de barro, jardim e varanda."></div>
    <div class="sample" hidden>
        <div class="sample-head">
            <strong>Projeto de exemplo</strong>
            <div class="sample-controls">
                <div role="group" aria-label="Visualização do exemplo">
                    <button type="button" aria-pressed="true">Terreno</button>
                    <button type="button" aria-pressed="false">Planta 2D</button>
                </div>
                <button type="button" data-demo-tour aria-haspopup="dialog" aria-controls="tour" hidden><?php icon('cube') ?> Testar em 3D</button>
            </div>
        </div>
        <div class="drawing"></div>
        <p aria-live="polite"></p>
    </div>
</div>
</section>
<section id="planejamento" class="features"><div class="wrap">
<div class="heading"><h2>Como planejar sua casa</h2></div>
<div class="grid">
<?php foreach ($features as [$id,$title,$text]): ?>
<article><div class="symbol"><?php icon($id) ?></div><h3><?= $title ?></h3><p><?= $text ?></p></article>
<?php endforeach ?>
</div>
</div></section>
<section class="wrap tour-preview" id="visita-3d" aria-labelledby="tour-title-public">
<div class="kicker">Visita 3D</div>
<div class="demo-invite">
    <div><h2 id="tour-title-public">Como é ir da sala até a cozinha?</h2>
    <p>Experimente uma casa fictícia de 100 m², sem login. A visita recomeça do zero a cada abertura.</p></div>
    <button type="button" class="button" data-demo-tour aria-haspopup="dialog" aria-controls="tour" hidden><?php icon('cube') ?> Visitar casa em 3D</button>
</div>
<div class="tour-views">
    <figure>
        <img src="<?= asset('maquete-3d.webp') ?>" width="1280" height="1029" alt="Maquete sem laje com cômodos, portas e janelas à direita e três anexos à esquerda." loading="lazy">
        <figcaption><h3>Veja o conjunto</h3>
        <p>Arraste para girar a maquete. Use a roda do mouse ou a pinça no celular para aproximar. Escolha a casa, a academia, a garagem ou a área de lazer na lista.</p></figcaption>
    </figure>
    <figure>
        <img src="<?= asset('primeira-pessoa.webp') ?>" width="1050" height="720" alt="Vista em primeira pessoa com a porta de vidro de correr em destaque e a dica para abrir." loading="lazy">
        <figcaption><h3>Caminhe por dentro no PC</h3>
        <p>Clique em <strong>Entrar</strong> para começar na sala. Ande com as setas ou WASD. Chegue perto de uma porta, mire e clique ou pressione <strong>E</strong> para abrir e fechar.</p></figcaption>
    </figure>
</div>
</section>
<section id="duvidas" class="wrap faq">
<div><div class="kicker">Dúvidas frequentes</div><h2>Antes de começar</h2><img class="watercolor" src="<?= asset('casa.webp') ?>" width="1536" height="1024" alt="" loading="lazy"></div>
<div>
<details><summary>Como mudo as paredes e as portas?</summary><p>Na planta 2D, abra “Paredes e cobertura” para escolher o lado, ajustar a altura de uma meia parede com passagem ou usar vidro. Em “Aberturas”, escolha o tipo e a largura da porta. Salve a planta e volte ao terreno para conferir em 3D.</p></details>
<details><summary>O que posso testar durante a visita?</summary><p>No PC, caminhe entre os ambientes e teste portas, portões e janelas móveis. Pressione Esc para mostrar ou ocultar o muro, desligar a gravidade para voar ou voltar à maquete. Esses testes não alteram a planta salva. No celular, use os gestos de toque para explorar a maquete e as setas na tela para se deslocar por dentro.</p></details>
<details><summary>Posso comparar terrenos?</summary><p>Sim. Cadastre mais de um terreno no projeto e experimente posições diferentes para as mesmas construções. Ao editar a planta de uma construção, você atualiza todos os terrenos que usam essa planta.</p></details>
<details><summary>Como entro ou crio uma conta?</summary><p>Escolha “Entrar” e siga para o Quati. Lá, use sua conta ou siga as etapas para criar uma. Depois de entrar, você volta ao CasaPlanejada. Se a solicitação expirar durante o cadastro, basta entrar novamente.</p></details>
<details><summary>Preciso pagar ou ter uma empresa?</summary><p>Não. O CasaPlanejada é gratuito e foi pensado para quem quer planejar a própria casa.</p></details>
<details><summary>O desenho já serve para construir?</summary><p>Use a planta para testar ideias e conversar com um arquiteto ou engenheiro. As regras locais e o projeto de obra precisam de revisão profissional.</p></details>
<details><summary>Quais dados o CasaPlanejada recebe?</summary><p>O Quati confirma sua identidade e compartilha seu identificador, seu e-mail confirmado e, se cadastrados, seu nome e sua foto. Sua senha fica no Quati. Ao sair aqui, você encerra apenas a sessão do CasaPlanejada.</p></details>
</div></section>
<?php require ROOT.'/app/tour-view.php' ?>
<?php endif ?>
</main>
<?php renderToasts($toasts) ?>
<footer><div class="wrap"><?php brand() ?><span>Versão <?= VERSION ?></span></div></footer>
</body></html>
