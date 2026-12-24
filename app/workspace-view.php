<?php
declare(strict_types=1);
$areas = [
    'house'=>['Casa','plan','O que você quer na casa?','Ex. Três quartos, cozinha integrada à sala e uma varanda.'],
    'land'=>['Terreno','land','Como é o terreno?','Ex. Frente de 10 m, 20 m de profundidade e sol pela manhã.'],
    'study'=>['Encaixe','layers','O que você quer testar?','Ex. Comparar duas posições da casa e reservar espaço para o jardim.'],
];
[,,$prompt,$example] = $areas[$section];
?>
<section class="wrap projects notebook" aria-labelledby="name">
    <a class="back" href="/"><?php icon('arrow') ?> Meus projetos</a>
    <h1 id="name"><?= escape($current['name']) ?></h1>
    <?php if ($current['description'] !== ''): ?><p class="summary"><?= escape($current['description']) ?></p><?php endif ?>
    <div class="areas" role="navigation" aria-label="Áreas do projeto">
    <?php foreach ($areas as $key=>[$label,$symbol]): ?>
        <a href="<?= escape(projectPath($current['id'],$key)) ?>"<?= $section === $key ? ' aria-current="page"' : '' ?>><?php icon($symbol) ?><?= $label ?></a>
    <?php endforeach ?>
    </div>
    <form class="notes" method="post" action="<?= escape(projectPath($current['id'],$section)) ?>">
        <input type="hidden" name="csrf" value="<?= escape($csrf) ?>">
        <input type="hidden" name="action" value="note">
        <input type="hidden" name="id" value="<?= escape($current['id']) ?>">
        <input type="hidden" name="revision" value="<?= (int)$current['revision'] ?>">
        <input type="hidden" name="section" value="<?= $section ?>">
        <label for="note"><?= $prompt ?></label>
        <textarea id="note" name="note" maxlength="4000" rows="7" autocomplete="off" spellcheck="false" placeholder="<?= escape($example) ?>"><?= "\n".escape($current['notes'][$section]) ?></textarea>
        <div class="form-actions"><span role="status">Até 4.000 caracteres</span><button type="submit" class="button small">Salvar anotações</button></div>
    </form>
</section>
