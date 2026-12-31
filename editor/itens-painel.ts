import {meters,parseLength,type Layout,type Rect,type Room} from './geometry';
import {catalog} from './symbols';
import {placedOpenings} from './openings';
import {boundsOf,category,createItem,intersects,isBox,isCabin,hasDoor,isHeavy,isSink,itemFits,kinds,
    orient,svgNode,symbol,title,type Fixture,type Model} from './itens';

export function editItems(plan:Layout,rooms:Rect[],names:Map<string,Room>,id:string,bath:boolean,save:(s:Layout)=>void){
    const el=<T extends HTMLElement=HTMLElement>(key:string)=>document.getElementById('fx-'+key) as T;
    const select=(key:string)=>el<HTMLSelectElement>(key);
    const dialog=document.getElementById('items-dialog') as HTMLDialogElement;
    const plot=document.getElementById('fx-plot') as unknown as SVGSVGElement;
    const room=select('room'),model=select('model'),list=select('list'),message=el('message');
    const shell=select('shell');
    shell.replaceChildren(...kinds.filter(isBox).map(k=>new Option(title(k),k)));
    const fields=['w','d','x','y','z'] as const;
    const input=(k:string)=>el<HTMLInputElement>(k);
    const events=new AbortController(),on={signal:events.signal};
    const entries=rooms.flatMap(r=>[false,...(r.bath?[true]:[])].map(sub=>{
        const name=(sub?'Banho · ':'')+names.get(r.id)!.name;
        const b=sub?r.bath!:r;
        return {id:r.id,bath:sub,turn:r.turn,name,w:b.w,h:b.h,x:sub?r.x+b.x:r.x,y:sub?r.y+b.y:r.y,
            exclude:sub?undefined:r.bath};
    }));
    room.replaceChildren(...entries.map((r,i)=>new Option(r.name,String(i))));
    room.selectedIndex=Math.max(0,entries.findIndex(e=>e.id===id&&e.bath===bath));
    const area=()=>entries[room.selectedIndex];
    let items=(plan.fixtures??[]).slice(),active=-1;
    const local=()=>items.flatMap((f,i)=>f.id===area().id&&f.bath===area().bath?[i]:[]);
    const shown=(i=active)=>orient(items[i],area(),area().turn);
    const fit=(f:Fixture)=>itemFits(f,area(),area().exclude);
    const store=(f:Fixture)=>{items[active]=orient(f,area(),area().turn,true);};
    const cm=(v:number)=>String(v/10).replace('.',',');
    const kitchen=()=>!area().bath&&/cozinha|gourmet|churras|lazer/i.test(area().name);
    // Sem espessura na planta, a maquete usa paredes de 10 cm.
    // Reservar espaço na sugestão sem alterar a medida ou impedir ajuste manual.
    const reserve=()=>!plan.canopy&&!plan.wall?100:0;
    const openings=placedOpenings(plan.openings??[],rooms).filter(o=>!plan.canopy);
    function passages(){
        const r=area();
        return openings.flatMap(({item:o,area:b})=>{
            if(o.id!==r.id||!!o.bath!==r.bath) return [];
            const v=o.side==='e'||o.side==='w',end=o.side==='s'||o.side==='e';
            const x=v?(end?b.w:0):o.offset,y=v?o.offset:(end?b.h:0);
            return [{x,y,w:v?0:o.width,h:v?o.width:0,window:catalog[o.kind].group==='Janelas'}];
        });
    }
    function warning(f:Fixture,skip=active){
        if(isHeavy(f.kind)||isBox(f.kind)){
            const b=boundsOf(f);
            if(local().some(i=>i!==skip&&isHeavy(items[i].kind)&&intersects(b,boundsOf(shown(i)))))
                return 'Confira se há espaço entre as peças.';
            if(passages().some(p=>!(p.window&&isSink(f.kind))&&intersects(b,{x:p.x-100,y:p.y-100,w:p.w+200,h:p.h+200})))
                return 'Confira a passagem junto à abertura em azul.';
        }
        const edge=boundsOf(f),r=area();
        if(Math.min(edge.x,edge.y,r.w-edge.x-edge.w,r.h-edge.y-edge.h)<reserve())
            return 'Com parede de 0 cm, a maquete usa 10 cm. Confira a peça junto à parede.';
        if(kitchen()&&['Vaso sanitário','Chuveiro','Box'].includes(category(f.kind)))
            return 'Mais comum no banheiro. Confira o ambiente escolhido.';
        if(rBath()&&category(f.kind)==='Pia de cozinha') return 'Esta é uma pia de cozinha. Confira as medidas.';
        return '';
    }
    function rBath(){return area().bath||/banh|lavabo/i.test(area().name);}
    function draw(){
        const r=area(),pad=Math.max(r.w,r.h)*.06;
        plot.setAttribute('viewBox',[-pad,-pad,r.w+pad*2,r.h+pad*2].join(' '));
        const rect=(x:number,y:number,w:number,h:number,fill:string,stroke:string)=>svgNode('rect',
            {x,y,width:w,height:h,fill,stroke,'stroke-width':2,'vector-effect':'non-scaling-stroke'});
        plot.replaceChildren(rect(0,0,r.w,r.h,'#fffdf7','#315e50'));
        const step=Math.max(500,Math.ceil(Math.max(r.w,r.h)/16000)*500);
        for(const v of [true,false]) for(let i=step;i<(v?r.w:r.h);i+=step){
            plot.append(svgNode('line',{x1:v?i:0,x2:v?i:r.w,y1:v?0:i,y2:v?r.h:i,stroke:'#e6e9dc',
                'vector-effect':'non-scaling-stroke'}));
        }
        if(r.exclude){
            const b=r.exclude;
            plot.append(rect(b.x,b.y,b.w,b.h,'#c3deda','#94b4ae'));
        }
        for(const p of passages()) plot.append(svgNode('line',{x1:p.x,y1:p.y,x2:p.x+p.w,y2:p.y+p.h,
            stroke:'#2093ba','stroke-width':6,'vector-effect':'non-scaling-stroke'}));
        for(const i of local().sort((a,b)=>Number(a===active)-Number(b===active))){
            const f=shown(i),b=boundsOf(f);
            if(i===active){
                const outline=rect(b.x,b.y,b.w,b.h,'#e9a66d24','#c75824');
                outline.setAttribute('stroke-dasharray','5 4');plot.append(outline);
            }
            plot.append(symbol(f,i===active));
        }
        el('help').textContent=meters(r.w)+' × '+meters(r.h)+' m · Arraste a peça ou use as medidas. Azul indica abertura.';
    }
    function refresh(note=''){
        draw();
        el('adapt').hidden=true;
        const indices=local();
        list.replaceChildren(...indices.map((i,j)=>new Option((j+1)+'. '+title(items[i].kind),String(i))));
        list.value=String(active);
        el('options').hidden=active<0;
        message.textContent=note;
        if(active<0) return;
        const f=shown(),k=f.kind;
        if(!note) message.textContent=warning(f);
        for(const key of fields) input(key).value=cm(f[key]);
        el('box').hidden=!isBox(k);
        if(isBox(k)) shell.value=k;
        el('entry').hidden=!isBox(k)||isCabin(k);
        select('door').value=hasDoor(f)?'slide':'free';
        el('alt').hidden=!f.z;
        el('level').textContent=category(k)==='Torneira'?'Altura da base (cm)':k==='rain'||k==='electric'?
            'Altura da ducha (cm)':'Altura total (cm)';
        el('note').textContent='Giro de '+f.q*90+'°. '+(isCabin(k)?
            'Entrada à '+(k==='cabin'?'direita':'esquerda')+'. Vidro nas duas laterais e no fundo. Na frente, a porta de correr abre com E, clique ou toque. A seta indica para onde ela corre.':
            isBox(k)?(f.slider?'A seta mostra o sentido de abertura. Toque na porta ou use E na visita 3D.':'Entrada sem porta. Escolha a porta de correr para fechar a frente.'):
            k==='granite'?'A bica alta branca já vem com a cuba inox. Encoste a borda traseira sob a janela e confira a altura no 3D.':
            isSink(k)?'Para incluir uma torneira, escolha o modelo no catálogo com esta pia selecionada.':
            'Posição a partir do canto superior esquerdo do ambiente.');
    }
    function chooseRoom(){
        const groups=new Map<string,HTMLOptGroupElement>();
        model.replaceChildren();
        const preferred=kitchen()?'single':rBath()?'tank':'vanity';
        for(const k of [preferred,...kinds.filter(m=>m!==preferred)] as Model[]){
            const categoryName=category(k);
            if(!groups.has(categoryName)){
                const group=document.createElement('optgroup');
                group.label=categoryName;groups.set(categoryName,group);model.append(group);
            }
            const f=createItem(k,'',false);
            groups.get(categoryName)!.append(new Option(title(k)+' · '+cm(f.w)+' × '+cm(f.d)+' cm',k));
        }
        active=local()[0]??-1;refresh();
    }
    function limit(f:Fixture){
        const b=boundsOf(f),r=area();
        return {...f,x:Math.max(0,Math.min(r.w-b.w,Math.round(f.x))),y:Math.max(0,Math.min(r.h-b.h,Math.round(f.y)))};
    }
    const cabinIssue='A cabine precisa de pelo menos 70 × 50 cm e altura de 100 cm. Ajuste as medidas antes da troca.';
    const cabinFits=(f:Fixture)=>f.w>=700&&f.d>=500&&f.z>=1000;
    function add(adapt=false){
        if(items.length>=100){message.textContent='Limite de 100 itens por construção.';return;}
        const r=area(),k=model.value as Model,f=createItem(k,r.id,r.bath);
        const selected=active>=0?shown():undefined;
        const water=['Chuveiro','Ralo'].includes(category(k));
        const nearby=water?local().reverse().find(i=>isBox(items[i].kind)):undefined;
        if(adapt){
            f.w=Math.min(r.w,f.w);f.d=Math.min(r.h,f.d);
            if(Math.min(f.w,f.d)<40) {message.textContent='Confira as medidas do cômodo.';return;}
        }
        if(k==='granite'&&(f.w<600||f.d<400)){
            message.textContent='A bancada com cuba precisa de pelo menos 60 × 40 cm.';return;
        }
        if(isCabin(k)){
            if(!cabinFits(f)){message.textContent=cabinIssue;return;}
        }else if(isBox(k)&&f.w>=700&&f.d>=450) f.slider=true;
        const base=nearby!==undefined&&(!selected||!isBox(selected.kind))?shown(nearby):selected;
        let target:Fixture|undefined,fallback:Fixture|undefined;
        if(base && ((isSink(base.kind)&&category(k)==='Torneira')||
            (isBox(base.kind)&&['Chuveiro','Ralo'].includes(category(k))))){
            const b=boundsOf(base);
            const fx=isSink(base.kind)?(base.kind==='right'?.76:base.kind==='single'||base.kind==='left'?.24:base.kind==='double'?.29:.5):.5;
            const fy=isSink(base.kind)||k==='electric'?0:.5;
            if(isSink(base.kind)) f.z=Math.min(2600,Math.max(100,base.z+(k==='wallTap'?230:base.kind==='vanity'?-135:0)));
            const child={...f,x:Math.round(base.w*fx-f.w/2),y:Math.round((base.d-f.d)*fy)};
            let g=child;
            for(let i=0;i<base.q;i++) g=orient(g,{...b,w:i%2?base.w:base.d},true);
            target=limit({...g,x:b.x+g.x,y:b.y+g.y});
            if(!fit(target)) target=undefined;
        }
        let tight:Fixture|undefined;
        for(const q of [0,1]){
            if(target) break;
            const b=boundsOf({...f,q});
            const xs=[reserve(),r.w-b.w-reserve(),...local().map(i=>{const a=boundsOf(shown(i));return a.x+a.w+50;})];
            const ys=[reserve(),r.h-b.h-reserve(),...local().map(i=>{const a=boundsOf(shown(i));return a.y+a.h+50;})];
            if(r.exclude){xs.push(r.exclude.x+r.exclude.w);ys.push(r.exclude.y+r.exclude.h);}
            if(reserve()){xs.push(0,r.w-b.w);ys.push(0,r.h-b.h);}
            outer:for(const y of ys) for(const x of xs){
                const g={...f,x,y,q};
                if(!fit(g)) continue;
                fallback??=g;
                if(!local().some(i=>intersects(boundsOf(g),boundsOf(shown(i))))&&!warning(g,-1).includes('abertura')){
                    if(Math.min(x,y,r.w-b.w-x,r.h-b.h-y)<reserve()){tight??=g;continue;}
                    target=g;break outer;
                }
            }
        }
        target??=tight??fallback;
        if(!target){
            if(!adapt && (f.w>r.w||f.d>r.h) && Math.min(r.w,r.h)>=40){
                el('adapt').hidden=false;
                el('adapt').textContent='Usar '+cm(Math.min(f.w,r.w))+' × '+cm(Math.min(f.d,r.h))+' cm';
                message.textContent='O modelo é maior que o cômodo. Quer ajustar a peça?';
            }else message.textContent='O modelo não cabe aqui. Experimente outra peça ou ambiente.';
            return;
        }
        active=items.length;store(target);refresh();
    }
    const issue='Confira as medidas e a posição. A peça deve caber no ambiente.';
    function read(){
        if(active<0) return true;
        const f=shown();
        for(const key of fields) f[key]=parseLength(input(key).value,true);
        if(f.kind==='granite'&&(f.w<600||f.d<400||f.z<500||f.z>2200)){
            message.textContent='Para a cuba e a bica, use ao menos 60 × 40 cm e altura entre 50 e 220 cm.';return false;
        }
        if(isCabin(f.kind)){
            if(!cabinFits(f)){message.textContent=cabinIssue;return false;}
        }else if(isBox(f.kind)&&select('door').value==='slide'){
            if(f.w<700||f.d<450||f.z<1000){
                message.textContent='Para abrir e entrar, use no mínimo 70 × 45 cm e 100 cm de altura, ou escolha passagem livre.';
                return false;
            }
            f.slider=true;
        }else delete f.slider;
        if(!(f.w>=40&&f.d>=40&&f.w<=10000&&f.d<=10000&&
            (items[active].z?f.z>=100&&f.z<=2600:f.z===0)&&fit(f))){
            message.textContent=issue;return false;
        }
        store(f);message.textContent=warning(f);draw();return true;
    }
    for(const k of fields) input(k).addEventListener('change',read,on);
    shell.addEventListener('change',()=>{
        if(active<0||!isBox(items[active].kind)) return;
        const next=shell.value as Model;
        shell.value=items[active].kind;
        if(!isBox(next)||!read()) return;
        // Trocar apenas o fechamento no sistema de coordenadas original.
        const old=items[active],f={...old,kind:next};
        if(isCabin(next)){
            if(!cabinFits(f)){message.textContent=cabinIssue;return;}
            delete f.slider;
        }else if(hasDoor(old)) f.slider=true;
        items[active]=f;
        refresh();
    },on);
    select('door').addEventListener('change',()=>{if(read()) refresh();},on);
    el('add').addEventListener('click',()=>{if(read()) add();},on);
    el('adapt').addEventListener('click',()=>{if(read()) add(true);},on);
    model.addEventListener('change',()=>{el('adapt').hidden=true;message.textContent='';},on);
    el('turn').addEventListener('click',()=>{
        if(!read()) return;
        const f=shown(),g=limit({...f,q:(f.q+1)%4});
        if(!fit(g)){message.textContent=issue;return;}
        store(g);refresh();
    },on);
    el('remove').addEventListener('click',()=>{
        if(active<0) return;
        items.splice(active,1);active=local()[0]??-1;refresh();
    },on);
    list.addEventListener('change',()=>{active=Number(list.value);refresh();},on);
    room.addEventListener('change',chooseRoom,on);
    let drag:{id:number,x:number,y:number}|null=null;
    const pointer=(e:PointerEvent)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(plot.getScreenCTM()!.inverse());
    plot.addEventListener('pointerdown',e=>{
        if(drag||e.button!==0) return;
        const p=pointer(e),min=20/plot.getScreenCTM()!.a;
        const index=local().reverse().map(i=>({i,b:boundsOf(shown(i))}))
            .filter(({b})=>Math.abs(p.x-b.x-b.w/2)<=Math.max(min,b.w/2)&&Math.abs(p.y-b.y-b.h/2)<=Math.max(min,b.h/2))
            .sort((a,b)=>a.b.w*a.b.h-b.b.w*b.b.h)[0]?.i;
        if(index===undefined) return;
        active=index;const f=shown();
        drag={id:e.pointerId,x:p.x-f.x,y:p.y-f.y};plot.setPointerCapture(e.pointerId);refresh();
    },on);
    plot.addEventListener('pointermove',e=>{
        if(!drag||drag.id!==e.pointerId||active<0) return;
        const p=pointer(e),g=limit({...shown(),x:Math.round((p.x-drag.x)/10)*10,y:Math.round((p.y-drag.y)/10)*10});
        if(fit(g)){store(g);refresh();}
    },on);
    plot.addEventListener('lostpointercapture',()=>{drag=null;},on);
    el('save').addEventListener('click',()=>{if(read()){save({...plan,fixtures:items});dialog.close();}},on);
    el('cancel').addEventListener('click',()=>dialog.close(),on);
    dialog.addEventListener('close',()=>{
        events.abort();room.replaceChildren();list.replaceChildren();plot.replaceChildren();
        message.textContent='';el('help').textContent='';el('note').textContent='';
        for(const key of fields) input(key).value='';
    },{once:true});
    chooseRoom();dialog.showModal();
    for(const p of dialog.querySelectorAll('.fx-body,.fx-tools')) p.scrollTop=0;
}
