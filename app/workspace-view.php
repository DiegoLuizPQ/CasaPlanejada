<?php
declare(strict_types=1);
$areas = [
    'house'=>['Construções','plan'],
    'land'=>['Terreno','land'],
];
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
        <noscript>Ative o JavaScript para cadastrar construções, cômodos e terrenos.</noscript>
    </section>
    <p class="plan-error" role="alert" id="plan-error" hidden></p>
    <details id="note-panel">
        <summary>Anotações <span id="note-context"></span></summary>
        <form class="notes" method="post" action="<?= escape(projectPath($current['id'],$section)) ?>">
            <input type="hidden" name="csrf" value="<?= escape($csrf) ?>">
            <input type="hidden" name="action" value="note">
            <input type="hidden" name="id" value="<?= escape($current['id']) ?>">
            <input type="hidden" name="revision" value="<?= (int)$current['revision'] ?>">
            <input type="hidden" name="section" value="<?= $section ?>">
            <select id="note-scope" name="scope" aria-label="Anotações de" hidden></select>
            <textarea aria-label="Anotações" id="note" name="note" maxlength="4000" rows="4" autocomplete="off" spellcheck="false"><?= "\n".escape($current['notes'][$section]) ?></textarea>
            <div class="form-actions"><span role="status">Até 4.000 caracteres</span><button type="submit" class="button small">Salvar anotações</button></div>
        </form>
    </details>
</section>

<dialog id="plan-dialog" aria-labelledby="plan-title">
    <form id="plan-form" autocomplete="off">
        <div class="project-bar">
            <h2 id="plan-title"></h2>
            <button type="button" aria-label="Fechar" data-dismiss><?php icon('close') ?></button>
        </div>
        <fieldset id="item-fields">
            <label id="building-options">Tipo de construção
                <input name="buildingType" list="building-types" maxlength="48" placeholder="Escolha ou digite">
                <datalist id="building-types">
                    <?php foreach (['Casa','Garagem','Depósito','Galpão','Edícula','Oficina','Loja','Escritório','Área de lazer','Anexo','Prédio comercial'] as $type): ?>
                        <option value="<?= escape($type) ?>"></option>
                    <?php endforeach ?>
                </datalist>
            </label>
            <div id="room-options" class="input-grid">
                <label>Tipo de cômodo<select name="type">
                    <?php foreach (Planning::TYPES as $type): ?><option><?= escape($type) ?></option><?php endforeach ?>
                </select></label>
                <label id="quantity-label">Quantidade<input type="number" name="quantity" value="1" min="1" max="20" required></label>
            </div>
            <label>Nome<input name="label" maxlength="80" required></label>
            <div id="room-offer" hidden>
                <div id="offer-map"></div>
                <div><strong id="offer-title"></strong><small id="offer-place"></small></div>
                <button id="accept-offer" type="button" class="expand">Usar</button>
                <label class="option-line" id="offer-check"><input type="checkbox" id="auto-place">Posicionar</label>
            </div>
            <div id="live-capacity" aria-live="polite" hidden></div>
            <div class="dimension-heading"><h3>Medidas</h3></div>
            <fieldset class="measure-choice" aria-label="Como informar as medidas">
                <label><input type="radio" name="basis" value="sides" checked><span>Pelos lados</span></label>
                <label><input type="radio" name="basis" value="area"><span>Só pela área</span></label>
            </fieldset>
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
            <fieldset id="suite-bath" hidden>
                <label class="option-line"><input type="checkbox" id="with-bath">Banheiro da suíte</label>
                <fieldset id="bath-fields">
                    <div class="input-grid">
                        <label>Largura (m)<input name="bathW" inputmode="decimal" maxlength="9"></label>
                        <label>Profundidade (m)<input name="bathH" inputmode="decimal" maxlength="9"></label>
                    </div>
                    <label>Posição na suíte
                        <select name="bathCorner">
                            <option value="tr">Superior direito</option>
                            <option value="tl">Superior esquerdo</option>
                            <option value="br">Inferior direito</option>
                            <option value="bl">Inferior esquerdo</option>
                            <option value="custom">Personalizada</option>
                        </select>
                    </label>
                    <div id="bath-position" class="input-grid">
                        <label>X (m)<input name="bathX" inputmode="decimal" maxlength="9"></label>
                        <label>Y (m)<input name="bathY" inputmode="decimal" maxlength="9"></label>
                    </div>
                    <div class="plan-row bath-total"><output id="bath-area"></output>
                        <button id="bath-default" type="button" class="expand">Sugerir</button>
                    </div>
                </fieldset>
            </fieldset>
            <details id="setbacks">
                <summary>Recuos (m)</summary>
                <div class="input-grid">
                <?php foreach (['front'=>'Frente','back'=>'Fundos','left'=>'Esquerda','right'=>'Direita'] as $key=>$title): ?>
                    <label><?= $title ?><input inputmode="decimal" maxlength="10" name="<?= $key ?>" placeholder="A definir"></label>
                <?php endforeach ?>
                </div>
            </details>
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

<dialog id="drawing-dialog" aria-labelledby="drawing-title">
    <div class="plan-row">
        <h2 id="drawing-title"></h2>
        <button type="button" aria-label="Fechar desenho" data-close-drawing><?php icon('close') ?></button>
    </div>
    <div id="drawing-content"></div>
</dialog>

<?php if ($section === 'land'): ?>
<?php require ROOT.'/app/tour-view.php' ?>
<?php endif ?>

<dialog id="lot-editor" aria-labelledby="lot-title">
    <header>
        <button id="lot-close" aria-label="Fechar">×</button>
        <strong id="lot-title"></strong>
        <button id="lot-undo" aria-label="Desfazer">↶</button>
        <button id="lot-redo" aria-label="Refazer">↷</button>
        <button id="lot-save" class="button small">Salvar</button>
    </header>
    <div class="lot-bar">
        <button id="lot-add" class="lot-accent" aria-haspopup="dialog">+ Inserir construção</button>
        <button id="lot-mode" aria-pressed="false">Contorno</button>
        <button id="lot-options" aria-expanded="false" aria-controls="lot-panel">Opções</button>
    </div>
    <dialog id="lot-picker" aria-labelledby="lot-question">
        <div class="lot-picker-head">
            <button type="button" id="lot-back" aria-label="Voltar" hidden>←</button>
            <strong id="lot-question">Inserir no terreno</strong>
            <button type="button" id="lot-dismiss" aria-label="Fechar seleção">×</button>
        </div>
        <div id="lot-choices"></div>
        <form id="lot-distances" autocomplete="off" hidden>
            <svg id="lot-sample" role="img" aria-label="Prévia do terreno"></svg>
            <strong id="lot-prompt"></strong>
            <div id="lot-quick">
                <button type="button" id="lot-none"></button>
                <button type="button" id="lot-specify">Informar distâncias</button>
            </div>
            <div id="lot-custom" hidden>
                <div id="lot-sides"></div>
                <output id="lot-warning" role="alert" hidden></output>
                <button type="submit" class="lot-accent">Inserir no terreno</button>
            </div>
        </form>
    </dialog>
    <div class="lot-stage">
        <svg id="lot-surface" tabindex="0" role="group" aria-label="Terreno em escala"></svg>
        <div class="lot-zoom">
            <button id="lot-out" aria-label="Diminuir zoom">−</button>
            <button id="lot-fit">Ajustar</button>
            <button id="lot-in" aria-label="Aumentar zoom">+</button>
        </div>
        <output id="lot-alert" role="status" hidden></output>
        <button id="lot-finish" class="button small" hidden>Fechar contorno</button>
    </div>
    <aside id="lot-panel">
        <div class="lot-row"><strong id="lot-heading"></strong><output id="lot-area"></output></div>
        <button id="lot-reset" hidden>Descartar medidas pendentes</button>
        <div id="lot-points" hidden>
            <select id="lot-vertex" aria-label="Vértice e divisa"></select>
            <form id="lot-coordinates">
                <div class="lot-fields">
                    <label>X (m)<input id="lot-vx" inputmode="decimal" required></label>
                    <label>Y (m)<input id="lot-vy" inputmode="decimal" required></label>
                </div>
                <label id="lot-edge">Recuo da divisa (m)<input id="lot-gap" inputmode="decimal" placeholder="A definir"></label>
                <div class="lot-row">
                    <button id="lot-all" type="button">Usar em todas</button>
                    <button id="lot-point" class="lot-accent">Aplicar</button>
                </div>
            </form>
            <div class="lot-row">
                <button id="lot-split">+ Vértice</button>
                <button id="lot-drop">Remover</button>
            </div>
            <button id="lot-zero">Zerar recuos pendentes</button>
            <details id="lot-shapes">
                <summary>Formatos</summary>
                <button id="lot-draw">Desenhar por pontos</button>
                <button id="lot-rect">Retângulo original</button>
                <button id="lot-l">Em L</button>
                <button id="lot-trap">Trapézio</button>
            </details>
        </div>
        <div id="lot-build" hidden>
            <output id="lot-measures"></output>
            <form id="lot-position">
                <div class="lot-fields">
                    <label>X (m)<input id="lot-x" inputmode="decimal" required></label>
                    <label>Y (m)<input id="lot-y" inputmode="decimal" required></label>
                </div>
                <div class="lot-fields">
                    <label>Giro (°)<input id="lot-angle" inputmode="numeric" required></label>
                    <button id="lot-rotate" type="button">+ 90°</button>
                </div>
                <div class="lot-row">
                    <button type="button" id="lot-remove">Retirar</button>
                    <button class="lot-accent">Aplicar</button>
                </div>
            </form>
            <button id="lot-suggest">Sugerir encaixe</button>
            <div id="lot-alternatives"></div>
            <button id="lot-review">Rever construção</button>
        </div>
        <div id="lot-list"></div>
        <label>Grade<select id="lot-step">
            <option value="1">Livre · 1 mm</option><option value="10">1 cm</option>
            <option value="100" selected>10 cm</option><option value="500">50 cm</option><option value="1000">1 m</option>
        </select></label>
    </aside>
</dialog>

<dialog id="floor-editor" aria-labelledby="ed-name">
    <div class="ed-top">
        <strong id="ed-name"></strong>
        <output id="ed-status"></output>
        <button type="button" id="ed-adjust" aria-label="Ajustar posições agora" title="Ajustar posições agora" hidden>
            Ajustar · <span></span>
        </button>
        <button id="ed-undo" aria-label="Desfazer" title="Desfazer">↶</button>
        <button id="ed-redo" aria-label="Refazer" title="Refazer">↷</button>
        <button id="ed-done" class="ed-primary">Concluir</button>
    </div>
    <div id="ed-tools" class="ed-tools">
        <button id="ed-grid" aria-pressed="true" aria-label="Grade" title="Grade"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/></svg><span>Grade</span></button>
        <select id="ed-step" aria-label="Passo da grade">
            <option value="10">1 cm</option><option value="50">5 cm</option>
            <option value="100" selected>10 cm</option><option value="250">25 cm</option>
            <option value="500">50 cm</option><option value="1000">1 m</option>
        </select>
        <button id="ed-snap" aria-pressed="true">Encaixe</button>
        <button id="ed-pan" aria-pressed="false" aria-label="Mover vista" title="Mover vista"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4"/></svg><span>Mover vista</span></button>
        <button id="ed-dims" aria-pressed="true">Cotas</button>
        <button id="ed-frame"></button>
    </div>
    <div class="ed-view">
        <div id="ed-surface" role="group" aria-label="Planta em metros" tabindex="0"></div>
        <button type="button" id="ed-options" aria-expanded="true" aria-controls="ed-tools ed-panel" hidden>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h5m4 0h7M4 17h10m4 0h2"/><circle cx="11" cy="7" r="2"/><circle cx="16" cy="17" r="2"/></svg>
            <span>Opções</span>
        </button>
        <div class="ed-zoom">
            <button id="ed-out" aria-label="Diminuir zoom">−</button>
            <button id="ed-fit" title="Ajustar à tela" aria-label="Ajustar à tela"></button>
            <button id="ed-in" aria-label="Aumentar zoom">+</button>
        </div>
        <div id="ed-msg" role="alert" hidden></div>
        <div id="ed-fail" role="alert" hidden>
            <span></span><button id="ed-retry">Tentar de novo</button><button id="ed-discard">Descartar alterações pendentes</button>
        </div>
    </div>
    <div id="ed-panel" class="ed-panel">
        <div class="ed-row">
            <select id="ed-rooms" aria-label="Cômodo"></select>
            <button id="ed-add" class="ed-primary">+ Cômodo</button>
        </div>
        <div id="ed-selection">
            <div class="ed-row"><strong id="ed-measures"></strong><button id="ed-edit">Cadastro</button></div>
            <div id="ed-actions">
                <form id="ed-coords">
                    <label>X (m)<input id="ed-x" inputmode="decimal" required maxlength="9"></label>
                    <label>Y (m)<input id="ed-y" inputmode="decimal" required maxlength="9"></label>
                    <button id="ed-apply" class="ed-primary">Aplicar</button>
                </form>
                <div class="ed-row">
                    <button id="ed-rotate">Girar 90°</button>
                    <button id="ed-remove">Retirar</button>
                </div>
            </div>
        </div>
        <button id="ed-openings" type="button">Aberturas</button>
        <button id="ed-items" type="button">Itens fixos</button>
        <button id="ed-finish" type="button">Paredes e cobertura</button>
        <form id="ed-walls">
            <label>Parede (cm)<input id="ed-gap" inputmode="decimal" required maxlength="5"></label>
            <button>Organizar</button>
        </form>
    </div>
</dialog>
<dialog id="items-dialog" aria-labelledby="fx-title">
    <div class="fx-head">
        <h2 id="fx-title">Itens fixos</h2>
        <button type="button" id="fx-cancel">Cancelar</button>
        <button type="button" id="fx-save">Aplicar</button>
    </div>
    <div class="fx-body">
        <div class="fx-plan">
            <label>Ambiente<select id="fx-room"></select></label>
            <svg id="fx-plot" role="img" aria-label="Planta do cômodo. Selecione uma peça e arraste ou edite suas medidas."></svg>
            <p id="fx-help"></p>
        </div>
        <div class="fx-tools">
            <label>Catálogo<select id="fx-model"></select></label>
            <button id="fx-add" type="button">+ Adicionar à planta</button>
            <p id="fx-message" role="status"></p>
            <button type="button" id="fx-adapt" hidden></button>
            <div id="fx-options" hidden>
                <label>Na planta<select id="fx-list"></select></label>
                <label id="fx-box" hidden>Modelo do box
                    <select id="fx-shell"></select>
                    <small>Trocar o modelo mantém posição, medidas e giro.</small>
                </label>
                <div class="fx-row">
                    <button type="button" id="fx-turn">Girar 90°</button>
                    <button type="button" id="fx-remove">Remover</button>
                </div>
                <div class="fx-row">
                    <label>Largura (cm)<input inputmode="decimal" id="fx-w" maxlength="7"></label>
                    <label>Profund. (cm)<input inputmode="decimal" id="fx-d" maxlength="7"></label>
                    <label>Da esquerda (cm)<input inputmode="decimal" id="fx-x" maxlength="8"></label>
                    <label>De cima (cm)<input inputmode="decimal" id="fx-y" maxlength="8"></label>
                </div>
                <label id="fx-entry" hidden>Entrada do box
                    <select id="fx-door">
                        <option value="slide">Porta de vidro de correr</option>
                        <option value="free">Passagem livre</option>
                    </select>
                </label>
                <label id="fx-alt"><span id="fx-level"></span><input inputmode="decimal" id="fx-z" maxlength="6"></label>
                <p id="fx-note"></p>
            </div>
        </div>
    </div>
</dialog>
<dialog id="finish-dialog" aria-labelledby="finish-title">
    <form id="finish-form" autocomplete="off">
        <h2 id="finish-title">Paredes e cobertura</h2>
        <label>Construção inteira<select id="finish-canopy">
            <option value="closed">Com paredes</option>
            <option value="open">Aberta · só colunas e teto</option>
        </select></label>
        <p id="finish-note" hidden>Os cômodos e as aberturas ficam guardados. Para voltar a usá-los, escolha “Com paredes”. O muro do terreno é independente.</p>
        <section id="finish-wall">
            <label>Onde aplicar<select id="finish-room"></select></label>
            <div class="finish-row">
                <label>Lado na planta<select id="finish-side">
                    <option value="n">Superior</option><option value="e">Direita</option>
                    <option value="s">Inferior</option><option value="w">Esquerda</option>
                </select></label>
                <label>Tipo de parede<select id="finish-kind">
                    <option value="normal">Padrão</option><option value="half">Meia parede</option>
                    <option value="glass">Vidro</option>
                </select></label>
            </div>
            <p id="finish-hint"></p>
            <section id="finish-half" hidden>
                <label>Altura da meia parede (m)<input id="finish-height" inputmode="decimal" maxlength="6"></label>
                <label class="finish-check"><input id="finish-counter" type="checkbox"> Balcão de pedra preta</label>
                <label id="finish-stone" hidden>Profundidade do tampo (cm)
                    <input id="finish-depth" inputmode="decimal" maxlength="5">
                    <small>A altura inclui o tampo. Ele fica centralizado na parede e termina onde começa a passagem.</small>
                </label>
                <label class="finish-check"><input id="finish-gap" type="checkbox"> Passagem livre</label>
                <div class="finish-row" id="finish-fields">
                    <label>Início (m)<input id="finish-offset" inputmode="decimal" maxlength="9"></label>
                    <label>Largura (m)<input id="finish-width" inputmode="decimal" maxlength="9"></label>
                </div>
                <button type="button" id="finish-widen">Alargar passagem em 10 cm</button>
            </section>
        </section>
        <p id="finish-error" role="alert" hidden></p>
        <div class="form-actions"><button id="finish-cancel" type="button">Cancelar</button>
            <button type="submit" class="button small">Aplicar</button></div>
    </form>
</dialog>
<dialog id="openings-dialog" aria-labelledby="openings-title">
    <form id="openings-form" autocomplete="off">
        <div class="plan-row">
            <h2 id="openings-title">Aberturas <span id="opening-count"></span></h2>
            <button type="button" id="opening-options" aria-expanded="false" aria-controls="opening-list opening-fields opening-delete" hidden>Opções</button>
            <button type="button" id="opening-close" aria-label="Fechar aberturas">×</button>
        </div>
        <select id="opening-add" aria-label="Adicionar abertura"></select>
        <canvas id="opening-map" width="840" height="420" aria-label="Selecionar e mover aberturas"></canvas>
        <div id="opening-list" role="group" aria-label="Aberturas existentes"></div>
        <fieldset class="input-grid" id="opening-fields" hidden disabled>
            <label>Tipo<select id="opening-kind"></select></label>
            <label>Parede<select id="opening-side"><option value="n">Superior</option><option value="e">Direita</option><option value="s">Inferior</option><option value="w">Esquerda</option></select></label>
            <label>Início (m)<input id="opening-offset" required maxlength="9" inputmode="decimal"></label>
            <label>Largura (m)<input id="opening-width" required maxlength="9" inputmode="decimal"></label>
        </fieldset>
        <p id="opening-error" role="alert" hidden></p>
        <div class="form-actions">
            <button type="button" id="opening-delete">Excluir</button>
            <button type="button" id="opening-cancel">Cancelar</button>
            <button type="submit" id="opening-apply" class="button small">Salvar</button>
        </div>
    </form>
</dialog>

<dialog id="standard-dialog" aria-labelledby="standard-title">
    <div class="plan-row">
        <h2 id="standard-title">Planta padrão</h2>
        <button type="button" aria-label="Fechar modelo" id="standard-close"><?php icon('close') ?></button>
    </div>
    <div id="standard-preview"></div>
    <p class="plan-error" role="alert" id="standard-error" hidden></p>
    <div class="form-actions">
        <button type="button" id="standard-cancel">Cancelar</button>
        <button type="button" id="standard-use" class="button small">Usar planta</button>
    </div>
</dialog>
