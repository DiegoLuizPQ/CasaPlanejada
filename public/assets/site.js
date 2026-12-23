const page = document.documentElement;
const menu = document.querySelector('#menu');
const nav = document.querySelector('nav');
function setMenu(open) {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
}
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

let pending = false;
async function verify() {
    if (pending || document.hidden) return;
    pending = true;
    try {
        const response = await fetch('/estado.php', {cache:'no-store', signal:AbortSignal.timeout(18000)});
        if (!response.ok) return;
        const state = await response.json();
        if (state.version !== page.dataset.version || state.login !== page.dataset.login) location.reload();
    } catch {
        // O servidor valida cada acesso protegido. Uma falha de rede permite nova tentativa no próximo ciclo.
    } finally {
        pending = false;
    }
}
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
document.addEventListener('visibilitychange', verify);
window.addEventListener('online', verify);
setInterval(verify, 60000);
