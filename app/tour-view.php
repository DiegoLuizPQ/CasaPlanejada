<dialog id="tour" aria-labelledby="tour-title" data-module="<?= escape(asset('visita.js')) ?>">
    <div class="tour-head">
        <button id="tour-close" type="button" aria-label="Fechar visita e voltar ao terreno">← Voltar</button>
        <strong id="tour-title">Visita 3D</strong>
        <span id="tour-status" role="status"></span>
    </div>
    <div id="tour-tools">
        <select id="tour-place" aria-label="Terreno ou construção"></select>
        <select id="tour-room" aria-label="Ir para o ambiente" hidden></select>
        <button type="button" id="tour-roof" aria-pressed="false">Ver laje</button>
        <button type="button" id="tour-mode">Entrar</button>
    </div>
    <div id="tour-view"></div>
    <div id="tour-game" hidden>
        <div class="fps-hud">
            <span id="tour-state"></span>
            <span id="tour-input"></span>
            <button type="button" id="tour-pause">Esc · Opções</button>
            <div id="tour-aim" aria-hidden="true"></div>
            <div id="tour-target" role="status"></div>
            <div id="tour-controls"></div>
        </div>
        <div id="tour-shade" hidden>
            <section role="group" aria-labelledby="tour-paused">
                <small>Visita 3D</small>
                <h2 id="tour-paused">Visita pausada</h2>
                <label>Construção<select id="tour-home"></select></label>
                <label>Ir para um ambiente<select id="tour-stop"></select></label>
                <label class="fps-check"><input type="checkbox" id="tour-gravity" checked> Gravidade</label>
                <p id="tour-explain"></p>
                <label class="fps-check"><input type="checkbox" id="tour-slab" checked> Mostrar laje</label>
                <label class="fps-check"><input type="checkbox" id="tour-fence" checked> Muro do terreno</label>
                <button id="tour-resume" type="button">Continuar</button>
                <button id="tour-exit" type="button">Sair da primeira pessoa</button>
            </section>
        </div>
    </div>
    <div id="tour-bottom">
        <p id="tour-hint"></p>
        <div id="tour-zoom">
            <button type="button" id="tour-less" aria-label="Afastar">−</button>
            <button type="button" id="tour-more" aria-label="Aproximar">+</button>
        </div>
        <div id="tour-walk" hidden>
            <button type="button" data-step="a" aria-label="Andar à esquerda">←</button>
            <button type="button" data-step="w" aria-label="Avançar">↑</button>
            <button type="button" data-step="s" aria-label="Recuar">↓</button>
            <button type="button" data-step="d" aria-label="Andar à direita">→</button>
        </div>
        <button type="button" id="tour-fit">Ajustar</button>
    </div>
</dialog>
