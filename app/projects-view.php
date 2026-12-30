<?php declare(strict_types=1); ?>
<section class="wrap projects" aria-labelledby="projects-title">
    <div class="project-bar">
        <h1 id="projects-title">Meus <em>projetos</em></h1>
        <?php if ($projects !== null): ?>
        <button type="button" class="button small" data-action="create"><?php icon('plus') ?> Novo projeto</button>
        <?php endif ?>
    </div>
    <?php if ($projects === null): ?>
        <a class="button small" href="/">Tentar carregar os projetos novamente</a>
    <?php elseif (!$projects): ?>
        <div class="empty">
            <div class="illustration"><img src="<?= asset('casa.webp') ?>" width="1536" height="1024" alt=""></div>
            <h2>Nenhum projeto ainda</h2>
            <p>Escolha “Novo projeto” para começar. Desenhe a planta e coloque a construção no terreno para visitá-la em 3D.</p>
        </div>
    <?php else: ?>
        <ul class="project-list">
        <?php foreach ($projects as $project):
            $date = (new DateTimeImmutable('@'.$project['updated_at']))->setTimezone(new DateTimeZone('America/Recife'));
        ?>
            <li data-id="<?= escape($project['id']) ?>" data-revision="<?= (int)$project['revision'] ?>">
                <span class="symbol"><?php icon('plan') ?></span>
                <div class="project-info">
                    <h2><a href="<?= escape(projectPath($project['id'])) ?>"><?= escape($project['name']) ?></a></h2>
                    <?php if ($project['description'] !== ''): ?><p><?= escape($project['description']) ?></p><?php endif ?>
                </div>
                <time datetime="<?= $date->format('c') ?>">Atualizado em <?= $date->format('d/m/Y') ?></time>
                <details class="project-menu">
                    <summary aria-label="Ações de <?= escape($project['name']) ?>"><span aria-hidden="true">•••</span></summary>
                    <div>
                        <a href="<?= escape(projectPath($project['id'])) ?>"><?php icon('arrow') ?> Abrir</a>
                        <button type="button" data-action="edit"><?php icon('edit') ?> Editar</button>
                        <button type="button" data-action="delete"><?php icon('trash') ?> Excluir</button>
                    </div>
                </details>
            </li>
        <?php endforeach ?>
        </ul>
    <?php endif ?>
    <noscript>Ative o JavaScript para gerenciar projetos.</noscript>
</section>
<dialog id="project-dialog" aria-labelledby="form-title">
    <form method="post" action="/">
        <input type="hidden" name="csrf" value="<?= escape($csrf) ?>">
        <input type="hidden" name="action">
        <input type="hidden" name="id">
        <input type="hidden" name="revision">
        <div class="project-bar">
            <h2 id="form-title">Novo projeto</h2>
            <button type="button" data-close aria-label="Fechar"><?php icon('close') ?></button>
        </div>
        <fieldset>
            <label>Nome do projeto<input name="name" required maxlength="100" pattern=".*\S.*" placeholder="Ex. Casa de campo"></label>
            <label>Descrição <span>(opcional)</span><textarea name="description" rows="4" maxlength="500"></textarea></label>
        </fieldset>
        <p id="delete-question" hidden>Excluir <strong></strong>? Essa ação é permanente.</p>
        <div class="form-actions">
            <button type="button" data-close>Cancelar</button>
            <button type="submit" class="button small">Criar projeto</button>
        </div>
    </form>
</dialog>
