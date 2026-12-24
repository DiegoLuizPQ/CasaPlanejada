const page = document.documentElement;
const menu = document.querySelector('#menu');
const nav = document.querySelector('nav');
function setMenu(open) {
    if (!menu || !nav) return;
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
}
if (menu && nav) {
    menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
    document.addEventListener('click', event => {
        if (!menu.contains(event.target)) setMenu(false);
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && nav.classList.contains('open')) {
            setMenu(false);
            menu.focus();
        }
    });
    function activeLink() {
        const sections = Array.from(nav.querySelectorAll('a'));
        const current = sections.filter(a => document.querySelector(a.hash).getBoundingClientRect().top <= innerHeight * 0.45).pop();
        for (const link of sections) {
            if (link === (current || sections[0])) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        }
    }
    window.addEventListener('scroll', activeLink, {passive:true});
    activeLink();
}

let pending = false;
let deadline;
let lastSignal = 0;
function schedule(seconds) {
    clearTimeout(deadline);
    if (!page.dataset.login) return;
    deadline = setTimeout(() => verify(), Math.max(1,seconds)*1000);
}
async function verify(activity = false) {
    if (pending || document.hidden) return;
    pending = true;
    try {
        const options = {cache:'no-store', signal:AbortSignal.timeout(30000)};
        if (activity) {
            options.method = 'POST';
            options.body = new URLSearchParams({csrf:document.querySelector('[name="csrf"]').value});
        }
        const response = await fetch('/estado.php', options);
        if (response.status === 403) return lockView();
        if (!response.ok) return;
        const state = await response.json();
        if (state.login !== page.dataset.login) return lockView();
        if (state.version !== page.dataset.version) return location.reload();
        if (state.remaining) schedule(state.remaining);
        if (activity) lastSignal = Date.now();
    } catch {
        // Não reenviar automaticamente uma atividade.
    } finally {
        pending = false;
    }
}
if (page.dataset.login) {
    schedule(Number(document.body.dataset.remaining));
    const signal = event => {
        if (event.isTrusted && !document.hidden && Date.now() - lastSignal >= 31000) verify(true);
    };
    for (const type of ['pointerdown','keydown','wheel','touchstart','input']) {
        document.addEventListener(type,signal,{passive:true});
    }
}
if (page.hasAttribute('data-login')) {
    window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
    document.addEventListener('visibilitychange', () => verify());
    window.addEventListener('online', () => verify());
    setInterval(() => verify(), 60000);
}

// Goootech · Menu de Conta v1. O <details> funciona também sem JavaScript.
const accountMenu = document.querySelector('[data-account-menu]');
if (accountMenu) {
  const trigger = accountMenu.querySelector('summary');
  const sync = () => trigger.setAttribute('aria-expanded', String(accountMenu.open));
  const close = (restoreFocus = false) => {
    accountMenu.open = false;
    sync();
    if (restoreFocus) trigger.focus();
  };
  sync();
  accountMenu.addEventListener('toggle', () => {
    sync();
    if (accountMenu.open) setMenu(false);
  });
  document.addEventListener('pointerdown', event => {
    if (accountMenu.open && !accountMenu.contains(event.target)) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && accountMenu.open) {
      event.preventDefault();
      close(true);
    }
  });
  document.addEventListener('focusin', event => {
    if (accountMenu.open && !accountMenu.contains(event.target)) close();
  });
}

function lockView() {
    if (notes) notes.elements.namedItem('note').value = notes.elements.namedItem('note').defaultValue;
    document.body.replaceChildren();
    location.replace('/');
}
const notes = document.querySelector('form.notes');
if (notes) {
    const field = notes.elements.namedItem('note');
    const unsaved = event => {
        if (field.value === field.defaultValue) return;
        event.preventDefault();
        event.returnValue = true;
    };
    field.addEventListener('input', () => {
        notes.querySelector('[role=status]').textContent = field.value === field.defaultValue
            ? 'Até 4.000 caracteres' : 'Alterações não salvas';
    });
    window.addEventListener('beforeunload',unsaved);
    notes.addEventListener('submit', () => window.removeEventListener('beforeunload',unsaved));
}

const dialog = document.querySelector('#project-dialog');
if (dialog) {
    const form = dialog.querySelector('form');
    const fields = form.querySelector('fieldset');
    const question = form.querySelector('#delete-question');
    const submit = form.querySelector('[type="submit"]');
    const closeMenus = target => {
        for (const menu of document.querySelectorAll('.project-menu[open]')) {
            if (!menu.contains(target)) menu.open = false;
        }
    };
    document.addEventListener('pointerdown', e => closeMenus(e.target));
    document.addEventListener('focusin', e => closeMenus(e.target));
    document.addEventListener('keydown', e => {
        const open = document.querySelector('.project-menu[open]');
        if (e.key === 'Escape' && open) {
            open.open = false;
            open.querySelector('summary').focus();
        }
    });
    for (const menu of document.querySelectorAll('.project-menu')) {
        menu.addEventListener('toggle', () => {
            if (!menu.open) return;
            closeMenus(menu);
            menu.classList.toggle('above', innerHeight-menu.getBoundingClientRect().bottom < 166);
        });
    }
    for (const button of document.querySelectorAll('[data-action]')) {
        button.addEventListener('click', () => {
            const action = button.dataset.action;
            const row = button.closest('li');
            const removing = action === 'delete';
            const name = row?.querySelector('h2').textContent ?? '';
            if (row) row.querySelector('summary').focus();
            closeMenus(null);
            form.reset();
            form.elements.namedItem('action').value = action;
            form.elements.namedItem('id').value = row?.dataset.id ?? '';
            form.elements.namedItem('revision').value = row?.dataset.revision ?? '';
            const input = form.elements.namedItem('name');
            input.value = name;
            form.elements.namedItem('description').value = row?.querySelector('p')?.textContent ?? '';
            fields.hidden = fields.disabled = removing;
            question.hidden = !removing;
            question.querySelector('strong').textContent = name;
            form.querySelector('h2').textContent = removing ? 'Excluir projeto' : action === 'edit' ? 'Editar projeto' : 'Novo projeto';
            submit.textContent = removing ? 'Excluir projeto' : action === 'edit' ? 'Salvar alterações' : 'Criar projeto';
            submit.classList.toggle('danger',removing);
            dialog.showModal();
            (removing ? form.querySelector('.form-actions [data-close]') : input).focus();
        });
    }
    for (const button of dialog.querySelectorAll('[data-close]')) button.onclick = () => dialog.close();
    form.addEventListener('submit', () => { submit.disabled = true; });
}

// O relógio conta apenas o tempo visível. Nenhum temporizador sinaliza atividade ao Quati.
function startToast(toast) {
    const close = toast.querySelector('button');
    const group = toast.parentElement;
    const events = new AbortController();
    const options = {signal:events.signal};
    let remaining = parseInt(getComputedStyle(toast).getPropertyValue('--duration'),10) || 6000;
    let timer = null;
    let started;
    let hovered = false;
    function dismiss() {
        clearTimeout(timer);
        events.abort();
        const remove = () => {
            toast.remove();
            if (!group.childElementCount) group.remove();
        };
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return remove();
        toast.classList.add('leaving');
        setTimeout(remove, 170);
    }
    function sync() {
        const paused = document.hidden || hovered || toast.matches(':focus-within');
        toast.classList.toggle('paused',paused);
        if (paused && timer !== null) {
            clearTimeout(timer);
            timer = null;
            remaining -= performance.now() - started;
        } else if (!paused && timer === null) {
            started = performance.now();
            timer = setTimeout(dismiss,Math.max(0,remaining));
        }
    }
    close.hidden = false;
    close.addEventListener('click',dismiss,options);
    toast.addEventListener('pointerenter',event => { hovered = event.pointerType === 'mouse'; sync(); },options);
    toast.addEventListener('pointerleave',() => { hovered = false; sync(); },options);
    toast.addEventListener('focusin',sync,options);
    toast.addEventListener('focusout',() => queueMicrotask(sync),options);
    toast.addEventListener('keydown',event => { if (event.key === 'Escape') dismiss(); },options);
    document.addEventListener('visibilitychange',sync,options);
    toast.classList.add('running');
    sync();
}
document.querySelectorAll('.toast').forEach(startToast);
