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
    <div class="planner-top">
        <a class="back" href="/"><?php icon('arrow') ?> Meus projetos</a>
        <div class="save-line"><span id="save-status" role="status">Salvo</span><button id="history" type="button">Histórico</button></div>
    </div>
    <h1 id="name"><?= escape($current['name']) ?></h1>
    <?php if ($current['description'] !== ''): ?><p class="summary"><?= escape($current['description']) ?></p><?php endif ?>
    <div class="areas" role="navigation" aria-label="Áreas do projeto">
    <?php foreach ($areas as $key=>[$label,$symbol]): ?>
        <a href="<?= escape(projectPath($current['id'],$key)) ?>"<?= $section === $key ? ' aria-current="page"' : '' ?>><?php icon($symbol) ?><?= $label ?></a>
    <?php endforeach ?>
    </div>
    <section id="planner" aria-label="Planejamento" data-model="<?= escape(json_encode(Planning::client($current,$section), JSON_THROW_ON_ERROR)) ?>">
        <noscript>Ative o JavaScript para cadastrar casas, cômodos e terrenos.</noscript>
    </section>
    <p class="plan-error" role="alert" id="plan-error" hidden></p>
    <form class="notes" method="post" action="<?= escape(projectPath($current['id'],$section)) ?>">
        <input type="hidden" name="csrf" value="<?= escape($csrf) ?>">
        <input type="hidden" name="action" value="note">
        <input type="hidden" name="id" value="<?= escape($current['id']) ?>">
        <input type="hidden" name="revision" value="<?= (int)$current['revision'] ?>">
        <input type="hidden" name="section" value="<?= $section ?>">
        <label for="note"><?= $prompt ?></label>
        <textarea id="note" name="note" maxlength="4000" rows="4" autocomplete="off" spellcheck="false" placeholder="<?= escape($example) ?>"><?= "\n".escape($current['notes'][$section]) ?></textarea>
        <div class="form-actions"><span role="status">Até 4.000 caracteres</span><button type="submit" class="button small">Salvar anotações</button></div>
    </form>
</section>

<dialog id="plan-dialog" aria-labelledby="plan-title">
    <form id="plan-form" autocomplete="off">
        <div class="project-bar">
            <h2 id="plan-title"></h2>
            <button type="button" aria-label="Fechar" data-dismiss><?php icon('close') ?></button>
        </div>
        <fieldset id="item-fields">
            <div id="room-options" class="input-grid">
                <label>Tipo de cômodo<select name="type">
                    <?php foreach (Planning::TYPES as $type): ?><option><?= escape($type) ?></option><?php endforeach ?>
                </select></label>
                <label id="quantity-label">Quantidade<input type="number" name="quantity" value="1" min="1" max="20" required></label>
            </div>
            <label>Nome<input name="label" maxlength="80" required></label>
            <div class="dimension-heading"><h3>Medidas</h3><small id="measure-help"></small></div>
            <fieldset class="measure-choice" aria-label="Como informar as medidas" aria-describedby="basis-hint">
                <label><input type="radio" name="basis" value="sides" checked><span>Pelos lados</span></label>
                <label><input type="radio" name="basis" value="area"><span>Só pela área</span></label>
            </fieldset>
            <p id="basis-hint" class="quiet"></p>
            <p id="basis-change" class="change-info" hidden></p>
            <?php foreach (['width'=>'Largura','depth'=>'Profundidade','area'=>'Área'] as $key=>$title):
                $unit=$key==='area' ? 'm²' : 'm'; ?>
                <?php if ($key==='area'): ?>
                    <label id="extra-area" hidden><input type="checkbox" id="limit-area">Também limitar a área</label>
                <?php endif ?>
                <fieldset class="dimension" data-key="<?= $key ?>">
                    <legend><?= $title ?> (<?= $unit ?>)</legend>
                    <select aria-label="Modo de <?= $title ?>" name="<?= $key ?>Mode">
                        <option value="fixed">Fixa</option>
                        <option value="range">Faixa</option>
                    </select>
                    <div class="values">
                    <?php foreach (['Min'=>'Mínima','Max'=>'Máxima',''=>'Valor'] as $suffix=>$label): ?>
                        <label><span><?= $suffix==='' ? 'Escolhida' : $label ?></span><input name="<?= $key.$suffix ?>" inputmode="decimal" maxlength="14" placeholder="—" aria-label="<?= $title ?> · <?= $label ?>"></label>
                    <?php endforeach ?>
                    </div>
                </fieldset>
            <?php endforeach ?>
            <p class="measure-info" id="measure-info" aria-live="polite" hidden></p>
            <fieldset id="setbacks">
                <legend>Recuos (m)</legend>
                <div class="input-grid">
                <?php foreach (['front'=>'Frente','back'=>'Fundos','left'=>'Esquerda','right'=>'Direita'] as $key=>$title): ?>
                    <label><?= $title ?><input inputmode="decimal" maxlength="10" name="<?= $key ?>" placeholder="A definir"></label>
                <?php endforeach ?>
                </div>
            </fieldset>
        </fieldset>
        <p id="confirm-text"></p>
        <label id="revision-label">Revisão anterior<select name="previous"></select></label>
        <p class="plan-error" role="alert" id="dialog-error" hidden></p>
        <div class="form-actions">
            <button type="button" data-dismiss data-close>Cancelar</button>
            <button type="submit" class="button small">Salvar</button>
        </div>
    </form>
</dialog>
