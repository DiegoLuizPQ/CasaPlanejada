import type {Rect} from './geometry';
type Side='n'|'e'|'s'|'w';
type Box={w:number,h:number};
export type Opening={id:string,bath:boolean,kind:'door'|'window',side:Side,offset:number,width:number};
const sides:Side[]=['n','e','s','w'];
const names={n:'Superior',e:'Direita',s:'Inferior',w:'Esquerda'};
const horizontal=(side:Side)=>side==='n'||side==='s';
const length=(b:Box,side:Side)=>horizontal(side)?b.w:b.h;

export function openingError(o:Opening,b:Box|undefined,others:Opening[]) {
    if(!b || !Number.isInteger(o.offset) || !Number.isInteger(o.width) || o.width<1 || o.offset<0 ||
        o.offset+o.width>length(b,o.side)) return 'A abertura precisa caber na parede.';
    if(others.some(p=>p!==o && p.id===o.id && p.bath===o.bath && p.side===o.side &&
        o.offset<p.offset+p.width && p.offset<o.offset+o.width)) return 'Há portas ou janelas sobrepostas.';
    return '';
}

// O início é medido da esquerda ou do topo. O documento usa a planta sem giro.
export function orientOpening(o:Opening,box:Box,reverse=false):Opening {
    const side=sides[(sides.indexOf(o.side)+(reverse?3:1))%4];
    const flip=reverse?horizontal(o.side):!horizontal(o.side);
    return {...o,side,offset:flip?length(box,o.side)-o.offset-o.width:o.offset};
}

export function drawOpening(c:CanvasRenderingContext2D,o:Opening,b:Box,x:number,y:number,s:number,selected=false) {
    const vertical=!horizontal(o.side),side=o.side;
    const span=o.width*s;
    const sign=side==='s'||side==='e'?-1:1;
    c.save();
    c.translate(x+(vertical?(side==='e'?b.w:0):o.offset)*s,y+(vertical?o.offset:(side==='s'?b.h:0))*s);
    if(vertical) c.transform(0,1,sign,0,0,0);else c.scale(1,sign);
    c.strokeStyle=selected?'#b44c2b':o.kind==='door'?'#76402b':'#116e89';
    c.fillStyle='#fffefa';
    const weight=Math.min(7,Math.max(3,span*.16));
    c.fillRect(0,-weight/2,span,weight);
    c.lineWidth=selected?2.5:1.6;
    if(o.kind==='window') {
        c.strokeRect(0,-weight/2,span,weight);
        c.beginPath();c.moveTo(0,0);c.lineTo(span,0);c.stroke();
    } else {
        const leaf=Math.min(span,(vertical?b.w:b.h)*s);
        c.beginPath();c.moveTo(0,0);c.lineTo(0,leaf);
        c.moveTo(span,-weight/2);c.lineTo(span,weight/2);c.stroke();
        c.beginPath();c.ellipse(0,0,span,leaf,0,0,Math.PI/2);c.lineWidth=1.2;c.stroke();
    }
    c.restore();
}

export function editOpenings(r:Rect,bath:boolean,turn:boolean,all:Opening[],save:(next:Opening[])=>void) {
    const modal=document.querySelector<HTMLDialogElement>('#openings-dialog')!;
    const form=modal.querySelector('form')!;
    const by=(name:string)=>modal.querySelector<HTMLInputElement>('#opening-'+name)!;
    const list=modal.querySelector<HTMLSelectElement>('#opening-list')!;
    const canvas=modal.querySelector('canvas')!,c=canvas.getContext('2d')!;
    const scale=Math.min(732/r.w,312/r.h),x=(840-r.w*scale)/2,y=(420-r.h*scale)/2;
    const unturned=turn?{w:r.h,h:r.w}:r;
    const local=all.filter(o=>o.id===r.id && o.bath===bath).map(o=>turn?orientOpening(o,unturned):o);
    const remaining=all.filter(o=>o.id!==r.id || o.bath!==bath);
    const value=(n:number)=>String(n/1000).replace('.',',');
    const mm=(key:string)=>{
        const raw=by(key).value.trim().replace(',','.');
        return /^\d{1,4}(\.\d{1,3})?$/.test(raw)?Math.round(Number(raw)*1000):NaN;
    };
    const side=()=>by('side').value as Side;
    const read=():Opening=>({id:r.id,bath,side:side(),kind:by('kind').value as Opening['kind'],width:mm('width'),offset:mm('offset')});
    const index=()=>Number(list.value);
    const others=()=>local.filter((_,i)=>i!==index());
    const show=(message:string)=>{
        by('error').textContent=message;
        by('error').hidden=!message;
    };
    const paint=()=>{
        const o=read(),rest=others();
        if(index()>=0) list.selectedOptions[0].textContent=(o.kind==='door'?'Porta':'Janela')+' '+(index()+1)+' · '+names[o.side];
        const error=openingError(o,r,rest);
        show(error);
        c.clearRect(0,0,840,420);
        c.fillStyle='#fffcf5';c.strokeStyle='#2a554b';c.lineWidth=4;
        c.fillRect(x,y,r.w*scale,r.h*scale);c.strokeRect(x,y,r.w*scale,r.h*scale);
        c.fillStyle='#23483c';c.textAlign='center';c.font='26px sans-serif';
        c.fillText(value(length(r,o.side))+' m',420,28);
        c.save();c.scale(2,2);
        for(const p of rest) drawOpening(c,p,r,x/2,y/2,scale/2);
        if(!openingError(o,r,[])) drawOpening(c,o,r,x/2,y/2,scale/2,true);
        c.restore();
        return !error;
    };
    const center=()=>{
        const len=length(r,side());
        by('offset').value=value(Math.max(0,Math.round((len-(mm('width')||0))/2)));
        paint();
    };
    const load=()=>{
        local.forEach((p,i)=>list.options[i+1].textContent=(p.kind==='door'?'Porta':'Janela')+' '+(i+1)+' · '+names[p.side]+' · '+value(p.offset)+' m');
        const o=local[index()];
        by('kind').value=o?.kind??'door';
        by('side').value=o?.side??'n';
        by('width').value=value(o?.width??Math.min(r.w,800));
        by('delete').hidden=!o;
        by('apply').textContent=o?'Salvar':'Adicionar';
        if(o) {by('offset').value=value(o.offset);paint();} else center();
    };
    const submit=(next:Opening[])=>{
        if(remaining.length+next.length>600) {show('Limite de 600 aberturas por construção.');return;}
        modal.close();
        save([...remaining,...next.map(o=>turn?orientOpening(o,r,true):o)]);
    };
    const controller=new AbortController(),opts={signal:controller.signal};
    modal.addEventListener('close',()=>controller.abort(),{once:true});
    list.replaceChildren(new Option('+ Nova abertura','-1'),...local.map((o,i)=>new Option(
        (o.kind==='door'?'Porta':'Janela')+' '+(i+1)+' · '+names[o.side]+' · '+value(o.offset)+' m',String(i))));
    list.addEventListener('change',load,opts);
    by('close').addEventListener('click',()=>modal.close(),opts);
    by('delete').addEventListener('click',()=>submit(others()),opts);
    by('side').addEventListener('change',center,opts);
    by('kind').addEventListener('change',()=>{
        if(index()<0) {
            by('width').value=value(Math.min(length(r,side()),by('kind').value==='door'?800:1200));
            center();
        } else paint();
    },opts);
    for(const key of ['offset','width']) by(key).addEventListener('input',paint,opts);
    form.addEventListener('submit',e=>{
        e.preventDefault();
        if(!paint()) return;
        const next=local.slice();
        if(index()<0) next.push(read()); else next[index()]=read();
        submit(next);
    },opts);
    const locate=(e:PointerEvent)=>{
        const rect=canvas.getBoundingClientRect();
        const a=((e.clientX-rect.left)*840/rect.width-x)/scale;
        const b=((e.clientY-rect.top)*420/rect.height-y)/scale;
        const distances=[Math.abs(b),Math.abs(r.w-a),Math.abs(r.h-b),Math.abs(a)];
        const nearest=sides[distances.indexOf(Math.min(...distances))];
        by('side').value=nearest;
        const size=mm('width')||0;
        const pos=Math.round(((horizontal(nearest)?a:b)-size/2)/10)*10;
        by('offset').value=value(Math.max(0,Math.min(length(r,nearest)-size,pos)));
        paint();
    };
    canvas.addEventListener('pointerdown',e=>{
        if(e.button!==0 || !e.isPrimary) return;
        canvas.setPointerCapture(e.pointerId);locate(e);
    },opts);
    canvas.addEventListener('pointermove',e=>{if(canvas.hasPointerCapture(e.pointerId) && e.isPrimary) locate(e);},opts);
    load();modal.showModal();modal.scrollTop=0;
}
