import {area,bounds,box,fits,overlap,shapeError,suggest,type Edge,type Box,type XY,type State} from './parcel';
import {boxes,dimensions,fit,initial,num,paint,rectangle,serialize,sqm,thumbnail,type Land,type Item} from './lot-map';

let shutdown=()=>{};
type Options={addNow?:boolean,land:Land,items:Item[],save:(raw:string)=>Promise<void>,close:()=>void,review:(id:string)=>void};
function open({addNow,land,items,save,close,review}:Options) {
    const dialog=document.querySelector<HTMLDialogElement>('#lot-editor')!;
    if(dialog.open) return;
    const by=<T extends HTMLElement=HTMLButtonElement>(id:string)=>dialog.querySelector<T>('#lot-'+id)!;
    const field=(id:string)=>by<HTMLInputElement>(id);
    const svg=dialog.querySelector<SVGSVGElement>('#lot-surface')!;
    const controller=new AbortController(),opts={signal:controller.signal};
    const on=(id:string,fn:()=>void)=>by(id).addEventListener('click',fn,opts);
    const media=matchMedia('(max-width:760px), (max-height:530px) and (max-width:1024px)');
    let expanded=false,busy=false,selected='',vertex=0,modified=false;
    const base=rectangle(land);
    type Draft=State & {drawing:boolean};
    let state:Draft={...initial(land),drawing:!base.length&&!land.boundary};
    let edit=state.drawing,ghost:Box|undefined;
    const outline=()=>state.boundary??base;
    const blocks=()=>boxes(state,items);
    if(state.drawing) state.boundary=[];
    const origin=JSON.stringify(state),dirty=()=>modified || JSON.stringify(state)!==origin;
    const past:Draft[]=[],future:Draft[]=[];
    const snapshot=()=>structuredClone(state);
    const current=()=>blocks().find(r=>r.id===selected);
    const byId=(id:string)=>items.find(h=>h.id===id)!;
    let width=360,height=480;
    const frame=(p:Edge[])=>fit(p,width,Math.max(80,height-Math.min(100,height*.35)));
    let cam=frame(outline());
    const step=()=>Number(field('step').value);
    const snap=(x:number)=>Math.max(0,Math.min(1000000,Math.round(x/step())*step()));
    let feedback:number|undefined;
    const setMessage=(message='',temporary=false)=>{
        clearTimeout(feedback);
        by('alert').classList.toggle('lot-success',temporary);
        if(temporary) feedback=window.setTimeout(()=>setMessage(),4500);
        by('alert').textContent=message;
        by('alert').hidden=!message;
    };
    const bad=new Set<string>();
    function issue() {
        bad.clear();
        const p=outline(),all=blocks();
        if(state.drawing) return p.length>=3?'Toque em Fechar contorno':p.length?'Marque mais '+(3-p.length)+(p.length===2?' ponto':' pontos'):'Toque no mapa para desenhar o terreno';
        const error=shapeError(p);
        if(error) return error;
        if(p.some(a=>a[2]===null) && all.length) return 'Preencha as distâncias em Contorno.';
        let collision=false;
        for(const b of all) {
            if(!fits(b,p)) bad.add(b.id);
            for(const other of all) if(b!==other && overlap(b,other)) {
                bad.add(b.id);collision=true;
            }
        }
        if(collision) return 'Construções sobrepostas.';
        return bad.size?'Fora do limite ou do recuo.':'';
    }
    function paintMap() {
        if(width<80 || height<80) return;
        paint(svg,outline(),blocks(),items,{cam,width,height,edit,vertex:edit?vertex:undefined,
            draw:state.drawing,selected,step:step(),invalid:bad,ghost});
    }
    function center() {
        cam=frame(outline().length>=3?outline():base);
        paintMap();
    }
    function size() {
        const w=svg.clientWidth,h=svg.clientHeight;
        if(w<80 || h<80 || (w===width && h===height)) return;
        const before=frame(outline()).scale;
        width=w;height=h;
        cam.scale*=frame(outline()).scale/before;
        paintMap();
    }
    function panel(show:boolean) {
        expanded=show;
        const visible=!media.matches || show;
        by('panel').hidden=!visible;
        by('options').hidden=!media.matches;
        by('options').setAttribute('aria-expanded',String(visible));
        by('options').textContent=visible?'Recolher':'Opções';
        if(visible) by('panel').scrollTop=0;
        size();
    }
    const row=(parent:HTMLElement,text:string,fn:()=>void)=>{
        const b=document.createElement('button');
        b.type='button';b.textContent=text;b.onclick=fn;parent.append(b);return b;
    };
    const undoable=(before:Draft)=>{
        if(JSON.stringify(before)===JSON.stringify(state)) return;
        past.push(before);
        if(past.length>60) past.shift();
        future.length=0;
    };
    function change(fn:()=>void) {
        const before=snapshot();fn();undoable(before);refresh();
    }
    function history(from:Draft[],to:Draft[]) {
        if(!from.length || busy) return;
        to.push(snapshot());state=from.pop()!;
        if(!current()) selected='';
        edit=state.drawing || (edit && !selected);
        refresh();center();
    }
    function resetForms(){
        modified=false;by('reset').hidden=true;
        for(const id of ['coordinates','position']) by<HTMLFormElement>(id).reset();
    }
    function refresh(message='') {
        resetForms();ghost=undefined;
        by('alternatives').replaceChildren();
        const p=outline(),all=blocks(),r=current(),error=issue();
        const pending=p.some(a=>a[2]===null);
        if(!p.length && !state.drawing) edit=true;
        vertex=Math.max(0,Math.min(vertex,p.length-1));
        by('undo').disabled=!past.length;by('redo').disabled=!future.length;
        by('mode').setAttribute('aria-pressed',String(edit));
        by('mode').textContent=state.drawing?'Desenho':edit?'Concluir':'Contorno';
        by('mode').disabled=state.drawing;
        by('save').disabled=busy || !!error || !dirty();
        by('finish').hidden=!state.drawing;
        by('finish').disabled=p.length<3;
        by('area').textContent=p.length>=3&&!state.drawing?sqm(area(p)):'';
        by('heading').textContent=edit?'Divisas':r?byId(r.id).name:'Implantação';
        by('points').hidden=!edit;
        by('build').hidden=edit || !r;
        by('add').disabled=state.drawing;
        by('add').textContent=all.length && all.length===items.length?'Construções':'+ Inserir construção';
        by('rect').disabled=!base.length;
        by('zero').hidden=!pending;
        by('vertex').hidden=by('drop').hidden=!p.length;
        by('split').hidden=state.drawing || !p.length || p.length>=64;
        by('drop').disabled=!state.drawing && p.length<=3;
        by('coordinates').hidden=false;
        by('edge').firstChild!.textContent=state.drawing?'Recuo do novo ponto (m)':'Recuo da divisa (m)';
        by('vertex').replaceChildren(...p.map((a,i)=>{
            const b=p[(i+1)%p.length];
            const end=state.drawing && i===p.length-1;
            return new Option(end?'Ponto '+(i+1):'Divisa '+(i+1)+' → '+((i+1)%p.length+1)+' · '+num(Math.hypot(a[0]-b[0],a[1]-b[1]))+' m',
                String(i),false,i===vertex);
        }));
        const a=p[vertex];
        field('vx').value=a&&!state.drawing?num(a[0]):'';field('vy').value=a&&!state.drawing?num(a[1]):'';
        field('gap').value=a && a[2]!=null?num(a[2]):'';
        by('point').textContent=state.drawing?'Adicionar ponto':'Aplicar';
        by('all').disabled=!p.length;
        if(r) {
            field('x').value=num(r.x);field('y').value=num(r.y);field('angle').value=String(r.angle);
            by('measures').textContent=num(r.w)+' × '+num(r.h)+' m · '+r.angle+'°';
        }
        const list=by('list');list.replaceChildren();
        list.hidden=edit;
        if(!edit) {
            for(const b of all) row(list,(bad.has(b.id)?'⚠ ':'')+(items.indexOf(byId(b.id))+1)+' · '+byId(b.id).name,()=>select(b.id))
                .setAttribute('aria-pressed',String(b.id===selected));
            if(pending) row(list,'Definir recuos',()=>showEdges(true));
        }
        setMessage(error||message);
        paintMap();
    }
    function showEdges(show:boolean) {
        edit=show;selected='';refresh();panel(show);
    }
    function select(id:string) {
        selected=id;edit=false;refresh();
    }
    function proposalsFor(r:Box,points=outline()) {
        return suggest(points,blocks().filter(b=>b.id!==r.id),r);
    }
    function present(r:Box,options=proposalsFor(r)) {
        const list=by('alternatives');list.replaceChildren();
        panel(true);
        if(!options.length) {
            list.textContent='Nenhuma posição encontrada. Revise as medidas ou o contorno.';
            by('panel').scrollTop+=list.getBoundingClientRect().top-by('panel').getBoundingClientRect().top-8;
            return;
        }
        const original=options[0].w===r.w && options[0].h===r.h;
        const label=document.createElement('strong');
        label.textContent=original?'Posição sugerida':'Simular outras medidas';
        list.append(label);
        for(const b of options){
            if(original) {
                row(list,'Usar · '+b.angle+'° · X '+num(b.x)+' / Y '+num(b.y)+' m',()=>{
                    change(()=>Object.assign(state.places.find(p=>p.id===selected)!,{x:b.x,y:b.y,angle:b.angle}));
                    panel(false);
                });
            } else {
                const delta=[b.w<r.w?'largura −'+num(r.w-b.w)+' m':'',b.h<r.h?'profundidade −'+num(r.h-b.h)+' m':''].filter(Boolean);
                row(list,num(b.w)+' × '+num(b.h)+' m · '+b.angle+'°\n'+delta.join(' · '),()=>{
                    ghost=b;paintMap();panel(false);
                    setMessage('Simulação · '+num(b.w)+' × '+num(b.h)+' m · '+b.angle+'°');
                });
            }
        }
        ghost=options[0];
        paintMap();
        by('panel').scrollTop+=list.getBoundingClientRect().top-by('panel').getBoundingClientRect().top-8;
    }
    function reviewPlan(id:string) {
        if(dirty() && !confirm('Sair sem salvar os ajustes do terreno?')) return;
        release();review(id);
    }
    function centered(id:string,size:{w:number,h:number},points:Edge[]) {
        const f=bounds(points);
        return box({id,x:Math.max(0,Math.round(f.x+(f.w-size.w)/2)),y:Math.max(0,Math.round(f.y+(f.h-size.h)/2)),angle:0},size);
    }
    function insert(id:string,points=outline()) {
        if(state.places.some(b=>b.id===id)) {select(id);panel(false);return;}
        const size=dimensions(byId(id));
        if(!size){
            reviewPlan(id);return;
        }
        const r=centered(id,size,points);
        const options=proposalsFor(r,points),best=options[0];
        const same=best && best.w===r.w && best.h===r.h;
        const {x,y,angle}=same?best:r;
        selected=id;edit=false;panel(false);
        change(()=>{
            if(points!==outline()) state.boundary=points;
            state.places.push({id,x,y,angle});
        });
        center();
        if(!same) present(r,options);
        else setMessage('Arraste para mover e toque em Salvar.',true);
    }
    const readMetres=(input:HTMLInputElement)=>{
        const raw=input.value.trim().replace(',','.');
        return /^\d{1,7}(\.\d{1,3})?$/.test(raw) && Number(raw)<=1000?Math.round(Number(raw)*1000):NaN;
    };
    const parse=(id:string)=>readMetres(field(id));
    const numberError=()=>{panel(true);setMessage('Use medidas de 0 a 1.000 m, com até 3 casas decimais.');return false;};
    function applyInputs(all=false) {
        if(edit){
            const x=parse('vx'),y=parse('vy'),gap=field('gap').value.trim()===''?null:parse('gap');
            if(((!all || !state.drawing) && !Number.isFinite(x+y)) || (all && gap===null) || Number.isNaN(gap)) return numberError();
            if(state.drawing && !all && outline().length>=64){setMessage('Limite de 64 vértices.');return false;}
            change(()=>{
                const copy=structuredClone(outline());
                if(all) {
                    if(!state.drawing) copy[vertex]=[x,y,gap];
                    for(const a of copy) a[2]=gap;
                }
                else if(state.drawing) {copy.push([x,y,gap]);vertex=copy.length-1;}
                else copy[vertex]=[x,y,gap];
                state.boundary=copy;
            });
            if(!state.drawing) center();
        } else {
            const x=parse('x'),y=parse('y'),raw=field('angle').value.trim();
            if(!Number.isFinite(x+y)) return numberError();
            if(!/^\d{1,3}$/.test(raw)||Number(raw)>=360){setMessage('Use um giro de 0° a 359°.');return false;}
            change(()=>Object.assign(state.places.find(p=>p.id===selected)!,{x,y,angle:Number(raw)}));
            if(bad.has(selected)) present(current()!);
        }
        return true;
    }
    function finish() {
        const error=shapeError(outline());
        if(error) return setMessage(error);
        change(()=>state.drawing=false);center();panel(false);
    }
    function preset(kind:string){
        const f=base.length?bounds(base):outline().length>=3?bounds(outline()):{w:20000,h:30000,x:0,y:0};
        const {x,y,w,h}=f,mid=x+Math.round(w*.55),cut=y+Math.round(h*.45);
        const [top,right,bottom,left]=base.map(a=>a[2]);
        const pts:Edge[]=kind==='l'?[[x,y,top??null],[mid,y,right??null],[mid,cut,top??null],[x+w,cut,right??null],
            [x+w,y+h,bottom??null],[x,y+h,left??null]]:[[x+Math.round(w*.2),y,top??null],[x+w,y,right??null],[x+w,y+h,bottom??null],[x,y+h,left??null]];
        if(!base.length && !outline().length && kind!=='draw' && !confirm('Começar com um modelo de 20 × 30 m?')) return;
        if(state.boundary?.length && !confirm('Substituir o contorno atual? As construções serão mantidas.')) return;
        vertex=0;
        change(()=>{state.drawing=kind==='draw';state.boundary=kind==='rect'?null:state.drawing?[]:pts;});
        by<HTMLDetailsElement>('shapes').open=false;center();panel(false);
    }
    on('undo',()=>history(past,future));on('redo',()=>history(future,past));
    on('options',()=>panel(!expanded));
    on('mode',()=>{
        showEdges(!edit);
        if(!edit && bad.size && !shapeError(outline())) {
            select([...bad][0]);present(current()!);
        }
    });on('finish',finish);
    on('fit',center);
    on('review',()=>reviewPlan(selected));
    on('suggest',()=>{if(current()) present(current()!);});
    on('remove',()=>{change(()=>{state.places=state.places.filter(p=>p.id!==selected);selected='';});panel(false);});
    on('rotate',()=>{
        const r=current()!;
        change(()=>Object.assign(state.places.find(p=>p.id===selected)!,{
            x:Math.max(0,Math.round(r.cx-r.rh/2)),y:Math.max(0,Math.round(r.cy-r.rw/2)),angle:(r.angle+90)%360}));
        if(bad.has(selected)) present(current()!);
    });
    on('zero',()=>change(()=>state.boundary=outline().map(([x,y,d])=>[x,y,d??0])));
    on('all',()=>applyInputs(true));
    for(const key of ['draw','l','rect','trap']) on(key,()=>preset(key));
    on('split',()=>change(()=>{
        const points=structuredClone(outline()),a=points[vertex],b=points[(vertex+1)%points.length];
        points.splice(++vertex,0,[Math.round((a[0]+b[0])/2),Math.round((a[1]+b[1])/2),a[2]]);
        state.boundary=points;
    }));
    on('drop',()=>change(()=>{state.boundary=structuredClone(outline());state.boundary.splice(vertex,1);}));
    // Uma troca de seleção nunca deve apagar uma edição de formulário em andamento.
    const pendingInput=()=>{
        if(!modified) return false;
        panel(true);setMessage('Aplique ou descarte as medidas pendentes.');return true;
    };
    on('reset',()=>refresh());
    dialog.addEventListener('click',e=>{
        const button=(e.target as Element).closest('button');
        if(!button || button.type==='submit' && button.form || ['reset','all','save','close','options','fit','in','out']
            .some(id=>button===by(id))) return;
        if(pendingInput()) {e.stopImmediatePropagation();e.preventDefault();}
    },{...opts,capture:true});
    // A escolha fica no diálogo até confirmar. O desenho e o histórico só
    // mudam juntos, ao inserir a construção com as distâncias confirmadas.
    const picker=by<HTMLDialogElement>('picker'),choices=by('choices');
    const sample=dialog.querySelector<SVGSVGElement>('#lot-sample')!;
    const resetChoice=()=>{
        choices.replaceChildren();sample.replaceChildren();by('sides').replaceChildren();
        by('question').textContent='Inserir no terreno';
        by('back').hidden=by('distances').hidden=true;
        by('warning').hidden=true;
        choices.hidden=false;
        by<HTMLFormElement>('distances').onsubmit=null;
        by('none').onclick=by('specify').onclick=null;
    };
    function dismiss(){
        picker.close();resetChoice();
    }
    on('dismiss',dismiss);
    picker.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();dismiss();},opts);
    function distances(item:Item) {
        const p=outline(),missing=p.map((a,i)=>a[2]===null?i:-1).filter(i=>i>=0);
        const all=missing.length===p.length;
        const sides=by('sides'),warning=by('warning');
        choices.hidden=by('custom').hidden=true;
        by('distances').hidden=by('quick').hidden=by('back').hidden=false;
        by('question').textContent=item.name;
        by('prompt').textContent=all?'Quanto espaço deixar até os limites do terreno?':
            'Quanto espaço deixar nos lados sem recuo definido?';
        by('none').textContent=all?'Inserir sem recuo (0 m)':'Inserir com 0 m nos lados em branco';
        const numbers=new Map<number,HTMLInputElement>();
        const draft=():Edge[]=>p.map(([x,y,d],i)=>{
            const input=numbers.get(i);
            if(!input) return [x,y,d];
            const v=readMetres(input);
            return [x,y,Number.isFinite(v)?v:null];
        });
        function preview(active?:number) {
            const points=draft();
            // Apenas a ilustração usa o limite físico para lados ainda sem valor.
            const limits:Edge[]=points.map(([x,y,g])=>[x,y,g??0]);
            const r=centered(item.id,dimensions(item)!,points),others=blocks();
            const ok=fits(r,limits) && !others.some(b=>overlap(b,r));
            paint(sample,points,others,items,{cam:fit(points,310,174),width:310,height:174,
                edit:!!state.boundary,vertex:active,ghost:ok?r:undefined});
        }
        function apply(points:Edge[]) {
            dismiss();
            insert(item.id,points);
        }
        by('none').onclick=()=>apply(p.map(([x,y,d])=>[x,y,d??0]));
        by('specify').onclick=()=>{
            by('quick').hidden=true;by('custom').hidden=false;
            by('prompt').textContent='Distância até cada limite (m)';
            const names=['Fundos','Direita','Frente','Esquerda'];
            const first=missing[0];
            for(const i of missing) {
                const label=document.createElement('label');
                label.textContent=state.boundary?'Lado '+(i+1)+' → '+((i+1)%p.length+1):names[i];
                const input=document.createElement('input');
                input.id='lot-side-'+i;input.inputMode='decimal';input.required=true;input.maxLength=10;
                input.placeholder='Em metros';numbers.set(i,input);
                input.onfocus=()=>preview(i);
                input.oninput=()=>{warning.hidden=true;preview(i);};
                label.append(input);sides.append(label);
                if(i===first && missing.length>1){
                    row(sides,'Repetir nos outros campos vazios',()=>{
                        if(!Number.isFinite(readMetres(input))) {
                            warning.hidden=false;warning.textContent='Preencha a primeira distância.';input.focus();return;
                        }
                        for(const other of numbers.values()) if(!other.value.trim()) other.value=input.value;
                        warning.hidden=true;preview();
                    });
                }
            }
            preview(first);
        };
        by<HTMLFormElement>('distances').onsubmit=e=>{
            e.preventDefault();
            if(by('custom').hidden) return;
            const points=draft(),invalid=points.findIndex(a=>a[2]===null);
            if(invalid>=0){
                warning.textContent='Informe de 0 a 1.000 m, com até 3 casas decimais.';
                warning.hidden=false;numbers.get(invalid)?.focus();return;
            }
            apply(points);
        };
        preview();
        by('back').focus();
    }
    function choose() {
        const error=shapeError(outline());
        if(error){showEdges(true);setMessage(error);return;}
        resetChoice();
        const placed=new Set(state.places.map(b=>b.id));
        for(const exists of [false,true]) {
            const group=items.filter(h=>placed.has(h.id)===exists);
            if(!group.length) continue;
            if(exists){
                const label=document.createElement('strong');label.textContent='Já no terreno';choices.append(label);
            }
            for(const h of group){
                const size=dimensions(h);
                const b=row(choices,'',()=>{
                    if(!exists && size && outline().some(a=>a[2]===null)){distances(h);return;}
                    dismiss();insert(h.id);
                });
                b.className='lot-choice';
                const title=document.createElement('strong'),caption=document.createElement('small');
                title.textContent=h.name;
                caption.textContent=size?[h.buildingType!==h.name?h.buildingType:'',num(size.w)+' × '+num(size.h)+' m']
                    .filter(Boolean).join(' · '):'Faltam largura e profundidade';
                const action=document.createElement('span');
                action.textContent=exists?'Selecionar':size?'Inserir':'Definir medidas';
                b.append(title,caption,action);
            }
        }
        if(items.length<20) row(choices,'+ Criar construção',()=>{dismiss();reviewPlan('');});
        if(!picker.open) picker.showModal();
        picker.scrollTop=0;
        choices.querySelector('button')?.focus({preventScroll:true});
    }
    on('back',choose);on('add',choose);
    by('vertex').addEventListener('change',()=>{
        if(pendingInput()){field('vertex').value=String(vertex);return;}
        vertex=Number(field('vertex').value);refresh();
    },opts);
    by('step').addEventListener('change',paintMap,opts);
    for(const id of ['coordinates','position']){
        by(id).addEventListener('submit',e=>{e.preventDefault();applyInputs();},opts);
        by(id).addEventListener('input',()=>{modified=true;by('reset').hidden=false;by('save').disabled=state.drawing;},opts);
    }
    media.addEventListener('change',()=>panel(false),opts);
    const contacts=new Map<number,XY>();
    type Drag={id:number,start:XY,cam:typeof cam,mode:'vertex'|'building'|'pan'|'point',before:Draft,moved:boolean};
    let drag:Drag|undefined,pinch:{distance:number,at:XY,cam:typeof cam}|undefined;
    const screen=(e:MouseEvent):XY=>{
        const b=svg.getBoundingClientRect();
        return [e.clientX-b.left,e.clientY-b.top];
    };
    const world=([x,y]:XY):XY=>[cam.cx+(x-width/2)/cam.scale,cam.cy+(y-height/2)/cam.scale];
    function zoom(ratio:number,at:XY=[width/2,height/2],to=at,original=cam) {
        const scale=Math.min(4,Math.max(.00008,original.scale*ratio));
        cam={scale,cx:original.cx+(at[0]-width/2)/original.scale-(to[0]-width/2)/scale,
            cy:original.cy+(at[1]-height/2)/original.scale-(to[1]-height/2)/scale};
        paintMap();
    }
    const multi=()=>{
        const [a,b]=[...contacts.values()];
        const at:XY=[(a[0]+b[0])/2,(a[1]+b[1])/2];
        return {at,cam,distance:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))};
    };
    on('in',()=>zoom(1.35));on('out',()=>zoom(1/1.35));
    svg.addEventListener('wheel',e=>{
        e.preventDefault();if(!contacts.size) zoom(e.deltaY<0?1.15:1/1.15,screen(e));
    },{...opts,passive:false});
    svg.addEventListener('pointerdown',e=>{
        if(e.button!==0 || busy) return;
        if(pendingInput()) return;
        svg.setPointerCapture(e.pointerId);
        const start=screen(e);
        contacts.set(e.pointerId,start);
        if(contacts.size>=2) {
            if(drag?.moved && drag.mode!=='pan') {state=drag.before;refresh();}
            drag=undefined;pinch=multi();return;
        }
        const [x,y]=world(start);
        const before=snapshot();
        let mode:Drag['mode']='pan';
        if(edit) {
            let dist=e.pointerType==='mouse'?13:23,hit=-1;
            outline().forEach(([a,b],i)=>{
                const d=cam.scale*Math.hypot(x-a,y-b);
                if(d<dist){dist=d;hit=i;}
            });
            if(hit>=0) {
                if(hit===0 && state.drawing && outline().length>=3){finish();return;}
                vertex=hit;mode='vertex';refresh();
            } else if(state.drawing) mode='point';
        } else {
            const id=(e.target as Element).closest('[data-placement]')?.getAttribute('data-placement');
            if(id) {select(id);mode='building';}
        }
        drag={id:e.pointerId,mode,start,before,cam,moved:false};
    },opts);
    function move(e:PointerEvent){
        if(!contacts.has(e.pointerId)) return;
        const pos=screen(e);
        contacts.set(e.pointerId,pos);
        if(pinch && contacts.size>=2){
            const now=multi();zoom(now.distance/pinch.distance,pinch.at,now.at,pinch.cam);return;
        }
        if(!drag || drag.id!==e.pointerId) return;
        const dx=pos[0]-drag.start[0],dy=pos[1]-drag.start[1];
        if(!drag.moved && Math.hypot(dx,dy)<4) return;
        drag.moved=true;
        const x=dx/drag.cam.scale,y=dy/drag.cam.scale;
        if(drag.mode==='vertex') {
            const a=(drag.before.boundary??base)[vertex];
            if(!state.boundary) state.boundary=structuredClone(base);
            state.boundary[vertex]=[snap(a[0]+x),snap(a[1]+y),a[2]];
        } else if(drag.mode==='building'){
            const i=state.places.findIndex(p=>p.id===selected);
            const b=drag.before.places[i];
            state.places[i]={...b,x:snap(b.x+x),y:snap(b.y+y)};
        } else {
            cam={...drag.cam,cx:drag.cam.cx-x,cy:drag.cam.cy-y};paintMap();return;
        }
        setMessage(issue());paintMap();
    }
    svg.addEventListener('pointermove',move,opts);
    function end(e:PointerEvent) {
        if(!contacts.has(e.pointerId)) return;
        if(e.type==='pointerup') move(e);
        contacts.delete(e.pointerId);
        if(contacts.size<2) pinch=undefined;
        if(!drag || e.pointerId!==drag.id) return;
        const {before,mode,moved}=drag;drag=undefined;
        if(e.type!=='pointerup'){state=before;refresh();return;}
        if(!moved && mode==='point'){
            if(outline().length>=64) return setMessage('Limite de 64 vértices.');
            const [x,y]=world(screen(e));
            change(()=>{state.boundary!.push([snap(x),snap(y),null]);vertex=outline().length-1;});
        } else if(moved && (mode==='building' || mode==='vertex')){
            undoable(before);refresh();
            if(mode==='building' && bad.has(selected)) present(current()!);
        }
    }
    for(const event of ['pointerup','pointercancel','lostpointercapture'] as const) svg.addEventListener(event,end,opts);

    const observer=new ResizeObserver(size);
    function release() {
        clearTimeout(feedback);controller.abort();observer.disconnect();dismiss();dialog.close();svg.replaceChildren();
        by('list').replaceChildren();by('alternatives').replaceChildren();
        by('vertex').replaceChildren();resetForms();
        for(const id of ['area','heading','alert','title','measures']) by(id).textContent='';
        shutdown=()=>{};
    }
    const cancel=()=>{if(!busy && (!dirty()||confirm('Descartar alterações do terreno?'))){release();close();}};
    on('close',cancel);
    dialog.addEventListener('cancel',e=>{e.preventDefault();cancel();},opts);
    window.addEventListener('beforeunload',e=>{if(dirty()||busy){e.preventDefault();e.returnValue=true;}},opts);
    on('save',async()=>{
        if(busy || state.drawing || (modified && !applyInputs())) return;
        const error=issue();if(error) return setMessage(error);
        busy=true;dialog.inert=true;
        try{
            await save(JSON.stringify(serialize(state,land)));
            if(!controller.signal.aborted){release();close();}
        }catch(e){setMessage(e instanceof Error?e.message:'Erro ao salvar.');}
        finally{busy=false;dialog.inert=false;}
    });
    shutdown=release;
    by('title').textContent=land.name;
    by<HTMLDetailsElement>('shapes').open=false;
    dialog.showModal();panel(false);size();center();refresh();observer.observe(svg);
    if(addNow && !state.drawing) choose();
}
export const terrain={open,thumbnail,area:(land:Land)=>land.boundary?sqm(area(land.boundary)):null,lock:()=>shutdown()};
