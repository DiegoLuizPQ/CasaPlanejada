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
    const labels = {house:'casa',land:'terreno',room:'cômodo'};
    const types = {house:'Casa',land:'Terreno',room:'Cômodo'};
    let model = JSON.parse(panel.dataset.model);
    delete panel.dataset.model;
    let activeHouse,activeLand,turn=false,editing,operation,kind,timer,inFlight,conflict=false;
    let saved = note.value;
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
        for (const item of items) select.add(new Option(item.name,item.id,false,item.id===selected.id));
        select.onchange=()=>{
            if(key==='house') activeHouse=select.value;
            else activeLand=select.value;
            draw();
        };
        return select;
    }
    const current = (items,id)=>items.find(item=>item.id===id) ?? items[0];
    const add = key=>button('+ '+({house:'Nova casa',room:'Cômodo',land:'Novo terreno'}[key]),'button small',()=>openEditor(key,'create'));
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
        put(key==='land'?'Frente':'Largura',metric(m.width));
        put('Profundidade',metric(m.depth));
        put(key==='land'?'Área total':'Área externa',areaText(m));
        card.append(head,grid);
        if (key==='land') {
            const s=m.setbacks;
            const text=['Frente','Fundos','Esquerda','Direita'].map((label,i)=>{
                const value=s[['front','back','left','right'][i]];
                return label+' '+(value==null?'a definir':asNumber(value)+' m');
            });
            card.append(element('p','setback-line','Recuos · '+text.join('  /  ')));
            const free=available(m);
            card.append(element('p','usable',free ?
                'Faixa disponível de '+asNumber(free[0])+' × '+asNumber(free[1])+' m · '+asNumber(free[0]*free[1],true)+' m²' :
                'Preencha as duas medidas e os quatro recuos para ver o espaço disponível. Use 0 onde não houver recuo.'));
        }
        panel.append(card);
    }
    function rooms(house) {
        const bar=element('div','plan-row room-bar');
        bar.append(element('h2','', 'Cômodos ('+house.rooms.length+')'),add('room'));
        panel.append(bar);
        if (!house.rooms.length) {
            panel.append(element('p','quiet','Adicione os ambientes agora e defina as medidas quando quiser.'));
            return;
        }
        const list=element('ul','room-list');
        let total=0,defined=0,minimum=0;
        for (const room of house.rooms) {
            const m=room.measures;
            const li=element('li');
            const identity=element('div','room-identity');
            identity.append(element('strong','',room.name));
            if (room.name!==room.type) identity.append(element('small','',room.type));
            li.append(identity);
            for (const [label,value] of [['Largura',metric(m.width)],['Profundidade',metric(m.depth)],['Área',areaText(m)]]) {
                const cell=element('div','room-value');
                cell.append(element('small','',label),element('span','',value));
                li.append(cell);
            }
            li.append(dropdown(room,'room'));
            list.append(li);
            const area=rect(m) ?? chosen(m.area);
            if (area) {total+=area; defined++;}
            minimum+=Math.max(m.area.min??0,(m.width.min??0)*(m.depth.min??0));
        }
        const h=house.measures;
        const max=Math.min(h.area.max??Infinity,(h.width.max??Infinity)*(h.depth.max??Infinity));
        const chosenHouse=rect(h) ?? chosen(h.area);
        panel.append(list,element('p','room-total','Área interna definida · '+asNumber(total,true)+' m² ('+defined+' de '+house.rooms.length+' cômodos)'));
        if(minimum>max) panel.append(element('p','plan-error','A soma mínima dos cômodos ultrapassa a área máxima da casa em '+asNumber(minimum-max,true)+' m².'));
        else if(chosenHouse && total>chosenHouse) panel.append(element('p','plan-error','Os cômodos com área definida já ultrapassam a área escolhida da casa em '+asNumber(total-chosenHouse,true)+' m².'));
        else panel.append(element('small','quiet','Soma preliminar, sem paredes nem circulação adicional.'));
    }
    function comparison(house,land) {
        panel.append(element('h2','','Comparar medidas'));
        if (!house || !land) {
            panel.append(element('p','quiet','Cadastre uma casa e um terreno para comparar as medidas externas.'));
            return;
        }
        const row=element('div','compare-row');
        for(const [key,items,item] of [['house',model.houses,house],['land',model.lands,land]]) {
            const label=element('label','',types[key]);
            label.append(picker(key,items,item));
            row.append(label);
        }
        const rotate=button(turn?'Giro de 90°':'Girar 90°','secondary',()=>{turn=!turn; draw();});
        rotate.setAttribute('aria-pressed',String(turn));
        row.append(rotate);
        panel.append(row);
        const free=available(land.measures),m=house.measures;
        let w=chosen(m.width),d=chosen(m.depth);
        if (turn) [w,d]=[d,w];
        if(!free || !w || !d) {
            panel.append(element('p','quiet','Ainda inconclusivo. Defina largura, profundidade e recuos. Para uma faixa, informe o valor escolhido.'));
            return;
        }
        const shortages=[];
        if(w>free[0]) shortages.push(asNumber(w-free[0])+' m de largura');
        if(d>free[1]) shortages.push(asNumber(d-free[1])+' m de profundidade');
        panel.append(element('p','quiet','Casa de '+asNumber(w)+' × '+asNumber(d)+' m · espaço disponível de '+asNumber(free[0])+' × '+asNumber(free[1])+' m'));
        panel.append(element('p',shortages.length?'plan-error':'usable',shortages.length ?
            'Não cabe nesta orientação. Falta '+shortages.join(' e ')+'.':'O contorno cabe nesta orientação.'));
        panel.append(element('small','quiet','Comparação preliminar de retângulos. A distribuição interna, obstáculos e normas locais ainda precisam de avaliação.'));
    }
    function draw() {
        panel.replaceChildren();
        const house=current(model.houses,activeHouse),land=current(model.lands,activeLand);
        activeHouse=house?.id;
        activeLand=land?.id;
        if (section==='study') return comparison(house,land);
        const item=section==='house'?house:land;
        const items=section==='house'?model.houses:model.lands;
        if (!item) {
            const empty=element('div','start-plan');
            empty.append(element('h2','',section==='house'?'Como você imagina sua casa?':'Qual terreno você quer estudar?'),
                element('p','quiet',section==='house'?'Comece pelos cômodos. As medidas podem ficar para depois.':'Cadastre um lote por vez para comparar alternativas.'),add(section));
            panel.append(empty);
            return;
        }
        const bar=element('div','plan-row picker-bar');
        bar.append(picker(section,items,item),add(section));
        panel.append(bar);
        summary(item,section);
        if (section==='house') rooms(item);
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
        const land=kind==='land';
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
        byId('basis-hint').textContent=onlyArea ?
            'Informe a área em m² ou uma faixa. Os lados ficam livres.' :
            'Informe '+(land?'frente':'largura')+' e profundidade. A área é calculada automaticamente.';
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
        syncMeasures();
        calculated=null;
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
            if (actual) {
                info.hidden=false;
                info.append(element('span','','Área calculada'),element('strong','',asNumber(actual,true)+' m²'+msg));
            } else if (kind==='land' && measurementMode()==='area') {
                info.hidden=false;
                info.textContent='Para calcular o espaço após os recuos, defina os lados do terreno.';
            }
            warning.hidden=true;
            return true;
        } catch (e) {
            byId('measure-info').textContent='';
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
        hide('quantity-label',!room||!create);
        hide('setbacks',!land);
        hide('revision-label',!restore);
        warning.hidden=true;
        const title=restore?'Histórico do projeto':(remove?'Excluir ':create?'Adicionar ':'Editar ')+labels[key];
        byId('plan-title').textContent=title;
        submit.textContent=remove?'Excluir':restore?'Restaurar revisão':create?'Adicionar '+labels[key]:'Salvar alterações';
        submit.classList.toggle('danger',remove);
        byId('confirm-text').textContent=remove?'Excluir “'+item.name+'”'+(key==='house'?' e todos os seus cômodos':'')+'?':
            restore?'A restauração inclui nome, descrição, anotações, casas e terrenos. O estado atual ficará no histórico.':'';
        if (restore) {
            field('previous').replaceChildren();
            for (const old of model.history) field('previous').add(new Option('Rev. '+old.revision+' · '+new Date(old.time*1000).toLocaleString('pt-BR'),old.revision));
        } else if (!remove) {
            field('label').value=item?.name ?? (room?'Quarto':key==='house'?(model.houses.length?'Casa '+(model.houses.length+1):'Minha casa'):'Terreno '+(model.lands.length+1));
            field('type').value=item?.type??'Quarto';
            byId('measure-help').textContent=land?'Frente × profundidade':room?'Espaço interno livre':'Contorno externo';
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
    field('type').onchange=()=>{
        if(!field('label').value || [...field('type').options].some(o=>o.value===field('label').value)) field('label').value=field('type').value;
    };
    form.addEventListener('input',event=>{
        if (byId('item-fields').disabled) return;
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
            showSaved();
            return true;
        } catch {
            failure('Não foi possível confirmar a gravação. Confira sua conexão antes de tentar novamente.');
            return false;
        }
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
        inFlight=write({action:'note',note:text});
        const ok=await inFlight;
        inFlight=null;
        if(!ok) return false;
        saved=text;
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
        if (submit.disabled || (!byId('item-fields').disabled && !preview())) return;
        submit.disabled=true;
        try {
            if (!await flush()) return;
            const payload={...Object.fromEntries(new FormData(form)),action:'plan',op:operation,kind:kind??'',
                house:activeHouse??'',item:editing?.id??''};
            if (!byId('item-fields').disabled) payload.basis=measurementMode();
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
        if (!page.dataset.login || (saved===note.value && !inFlight && !submit.disabled)) return;
        e.preventDefault();
        e.returnValue=true;
    });
    draw();
    showSaved();
}
