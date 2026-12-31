const page = document.documentElement;
const notes = document.querySelector('form.notes');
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
    deadline = setTimeout(() => notes ? lockView() : verify(), Math.max(1,seconds)*1000);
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

document.querySelector('[data-account-menu]')?.addEventListener('toggle', event => {
  if (event.target.open) setMenu(false);
});

let stopTour=null;
function lockView() {
    stopTour?.();
    window.Casa2D?.lock();
    page.dataset.login='';
    document.body.replaceChildren();
    if (!notes) { location.replace('/'); return; }
    const main=document.createElement('main');
    main.className='wrap request-error';
    const message=document.createElement('h1');
    message.textContent='Projeto bloqueado';
    const login=document.createElement('a');
    login.className='button small';
    login.href='/entrar.php?'+new URLSearchParams({projeto:notes.elements.id.value,area:notes.elements.section.value});
    login.textContent='Entrar pelo Quati';
    main.append(message,login);
    document.body.append(main);
}
if (notes && document.querySelector('#planner')) initPlanning();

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

// Compartilha apenas o ciclo de vida do diálogo. A origem da cena é definida pelo chamador.
async function presentTour(dialog,source) {
    if (dialog.open) return;
    const byId=id=>dialog.querySelector('#'+id);
    const controller=new AbortController();
    const {signal}=controller;
    const close=()=>{
        controller.abort();
        if(dialog.open) dialog.close();
    };
    stopTour=close;
    byId('tour-close').onclick=close;
    dialog.addEventListener('close',()=>{if(!dialog.open) close();},{signal});
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();},{signal});
    window.addEventListener('pagehide',close,{signal});
    signal.addEventListener('abort',()=>{
        stopTour=null;
        byId('tour-close').onclick=null;
        byId('tour-hint').textContent='';
        byId('tour-view').replaceChildren();
    },{once:true});
    const tools=byId('tour-tools'),bottom=byId('tour-bottom');
    tools.hidden=bottom.hidden=true;
    const message=document.createElement('p');
    message.className='tour-message';
    message.setAttribute('role','status');
    message.textContent='Preparando a visita…';
    byId('tour-view').replaceChildren(message);
    dialog.showModal();
    try {
        const {visit}=await import(dialog.dataset.module);
        if(signal.aborted) return;
        const scene=source();
        if(!scene) return close();
        tools.hidden=bottom.hidden=false;
        visit(dialog,scene.lot,scene.items,signal);
    } catch (err) {
        if(signal.aborted) return;
        tools.hidden=bottom.hidden=true;
        message.textContent=err instanceof RangeError ? err.message :
            'Não foi possível abrir o 3D. Volte e recarregue a página para tentar novamente.';
        byId('tour-view').replaceChildren(message);
    }
}

function initPlanning() {
    const byId = id => document.getElementById(id);
    const panel = byId('planner');
    const note = byId('note');
    const modal = byId('plan-dialog');
    const form = byId('plan-form');
    const field = key => form.elements.namedItem(key);
    const section = notes.elements.section.value;
    const status = byId('save-status');
    const submit = form.querySelector('[type=submit]');
    const areaStatus = notes.querySelector('[role=status]');
    const error = byId('plan-error');
    const warning = byId('dialog-error');
    const labels = {house:'construção',land:'terreno',room:'cômodo'};
    const types = {house:'Construção',land:'Terreno',room:'Cômodo'};
    let model = JSON.parse(panel.dataset.model);
    delete panel.dataset.model;
    const query=new URL(location.href).searchParams;
    let activeHouse=query.get('construcao'),activeLand=query.get('terreno'),editing,operation,kind,timer,inFlight,conflict=false;
    let saved = note.value, general = saved, noteHouse = '', shownHouse;
    const scope=byId('note-scope'), notePanel=byId('note-panel');
    function loadNote(id) {
        noteHouse=id;
        scope.value=id;
        const owner=section==='house' && model.houses.find(h=>h.id===id);
        note.value=section==='land' && id==='study'?model.studyNote:owner?(owner.note??''):general;
        saved=note.value;
        byId('note-context').textContent=section==='land'?(id==='study'?'Implantação':'Terreno'):
            owner?.name??(shownHouse?'Gerais das construções':'');
        areaStatus.textContent=note.value.length+' / 4.000';
    }
    function syncNote(house) {
        if(section!=='house') return;
        const changed=shownHouse!==house?.id;
        shownHouse=house?.id;
        if(changed) notePanel.open=false;
        scope.hidden=!house;
        scope.replaceChildren(...(house?[new Option(house.name,house.id),new Option('Gerais das construções','')]:[]));
        loadNote(changed?(shownHouse??''):noteHouse);
    }
    // Só trocar o destino após confirmar a última revisão da construção anterior.
    async function switchNote(select,previous,apply) {
        const next=select.value;
        select.value=previous;
        if(note.readOnly) return;
        note.readOnly=true;
        select.disabled=true;
        try {
            if(await flush()) apply(next);
        } finally {
            select.disabled=false;
            note.readOnly=false;
        }
    }
    if(section==='land') {
        scope.hidden=false;
        scope.replaceChildren(new Option('Terreno',''),new Option('Implantação · antigo Encaixe','study'));
        loadNote(query.get('area')==='study'?'study':'');
    }
    scope.onchange=()=>switchNote(scope,noteHouse,loadNote);
    const element = (tag,cls='',text='') => {
        const node=document.createElement(tag);
        node.className=cls;
        node.textContent=text;
        return node;
    };
    const button = (text,cls,handler) => {
        const b=element('button',cls,text);
        b.type='button';
        b.onclick=handler;
        return b;
    };
    // Preferência apenas desta página, fora do layout e do histórico do projeto.
    function fixtureSwitch(){
        const root=document.documentElement;
        const control=button('Mostrar itens fixos','fixture-switch',()=>{
            const shown=root.toggleAttribute('data-show-fixtures');
            for(const other of document.querySelectorAll('.fixture-switch'))
                other.setAttribute('aria-checked',String(shown));
            document.dispatchEvent(new Event('casa:fixture-visibility'));
        });
        control.setAttribute('role','switch');
        control.setAttribute('aria-checked',String(root.hasAttribute('data-show-fixtures')));
        return control;
    }
    byId('ed-items')?.after(fixtureSwitch());
    byId('lot-heading')?.parentElement.after(fixtureSwitch());
    const asNumber = (value,area=false) => value==null ? '' :
        (value/(area?1000000:1000)).toLocaleString('pt-BR',{useGrouping:false,maximumFractionDigits:area?6:3});
    const metric = (d,area=false) => {
        const unit=area?' m²':' m';
        if (d.mode==='fixed') return d.value==null ? 'A definir' : asNumber(d.value,area)+unit;
        const range=d.min!=null && d.max!=null ? asNumber(d.min,area)+' a '+asNumber(d.max,area)+unit :
            d.min!=null ? 'Mín. '+asNumber(d.min,area)+unit : d.max!=null ? 'Máx. '+asNumber(d.max,area)+unit : 'A definir';
        return d.value==null ? range : asNumber(d.value,area)+unit+' ('+range+')';
    };
    const chosen = d=>d.value ?? (d.min===d.max ? d.min : null);
    const rect = m => {
        const w=chosen(m.width),d=chosen(m.depth);
        return w && d ? w*d : null;
    };
    const areaText = m => {
        const actual=rect(m);
        if (!actual) return metric(m.area,true);
        const info=asNumber(actual,true)+' m²';
        return m.area.mode==='range' ? info+' · '+metric(m.area,true) : info;
    };
    const available = m => {
        const s=m.setbacks,w=chosen(m.width),d=chosen(m.depth);
        if (!w || !d || Object.values(s).some(v=>v===null)) return null;
        return [w-s.left-s.right,d-s.front-s.back];
    };
    function dropdown(item,key) {
        const menu=element('details','project-menu');
        const dots=element('summary','','•••');
        dots.setAttribute('aria-label','Ações de '+item.name);
        const actions=element('div');
        for (const [op,label] of [['edit','Editar'],['delete','Excluir']]) {
            actions.append(button(label,op,()=>{ menu.open=false; openEditor(key,op,item); }));
        }
        menu.ontoggle=()=>{if(menu.open) menu.classList.toggle('above',innerHeight-menu.getBoundingClientRect().bottom<140);};
        menu.append(dots,actions);
        return menu;
    }
    function closeMenus(target) {
        for (const menu of panel.querySelectorAll('details[open]')) if (!menu.contains(target)) menu.open=false;
    }
    document.addEventListener('pointerdown',e=>closeMenus(e.target));
    document.addEventListener('focusin',e=>closeMenus(e.target));
    document.addEventListener('keydown',e=>{if (e.key==='Escape') closeMenus(null);});
    function picker(key,items,selected) {
        const select=element('select','picker');
        select.setAttribute('aria-label',types[key]);
        for(const item of items) {
            const type=key==='house'?(item.buildingType??'Construção'):'';
            const label=type && type!=='Construção' && type!==item.name?item.name+' · '+type:item.name;
            select.add(new Option(label,item.id,false,item.id===selected.id));
        }
        select.onchange=()=>{
            if(key==='house' && section==='house') {
                return switchNote(select,activeHouse,id=>{activeHouse=id;draw();});
            }
            if(key==='house') activeHouse=select.value;
            else activeLand=select.value;
            draw();
        };
        return select;
    }
    const current = (items,id)=>items.find(item=>item.id===id) ?? items[0];
    const add = key=>button('+ '+({house:'Nova construção',room:'Cômodo',land:'Novo terreno'}[key]),'button small',()=>openEditor(key,'create'));
    const areaLabel=n=>asNumber(n,true)+' m²';
    const exact=m=>rect(m) ?? chosen(m.area);
    const floor=d=>d.value ?? d.min ?? 0;
    const ceiling=d=>d.value ?? d.max ?? Infinity;
    const reserve=m=>Math.max(floor(m.area),floor(m.width)*floor(m.depth));
    const capacity=m=>Math.min(ceiling(m.area),ceiling(m.width)*ceiling(m.depth));
    function budget(house) {
        const limit=capacity(house.measures);
        let used=0, minimum=0, pending=0;
        for (const room of house.rooms) {
            const area=reserve(room.measures);
            used+=area;
            if(!area) pending++;
            else if(!exact(room.measures)) minimum++;
        }
        return {limit,used,minimum,pending,remaining:limit-used,maximum:!exact(house.measures)};
    }
    function balance(house,upcoming=0) {
        const {limit,used,minimum,pending,remaining,maximum}=budget(house);
        const box=element('div','capacity');
        const head=element('div','capacity-line');
        const known=Number.isFinite(limit);
        const left=remaining-upcoming;
        const detail=element('div','capacity-detail');
        head.append(element('strong','',areaLabel(used+upcoming)+(known?' de '+areaLabel(limit):' usados')));
        if (known) {
            head.append(element('span',left<0?'over':'',left<0?areaLabel(-left)+' a mais':areaLabel(left)+' livres'));
            const meter=element('progress','occupancy');
            meter.max=limit;
            meter.value=Math.min(limit,used+upcoming);
            meter.setAttribute('aria-label','Área ocupada pelos cômodos');
            meter.setAttribute('aria-valuetext',head.firstChild.textContent);
            box.classList.toggle('exceeded',left<0);
            box.append(head,meter);
        } else {
            head.append(element('span','','Total a definir'));
            box.append(head);
        }
        const labels=[];
        if(known && maximum) labels.push('Teto da faixa');
        if(minimum) labels.push(minimum+' no mínimo');
        if(pending) labels.push(pending+' sem área');
        if(labels.length) {
            detail.textContent=labels.join(' · ');
            box.append(detail);
        }
        return box;
    }

    // Todas as coordenadas vêm das medidas do projeto. Nenhum texto do usuário é interpretado como SVG.
    const palette=[
        ['#c3ded3','#275e50'],['#f6d5ba','#974e28'],['#d4e4ee','#365e7d'],
        ['#e6ddef','#6d4e85'],['#f5e5b0','#806419'],['#e1e7c2','#526526'],
        ['#f2d0cd','#92483d'],['#bee5e4','#286567']
    ];
    const ink='#193f35';
    function vector(tag,attrs={},text='') {
        const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
        for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value));
        if(text) node.textContent=text;
        return node;
    }
    const canvas=(w,h,label)=>vector('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':label});
    const block=(x,y,width,height,fill,stroke,weight=1,dashed=false)=>vector('rect',{
        x,y,width,height,fill,stroke,'stroke-width':weight,'stroke-dasharray':dashed?'4 3':'none'
    });
    const caption=(x,y,text,size=12,color=ink)=>vector('text',{x,y,fill:color,stroke:'none',
        'font-size':size,'font-weight':650,'text-anchor':'middle','dominant-baseline':'middle'},text);
    function shape(m,outer=false) {
        const w=chosen(m.width),h=chosen(m.depth);
        if (w && h) return {w,h,area:w*h,free:false};
        const area=outer ? (exact(m) ?? (Number.isFinite(capacity(m)) ? capacity(m) : 0)) : reserve(m);
        if (!area) return null;
        // Área sem proporção: usar retângulo tracejado de área equivalente.
        const side=outer?ceiling:floor;
        const matches=side(m.width)*side(m.depth)===area;
        if(matches) return {w:side(m.width),h:side(m.depth),area,free:true};
        const width=w ?? (h?Math.ceil(area/h):Math.max(1,Math.round(Math.sqrt(area))));
        const depth=h ?? Math.ceil(area/width);
        return width>1000000 || depth>1000000 ? null : {w:width,h:depth,area,free:true};
    }
    function addOpenings(svg,marks) {
        if(!marks.length) return;
        const layer=vector('g',{'data-openings':marks.length,'stroke-width':2.1,fill:'none'});
        // Aplicar os recortes depois das paredes, antes dos símbolos.
        const strokes=vector('g');
        for(const m of marks) {
            const {item,transform}=m;
            const gap=block(0,-m.outside,m.span,m.inside+m.outside,'#fffefa','none');
            gap.setAttribute('transform',transform);
            layer.append(gap);
            const g=vector('g',{transform,stroke:m.color,'data-opening':item.kind,'data-side':item.side});
            const text=m.name+' · '+asNumber(item.width)+' m';
            g.append(vector('title',{},text),vector('path',{d:m.path}));
            if(m.dash) g.append(vector('path',{d:m.dash,'stroke-dasharray':'4 3'}));
            strokes.append(g);
        }
        layer.append(strokes);
        svg.append(layer);
        svg.setAttribute('aria-label',svg.getAttribute('aria-label')+' · Aberturas: '+marks.map(m=>m.name).join(', '));
    }
    function placeText(box,width,height,blocked) {
        return blocked.length?Casa2D.labelPosition(box,width,height,blocked):
            {x:box.x+box.w/2,y:box.y+box.h/2};
    }
    function bathSymbol(node,bath,x,y,scale,blocked=[]) {
        const bx=x+bath.x*scale,by=y+bath.y*scale,w=bath.w*scale,h=bath.h*scale;
        const g=vector('g',{'data-bath':'true'});
        g.append(vector('title',{},'Banheiro da suíte · '+areaLabel(bath.w*bath.h)),
            block(bx,by,w,h,'#dbf4f2','#196766',1));
        if(w>12 && h>12) {
            for(const text of w>38?['Banho','B']:['B']) {
                const pos=placeText({x:bx,y:by,w,h},text.length*6.5+4,12,blocked);
                if(pos) {g.append(caption(pos.x,pos.y,text,10,'#12504e'));break;}
            }
        }
        node.append(g);
    }
    function miniature(item,index,outer=false,numbered=true,openings=[]) {
        const r=shape(item.measures,outer);
        const icon=canvas(62,54,item.name+' · '+(r?areaLabel(r.area)+(r.free?' · forma ilustrativa':''):'Medidas pendentes'));
        if(!r) {
            icon.append(caption(31,27,'—',16));
            return icon;
        }
        const scale=Math.min(54/r.w,46/r.h);
        const w=r.w*scale,h=r.h*scale;
        const [fill,line]=palette[index%palette.length];
        icon.append(block(31-w/2,27-h/2,w,h,fill,line,1.6,r.free));
        const x=31-w/2,y=27-h/2;
        const marks=openings.length?Casa2D.openingPreview(openings,
            [{...r,id:item.id,x:0,y:0,bath:item.bath}],null,x,y,scale,0):[];
        const blocked=marks.map(m=>m.blocked);
        if(item.bath) bathSymbol(icon,item.bath,x,y,scale,blocked);
        else if(numbered && w>=22 && h>=17) {
            const pos=placeText({x,y,w,h},16,14,blocked);
            if(pos) icon.append(caption(pos.x,pos.y+1,String(index+1),12));
        }
        addOpenings(icon,marks);
        return icon;
    }

    // Disposição ilustrativa sem rotação. Subtrair cada bloco dos espaços livres
    // e eliminar retângulos contidos em outros, sem reduzir ou esticar cômodos.
    function arrange(frame,items) {
        let spaces=[{x:0,y:0,w:frame.w,h:frame.h}];
        const placed=[],outside=[];
        const contains=(a,b)=>a.x<=b.x && a.y<=b.y && a.x+a.w>=b.x+b.w && a.y+a.h>=b.y+b.h;
        const ordered=items.slice().sort((a,b)=>Number(a.free)-Number(b.free) || b.area-a.area);
        for(const item of ordered) {
            const target=spaces.filter(s=>s.w>=item.w && s.h>=item.h)
                .sort((a,b)=>a.y-b.y || a.x-b.x || a.w*a.h-b.w*b.h)[0];
            if(!target) {outside.push(item);continue;}
            const {x,y}=target;
            placed.push({...item,x,y});
            const right=x+item.w,bottom=y+item.h;
            const next=[];
            for(const s of spaces) {
                const end=s.x+s.w,base=s.y+s.h;
                if(end<=x || base<=y || s.x>=right || s.y>=bottom) {next.push(s);continue;}
                if(s.x<x) next.push({...s,w:x-s.x});
                if(s.y<y) next.push({...s,h:y-s.y});
                if(end>right) next.push({...s,x:right,w:end-right});
                if(base>bottom) next.push({...s,y:bottom,h:base-bottom});
            }
            spaces=next.filter((s,i)=>!next.some((t,j)=>j!==i && contains(t,s) && (j<i || !contains(s,t))));
        }
        return {placed,outside};
    }
    async function startBoard(item,key) {
        if (!window.Casa2D) return failure('Editor indisponível. Recarregue a página.');
        if (!await flush() || byId('floor-editor').open) return;
        const land=key==='land',m=item.measures,frame=shape(m,true);
        const usable=land && available(m);
        const inset=usable?{x:m.setbacks.left,y:m.setbacks.back,w:usable[0],h:usable[1]}:null;
        const blocks=(item.rooms??[]).map(({id,name,bath,measures:d},index)=>({
            id,name,bath,index,box:shape(d),area:reserve(d),color:palette[index%palette.length],
            resize:d.width.mode==='fixed' && d.depth.mode==='fixed' && !!rect(d) && !filled(d.area)
        }));
        const pack=(items,t)=>{
            const bounds=frame??{w:Math.max(10000,...items.map(r=>r.w+2*t)),h:1000000};
            const padded=items.map(r=>({...r,w:r.w+t,h:r.h+t}));
            return arrange({w:bounds.w-t,h:bounds.h-t},padded).placed
                .map(({id,x,y})=>({id,x:x+t,y:y+t,turn:false}));
        };
        const initial=item.layout??{wall:0,places:pack(blocks.filter(b=>b.box).map(b=>({...b.box,id:b.id})),0)};
        const options={
            land,frame,inset,name:item.name,rooms:blocks,limit:capacity(m),arrange:pack,
            initial:{fixtures:initial.fixtures??[],skins:initial.skins??[],canopy:initial.canopy??false,wall:initial.wall,places:initial.places,sizes:[],openings:initial.openings??[],
                bathMoves:blocks.filter(r=>r.bath).map(r=>({id:r.id,...r.bath}))},
            save:async layout=>{
                if(!await write({action:'plan',op:'layout',house:item.id,layout:JSON.stringify(layout)}))
                    throw new Error(error.textContent);
            },
            close:edit=>{
                draw();
                if(!edit || conflict) return;
                const latest=current(land?model.lands:model.houses,item.id);
                if(edit==='frame') openEditor(key,'edit',latest);
                else if(edit==='new') openEditor('room','create');
                else openEditor('room','edit',latest.rooms.find(r=>r.id===edit));
                modal.addEventListener('close',()=>{
                    if(!conflict && page.dataset.login) startBoard(current(land?model.lands:model.houses,item.id),key);
                },{once:true});
            }
        };
        window.Casa2D.open(options);
    }
    function savedDrawing(item,items) {
        const placed=[],outside=[];
        for(const r of items) {
            const p=item.layout.places.find(v=>v.id===item.rooms[r.index].id);
            if(!p) outside.push(r);
            else placed.push({...r,turn:p.turn,x:p.x,y:p.y,w:p.turn?r.h:r.w,h:p.turn?r.w:r.h});
        }
        return {placed,outside};
    }
    // Usar o mesmo esboço automático de Construções até existir uma planta salva.
    // Uma posição ausente em uma planta salva é intencional e não deve ser inventada.
    const projections=new WeakMap();
    function siteItems() {
        if(projections.has(model)) return projections.get(model);
        const items=model.houses.map(h=>{
            if(!h.floor) return h;
            const {parts,saved,wall,openings,skins,canopy,fixtures}=h.floor;
            const frame=shape(h.measures,true);
            if(!frame) return h;
            const placed=saved?parts:arrange(frame,parts).placed;
            const plan=placed.map(r=>({...r,turn:!!r.turn,w:r.turn?r.h:r.w,h:r.turn?r.w:r.h,
                bath:r.bath && Casa2D.orientBath(r.bath,r.h,!!r.turn),colors:palette[r.index%palette.length]}));
            return {...h,plan,wall,openings,skins,canopy,fixtures};
        });
        projections.set(model,items);
        return items;
    }
    function siteLegend(land) {
        const list=element('ul','lot-legend');
        for(const p of land.buildings??[]) {
            const i=model.houses.findIndex(h=>h.id===p.id),h=model.houses[i];
            if(!h) continue;
            const entry=element('li','');
            entry.append(element('span','lot-number',String(i+1)),element('strong','',h.name));
            const w=chosen(h.measures.width),d=chosen(h.measures.depth);
            if(w && d) entry.append(element('small','',asNumber(w)+' × '+asNumber(d)+' m'));
            list.append(entry);
        }
        return list;
    }
    function diagram(item,land=false,enlarged=false) {
        const openings=(enlarged || item.layout?.skins?.length) && !land?item.layout?.openings??[]:[];
        const m=item.measures,frame=shape(m,true);
        if(land && window.Casa2D?.terrain){
            const map=Casa2D.terrain.thumbnail(item,siteItems(),enlarged);
            if(map) {
                const sketch=element('div','sketch lot-preview');
                sketch.append(map);
                return sketch;
            }
        }
        const items=(item.rooms ?? []).map((room,index)=>{
            const r=shape(room.measures);
            return r && {...r,index,name:room.name};
        }).filter(Boolean);
        const box=element('div','sketch');
        const {placed,outside}=item.layout?savedDrawing(item,items):
            frame?arrange(frame,items):{placed:[],outside:items};
        if(!frame && placed.length) outside.push(...placed);
        const names=items.map(r=>r.name+' '+areaLabel(r.area)).join(', ');
        if(frame) {
            const drawing=canvas(360,275,item.name+' · '+areaLabel(frame.area)+(names?' · '+names:''));
            const scale=Math.min(297/frame.w,218/frame.h),w=scale*frame.w,h=scale*frame.h;
            const x=(360-w)/2+9,y=(275-h)/2+10;
            const rule=(x1,y1,x2,y2)=>vector('line',{x1,y1,x2,y2,stroke:'#d5ded7','stroke-width':0.8});
            drawing.append(block(x,y,w,h,'#fffefa','none'));
            const step=scale*1000*(scale<0.002?10:1);
            if(step>=6) {
                for(let i=step;i<w-.01;i+=step) drawing.append(rule(x+i,y,x+i,y+h));
                for(let i=step;i<h-.01;i+=step) drawing.append(rule(x,y+i,x+w,y+i));
            }
            if(!frame.free) {
                drawing.append(caption(x+w/2,y-14,asNumber(frame.w)+' m'));
                const side=caption(x-14,y+h/2,asNumber(frame.h)+' m');
                side.setAttribute('transform','rotate(-90 '+(x-14)+' '+(y+h/2)+')');
                drawing.append(side);
            }
            const t=item.layout?.canopy?0:(item.layout?.wall??0)*scale;
            const rooms=placed.map(r=>{
                const room=item.rooms[r.index];
                const bath=room.bath && Casa2D.orientBath(room.bath,r.turn?r.w:r.h,r.turn);
                return {...r,id:room.id,bath};
            });
            const marks=!item.layout?.canopy&&openings.length?Casa2D.openingPreview(openings,rooms,frame,x,y,scale,t):[];
            const blocked=marks.map(m=>m.blocked);
            if(land && available(m)) {
                const [fw,fh]=available(m);
                const fx=x+m.setbacks.left*scale,fy=y+m.setbacks.back*scale;
                drawing.append(block(fx,fy,fw*scale,fh*scale,'#d4e9da','#528069',1.5,true));
                if(fw*scale>100 && fh*scale>25) drawing.append(caption(fx+fw*scale/2,fy+fh*scale/2,areaLabel(fw*fh),13));
            } else if(!placed.length && w>104 && h>24) {
                const label=areaLabel(frame.area);
                const pos=placeText({x,y,w,h},label.length*9+4,19,blocked);
                if(pos) drawing.append(caption(pos.x,pos.y,label,15));
            }
            if(t) {
                drawing.append(block(x+t/2,y+t/2,w-t,h-t,'none',ink,t));
                for(const r of placed) drawing.append(block(x+r.x*scale-t/2,y+r.y*scale-t/2,
                    r.w*scale+t,r.h*scale+t,'none',ink,t));
            }
            for(const r of rooms) {
                const [fill,line]=palette[r.index%palette.length];
                const rx=x+r.x*scale,ry=y+r.y*scale,rw=r.w*scale,rh=r.h*scale;
                const group=vector('g',{'data-room':r.index+1});
                group.append(vector('title',{},r.name+' · '+areaLabel(r.area)),
                    block(rx,ry,rw,rh,fill,line,1.35,r.free||item.layout?.canopy));
                const b=r.bath;
                if(b) bathSymbol(group,b,rx,ry,scale,blocked);
                const areaBox=b?Casa2D.labelSpace(r.w,r.h,b):{x:0,y:0,w:r.w,h:r.h};
                const tw=areaBox.w*scale,th=areaBox.h*scale;
                const space={x:rx+areaBox.x*scale,y:ry+areaBox.y*scale,w:tw,h:th};
                const label=tw>r.name.length*7+8 ? r.name : r.name==='Banheiro comum' && tw>40?'Banho':String(r.index+1);
                const area=areaLabel(r.area);
                const both=th>=38 && tw>area.length*6.2+6;
                if(tw>=19 && th>=15) {
                    const lw=label.length*7+4;
                    const pair=both && placeText(space,Math.max(lw,area.length*6.2+5),30,blocked);
                    if(pair) group.append(caption(pair.x,pair.y-7,label,11.5),caption(pair.x,pair.y+8,area,10));
                    else {
                        const pos=placeText(space,lw,15,blocked);
                        const short=pos || placeText(space,14,15,blocked);
                        if(short) group.append(caption(short.x,short.y,pos?label:String(r.index+1),11.5));
                    }
                }
                drawing.append(group);
            }
            drawing.append(block(x,y,w,h,'none',ink,2.3,frame.free||item.layout?.canopy));
            if(item.layout?.canopy||item.layout?.skins?.length)
                drawing.append(Casa2D.finishesSVG(item.layout,rooms,frame,x,y,scale));
            if(item.layout?.fixtures?.length) drawing.append(Casa2D.fixtureSVG(item.layout.fixtures,rooms,x,y,scale));
            addOpenings(drawing,marks);
            box.append(drawing);
        }
        if(outside.length) {
            const gallery=element('div','unplaced');
            if(frame) box.append(element('small','drawing-note','Sem posição · '+outside.length));
            for(const r of outside) {
                const tile=element('div','');
                tile.append(miniature(item.rooms[r.index],r.index,false,true,openings),element('small','',r.name));
                gallery.append(tile);
            }
            box.append(gallery);
        }
        if(frame?.free || items.some(r=>r.free)) box.append(element('small','drawing-note','Tracejado · forma ilustrativa'));
        return box;
    }
    function showDiagram(item,land) {
        const dialog=byId('drawing-dialog');
        byId('drawing-title').textContent=item.name;
        const content=byId('drawing-content');
        const sketch=diagram(item,land,true);
        content.replaceChildren();
        const drawing=sketch.querySelector(':scope > svg');
        if(drawing) {
            const viewport=element('div','drawing-scroll');
            viewport.tabIndex=0;
            viewport.setAttribute('aria-label','Desenho em escala');
            drawing.replaceWith(viewport);
            viewport.append(drawing);
            const controls=element('div','drawing-zoom');
            const value=element('output','','100%');
            let zoom=1;
            const minus=button('−','',()=>resize(-1));
            const plus=button('+','',()=>resize(1));
            minus.setAttribute('aria-label','Reduzir desenho');
            plus.setAttribute('aria-label','Aumentar desenho');
            function resize(step) {
                zoom=Math.max(1,Math.min(4,zoom+step));
                viewport.dataset.zoom=String(zoom);
                value.textContent=zoom*100+'%';
                minus.disabled=zoom===1;
                plus.disabled=zoom===4;
                viewport.scrollLeft=(viewport.scrollWidth-viewport.clientWidth)/2;
                content.scrollTop=zoom===1?0:Math.max(0,(drawing.clientHeight-content.clientHeight)/2);
            }
            controls.append(minus,value,plus);
            content.append(controls);
            resize(0);
        }
        if(sketch.querySelector('[data-fixtures]')) content.append(fixtureSwitch());
        content.append(sketch);
        if(land && item.buildings?.length) content.append(siteLegend(item));
        if(!land) {
            content.append(balance(item));
            const legend=element('ol','drawing-legend');
            for(const [i,room] of item.rooms.entries()) {
                const li=element('li');
                li.append(miniature(room,i),element('span','',room.name),element('strong','',areaText(room.measures)));
                legend.append(li);
            }
            content.append(legend);
        }
        dialog.showModal();
        content.scrollTop=0;
    }
    byId('drawing-dialog').querySelector('button').onclick=()=>byId('drawing-dialog').close();
    function summary(item,key) {
        const m=item.measures;
        const card=element('article','measure-card');
        const head=element('div','plan-row');
        head.append(element('h2','',item.name),dropdown(item,key));
        const grid=element('dl','measure-grid');
        const put=(k,v)=>{
            const cell=element('div');
            cell.append(element('dt','',k),element('dd','',v));
            grid.append(cell);
        };
        if(item.boundary) {
            put('Área total',Casa2D.terrain.area(item));
            put('Divisas',String(item.boundary.length));
            put('Construções',String(item.buildings?.length??0));
        } else {
            put(key==='land'?'Frente':'Largura',metric(m.width));
            put('Profundidade',metric(m.depth));
            put(key==='land'?'Área total':'Área externa',areaText(m));
        }
        const details=element('div','house-data');
        details.append(head);
        if(key!=='land') details.append(grid);
        if(key==='house') {
            const type=item.buildingType??'Construção';
            if(type!==item.name) head.querySelector('h2').append(element('small','building-kind',type));
            details.append(balance(item));
        }
        if(key==='land') {
            const actions=element('div','lot-actions');
            const ready=item.boundary || (chosen(m.width) && chosen(m.depth));
            const available=ready && model.houses.some(h=>!(item.buildings??[]).some(b=>b.id===h.id));
            const action=(name,icon,insert)=>{
                const b=button('','lot-action'+(insert?' board-open':''),()=>openSite(item,insert));
                const mark=canvas(24,24,'');
                mark.removeAttribute('aria-label');
                mark.setAttribute('aria-hidden','true');
                mark.append(vector('path',{d:icon}));
                b.append(mark,element('span','',name));
                return b;
            };
            if(available) actions.append(action('Inserir construção','M12 5v14M5 12h14',true));
            actions.append(action('Editar terreno','M15 5l4 4M4 20l4.5-1 12-12a2.9 2.9 0 0 0-4-4l-12 12z',false));
            if(ready) {
                const tour=button('Ver em 3D','lot-action tour-open',()=>openTour(item));
                actions.append(tour);
            }
            details.append(actions);
        }
        else details.append(button('Editar planta','button small board-open',()=>startBoard(item,key)));
        card.append(details);
        const drawing=diagram(item,key==='land');
        if(drawing.childElementCount) {
            const visual=element('div','overview');
            const bar=element('div','plan-row');
            bar.append(element('strong','',key==='land'?'Terreno':'Planta 2D'),
                button('Ampliar','expand',()=>showDiagram(item,key==='land')));
            visual.append(bar,drawing);
            if(drawing.querySelector('[data-fixtures]')) visual.append(fixtureSwitch());
            card.classList.add('with-drawing');
            card.append(visual);
        }
        if(key==='land'){
            card.classList.add('lot-card');
            const metrics=element('details','lot-metrics');
            metrics.append(element('summary','','Medidas e recuos'),grid);
            const gaps=item.boundary?item.boundary.map((a,i)=>['Divisa '+(i+1),a[2]]):
                ['front','back','left','right'].map((k,i)=>[['Frente','Fundos','Esquerda','Direita'][i],m.setbacks[k]]);
            const list=element('div','lot-gaps');
            for(const [label,gap] of gaps) list.append(element('span','',label+' · '+(gap==null?'A definir':asNumber(gap)+' m')));
            metrics.append(list);
            const free=!item.boundary && available(m);
            if(free) metrics.append(element('p','usable','Área após recuos · '+areaLabel(free[0]*free[1])));
            if(item.buildings?.length) card.append(siteLegend(item));
            card.append(metrics);
        }
        panel.append(card);
    }
    function rooms(house) {
        const bar=element('div','plan-row room-bar');
        const buttons=element('div','room-buttons');
        if(window.Casa2D) buttons.append(button('Planta padrão','expand',()=>standardPlan(house)));
        buttons.append(add('room'));
        bar.append(element('h2','', 'Cômodos ('+house.rooms.length+')'),buttons);
        panel.append(bar);
        if (!house.rooms.length) return;
        const list=element('ul','room-list');
        for (const [index,room] of house.rooms.entries()) {
            const m=room.measures;
            const li=element('li');
            const identity=element('div','room-identity');
            const name=element('div','');
            name.append(element('strong','',room.name));
            if (room.name!==room.type) name.append(element('small','',room.type));
            if(room.bath) name.append(element('small','','Banho · '+asNumber(room.bath.w)+' × '+asNumber(room.bath.h)+' m'));
            const thumb=button('','room-thumb',()=>openEditor('room','edit',room));
            thumb.setAttribute('aria-label','Ver medidas de '+room.name);
            thumb.append(miniature(room,index));
            identity.append(thumb,name);
            li.append(identity);
            for (const [label,value] of [['Largura',metric(m.width)],['Profundidade',metric(m.depth)],['Área',areaText(m)]]) {
                const cell=element('div','room-value');
                cell.append(element('small','',label),element('span','',value));
                li.append(cell);
            }
            li.append(dropdown(room,'room'));
            list.append(li);
        }
        panel.append(list);
    }
    async function openTour(land) {
        const dialog=byId('tour');
        if (!dialog || dialog.open || !await flush() || dialog.open || !page.dataset.login) return;
        // Revalidar a sessão depois do carregamento antes de ler a implantação privada.
        return presentTour(dialog,()=>page.dataset.login ? {lot:land,items:siteItems()} : null);
    }
    async function openSite(land,addNow=false) {
        if(!window.Casa2D?.terrain) return failure('Editor indisponível. Recarregue a página.');
        if(!await flush() || byId('lot-editor').open) return;
        let changed=false;
        Casa2D.terrain.open({addNow,land,items:siteItems(),
            save:async implant=>{
                if(!await write({action:'plan',op:'implant',land:land.id,implant}))
                    throw new Error(error.textContent);
                changed=true;
            },
            close:()=>{draw();if(changed) announce('Terreno salvo.');},
            review:id=>{
                const url=new URL(location.href);
                url.searchParams.set('area','house');
                url.searchParams.delete('terreno');
                url.searchParams.set('construcao',id||'nova');
                location.assign(url.href);
            }
        });
    }
    function draw() {
        panel.replaceChildren();
        const house=current(model.houses,activeHouse),land=current(model.lands,activeLand);
        activeHouse=house?.id;
        activeLand=land?.id;
        syncNote(house);
        const item=section==='house'?house:land;
        const items=section==='house'?model.houses:model.lands;
        if (!item) {
            const empty=element('div','start-plan');
            empty.append(add(section));
            panel.append(empty);
            return;
        }
        const bar=element('div','plan-row picker-bar');
        bar.append(picker(section,items,item),add(section));
        panel.append(bar);
        summary(item,section);
        if (section==='house') rooms(item);
        else {
            const url=new URL(location.href);
            url.searchParams.set('area','land');
            url.searchParams.set('terreno',item.id);
            history.replaceState(null,'',url);
        }
    }
    // Prévia local. O servidor reconstrói e confere cada retângulo antes de gravar a revisão.
    const standardDialog=byId('standard-dialog'),useStandard=byId('standard-use');
    const fixed=value=>({mode:'fixed',value,min:value,max:value});
    const sides=(w,h)=>({basis:'sides',width:fixed(w),depth:fixed(h),area:fixed(null)});
    function standardPlan(house) {
        const frame=shape(house.measures,true),wall=house.layout?.wall??0;
        const template=frame?Casa2D.standard(frame,wall):[];
        const content=byId('standard-preview'),notice=byId('standard-error'),copy=house.rooms.length>0;
        content.replaceChildren();
        notice.hidden=true;
        useStandard.hidden=!template.length;
        if(!template.length) {
            notice.hidden=false;
            notice.textContent=frame?'Sem encaixe para este modelo nas medidas atuais.':'Defina as medidas da construção.';
        } else {
            const rooms=template.map((r,i)=>({
                id:String(i),type:r.type,name:i<2?'Quarto '+(i+1):i===6?'Banheiro comum':r.type,
                measures:sides(r.w,r.h),bath:r.bath
            }));
            const places=template.map(({x,y},i)=>({x,y,id:String(i),turn:false}));
            const demo={...house,rooms,layout:{wall,places}};
            const legend=element('ol','model-list');
            for(const room of rooms) {
                const row=element('li','');
                row.append(element('strong','',room.name),element('span','',areaText(room.measures)));
                if(room.bath) row.append(element('small','','Banho · '+asNumber(room.bath.w)+' × '+asNumber(room.bath.h)+' m'));
                legend.append(row);
            }
            content.append(diagram(demo),legend,balance(demo));
            useStandard.textContent=copy?'Criar outra construção':'Usar nesta construção';
        }
        const close=()=>{if(!useStandard.disabled) standardDialog.close();};
        byId('standard-close').onclick=byId('standard-cancel').onclick=close;
        standardDialog.oncancel=e=>{if(useStandard.disabled) e.preventDefault();};
        useStandard.onclick=async()=>{
            if(!template.length || useStandard.disabled) return;
            useStandard.disabled=true;
            try {
                if(!await flush() || !await write({action:'plan',op:'standard',house:house.id,
                        template:JSON.stringify(template),copy:copy?'1':'0'})) {
                    notice.textContent=error.textContent;
                    notice.hidden=false;
                    return;
                }
                if(copy) activeHouse=model.houses.at(-1).id;
                standardDialog.close();
                draw();announce('Planta criada.');
            } finally {useStandard.disabled=false;}
        };
        standardDialog.showModal();
        standardDialog.scrollTop=0;
    }

    const bathToggle=byId('with-bath'),placeToggle=byId('auto-place');
    let bath=null,placement=null,autoBath=true,customBath=false;
    function bathroomForm(limits,parse,invalid) {
        bath=null;
        const suite=kind==='room' && field('type').value==='Suíte';
        const w=chosen(limits.width),h=chosen(limits.depth);
        const wrap=byId('suite-bath'),inputs=byId('bath-fields');
        wrap.hidden=wrap.disabled=!suite;
        const show=suite && bathToggle.checked;
        inputs.hidden=inputs.disabled=!show;
        if(!show) return;
        if(!w || !h) {
            inputs.hidden=inputs.disabled=true;
            invalid('Escolha os dois lados da suíte para incluir o banheiro.');
        }
        if(autoBath) {
            const rec=Casa2D.bathroom(w,h);
            field('bathW').value=asNumber(rec.w);
            field('bathH').value=asNumber(rec.h);
        }
        const loc=field('bathCorner').value,manual=loc==='custom';
        byId('bath-position').hidden=!manual;
        byId('bath-area').textContent='';
        const bw=parse('bathW'),bh=parse('bathH');
        if(!bw || !bh) invalid('Informe os lados do banheiro.');
        const x=manual?parse('bathX',false,true):loc.endsWith('r')?w-bw:0;
        const y=manual?parse('bathY',false,true):loc.startsWith('b')?h-bh:0;
        if(x==null || y==null || x<0 || y<0 || x+bw>w || y+bh>h || bw*bh>=w*h)
            invalid('O banheiro deve caber na suíte e deixar espaço para o quarto.');
        bath={w:bw,h:bh,x,y};
        if(!manual) {
            field('bathX').value=asNumber(x);field('bathY').value=asNumber(y);
        }
        byId('bath-area').textContent='Banho '+areaLabel(bw*bh)+' · Quarto '+areaLabel(w*h-bw*bh);
    }
    function resetBath(item) {
        const b=item?.bath;
        autoBath=!b;
        customBath=!!item;
        bathToggle.checked=!!b;
        if(b) {
            const {w,h}=shape(item.measures);
            for(const k of ['w','h','x','y']) field('bath'+k.toUpperCase()).value=asNumber(b[k]);
            const row=b.y===0?'t':b.y+b.h===h?'b':'';
            const col=b.x===0?'l':b.x+b.w===w?'r':'';
            field('bathCorner').value=row&&col?row+col:'custom';
        }
    }
    byId('bath-default').onclick=()=>{
        autoBath=true;field('bathCorner').value='tr';preview();
    };

    function offerPosition(parent,figure,quantity) {
        const frame=shape(parent.measures,true);
        if(!frame || !window.Casa2D) return;
        const type=field('type').value,wall=parent.layout?.wall??0;
        const items=parent.rooms.flatMap((room,index)=>{
            const r=shape(room.measures);
            return r?[{...r,index,type:room.type}]:[];
        });
        const {placed}=parent.layout?savedDrawing(parent,items):arrange(frame,items);
        const available=budget(parent).remaining;
        const proposed=Casa2D.suggest(type,frame,placed,wall,available,quantity,figure);
        const card=byId('room-offer'),cta=byId('accept-offer'),title=byId('offer-title');
        card.hidden=false;
        cta.hidden=!!figure || !proposed.length;
        byId('offer-check').hidden=!figure || !proposed.length;
        const drawing=byId('offer-map');
        drawing.replaceChildren();
        if(!proposed.length) {
            title.textContent=figure?'Sem posição sugerida':'Sem sugestão para o espaço livre';
            byId('offer-place').textContent='';
            return;
        }
        const r=proposed[0],width=r.turn?r.h:r.w,depth=r.turn?r.w:r.h;
        const icon=canvas(110,80,'Posição sugerida para '+type);
        const s=Math.min(104/frame.w,74/frame.h),left=(110-frame.w*s)/2,top=(80-frame.h*s)/2;
        icon.append(block(left,top,frame.w*s,frame.h*s,'#fffefa','#688679',1.2,frame.free));
        for(const item of [...placed,...proposed]) {
            const fresh=proposed.includes(item);
            icon.append(block(left+item.x*s,top+item.y*s,item.w*s,item.h*s,
                fresh?'#e99d71':'#d5e5de',fresh?'#a14622':'#739182',1));
        }
        drawing.append(icon);
        title.textContent=figure?'Posição sugerida':'Sugestão · '+asNumber(width)+' × '+asNumber(depth)+' m';
        byId('offer-place').textContent=(quantity>1?quantity+' posições · ':'')+'X '+asNumber(r.x)+' · Y '+asNumber(r.y)+' m'+(r.turn?' · 90°':'');
        cta.onclick=()=>{
            for(const key of ['width','depth']) field(key+'Mode').value='fixed';
            field('width').value=asNumber(width);field('depth').value=asNumber(depth);
            placeToggle.checked=true;
            preview();
        };
        if(figure && placeToggle.checked) {
            const seed=parent.layout?[]:placed.map(o=>({id:parent.rooms[o.index].id,x:o.x,y:o.y,turn:false}));
            placement={seed,new:proposed.map(({x,y,turn})=>({x,y,turn}))};
        }
    }

    const limitArea=byId('limit-area');
    let calculated=null, autoArea=false;
    const filled=d=>[d.min,d.max,d.value].some(value=>value!=null);
    function savedBasis(m) {
        if (!m) return 'sides';
        if (m.basis) return m.basis;
        if (!filled(m.area)) return 'sides';
        if (!filled(m.width) && !filled(m.depth)) return 'area';
        // Na 1.4.0, os três valores fixos podiam repetir exatamente o produto dos lados.
        const fixed=[m.width,m.depth,m.area].every(d=>d.mode==='fixed');
        return fixed && rect(m)===m.area.value ? 'sides' : 'both';
    }
    function measurementMode() {
        const onlyArea=field('basis').value==='area';
        const combined=limitArea.checked && !byId('extra-area').hidden;
        return onlyArea?'area':combined?'both':'sides';
    }
    function syncMeasures() {
        const onlyArea=field('basis').value==='area';
        const old=editing?.measures;
        const flexible=['width','depth'].some(key=>field(key+'Mode').value==='range');
        byId('extra-area').hidden=onlyArea || !(flexible || limitArea.checked || savedBasis(old)==='both');
        const basis=measurementMode();
        for (const dim of form.querySelectorAll('.dimension')) {
            const area=dim.dataset.key==='area';
            dim.hidden=dim.disabled=area ? basis==='sides' : onlyArea;
            const range=field(dim.dataset.key+'Mode').value==='range';
            const labels=dim.querySelectorAll('label');
            labels[0].hidden=labels[1].hidden=!range;
            labels[2].querySelector('span').hidden=!range;
        }
        const change=byId('basis-change');
        change.textContent='';
        if (old && onlyArea && (filled(old.width)||filled(old.depth))) {
            change.textContent='Ao salvar, as medidas dos lados serão removidas.';
        } else if (old && basis==='sides' && filled(old.area) && savedBasis(old)!=='sides') {
            change.textContent='Ao salvar, a área informada será substituída pelo cálculo dos lados.';
        }
        change.hidden=!change.textContent;
    }
    function preview() {
        if(kind==='land' && editing?.boundary) {
            warning.hidden=byId('suite-bath').hidden=byId('room-offer').hidden=byId('live-capacity').hidden=true;
            return true;
        }
        syncMeasures();
        placement=bath=null;
        byId('room-offer').hidden=true;
        byId('suite-bath').hidden=kind!=='room' || field('type').value!=='Suíte';
        calculated=null;
        const live=byId('live-capacity');
        live.replaceChildren();
        live.hidden=true;
        submit.removeAttribute('aria-disabled');
        const info=byId('measure-info');
        info.hidden=true;
        info.textContent='';
        let msg='';
        const limits={};
        const invalid = text => { throw new Error(text); };
        function parse(key,area=false,zero=false) {
            const raw=field(key).value.trim().replace(',','.');
            if (!raw) return null;
            if (!(area?/^\d{1,7}(\.\d{1,6})?$/:/^\d{1,7}(\.\d{1,3})?$/).test(raw)) invalid('Use até 3 casas decimais em metros e 6 em m².');
            const [i,f='']=raw.split('.');
            const n=Number(i+f.padEnd(area?6:3,'0'));
            if ((!zero && !n) || n>(area?1e12:1e6)) invalid('Confira as medidas. Apenas recuos podem ser zero. Limite de 1.000 m por lado.');
            return n;
        }
        try {
            for (const dim of form.querySelectorAll('.dimension')) {
                const key=dim.dataset.key, area=key==='area';
                if (dim.disabled) {
                    limits[key]={min:null,max:null,value:null};
                    continue;
                }
                const range=field(key+'Mode').value==='range';
                const value=parse(key,area);
                const min=range?parse(key+'Min',area):value, max=range?parse(key+'Max',area):value;
                if (min!=null && max!=null && min>max) invalid('O mínimo não pode ultrapassar o máximo.');
                if (value!=null && (value<(min??0) || value>(max??Infinity))) invalid('A medida escolhida está fora da faixa.');
                limits[key]={min,max,value};
            }
            const {width:w,depth:d,area:a}=limits;
            const low=m=>chosen(m)??m.min??1, high=m=>chosen(m)??m.max??1000000;
            const actual=rect(limits);
            if (low(w)*low(d)>(chosen(a)??a.max??1e12) || high(w)*high(d)<low(a))
                invalid((actual?asNumber(actual,true)+' m²':'A combinação')+' não atende à área informada.');
            if (kind==='land') {
                const s=limits.setbacks={};
                for (const side of ['front','back','left','right']) s[side]=parse(side,false,true);
                if(s.left+s.right>=high(w) || s.front+s.back>=high(d)) invalid('Os recuos não deixam espaço disponível no terreno.');
                const free=available(limits);
                if (free) msg=' · '+asNumber(free[0]*free[1],true)+' m² após recuos';
            }
            calculated=actual;
            const figure=shape(limits,kind!=='room');
            if(kind==='room') {
                if(operation==='create' && measurementMode()==='sides' &&
                    field('widthMode').value==='fixed' && field('depthMode').value==='fixed' &&
                    (actual || (!w.value && !d.value))) {
                    offerPosition(current(model.houses,activeHouse),figure,Number(field('quantity').value));
                }
                if(!customBath) bathToggle.checked=!!actual && field('type').value==='Suíte';
                bathroomForm(limits,parse,invalid);
            }
            if(figure) {
                info.hidden=false;
                const symbol=miniature({name:field('label').value,bath,measures:limits},0,kind!=='room',false);
                const qualifier=actual?'Área calculada':chosen(a)?'Área · forma livre':kind==='room'?'Área mínima':'Área máxima';
                info.append(symbol,element('span','',qualifier),element('strong','',areaLabel(figure.area)+msg));
            }
            if (kind==='room' || (kind==='house' && editing?.rooms.length)) {
                const parent=kind==='room'?current(model.houses,activeHouse):editing;
                const other=kind==='room'?parent.rooms.filter(r=>r.id!==editing?.id):parent.rooms;
                const candidate={measures:kind==='room'?parent.measures:limits,rooms:other};
                const count=operation==='create'?Number(field('quantity').value):1;
                const quantity=Number.isInteger(count) && count>0 && count<=20?count:1;
                const added=kind==='room'?reserve(limits)*quantity:0;
                const remaining=budget(candidate).remaining;
                live.hidden=false;
                live.append(balance(candidate,added));
                const excess=added-remaining;
                if(excess>0 && (operation!=='edit' || excess>=-budget(parent).remaining)) {
                    invalid('Os cômodos excedem a área da construção em '+areaLabel(excess)+'.');
                }
            }
            warning.hidden=true;
            return true;
        } catch (e) {
            submit.setAttribute('aria-disabled','true');
            warning.textContent=e.message;
            warning.hidden=false;
            return false;
        }
    }
    function openEditor(key,op,item=null) {
        if (conflict) { error.scrollIntoView({block:'center'}); return; }
        kind=key;
        operation=op;
        editing=item;
        form.reset();
        submit.removeAttribute('aria-disabled');
        const remove=op==='delete',restore=op==='restore',create=op==='create';
        const room=key==='room',land=key==='land';
        const hide=(id,hidden)=>{
            const el=byId(id);
            el.hidden=hidden;
            if ('disabled' in el) el.disabled=hidden;
            else for (const control of el.querySelectorAll('input,select')) control.disabled=hidden;
        };
        hide('item-fields',remove||restore);
        hide('room-options',!room);
        hide('building-options',key!=='house');
        hide('quantity-label',!room||!create);
        const polygon=land && !!item?.boundary;
        modal.classList.toggle('lot-rename',polygon);
        hide('setbacks',!land || polygon);
        byId('setbacks').open=land && !polygon && !matchMedia('(max-width:760px)').matches;
        hide('revision-label',!restore);
        warning.hidden=true;
        const title=restore?'Histórico do projeto':(remove?'Excluir ':create?'Adicionar ':'Editar ')+labels[key];
        byId('plan-title').textContent=title;
        submit.textContent=remove?'Excluir':restore?'Restaurar revisão':create?'Adicionar '+labels[key]:'Salvar alterações';
        submit.classList.toggle('danger',remove);
        byId('confirm-text').textContent=remove?'Excluir “'+item.name+'”'+(key==='house'?' e todos os seus cômodos':'')+'?':
            restore?'A restauração inclui nome, descrição, anotações, construções e terrenos. O estado atual ficará no histórico.':'';
        if (restore) {
            field('previous').replaceChildren();
            for (const old of model.history) field('previous').add(new Option('Rev. '+old.revision+' · '+new Date(old.time*1000).toLocaleString('pt-BR'),old.revision));
        } else if (!remove) {
            field('label').value=item?.name ?? (room?'Quarto':key==='house'?('Construção '+(model.houses.length+1)):'Terreno '+(model.lands.length+1));
            field('buildingType').value=item?.buildingType??(item?'Construção':'');
            field('type').value=item?.type??'Quarto';
            resetBath(item);
            placeToggle.checked=false;
            form.querySelector('[data-key=width] legend').textContent=land?'Frente (m)':'Largura (m)';
            const basis=savedBasis(item?.measures);
            field('basis').value=basis==='area'?'area':'sides';
            limitArea.checked=basis==='both';
            autoArea=basis==='sides';
            if (item) {
                for (const k of ['width','depth','area']) {
                    if (k==='area' && basis==='sides') continue;
                    const d=item.measures[k];
                    field(k+'Mode').value=d.mode;
                    field(k).value=asNumber(d.value,k==='area');
                    if(d.mode==='range') {
                        field(k+'Min').value=asNumber(d.min,k==='area');
                        field(k+'Max').value=asNumber(d.max,k==='area');
                    }
                }
                if(land) for(const [side,value] of Object.entries(item.measures.setbacks)) field(side).value=asNumber(value);
            }
            preview();
        }
        modal.showModal();
        modal.scrollTop=0;
        if (remove || restore) form.querySelector('[data-dismiss]').focus();
        else if(room && create) field('type').focus();
        else field('label').select();
    }
    field('buildingType').addEventListener('focus',()=>field('buildingType').select());
    field('type').onchange=()=>{
        if(field('type').value==='Suíte' && !editing?.bath) customBath=false;
        preview();
        if(!field('label').value || [...field('type').options].some(o=>o.value===field('label').value)) field('label').value=field('type').value;
    };
    form.addEventListener('input',event=>{
        if (byId('item-fields').disabled) return;
        if(event.target===bathToggle) customBath=true;
        if(['bathW','bathH'].includes(event.target.name)) autoBath=false;
        if (event.target.closest('[data-key="area"]')) autoArea=false;
        if (event.target.name==='basis' && autoArea) {
            // Sugerir o produto ao mudar de modo. Uma área digitada fica intacta até fechar o diálogo.
            field('area').value=event.target.value==='area' ? asNumber(calculated,true) : '';
        }
        preview();
    });
    for(const b of form.querySelectorAll('[data-dismiss]')) b.onclick=()=>{ if(!submit.disabled) modal.close(); };
    modal.oncancel=e=>{if (submit.disabled) e.preventDefault();};
    byId('history').onclick=()=>openEditor(null,'restore');
    // Entre abas do mesmo navegador só trafega o número da revisão, nunca a planta.
    const updates=typeof BroadcastChannel==='function'?new BroadcastChannel('casaplanejada-'+notes.elements.id.value):null;
    let newer=0,writing=0;
    function checkRevision(){
        if(newer<=Number(notes.elements.revision.value) || document.hidden || !page.dataset.login ||
            conflict || writing || inFlight || note.value!==saved || document.querySelector('dialog[open]')) return;
        location.reload();
    }
    if(section==='land' && updates) {
        updates.onmessage=({data})=>{
            if(!Number.isSafeInteger(data)) return;
            newer=Math.max(newer,data);checkRevision();
        };
        document.addEventListener('visibilitychange',checkRevision);
        document.addEventListener('close',checkRevision,true);
    }
    function showSaved() {
        status.textContent='Salvo · rev. '+notes.elements.revision.value;
        byId('history').disabled=!model.history.length;
    }
    function failure(message) {
        status.textContent=conflict?'Conflito':'Não salvo';
        error.hidden=false;
        error.textContent=message;
        if (conflict) {
            const link=element('a','',' Reabrir projeto');
            link.href=location.pathname+location.search;
            error.append(link);
        }
        if (modal.open) { warning.textContent=message; warning.hidden=false; }
    }
    async function write(payload) {
        if (conflict) return false;
        status.textContent='Salvando…';
        writing++;
        error.hidden=true;
        try {
            const body=new URLSearchParams({...payload,mode:'workspace',id:notes.elements.id.value,section,
                revision:notes.elements.revision.value,csrf:notes.elements.csrf.value});
            const res=await fetch('/',{method:'POST',body,cache:'no-store',signal:AbortSignal.timeout(30000)});
            if ([401,403].includes(res.status)) { lockView(); return false; }
            const data=await res.json();
            if (!res.ok) {
                if (res.status===409) conflict=true;
                failure(data.message || 'Confira os dados e tente de novo.');
                return false;
            }
            if (!data.revision) throw new Error();
            notes.elements.revision.value=data.revision;
            model=data;
            if(section==='house' && payload.action==='plan') updates?.postMessage(Number(data.revision));
            showSaved();
            return true;
        } catch {
            failure('Não foi possível confirmar a gravação. Confira sua conexão antes de tentar novamente.');
            return false;
        } finally {writing--;}
    }
    function announce(text) {
        const group=element('div','toasts');
        const toast=element('div','toast');
        toast.dataset.kind='success';
        const icon=element('span','toast-icon','✓');
        const message=element('span','toast-text',text);
        message.setAttribute('role','status');
        const close=button('×','',()=>{});
        close.setAttribute('aria-label','Fechar aviso');
        toast.append(icon,message,close);
        group.append(toast);
        document.querySelector('.toasts')?.remove();
        document.body.append(group);
        startToast(toast);
    }
    async function flush() {
        clearTimeout(timer);
        if (inFlight && !await inFlight) return false;
        if (saved===note.value) return !conflict;
        if (inFlight) return flush();
        const text=note.value;
        inFlight=write({action:'note',note:text,...(section==='land'?{scope:noteHouse}:{house:noteHouse})});
        const ok=await inFlight;
        inFlight=null;
        if(!ok) return false;
        saved=text;
        if(!noteHouse) general=text;
        if(note.value!==saved) return flush();
        areaStatus.textContent='Anotações salvas';
        return true;
    }
    note.addEventListener('input',()=>{
        if (conflict) return;
        clearTimeout(timer);
        status.textContent='Alterações pendentes';
        areaStatus.textContent=note.value.length+' / 4.000';
        timer=setTimeout(async()=>{ if(await flush()) showSaved(); },900);
    });
    notes.onsubmit=async e=>{e.preventDefault(); if(await flush()) announce('Anotações salvas.');};
    form.onsubmit=async e=>{
        e.preventDefault();
        if (submit.disabled) return;
        if (!byId('item-fields').disabled && !preview()) {
            warning.scrollIntoView({block:'nearest'});
            return;
        }
        submit.disabled=true;
        try {
            if (!await flush()) return;
            const payload={...Object.fromEntries(new FormData(form)),action:'plan',op:operation,kind:kind??'',
                house:activeHouse??'',item:editing?.id??''};
            if (!byId('item-fields').disabled) payload.basis=measurementMode();
            if(kind==='house' && !byId('item-fields').disabled && !payload.buildingType?.trim()) payload.buildingType='Construção';
            if(kind==='room' && !byId('item-fields').disabled) {
                payload.bath=bath?JSON.stringify(bath):'';
                if(placement) payload.placement=JSON.stringify(placement);
            }
            if (!await write(payload)) return;
            if (operation==='restore') {submit.disabled=false; location.reload();return;}
            if (operation==='create') {
                if (kind==='house') activeHouse=model.houses.at(-1).id;
                if (kind==='land') activeLand=model.lands.at(-1).id;
            }
            modal.close();
            draw();
            announce(operation==='delete'?'Exclusão concluída.':'Projeto salvo.');
        } finally {submit.disabled=false;}
    };
    document.querySelectorAll('.areas a,.planner-top a').forEach(link=>link.addEventListener('click',async e=>{
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (conflict || await flush()) location.assign(link.href);
    }));
    window.addEventListener('beforeunload',e=>{
        if (!page.dataset.login || (saved===note.value && !inFlight && !submit.disabled && !useStandard.disabled)) return;
        e.preventDefault();
        e.returnValue=true;
    });
    draw();
    showSaved();
    if(section==='house' && query.has('construcao')) {
        const id=query.get('construcao'),h=model.houses.find(item=>item.id===id);
        if(id==='nova') openEditor('house','create');
        else if(h) openEditor('house','edit',h);
        const url=new URL(location.href);url.searchParams.delete('construcao');history.replaceState(null,'',url);
    }
}

// A mesma projeção do editor, apenas com dados fictícios em milímetros.
function examplePlan() {
    const size = (w, h) => ({width:{value:w}, depth:{value:h}});
    const annex = (id,name,w,h) => ({id,name,measures:size(w,h)});
    const room = (id,name,index,x,y,w,h,fill) =>
        ({id,name,index,x,y,w,h,turn:false,free:false,colors:[fill,'#235645']});
    const opening = (id,kind,side,offset,width) => ({id,kind,side,offset,width,bath:false});
    const home = {...annex('house','Casa',10000,10000),wall:150,
        plan:[
            room('a','Quarto',0,150,150,3600,4000,'#e4dcf4'),
            room('b','Banho',1,3900,150,2200,4000,'#d4eeef'),
            room('c','Quarto',2,6250,150,3600,4000,'#e4dcf4'),
            room('d','Cozinha',3,150,4300,3600,5550,'#fae3c8'),
            room('e','Sala e jantar',4,3900,4300,5950,5550,'#fff4dc')
        ],openings:[
            opening('a','window','n',900,1800),opening('c','window','n',900,1800),
            opening('b','window','n',700,800),opening('b','door','s',1050,850),
            opening('a','door','s',2450,900),opening('c','door','s',250,900),
            opening('d','passage','e',50,3200),opening('d','slideDoor','w',1500,2100),
            opening('e','window','e',1250,2000),opening('e','door','s',4250,1000),
            opening('e','window','s',800,2200),opening('d','window','s',900,1800)
        ]};
    const items = [home,annex('leisure','Lazer',4500,3500),
        annex('gym','Academia',4500,3000),annex('garage','Garagem',4500,5000)];
    const place = (id,x,y) => ({id,x,y,turn:false});
    const lot = {name:'Terreno',boundary:[[0,0,1000],[18000,0,1000],[18000,16000,2000],[0,16000,1000]],
        measures:{setbacks:{}},buildings:[place('house',7000,2000),place('leisure',1000,1000),
            place('gym',1000,5000),place('garage',1000,9000)]};
    return {lot,items,size,place};
}

// Não recebe parâmetros da URL, do usuário ou do editor. Cada abertura cria outra cena.
function exampleTour() {
    const {lot,items}=examplePlan();
    const [home,leisure,gym,garage]=items;
    // Começar na sala e manter os índices de piso e as referências da planta.
    home.plan.unshift(home.plan.pop());
    home.plan.find(r=>r.id==='a').name='Quarto 1';
    home.plan.find(r=>r.id==='c').name='Quarto 2';
    home.floor={saved:true}; // Planta definida, sem sugestão de distribuição.
    home.skins=[{id:'d',side:'e',mode:'half',height:1100}];
    leisure.canopy=true;
    gym.skins=['e','s'].map(side=>({id:'frame',side,mode:'glass'}));
    gym.openings=[{id:'frame',side:'e',kind:'glassSlide',offset:1000,width:1500}];
    garage.openings=[
        {id:'frame',side:'s',kind:'gateSection',offset:550,width:3400},
        {id:'frame',side:'e',kind:'passage',offset:400,width:3800}
    ];
    return {lot,items};
}

function showExample(host) {
    const {lot,items,size,place}=examplePlan();
    const sample = host.querySelector('.sample');
    const buttons = sample.querySelectorAll('button[aria-pressed]');
    function render(detail) {
        const land = detail ? {name:'Planta da casa',measures:{...size(10000,10000),setbacks:{}},
            buildings:[place('house',0,0)]} : lot;
        const svg = window.Casa2D.terrain.thumbnail(land,items,true);
        sample.querySelector('.drawing').replaceChildren(svg);
        buttons.forEach((button,i) => button.setAttribute('aria-pressed',String(Boolean(i) === detail)));
        sample.querySelector('p').textContent = detail
            ? 'Casa de 100 m² · Portas e janelas na planta'
            : 'Lote de 288 m² · As faixas em bege indicam os recuos.';
    }
    render(false);
    buttons.forEach((button,i) => button.addEventListener('click',() => render(Boolean(i))));
    host.querySelector('.illustration').remove();
    sample.hidden = false;
}
const exampleHost = document.querySelector('[data-example]');
if (exampleHost && !page.dataset.login) {
    const demo=document.getElementById('tour');
    if (demo?.showModal) {
        demo.querySelector('#tour-title').textContent='Casa de exemplo';
        demo.querySelector('#tour-close').setAttribute('aria-label','Fechar visita e voltar à página inicial');
        for (const button of document.querySelectorAll('[data-demo-tour]')) {
            button.addEventListener('click',()=>presentTour(demo,exampleTour));
            button.hidden=false;
        }
    }
    if (window.Casa2D) showExample(exampleHost);
}
