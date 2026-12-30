import {catalog,leaves,symbol,projection,type Kind} from './symbols';
import {labelPosition,openingBounds,pixels} from './labels';
import type {Area} from './suggestions';
import type {Rect} from './geometry';
type Side='n'|'e'|'s'|'w';
type Box={w:number,h:number};
export type Opening={id:string,bath:boolean,kind:Kind,side:Side,offset:number,width:number};
const sides:Side[]=['n','e','s','w'];
function populate(select:HTMLSelectElement,adding=false) {
    select.replaceChildren();
    if(adding) {
        const prompt=new Option('+ Adicionar abertura','',true,true);
        prompt.disabled=true;
        select.add(prompt);
    }
    const groups=new Map<string,HTMLOptGroupElement>();
    for(const [key,{group,name}] of Object.entries(catalog)) {
        let options=groups.get(group);
        if(!options) {
            options=document.createElement('optgroup');
            options.label=group;
            groups.set(group,options);
            select.append(options);
        }
        options.append(new Option(name,key));
    }
}
const names={n:'Superior',e:'Direita',s:'Inferior',w:'Esquerda'};
const horizontal=(side:Side)=>side==='n'||side==='s';
const length=(b:Box,side:Side)=>horizontal(side)?b.w:b.h;

export function openingError(o:Opening,b:Box|undefined,others:Opening[]) {
    if(!Object.hasOwn(catalog,o.kind)) return 'Abertura inválida.';
    if(!b || !Number.isInteger(o.offset) || !Number.isInteger(o.width) || o.width<1 || o.offset<0 ||
        o.offset+o.width>length(b,o.side)) return 'A abertura precisa caber na parede.';
    if(others.some(p=>p!==o && p.id===o.id && p.bath===o.bath && p.side===o.side &&
        o.offset<p.offset+p.width && p.offset<o.offset+o.width)) return 'Há aberturas sobrepostas.';
    return '';
}

// O início é medido da esquerda ou do topo. O documento usa a planta sem giro.
export function orientOpening(o:Opening,box:Box,reverse=false):Opening {
    const side=sides[(sides.indexOf(o.side)+(reverse?3:1))%4];
    const flip=reverse?horizontal(o.side):!horizontal(o.side);
    return {...o,side,offset:flip?length(box,o.side)-o.offset-o.width:o.offset};
}

// As posições e o banheiro já chegam girados, mas a abertura é salva sem giro.
export function placedOpenings(openings:Opening[],rooms:Rect[],frame?:Box|null) {
    const result:{item:Opening,area:Area}[]=[];
    const owners=new Map(rooms.map(r=>[r.id,r]));
    for(const o of openings) {
        if(o.id==='frame' && frame) {
            result.push({item:o,area:{...frame,x:0,y:0}});
            continue;
        }
        const owner=owners.get(o.id);
        if(!owner || (o.bath && !owner.bath)) continue;
        const b=o.bath?owner.bath:undefined;
        const area=b?{...b,x:owner.x+b.x,y:owner.y+b.y}:owner;
        if(area.w<=0 || area.h<=0) continue;
        const item=owner.turn?orientOpening(o,{w:area.h,h:area.w}):o;
        result.push({item,area});
    }
    return result;
}

const colors:Record<string,string>={'Portas':'#76402b','Portões de garagem':'#584588','Janelas':'#116e89','Vãos livres':'#205f51'};

export function openingGeometry(o:Opening,b:Box,x:number,y:number,s:number,wall:number) {
    const vertical=!horizontal(o.side),side=o.side;
    const span=o.width*s;
    const sign=side==='s'||side==='e'?-1:1;
    const left=x+(vertical?(side==='e'?b.w:0):o.offset)*s;
    const top=y+(vertical?o.offset:(side==='s'?b.h:0))*s;
    const weight=Math.min(7,Math.max(3,span*.16));
    const end=o.kind==='passage'?Math.max(3,weight/2):weight/2;
    const outer=o.kind==='passage'?Math.max(end,wall+1):end;
    return {vertical,sign,left,top,span,limit:(vertical?b.w:b.h)*s,weight,outer,end,color:o.kind==='glassSlide'?'#007994':colors[catalog[o.kind].group]};
}

export function drawOpening(c:CanvasRenderingContext2D,o:Opening,b:Box,x:number,y:number,s:number,selected=false,wall=0) {
    const {vertical,sign,left,top,span,limit,weight,outer,end,color}=openingGeometry(o,b,x,y,s,wall);
    c.save();
    c.translate(left,top);
    if(vertical) c.transform(0,1,sign,0,0,0);else c.scale(1,sign);
    c.strokeStyle=selected?'#b44c2b':color;
    c.fillStyle='#fffefa';
    c.fillRect(0,-outer,span,outer+end);
    c.lineWidth=selected?2.5:1.6;
    const line=(...xy:number[])=>{
        c.beginPath();c.moveTo(xy[0],xy[1]);
        for(let i=2;i<xy.length;i+=2) c.lineTo(xy[i],xy[i+1]);
        c.stroke();
    };
    symbol({
        line,
        rect:(x,y,w,h)=>c.strokeRect(x,y,w,h),
        swing:(x,dx,depth)=>{
            c.beginPath();
            c.ellipse(x,0,Math.abs(dx),depth,0,dx<0?Math.PI/2:0,dx<0?Math.PI:Math.PI/2);
            c.stroke();
        },
        pivot:x=>{c.beginPath();c.arc(x,0,2,0,Math.PI*2);c.stroke();},
        dashed:w=>{c.setLineDash([4,3]);line(0,0,w,0);c.setLineDash([]);}
    },o.kind,span,limit,weight,outer);
    c.restore();
}

// As coordenadas do painel já incluem o giro do cômodo.
export function freeOpening(b:Box,items:Opening[],width:number) {
    let best:{side:Side,offset:number,width:number}|undefined;
    for(const side of sides) {
        const end=length(b,side);
        const wall=items.filter(o=>o.side===side).sort((a,b)=>a.offset-b.offset);
        let start=0;
        for(const o of [...wall,{offset:end,width:0}]) {
            const room=o.offset-start;
            if(room>=width) return {side,offset:start+Math.round((room-width)/2),width};
            if(room>(best?.width??0)) best={side,offset:start,width:room};
            start=o.offset+o.width;
        }
    }
    return best;
}

type Point={x:number,y:number};
const along=(p:Point,s:Side)=>horizontal(s)?p.x:p.y;
const inward=(p:Point,s:Side,b:Box)=>s==='n'?p.y:s==='s'?b.h-p.y:s==='w'?p.x:b.w-p.x;

// Distância ao vão na parede. A folha e o arco também são alvos de seleção.
export function hitOpening(b:Box,items:Opening[],p:Point,radius:number) {
    let hit=-1,closest=radius,wallDistance=Infinity;
    items.forEach((o,i)=>{
        const t=along(p,o.side)-o.offset,d=inward(p,o.side,b);
        const wall=Math.hypot(Math.max(0,-t,t-o.width),d);
        let distance=wall;
        const h=projection(o.kind,o.width,horizontal(o.side)?b.h:b.w);
        for(const {x,dx} of leaves(o.kind,o.width)) {
            const u=(t-x)*Math.sign(dx);
            distance=Math.min(distance,Math.hypot(u,Math.max(0,-d,d-h)));
            if(u>=0 && d>=0 && h>0) {
                const a=Math.atan2(d/h,u/Math.abs(dx));
                distance=Math.min(distance,Math.hypot(u-Math.abs(dx)*Math.cos(a),d-h*Math.sin(a)));
            }
        }
        if(o.kind==='foldDoor' && t>=0 && t<=o.width) {
            const wave=1-Math.abs((t*4/o.width)%2-1);
            distance=Math.min(distance,Math.abs(d-wave*h));
        }
        if(distance<closest || (distance===closest && wall<wallDistance)) {
            closest=distance;wallDistance=wall;hit=i;
        }
    });
    return hit;
}

// O desenho e os gestos usam a mesma escala, inclusive ao recolher os controles.
export function openingViewport(r:Box,folded:boolean) {
    const height=folded?840:420;
    const scale=Math.min(732/r.w,(height-(folded?132:108))/r.h);
    return {height,scale,x:(840-r.w*scale)/2,y:(height-r.h*scale)/2+(folded?12:0)};
}

export function editOpenings(r:Rect,bath:boolean,turn:boolean,all:Opening[],save:(next:Opening[])=>void) {
    const modal=document.querySelector<HTMLDialogElement>('#openings-dialog')!;
    const form=modal.querySelector('form')!;
    const by=<T extends HTMLElement=HTMLElement>(name:string)=>modal.querySelector<T>('#opening-'+name)!;
    const fields=by<HTMLFieldSetElement>('fields'),list=by<HTMLDivElement>('list');
    const field=(name:string)=>by<HTMLInputElement|HTMLSelectElement>(name);
    const add=by<HTMLSelectElement>('add');
    populate(add,true);
    populate(by<HTMLSelectElement>('kind'));
    const canvas=by<HTMLCanvasElement>('map'),c=canvas.getContext('2d')!;
    const compact=matchMedia('(max-width:760px), (max-width:1024px) and (max-height:530px)');
    const options=by<HTMLButtonElement>('options');
    let expanded=false,folded=false;
    let viewport=openingViewport(r,false);
    const unturned=turn?{w:r.h,h:r.w}:r;
    const belongs=(o:Opening)=>o.id===r.id && o.bath===bath;
    const items=all.filter(belongs).map(o=>turn?orientOpening(o,unturned):{...o});
    const initial=items.slice(),limit=600-all.length+items.length;
    let current=-1;
    const value=(n:number)=>String(n/1000).replace('.',',');
    const mm=(key:string)=>{
        const raw=field(key).value.trim().replace(',','.');
        return /^\d{1,4}(\.\d{1,3})?$/.test(raw)?Math.round(Number(raw)*1000):NaN;
    };
    const side=()=>field('side').value as Side;
    const read=():Opening=>({id:r.id,bath,side:side(),kind:field('kind').value as Opening['kind'],width:mm('width'),offset:mm('offset')});
    const show=(message='')=>{
        by('error').textContent=message;
        by('error').hidden=!message;
    };
    const label=(i:number,o:Opening)=>{
        const button=list.children[i] as HTMLButtonElement;
        const name=catalog[o.kind].name+' '+(i+1);
        button.textContent=name;
        const detail=document.createElement('small');
        detail.textContent=names[o.side]+' · '+value(o.offset)+'\u202fm';
        button.append(detail);
        button.setAttribute('aria-pressed',String(current===i));
    };
    const paint=(selected=items[current])=>{
        const {height,x,y,scale}=viewport;
        c.clearRect(0,0,840,height);
        c.fillStyle='#fffcf5';c.strokeStyle='#2a554b';c.lineWidth=4;
        c.fillRect(x,y,r.w*scale,r.h*scale);
        if(!bath && r.bath) {
            // O retângulo já acompanha o giro e as alterações da suíte.
            const box=pixels(r.bath,scale,x,y);
            c.fillStyle='#d6efee';c.strokeStyle='#247571';
            c.fillRect(box.x,box.y,box.w,box.h);
            c.strokeRect(box.x,box.y,box.w,box.h);
            const room={x,y,w:r.w*scale,h:r.h*scale};
            const blocked=items.map((o,i)=>openingBounds(i===current && selected?selected:o,room,scale,i===current?18:10));
            c.fillStyle='#12504e';c.font='bold 29px DM, sans-serif';c.textAlign='center';c.textBaseline='middle';
            for(const name of ['Banho','B']) {
                const pos=labelPosition(box,c.measureText(name).width+12,40,blocked);
                if(pos) {c.fillText(name,pos.x,pos.y);break;}
            }
            c.textBaseline='alphabetic';
        }
        c.strokeStyle='#2a554b';
        c.strokeRect(x,y,r.w*scale,r.h*scale);
        c.fillStyle='#23483c';c.textAlign='center';c.font=folded?'bold 34px DM, sans-serif':'30px sans-serif';
        c.fillText(value(length(r,selected?.side??'n'))+' m',420,folded?42:34);
        c.save();c.scale(2,2);
        items.forEach((o,i)=>{if(i!==current) drawOpening(c,o,r,x/2,y/2,scale/2);});
        if(selected) {
            const o=selected,s=o.side;
            drawOpening(c,o,r,x/2,y/2,scale/2,true);
            const mid=o.offset+o.width/2;
            c.beginPath();
            c.arc((x+(horizontal(s)?mid:s==='e'?r.w:0)*scale)/2,
                  (y+(!horizontal(s)?mid:s==='s'?r.h:0)*scale)/2,folded?10:7,0,Math.PI*2);
            c.fillStyle='#b44c2b';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();
        }
        c.restore();
    };
    const dirty=()=>items.length!==initial.length || items.some((o,i)=>{
        const old=initial[i];
        return old.kind!==o.kind || old.side!==o.side || old.offset!==o.offset || old.width!==o.width;
    });
    // Só o botão Salvar altera a planta. O último valor válido fica disponível
    // para corrigir uma medida parcial ou cancelar um arraste interrompido.
    const update=(preview=false)=>{
        let error='';
        if(current>=0) {
            const o=read();
            error=openingError(o,r,items.filter((_,i)=>i!==current));
            if(!error) {items[current]=o;label(current,o);}
            paint(openingError(o,r,[])?items[current]:o);
        } else paint();
        // Evita deslocar o desenho sob o dedo ao atravessar outra abertura.
        if(!preview) show(error);
        by<HTMLButtonElement>('apply').disabled=!!error || !dirty();
        return !error;
    };
    const revealSelection=()=>{
        if(list.hidden) return;
        const active=list.children[current] as HTMLElement|undefined;
        if(active) {
            const box=active.getBoundingClientRect(),area=list.getBoundingClientRect();
            const top=box.top-area.top,left=box.left-area.left;
            if(left<0) list.scrollLeft+=left;
            else if(left+active.offsetWidth>list.clientWidth) list.scrollLeft+=left+active.offsetWidth-list.clientWidth;
            if(top<0) list.scrollTop+=top;
            else if(top+active.offsetHeight>list.clientHeight) list.scrollTop+=top+active.offsetHeight-list.clientHeight;
        }
    };
    const layout=()=>{
        folded=compact.matches && !expanded;
        options.hidden=!compact.matches || current<0;
        options.textContent=folded?'Opções':'Recolher';
        options.setAttribute('aria-expanded',String(!folded));
        modal.classList.toggle('opening-folded',folded);
        fields.hidden=by('delete').hidden=list.hidden=folded || current<0;
        fields.disabled=current<0;
        viewport=openingViewport(r,folded);
        if(canvas.height!==viewport.height) canvas.height=viewport.height;
    };
    const load=(i:number)=>{
        current=i;
        by('count').textContent=items.length?'('+items.length+')':'';
        const o=items[i];
        if(!o) expanded=false;
        layout();
        if(o) {
            field('kind').value=o.kind;field('side').value=o.side;
            field('offset').value=value(o.offset);field('width').value=value(o.width);
        }
        for(let k=0;k<items.length;k++) {
            if(!list.children[k]) {
                const button=document.createElement('button');
                button.type='button';
                list.append(button);
            }
            label(k,items[k]);
        }
        while(list.children.length>items.length) list.lastElementChild!.remove();
        update();
        revealSelection();
    };
    const controller=new AbortController(),opts={signal:controller.signal};
    modal.addEventListener('close',()=>controller.abort(),{once:true});
    const refreshLayout=()=>{
        if(compact.matches && !fields.hidden && !update()) expanded=true;
        layout();
        const o=current>=0?read():undefined;
        paint(o && !openingError(o,r,[])?o:items[current]);
        modal.scrollTop=0;
        revealSelection();
    };
    options.addEventListener('click',()=>{
        if(expanded && !update()) return;
        expanded=!expanded;
        refreshLayout();
    },opts);
    compact.addEventListener('change',refreshLayout,opts);
    const cancel=()=>modal.close();
    by('close').addEventListener('click',cancel,opts);
    by('cancel').addEventListener('click',cancel,opts);
    list.addEventListener('click',e=>{
        const button=(e.target as Element).closest('button');
        if(button && update()) load([...list.children].indexOf(button));
    },opts);
    add.addEventListener('change',()=>{
        const kind=add.value as Kind;
        add.value='';
        if(drag || !Object.hasOwn(catalog,kind)) return;
        if(!update()) return;
        if(items.length>=limit) return show('Limite de 600 aberturas por construção.');
        const gap=freeOpening(r,items,catalog[kind].width);
        if(!gap) return show('Não há espaço livre nas paredes.');
        items.push({id:r.id,bath,kind,...gap});
        load(items.length-1);
    },opts);
    by('delete').addEventListener('click',()=>{
        if(current<0) return;
        items.splice(current,1);
        load(Math.min(current,items.length-1));
    },opts);
    field('side').addEventListener('change',()=>{
        const start=mm('offset'),max=length(r,side())-mm('width');
        if(start>max) field('offset').value=value(Math.max(0,max));
        update();
    },opts);
    field('kind').addEventListener('change',()=>update(),opts);
    for(const key of ['offset','width']) field(key).addEventListener('input',()=>update(),opts);
    form.addEventListener('submit',e=>{
        e.preventDefault();
        if(!update() || !dirty()) return;
        const next=items.map(o=>turn?orientOpening(o,r,true):o);
        modal.close();
        save([...all.filter(o=>!belongs(o)),...next]);
    },opts);

    const point=(e:PointerEvent)=>{
        const rect=canvas.getBoundingClientRect();
        const {height,x,y,scale}=viewport;
        return {x:((e.clientX-rect.left)*840/rect.width-x)/scale,
                y:((e.clientY-rect.top)*height/rect.height-y)/scale,
                pixel:840/rect.width/scale};
    };
    const nearest=(p:Point)=>sides.reduce((a,b)=>Math.abs(inward(p,a,r))<=Math.abs(inward(p,b,r))?a:b);
    let drag:{id:number,start:Point,before:Opening,grab:number,hit:boolean,moved:boolean}|undefined;
    canvas.addEventListener('pointerdown',e=>{
        if(e.button!==0 || !e.isPrimary || drag || current<0 || !Number.isFinite(mm('width'))) return;
        const p=point(e),radius=(e.pointerType==='mouse'?9:15)*p.pixel;
        const i=hitOpening(r,items,p,radius);
        if(i>=0 && i!==current) {
            if(!update()) return;
            load(i);
        }
        if(i<0 && (Math.abs(inward(p,nearest(p),r))>radius*1.5 || p.x < -radius || p.x>r.w+radius ||
            p.y < -radius || p.y>r.h+radius)) return;
        const before=items[current];
        const grab=i<0?before.width/2:Math.min(before.width,Math.max(0,along(p,before.side)-before.offset));
        canvas.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,start:p,before,grab,hit:i>=0,moved:false};
    },opts);
    const locate=(e:PointerEvent,release=false)=>{
        if(!drag || e.pointerId!==drag.id) return;
        const p=point(e);
        if(Math.hypot(p.x-drag.start.x,p.y-drag.start.y)>4*p.pixel) drag.moved=true;
        if(!drag.moved && (drag.hit || !release)) return;
        const s=nearest(p);
        field('side').value=s;
        const pos=Math.round((along(p,s)-drag.grab)/10)*10;
        field('offset').value=value(Math.max(0,Math.min(length(r,s)-mm('width'),pos)));
        update(folded && !release);
    };
    canvas.addEventListener('pointermove',e=>locate(e),opts);
    canvas.addEventListener('pointerup',e=>{
        if(drag?.id!==e.pointerId) return;
        locate(e,true);
        if((drag.moved || !drag.hit) && !by('error').hidden) {
            const message=by('error').textContent;
            items[current]=drag.before;
            load(current);
            show(message??'');
        }
        drag=undefined;
    },opts);
    // Outra ação durante um arraste não deve mudar o índice sob o dedo.
    form.addEventListener('click',e=>{
        if(drag) {e.preventDefault();e.stopPropagation();}
    },{...opts,capture:true});
    const interrupt=(e:PointerEvent)=>{
        if(drag?.id!==e.pointerId) return;
        items[current]=drag.before;
        drag=undefined;
        load(current);
    };
    canvas.addEventListener('pointercancel',interrupt,opts);
    canvas.addEventListener('lostpointercapture',interrupt,opts);
    list.replaceChildren();
    list.scrollTop=list.scrollLeft=0;
    load(items.length?0:-1);
    modal.showModal();modal.scrollTop=0;
}
