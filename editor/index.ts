import {suggest,standard,bathroom} from './suggestions';
import {moveBath,labelSpace,orientBath,align,box,meters,parseLength,problem,rects,type Layout,type Options,type Rect,type XY} from './geometry';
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
    const rooms=new Map(opt.rooms.map(r=>[r.id,r]));
    let state=opt.initial,trial:Layout|null=null,invalid='';
    const waiting=opt.rooms.find(o=>!state.places.some(p=>p.id===o.id));
    let selected=waiting?.id??opt.rooms[0]?.id??'';
    const past:Layout[]=[],future:Layout[]=[];
    const resized=new Set<string>();
    let sent=JSON.stringify(state),task:Promise<boolean>|null=null;
    let timer=0,messageTimer=0,leaving=false;
    const dirty=()=>sent!==JSON.stringify(state);
    const step=()=>Number(input('step').value);
    const list=(layout=state)=>rects(layout,rooms);
    const current=()=>list().find(r=>r.id===selected);
    const view=new View(host,opt,()=>({
        rectangles:list(trial??state),wall:state.wall,selected,invalid:!!invalid,
        handle:enabled('unlock'),grid:enabled('grid')?step():0,
        dims:enabled('dims'),dragging:!!trial
    }),el('fit'));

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
                const json=JSON.stringify(state);
                const sizes=[...resized].map(id=>{
                    const b=box(rooms.get(id)!,state)!;
                    return {id,width:b.w,depth:b.h,unlock:true as const};
                });
                await opt.save({...state,sizes});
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
        const options=opt.rooms.map(o=>{
            const placed=state.places.some(p=>p.id===o.id);
            return new Option((o.index+1)+'. '+o.name+(placed?'':o.box?' · Fora':' · Sem medidas'),o.id);
        });
        const count=options.length-state.places.length;
        picker.replaceChildren(new Option(count?'Cômodos · '+count+' fora':'Cômodos ('+options.length+')',''),...options);
        picker.value=selected;
        picker.disabled=!options.length;
        el('selection').hidden=!room;
        el('actions').hidden=!room?.box;
        el('apply').textContent=r?'Aplicar':'Posicionar';
        el('rotate').hidden=el('remove').hidden=!r;
        el('unlock').hidden=!r || !room?.resize;
        if(el('unlock').hidden) toggle('unlock',false);
        const b=r??(room && box(room,state));
        el('measures').textContent=b?(b.free?'≈ ':'')+meters(b.w)+' × '+meters(b.h)+' m':'Sem medidas';
        input('x').value=meters(r?.x??state.wall);
        input('y').value=meters(r?.y??state.wall);
        input('gap').value=String(state.wall/10).replace('.',',');
        btn('undo').disabled=!past.length;
        btn('redo').disabled=!future.length;
        host.classList.toggle('ed-panning',enabled('pan'));
        view.redraw();
    }
    function choose(id:string) {
        if(id!==selected) toggle('unlock',false);
        selected=id;feedback();refresh();
    }
    function update(next:Layout) {
        state=next;feedback();refresh();
        el('status').textContent='Salvando…';
        clearTimeout(timer);
        timer=window.setTimeout(persist,450);
    }
    function commit(next:Layout) {
        if(leaving) return;
        const error=problem(next,opt,rooms);
        if(error) {refresh();feedback(error);return;}
        if(JSON.stringify(state)===JSON.stringify(next)) {refresh();return;}
        for(const size of next.sizes) resized.add(size.id);
        past.push(state);
        if(past.length>80) past.shift();
        future.length=0;
        update(next);
    }
    function back(from:Layout[],to:Layout[]) {
        if(!from.length || leaving) return;
        to.push(state);update(from.pop()!);
    }
    function position(x:number,y:number,turn=current()?.turn??false) {
        const p={id:selected,x,y,turn};
        const places=current()?state.places.map(v=>v.id===selected?p:v):[...state.places,p];
        return {...state,places};
    }
    function resize(r:Rect,point:XY) {
        const w=Math.max(1,point.x-r.x),h=Math.max(1,point.y-r.y);
        const size={id:r.id,width:r.turn?h:w,depth:r.turn?w:h,unlock:true as const};
        return {...state,sizes:[...state.sizes.filter(v=>v.id!==r.id),size]};
    }
    async function finish(edit?:string,discard=false) {
        if(leaving) return;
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
    click('rotate',()=>{
        const r=current();
        if(r) commit(position(r.x,r.y,!r.turn));
    });
    click('remove',()=>commit({...state,places:state.places.filter(p=>p.id!==selected)}));
    click('in',()=>view.zoom(1.25));
    click('out',()=>view.zoom(.8));
    click('fit',()=>view.fit());
    for(const id of ['grid','dims','pan','snap','unlock']) {
        toggle(id,!['pan','unlock'].includes(id));
        click(id,()=>{
            toggle(id,!enabled(id));
            if(id==='unlock' && enabled(id)) toggle('pan',false);
            refresh();
        });
    }
    picker.addEventListener('change',()=>{toggle('pan',false);choose(picker.value);},opts);
    el('step').addEventListener('change',()=>view.redraw(),opts);
    el('coords').addEventListener('submit',e=>{
        e.preventDefault();
        const x=parseLength(input('x').value),y=parseLength(input('y').value);
        if(!Number.isFinite(x+y)) return feedback('Use metros com até três casas decimais.');
        if(selected && rooms.get(selected)?.box) commit(position(x,y));
    },opts);
    el('walls').addEventListener('submit',e=>{
        e.preventDefault();
        const wall=parseLength(input('gap').value,true);
        if(!(wall>=0 && wall<=500)) return feedback('Use de 0 a 50 cm com até uma casa decimal.');
        const items=opt.rooms.flatMap(room=>{
            const b=box(room,state);
            return b?[{...b,id:room.id,area:b.w*b.h}]:[];
        });
        const places=opt.arrange(items,wall);
        const warning=places.length<items.length?' Ficarão de fora '+(items.length-places.length)+' cômodo(s).':'';
        if(state.places.length && !confirm('Reorganizar os cômodos automaticamente?'+warning)) return;
        commit({...state,wall,places});
        view.fit();
    },opts);
    dlg.addEventListener('cancel',e=>{e.preventDefault();void finish();},opts);
    window.addEventListener('beforeunload',e=>{
        if(dirty()||task) {e.preventDefault();e.returnValue=true;}
    },opts);
    dlg.addEventListener('keydown',e=>{
        if(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
        if((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='z') {
            e.preventDefault();btn(e.shiftKey?'redo':'undo').click();return;
        }
        const r=current();
        if(!r || !e.key.startsWith('Arrow')) return;
        e.preventDefault();
        const n=e.shiftKey?1:step();
        const dx=e.key==='ArrowLeft'?-n:e.key==='ArrowRight'?n:0;
        const dy=e.key==='ArrowUp'?-n:e.key==='ArrowDown'?n:0;
        commit(position(r.x+dx,r.y+dy));
    },opts);

    // Um ponteiro move o bloco ou a câmera. Dois ponteiros sempre controlam a câmera.
    const pointers=new Map<number,XY>();
    let drag:{start:XY,anchor:XY,r?:Rect,resize:boolean,bath:boolean,moved:boolean}|null=null;
    function local(e:MouseEvent) {
        const b=host.getBoundingClientRect();
        return {x:e.clientX-b.left,y:e.clientY-b.top};
    }
    function pinch() {
        const [a,b]=pointers.values();
        return {mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
    }
    host.addEventListener('wheel',e=>{
        e.preventDefault();
        if(!pointers.size) view.zoom(Math.exp(Math.max(-.5,Math.min(.5,-e.deltaY*.002))),local(e));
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
        const handle=!pan && !!active && enabled('unlock') &&
            Math.hypot(x-active.x-active.w,y-active.y-active.h)*view.scale<20;
        const r=handle?active:pan?undefined:list().find(o=>x>=o.x && x<o.x+o.w && y>=o.y && y<o.y+o.h);
        if(r) choose(r.id);
        const b=r?.bath;
        const bath=!!(r && b && !handle && x>=r.x+b.x && x<r.x+b.x+b.w && y>=r.y+b.y && y<r.y+b.y+b.h);
        drag={start,anchor,r,resize:handle,bath,moved:false};
    },opts);
    host.addEventListener('pointermove',e=>{
        if(!pointers.has(e.pointerId)) return;
        const p=local(e),prev=pointers.get(e.pointerId)!;
        const before=pointers.size===2?pinch():null;
        pointers.set(e.pointerId,p);
        if(before) {
            const after=pinch();
            view.zoom(after.distance/before.distance,before.mid,after.mid);
            return;
        }
        if(!drag) return;
        if(!drag.moved && Math.hypot(p.x-drag.start.x,p.y-drag.start.y)<3) return;
        drag.moved=true;
        const {r,anchor,resize:handle}=drag;
        if(!r) {view.zoom(1,prev,p);return;}
        const pos=view.world(p);
        if(drag.bath) {
            const move=moveBath(r,{x:pos.x-anchor.x,y:pos.y-anchor.y},enabled('snap')&&!e.altKey?step():0);
            trial={...state,bathMoves:state.bathMoves.map(v=>v.id===r.id?move:v)};
            invalid=problem(trial,opt,rooms);
            el('measures').textContent='Banho · '+meters(move.x)+' / '+meters(move.y)+' m';
            view.redraw();
            return;
        }
        const point={x:r.x+pos.x-anchor.x+(handle?r.w:0),y:r.y+pos.y-anchor.y+(handle?r.h:0)};
        const dest=align(r,point,handle,enabled('snap')&&!e.altKey?step():0,view.scale,opt.frame,list(),state.wall);
        trial=handle?resize(r,dest):position(dest.x,dest.y,r.turn);
        invalid=problem(trial,opt,rooms);
        const now=list(trial).find(v=>v.id===r.id)!;
        input('x').value=meters(now.x);input('y').value=meters(now.y);
        if(handle) el('measures').textContent=meters(now.w)+' × '+meters(now.h)+' m';
        view.redraw();
    },opts);
    function release(e:PointerEvent) {
        if(!pointers.delete(e.pointerId)) return;
        const active=drag;
        drag=null;
        if(e.type==='pointerup' && active) {
            if(trial) commit(trial);
            else if(!active.moved && !active.r && !enabled('pan') && !current()) {
                const b=rooms.get(selected);
                if(b?.box) {
                    const size=box(b,state)!;
                    const r={...size,x:0,y:0,id:selected,turn:false};
                    const center={x:active.anchor.x-size.w/2,y:active.anchor.y-size.h/2};
                    const p=align(r,center,false,enabled('snap')?step():0,view.scale,opt.frame,list(),state.wall);
                    commit(position(p.x,p.y));
                }
            }
        } else refresh();
    }
    for(const event of ['pointerup','pointercancel','lostpointercapture'] as const)
        host.addEventListener(event,release,opts);

    el('name').textContent=opt.name;
    el('status').textContent='';
    el('fail').hidden=el('msg').hidden=true;
    el('frame').textContent=opt.land?'Terreno':'Casa';
    el('frame').title=opt.land?'Editar terreno':'Editar casa';
    el('frame').setAttribute('aria-label',el('frame').title);
    dlg.classList.toggle('ed-land',opt.land);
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
        clearTimeout(timer);clearTimeout(messageTimer);
        observer.disconnect();events.abort();view.stage.destroy();dlg.close();
        shutdown=()=>{};
    };
}
Object.assign(window,{Casa2D:{open,suggest,standard,bathroom,orientBath,labelSpace,lock:()=>shutdown()}});
