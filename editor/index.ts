import {editItems} from './itens-painel';
import {fixtureSVG} from './itens';
import {editFinish,finishesSVG} from './acabamento';
import {terrain} from './terrain';
import {openingPreview} from './preview';
import {labelPosition} from './labels';
import {editOpenings} from './openings';
import {conflicts,settle} from './placement';
import {suggest,standard,bathroom} from './suggestions';
import {resizeAt,type Corner,bathLocal,bathRect,moveBath,labelSpace,orientBath,align,box,meters,parseLength,measureProblem,problem,rects,type Layout,type Options,type Rect,type XY} from './geometry';
import {View} from './view';

let shutdown=()=>{};
// Preferência só desta página. Não faz parte do documento do projeto.
let expanded:boolean|undefined;
function open(opt:Options) {
    const dlg=document.querySelector<HTMLDialogElement>('#floor-editor')!;
    if(dlg.open) return;
    const events=new AbortController(),opts={signal:events.signal};
    const el=(id:string)=>dlg.querySelector<HTMLElement>('#ed-'+id)!;
    const btn=(id:string)=>el(id) as HTMLButtonElement;
    const input=(id:string)=>el(id) as HTMLInputElement;
    const click=(id:string,action:()=>void)=>el(id).addEventListener('click',action,opts);
    const enabled=(id:string)=>el(id).getAttribute('aria-pressed')==='true';
    const toggle=(id:string,on:boolean)=>el(id).setAttribute('aria-pressed',String(on));
    const host=el('surface') as HTMLDivElement,picker=el('rooms') as HTMLSelectElement;
    const frame:Rect|null=opt.frame && !opt.site && !opt.land
        ?{...opt.frame,id:'frame',x:0,y:0,turn:false}:null;
    const rooms=new Map(opt.rooms.map(r=>[r.id,r]));
    let state=opt.initial,trial:Layout|null=null,invalid='';
    // Somente "valid" pode ir para a fila de gravação. Um arranjo provisório
    // vira uma única alteração no histórico quando todos os blocos couberem.
    let valid=state;
    const pending=()=>state!==valid;
    const drafts:Layout[]=[];
    const pointers=new Map<number,XY>();
    const grace=15000;
    let countdown=0,deadline=0;
    const adjust=btn('adjust');
    const seconds=adjust.querySelector('span')!;
    const waiting=opt.rooms.find(o=>!state.places.some(p=>p.id===o.id));
    let selected=waiting?.id??opt.rooms[0]?.id??'';
    let bathSelected=false;
    const past:Layout[]=[],future:Layout[]=[];
    const resized=new Set<string>();
    let sent=JSON.stringify(state),task:Promise<boolean>|null=null;
    let timer=0,messageTimer=0,leaving=false;
    const dirty=()=>sent!==JSON.stringify(valid);
    const step=()=>Number(input('step').value);
    const list=(layout=state)=>rects(layout,rooms);
    const current=()=>list().find(r=>r.id===selected);
    const target=(r=current())=>bathSelected && r?.bath?bathRect(r):r;
    const canResize=()=>!enabled('pan') && (bathSelected || !!rooms.get(selected)?.resize);
    const view=new View(host,opt,()=>{
        const rectangles=list(trial??state);
        const bad=trial || pending()?conflicts(rectangles,opt.frame,state.wall):new Set<string>();
        if(invalid) bad.add(selected);
        return {rectangles,fixtures:document.documentElement.hasAttribute('data-show-fixtures')?state.fixtures:undefined,
            skins:state.skins,canopy:state.canopy,wall:state.wall,selected,bathSelected,bad,openings:state.openings??[],
            handle:canResize(),grid:enabled('grid')?step():0,
            dims:enabled('dims'),dragging:!!trial};
    },el('fit'));

    function feedback(text='') {
        clearTimeout(messageTimer);
        el('msg').hidden=!text;
        el('msg').textContent=text;
        if(text) messageTimer=window.setTimeout(()=>el('msg').hidden=true,3000);
    }
    // Enviar uma revisão de cada vez, incluindo a medida original depois de um desfazer.
    async function drain() {
        try {
            while(dirty() && !events.signal.aborted) {
                const snapshot=valid;
                const json=JSON.stringify(snapshot);
                const sizes=[...resized].map(id=>{
                    const b=box(rooms.get(id)!,snapshot)!;
                    return {id,width:b.w,depth:b.h,unlock:true as const};
                });
                await opt.save({...snapshot,sizes});
                sent=json;
            }
            el('fail').hidden=true;
            el('status').textContent='Salvo';
            return true;
        } catch(e) {
            el('fail').querySelector('span')!.textContent=e instanceof Error?e.message:'Falha ao salvar.';
            el('fail').hidden=false;
            el('status').textContent='Não salvo';
            return false;
        }
    }
    function persist() {
        clearTimeout(timer);
        if(!task) task=drain().finally(()=>task=null);
        return task;
    }
    function refresh() {
        trial=null;invalid='';
        const r=current(),room=rooms.get(selected);
        if(!r?.bath) bathSelected=false;
        const active=target(r);
        const options=opt.rooms.flatMap(o=>{
            const placed=state.places.some(p=>p.id===o.id);
            const label=(o.index+1)+'. '+o.name;
            const entries=[new Option(label+(placed?'':o.box?' · Fora':' · Sem medidas'),o.id)];
            if(placed && o.bath) entries.push(new Option('Banho · '+label,'bath:'+o.id));
            return entries;
        });
        const count=opt.rooms.length-state.places.length;
        const group=opt.site?'Construções':'Cômodos';
        const placeholder=count?group+' · '+count+' fora':group+' ('+opt.rooms.length+')';
        picker.replaceChildren(new Option(frame?'Contorno da construção':placeholder,''),...options);
        picker.value=bathSelected?'bath:'+selected:selected;
        picker.disabled=!options.length;
        el('selection').hidden=!room;
        el('actions').hidden=!room?.box;
        el('items').hidden=!!opt.site||opt.land;
        el('items').textContent='Itens fixos'+(state.fixtures?.length?' · '+state.fixtures.length:'');
        el('finish').hidden=!frame;
        el('finish').textContent=state.canopy?'Aberta · colunas e teto':state.skins?.length?'Paredes e cobertura · '+state.skins.length:'Paredes e cobertura';
        el('openings').hidden=!!state.canopy || !(r || (!selected && frame)) || !!opt.site || opt.land;
        el('apply').textContent=r?'Aplicar':'Posicionar';
        el('rotate').hidden=el('remove').hidden=!r || bathSelected;
        const b=active??(room && box(room,state));
        el('measures').textContent=b?(b.free?'≈ ':'')+meters(b.w)+' × '+meters(b.h)+' m':'Sem medidas';
        input('x').value=meters(active?.x??state.wall);
        input('y').value=meters(active?.y??state.wall);
        input('gap').value=String(state.wall/10).replace('.',',');
        btn('undo').disabled=!past.length && !pending();
        btn('redo').disabled=!future.length || pending();
        adjust.hidden=!pending();
        el('status').hidden=pending();
        host.classList.remove('ed-resizing','ed-reverse');
        view.indicate(null);
        host.classList.toggle('ed-panning',enabled('pan'));
        view.redraw();
    }
    function choose(id:string,bath=false) {
        selected=id;bathSelected=bath;feedback();refresh();
    }
    // A contagem só corre em repouso. Inclui os controles fora do canvas.
    const held=new Set<number>(),keys=new Set<string>();
    function tick() {
        clearTimeout(countdown);
        if(!pending() || events.signal.aborted) return;
        if(pointers.size || held.size || keys.size) {
            seconds.textContent=grace/1000+' s';
            return;
        }
        const left=deadline-performance.now();
        if(left<=0) {resolvePending();return;}
        seconds.textContent=Math.ceil(left/1000)+' s';
        countdown=window.setTimeout(tick,Math.min(left,1000));
    }
    function restart() {
        if(!pending()) return;
        deadline=performance.now()+grace;
        tick();
    }
    const activity={...opts,capture:true,passive:true};
    dlg.addEventListener('pointerdown',e=>{
        if(!(e.target instanceof HTMLSelectElement)) held.add(e.pointerId);
        restart();
    },activity);
    for(const event of ['pointerup','pointercancel','lostpointercapture'] as const)
        window.addEventListener(event,e=>{if(held.delete(e.pointerId)) restart();},activity);
    // Um seletor nativo pode consumir o pointerup ou o keyup do navegador.
    dlg.addEventListener('pointermove',e=>{
        if(!e.buttons) held.delete(e.pointerId);
        restart();
    },activity);
    dlg.addEventListener('change',e=>{
        if(e.target instanceof HTMLSelectElement) {held.clear();keys.clear();}
        restart();
    },activity);
    dlg.addEventListener('keydown',e=>{keys.add(e.code);restart();},activity);
    window.addEventListener('keyup',e=>{if(keys.delete(e.code)) restart();},activity);
    window.addEventListener('blur',()=>{held.clear();keys.clear();restart();},opts);
    for(const event of ['wheel','scroll','click','input','focusin'] as const)
        dlg.addEventListener(event,restart,activity);
    function update(next:Layout) {
        clearTimeout(countdown);
        drafts.length=0;
        state=valid=next;
        feedback();refresh();
        el('status').textContent='Salvando…';
        clearTimeout(timer);
        timer=window.setTimeout(persist,450);
    }
    function accept(next:Layout) {
        if(JSON.stringify(valid)===JSON.stringify(next)) {
            clearTimeout(countdown);
            drafts.length=0;
            state=valid;
            feedback();refresh();
            return;
        }
        for(const size of next.sizes) resized.add(size.id);
        past.push(valid);
        if(past.length>80) past.shift();
        future.length=0;
        update(next);
    }
    function resolvePending() {
        if(!pending() || leaving || pointers.size) return;
        const resolved=settle(state,valid,opt,rooms);
        const restored=JSON.stringify(resolved)===JSON.stringify(valid);
        accept(resolved);
        feedback(restored?'Última posição válida restaurada.':'Posições ajustadas.');
    }
    click('adjust',resolvePending);
    function commit(next:Layout,action:'place'|'resize'|'other'='other') {
        if(leaving) return;
        const error=problem(next,opt,rooms);
        if(!error) {accept(next);return;}
        // Nunca aceitar medidas inválidas. Um conflito em outro cômodo já
        // estacionado não impede uma alteração válida no bloco selecionado.
        const bad=conflicts(list(next),opt.frame,next.wall);
        if(measureProblem(next,opt,rooms) || (action==='resize' && bad.has(selected)) ||
            (action==='other' && !pending())) {
            refresh();feedback(error);return;
        }
        if(JSON.stringify(state)!==JSON.stringify(next)) {
            if(pending()) drafts.push(state);
            if(drafts.length>80) drafts.shift();
            state=next;
        }
        feedback();refresh();restart();
    }
    function back(from:Layout[],to:Layout[]) {
        if(leaving) return;
        if(pending()) {
            if(from!==past) return;
            state=drafts.pop()??valid;
            feedback();refresh();restart();
            return;
        }
        if(!from.length) return;
        to.push(valid);update(from.pop()!);
    }
    function bathLayout(change:Layout['bathMoves'][number]) {
        const before=state.bathMoves.find(b=>b.id===change.id);
        if(!before || (before.x===change.x && before.y===change.y && before.w===change.w && before.h===change.h))
            return state;
        return {...state,bathMoves:state.bathMoves.map(b=>b===before?change:b)};
    }
    function position(x:number,y:number,turn=current()?.turn??false) {
        const suite=current();
        if(bathSelected && suite?.bath)
            return bathLayout(bathLocal(suite,{...suite.bath,x:x-suite.x,y:y-suite.y}));
        const p={id:selected,x,y,turn};
        const places=suite?state.places.map(v=>v.id===selected?p:v):[...state.places,p];
        return {...state,places};
    }
    function resize(r:Rect,{x,y,w,h}:XY & {w:number,h:number}) {
        if(w===r.w && h===r.h) return state;
        const size={id:r.id,width:r.turn?h:w,depth:r.turn?w:h,unlock:true as const};
        return {...position(x,y,r.turn),sizes:[...state.sizes.filter(v=>v.id!==r.id),size]};
    }
    async function finish(edit?:string,discard=false) {
        if(leaving) return;
        if(pointers.size) return;
        if(!discard) resolvePending();
        leaving=true;
        if(!discard && !await persist()) {leaving=false;return;}
        if(events.signal.aborted) return;
        shutdown();
        opt.close(edit);
    }
    click('done',()=>finish());
    click('retry',()=>persist());
    click('discard',()=>{
        if(!task && confirm('Descartar as alterações ainda não confirmadas?')) void finish(undefined,true);
    });
    click('add',()=>finish('new'));
    click('edit',()=>finish(selected));
    click('frame',()=>finish('frame'));
    click('undo',()=>back(past,future));
    click('redo',()=>back(future,past));
    click('items',()=>{
        if(pending()) return feedback('Ajuste as posições antes de editar os itens fixos.');
        if(!list().length) return feedback('Posicione um cômodo na planta primeiro.');
        editItems(state,list(),rooms,selected,bathSelected,next=>commit(next));
    });
    click('finish',()=>{
        if(pending()) return feedback('Ajuste as posições antes de editar as paredes.');
        if(frame) editFinish(state,frame,list(),rooms,selected,next=>commit(next));
    });
    click('openings',()=>{
        if(pending()) return feedback('Ajuste as posições antes de editar as aberturas.');
        const r=selected?current():frame;
        if(!r || opt.site || opt.land) return;
        editOpenings(target(r)!,bathSelected,r.turn,state.openings??[],openings=>commit({...state,openings}));
    });
    click('rotate',()=>{
        const r=current();
        if(r && !bathSelected) commit(position(r.x,r.y,!r.turn),'place');
    });
    click('remove',()=>!bathSelected && commit({...state,places:state.places.filter(p=>p.id!==selected)}));
    click('in',()=>view.zoom(1.25));
    click('out',()=>view.zoom(.8));
    click('fit',()=>view.fit());
    for(const id of ['grid','dims','pan','snap']) {
        toggle(id,id!=='pan');
        click(id,()=>{
            toggle(id,!enabled(id));
            refresh();
        });
    }
    picker.addEventListener('change',()=>{
        toggle('pan',false);
        choose(picker.value.replace(/^bath:/,''),picker.value.startsWith('bath:'));
    },opts);
    document.addEventListener('casa:fixture-visibility',()=>view.redraw(),opts);
    el('step').addEventListener('change',()=>view.redraw(),opts);
    el('coords').addEventListener('submit',e=>{
        e.preventDefault();
        const coordinate=(value:string)=>{
            const s=value.trim();
            return s.startsWith('-')?-parseLength(s.slice(1)):parseLength(s);
        };
        const x=coordinate(input('x').value),y=coordinate(input('y').value);
        if(!Number.isFinite(x+y)) return feedback('Use metros com até três casas decimais.');
        if(selected && rooms.get(selected)?.box) commit(position(x,y),'place');
    },opts);
    el('walls').addEventListener('submit',e=>{
        e.preventDefault();
        const wall=opt.site?0:parseLength(input('gap').value,true);
        if(!(wall>=0 && wall<=500)) return feedback('Use de 0 a 50 cm com até uma casa decimal.');
        const items=opt.rooms.flatMap(room=>{
            const b=box(room,state);
            return b?[{...b,id:room.id,area:b.w*b.h}]:[];
        });
        const places=opt.arrange(items,wall);
        const warning=places.length<items.length?' Ficarão de fora '+(items.length-places.length)+(opt.site?' construção(ões).':' cômodo(s).'):'';
        if(state.places.length && !confirm('Reorganizar os cômodos automaticamente?'+warning)) return;
        commit({...state,wall,places});
        view.fit();
    },opts);
    dlg.addEventListener('cancel',e=>{e.preventDefault();void finish();},opts);
    window.addEventListener('beforeunload',e=>{
        if(pending()||dirty()||task) {e.preventDefault();e.returnValue=true;}
    },opts);
    dlg.addEventListener('keydown',e=>{
        if(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
        if((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='z') {
            e.preventDefault();btn(e.shiftKey?'redo':'undo').click();return;
        }
        const r=target();
        if(!r || !e.key.startsWith('Arrow')) return;
        e.preventDefault();
        const n=e.shiftKey?1:step();
        const dx=e.key==='ArrowLeft'?-n:e.key==='ArrowRight'?n:0;
        const dy=e.key==='ArrowUp'?-n:e.key==='ArrowDown'?n:0;
        commit(position(r.x+dx,r.y+dy),'place');
    },opts);

    // Um ponteiro move o bloco ou a câmera. Dois ponteiros sempre controlam a câmera.
    let drag:{start:XY,anchor:XY,r?:Rect,resize:Corner|null,bath:boolean,moved:boolean,cycle?:string,reveal?:Corner|null}|null=null;
    function local(e:MouseEvent) {
        const b=host.getBoundingClientRect();
        return {x:e.clientX-b.left,y:e.clientY-b.top};
    }
    function cursor(corner:Corner|null) {
        host.classList.toggle('ed-resizing',!!corner);
        host.classList.toggle('ed-reverse',corner==='ne' || corner==='sw');
    }
    function hover(p:XY) {
        const item=target();
        const corner=canResize()?view.nearCorner(item,p,false):null;
        view.indicate(corner);
        cursor(corner && view.onGrip(item,p,corner)?corner:null);
    }
    dlg.addEventListener('pointerdown',e=>{
        if(!host.contains(e.target as Node)) {view.indicate(null);cursor(null);}
    },opts);
    function pinch() {
        const [a,b]=pointers.values();
        return {mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
    }
    host.addEventListener('wheel',e=>{
        e.preventDefault();
        if(!pointers.size) {
            view.zoom(Math.exp(Math.max(-.5,Math.min(.5,-e.deltaY*.002))),local(e));
            hover(local(e));
        }
    },{...opts,passive:false});
    host.addEventListener('pointerdown',e=>{
        if(e.button!==0 && e.button!==1) return;
        host.focus({preventScroll:true});
        host.setPointerCapture(e.pointerId);
        const start=local(e);
        pointers.set(e.pointerId,start);
        if(pointers.size>1) {drag=null;refresh();return;}
        const anchor=view.world(start),{x,y}=anchor;
        const active=current();
        const pan=enabled('pan') || e.button===1 || start.x<26 || start.y<26;
        // O gesto fica definido no primeiro contato, antes de mudar a seleção.
        const touch=e.pointerType!=='mouse',item=target(active);
        const near=!pan && canResize()?view.nearCorner(item,start,touch):null;
        const handle=near && (!touch || view.corner===near) && view.onGrip(item,start,near)?near:null;
        // Um toque no centro do banheiro seleciona o banheiro mesmo com pouco zoom.
        const inner=active?.bath;
        const inBath=active && inner && !bathSelected &&
            Math.abs(x-active.x-inner.x-inner.w/2)<inner.w/4 &&
            Math.abs(y-active.y-inner.y-inner.h/2)<inner.h/4;
        const reveal=touch && near && !handle && !inBath?near:null;
        // Arrastar pega o bloco visível. Um toque sem arraste alterna os sobrepostos.
        const hits=pan?[]:list().filter(o=>x>=o.x && x<o.x+o.w && y>=o.y && y<o.y+o.h);
        const index=hits.findIndex(o=>o.id===selected);
        const r=handle?active:index<0?hits.at(-1):hits[index];
        const cycle=!handle && hits.length>1 && index>=0?hits[(index+1)%hits.length].id:undefined;
        const b=r?.bath;
        const bath=handle?bathSelected:!!(r && b && x>=r.x+b.x && x<r.x+b.x+b.w && y>=r.y+b.y && y<r.y+b.y+b.h);
        if(r && !reveal) choose(r.id,bath);
        view.indicate(handle);
        cursor(handle);
        drag={start,anchor,r,resize:handle,bath,moved:false,cycle,reveal};
    },opts);
    host.addEventListener('pointermove',e=>{
        if(!pointers.has(e.pointerId)) {
            if(!pointers.size && e.pointerType==='mouse')
                hover(local(e));
            return;
        }
        const p=local(e),prev=pointers.get(e.pointerId)!;
        const before=pointers.size===2?pinch():null;
        pointers.set(e.pointerId,p);
        if(before) {
            const after=pinch();
            view.zoom(after.distance/before.distance,before.mid,after.mid);
            return;
        }
        if(!drag) return;
        const threshold=drag.resize && e.pointerType==='touch'?6:3;
        if(!drag.moved && Math.hypot(p.x-drag.start.x,p.y-drag.start.y)<threshold) return;
        // A proximidade só revela a alça em um toque. Arrastar continua movendo
        // o bloco sob o dedo, mesmo perto do canto de outro bloco.
        if(!drag.moved && drag.reveal && drag.r) choose(drag.r.id,drag.bath);
        drag.moved=true;
        const {r,anchor,resize:handle}=drag;
        if(!r) {view.zoom(1,prev,p);return;}
        const pos=view.world(p);
        if(drag.bath) {
            const dx=pos.x-anchor.x,dy=pos.y-anchor.y;
            const snap=enabled('snap')&&!e.altKey?step():0;
            const b=r.bath!;
            if(handle) {
                const area=resizeAt(b,handle,{x:dx,y:dy},edge=>align(r,edge,true,snap,view.scale,r,[],0));
                trial=bathLayout(bathLocal(r,area));
                el('measures').textContent=meters(area.w)+' × '+meters(area.h)+' m';
            } else {
                trial=bathLayout(moveBath(r,{x:dx,y:dy},snap));
                const now=bathRect(list(trial).find(v=>v.id===r.id)!);
                input('x').value=meters(now.x);input('y').value=meters(now.y);
            }
            invalid=measureProblem(trial,opt,rooms);
            view.redraw();
            return;
        }
        const delta={x:pos.x-anchor.x,y:pos.y-anchor.y};
        const snap=(p:XY)=>align(r,p,!!handle,enabled('snap')&&!e.altKey?step():0,view.scale,opt.frame,list(),state.wall);
        if(handle) trial=resize(r,resizeAt(r,handle,delta,snap));
        else {
            const dest=snap({x:r.x+delta.x,y:r.y+delta.y});
            trial=position(dest.x,dest.y,r.turn);
        }
        invalid=measureProblem(trial,opt,rooms);
        const now=list(trial).find(v=>v.id===r.id)!;
        input('x').value=meters(now.x);input('y').value=meters(now.y);
        if(handle) el('measures').textContent=meters(now.w)+' × '+meters(now.h)+' m';
        view.redraw();
    },opts);
    host.addEventListener('pointerleave',e=>{
        if(e.pointerType==='mouse' && !pointers.size) {view.indicate(null);cursor(null);}
    },opts);
    function release(e:PointerEvent) {
        if(!pointers.delete(e.pointerId)) return;
        host.classList.remove('ed-resizing','ed-reverse');
        view.indicate(null);
        const active=drag;
        drag=null;
        if(e.type==='pointerup' && active) {
            if(trial) commit(trial,active.resize?'resize':active.bath?'other':'place');
            else if(!active.moved && (active.reveal || active.resize)) view.indicate(active.reveal??active.resize);
            else if(!active.moved && active.cycle) choose(active.cycle);
            else if(!active.moved && !active.r && !enabled('pan') && !current()) {
                const b=rooms.get(selected);
                if(b?.box) {
                    const size=box(b,state)!;
                    const r={...size,x:0,y:0,id:selected,turn:false};
                    const center={x:active.anchor.x-size.w/2,y:active.anchor.y-size.h/2};
                    const p=align(r,center,false,enabled('snap')?step():0,view.scale,opt.frame,list(),state.wall);
                    commit(position(p.x,p.y),'place');
                }
            }
        } else refresh();
        if(e.type==='pointerup' && e.pointerType==='mouse' && !pointers.size) hover(local(e));
        if(pending() && !pointers.size) restart();
    }
    for(const event of ['pointerup','pointercancel','lostpointercapture'] as const)
        host.addEventListener(event,release,opts);

    el('name').textContent=opt.name;
    el('status').textContent='';
    el('fail').hidden=el('msg').hidden=true;
    el('frame').textContent=opt.land?'Terreno':'Construção';
    el('frame').title=opt.land?'Editar terreno':'Editar construção';
    el('frame').setAttribute('aria-label',el('frame').title);
    dlg.classList.toggle('ed-land',opt.land);
    dlg.classList.toggle('ed-site',!!opt.site);
    picker.setAttribute('aria-label',opt.site?'Construção':'Cômodo');
    const compact=matchMedia('(max-width:760px), (max-width:1024px) and (max-height:530px)');
    const control=btn('options');
    control.setAttribute('aria-controls',opt.land?'ed-tools':'ed-tools ed-panel');
    function showOptions() {
        const visible=!compact.matches || (expanded??(!opt.land && !opt.initial.places.length));
        const text=visible?'Recolher':'Opções';
        control.hidden=!compact.matches;
        control.setAttribute('aria-expanded',String(visible));
        control.setAttribute('aria-label',visible?'Recolher opções':'Opções');
        control.querySelector('span')!.textContent=text;
        el('tools').hidden=el('panel').hidden=!visible;
        dlg.classList.toggle('ed-folded',!visible);
    }
    click('options',()=>{
        expanded=control.getAttribute('aria-expanded')!=='true';
        showOptions();
    });
    compact.addEventListener('change',showOptions,opts);
    showOptions();
    dlg.showModal();
    dlg.querySelector('.ed-panel')!.scrollTop=0;
    refresh();view.fit();
    const observer=new ResizeObserver(()=>compact.matches?view.resize():view.fit());
    observer.observe(host);
    shutdown=()=>{
        clearTimeout(countdown);clearTimeout(timer);clearTimeout(messageTimer);
        document.querySelector<HTMLDialogElement>('#openings-dialog')?.close();
        document.querySelector<HTMLDialogElement>('#items-dialog')?.close();
        document.querySelector<HTMLDialogElement>('#finish-dialog')?.close();
        observer.disconnect();events.abort();view.stage.destroy();dlg.close();
        shutdown=()=>{};
    };
}
Object.assign(window,{Casa2D:{terrain,open,fixtureSVG,finishesSVG,openingPreview,labelPosition,suggest,standard,bathroom,orientBath,labelSpace,lock:()=>{terrain.lock();shutdown();}}});
