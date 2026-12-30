import type {Rect,Layout} from './geometry';
import {meters,parseLength} from './geometry';
import {placedOpenings,orientOpening,openingError,type Opening} from './openings';

type Side=Opening['side'];
export type Skin={id:string,side:Side,mode:'glass'|'half',height?:number};
type Size={w:number,h:number};
type Design={skins?:Skin[],canopy?:boolean};
const sides:Side[]=['n','e','s','w'];
export const visibleSide=(side:Side,turn=false)=>sides[(sides.indexOf(side)+(turn?1:0))%4];
export function columns({w,h}:Size){
    const t=Math.min(200,w/3,h/3),points:{x:number,y:number,t:number}[]=[];
    const nx=Math.ceil((w-t)/4000),ny=Math.ceil((h-t)/4000);
    for(let i=0;i<=nx;i++) for(const y of [0,h-t]) points.push({x:i*(w-t)/nx,y,t});
    for(let i=1;i<ny;i++) for(const x of [0,w-t]) points.push({x,y:i*(h-t)/ny,t});
    return points;
}

// Mesmos traços para o canvas do editor, a ampliação e a implantação.
export function marks(plan:Design,rooms:Rect[],frame:Size){
    const out:{x:number,y:number,u:number,v:number,label:string,color:string,dash:boolean,t:number}[]=[];
    if(plan.canopy){
        for(const {x,y,t} of columns(frame)) out.push({x,y,u:x+t,v:y+t,t,label:'Coluna',color:'#194d43',dash:false});
        return out;
    }
    for(const spec of plan.skins??[]){
        const r=spec.id==='frame'?{...frame,turn:false,x:0,y:0}:rooms.find(r=>r.id===spec.id);
        if(!r) continue;
        const side=visibleSide(spec.side,r.turn),vert=side==='e'||side==='w';
        const x=r.x+(side==='e'?r.w:0),y=r.y+(side==='s'?r.h:0);
        const half=spec.mode==='half';
        out.push({x,y,u:x+(vert?0:r.w),v:y+(vert?r.h:0),t:0,dash:half,
            color:half?'#b55425':'#0089ad',label:half?'Meia parede · '+meters(spec.height!)+' m':'Vidro'});
    }
    return out;
}
export function finishesSVG(plan:Design,rooms:Rect[],frame:Size,x:number,y:number,s:number){
    const svg=(name:string)=>document.createElementNS('http://www.w3.org/2000/svg',name);
    const group=svg('g');
    if(plan.canopy){
        const border=svg('rect');
        for(const [k,v] of Object.entries({x,y,width:frame.w*s,height:frame.h*s,stroke:'#194d43',
            'stroke-dasharray':'6 4',fill:'none','stroke-width':2})) border.setAttribute(k,String(v));
        group.append(border);
    }
    for(const m of marks(plan,rooms,frame)){
        const el=svg(m.t?'rect':'line'),title=svg('title');
        title.textContent=m.label;el.append(title);
        const attrs=m.t?{x:x+s*m.x,y:y+s*m.y,width:Math.max(3,m.t*s),height:Math.max(3,m.t*s),fill:m.color}:
            {x1:x+s*m.x,x2:x+s*m.u,y1:y+s*m.y,y2:y+s*m.v,stroke:m.color,'stroke-width':3,'stroke-dasharray':m.dash?'6 3':'none'};
        for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v));
        group.append(el);
    }
    return group;
}

export function editFinish(state:Layout,frame:Rect,rooms:Rect[],names:Map<string,{name:string}>,selected:string,save:(s:Layout)=>void){
    const find=<T extends HTMLElement=HTMLInputElement>(key:string)=>document.getElementById('finish-'+key) as T;
    const dialog=find<HTMLDialogElement>('dialog'),form=find<HTMLFormElement>('form');
    const room=find<HTMLSelectElement>('room'),side=find<HTMLSelectElement>('side'),mode=find<HTMLSelectElement>('kind');
    const canopy=find<HTMLSelectElement>('canopy'),height=find('height'),offset=find('offset'),width=find('width'),gap=find('gap');
    const error=find('error'),list=[frame,...rooms];
    const openings=state.openings??[],skins=state.skins??[];
    room.replaceChildren(...list.map(r=>new Option(names.get(r.id)?.name??'Contorno da construção',r.id)));
    room.value=rooms.some(r=>r.id===selected)?selected:'frame';
    side.value='n';canopy.value=state.canopy?'open':'closed';
    const current=()=>list[room.selectedIndex];
    const localSide=()=>sides[(side.selectedIndex+(current().turn?3:0))%4];
    const here=(v:Skin|Opening)=>v.id===room.value&&v.side===localSide();
    const span=()=>side.selectedIndex%2?current().h:current().w;
    let passage:Opening|undefined;
    let shared='';
    // As coordenadas indicadas ao usuário são sempre as da planta visível.
    function neighbors(){
        const r=current(),v=side.selectedIndex%2===1,after=[1,2].includes(side.selectedIndex);
        const axis=v?r.x+(after?r.w:0):r.y+(after?r.h:0),start=v?r.y:r.x;
        const opposite=sides[(side.selectedIndex+2)%4];
        if(r.id==='frame') return [];
        return rooms.filter(n=>{
            if(n===r) return false;
            const gap=((v?n.x+(after?0:n.w):n.y+(after?0:n.h))-axis)*(after?1:-1);
            const a=v?n.y:n.x,b=a+(v?n.h:n.w);
            return gap>=0&&gap<=2*(state.wall||100)+50&&a<start+span()&&b>start;
        }).map(n=>({n,opposite,start,v}));
    }
    function refresh(){
        error.hidden=true;
        const open=canopy.value==='open';
        find('wall').hidden=open;find('note').hidden=!open;
        find('half').hidden=mode.value!=='half';find('fields').hidden=!gap.checked;
        find('hint').textContent=shared+meters(span())+' m · '+(mode.value==='half'?
            'Cozinha americana. Meça o início '+(side.selectedIndex%2?'de cima para baixo.':'da esquerda para a direita.'):
            mode.value==='glass'?'Depois, use Aberturas para escolher a porta de vidro de correr.':'O acabamento acompanha a parede quando você gira o cômodo.');
    }
    function read(){
        const spec=skins.find(here),r=current();
        mode.value=spec?.mode??'normal';height.value=meters(spec?.height??1100);
        const same=openings.filter(o=>!o.bath&&here(o));
        passage=same.find(o=>o.kind==='passage');
        const shown=passage&&r.turn?orientOpening(passage,{w:r.h,h:r.w}):passage;
        const len=shown?.width??Math.min(1000,span());
        offset.value=meters(shown?.offset??Math.floor((span()-len)/2));width.value=meters(len);
        const others=neighbors();
        const placed=placedOpenings(openings,rooms,frame);
        const neighbor=others.find(({n,opposite,start,v})=>placed.some(({item,area})=>{
            const at=(v?area.y:area.x)+item.offset;
            return item.id===n.id&&!item.bath&&item.side===opposite&&at<start+span()&&at+item.width>start;
        }));
        shared=others.length?'Divisa com '+others.map(({n})=>names.get(n.id)?.name).join(', ')+'. ':'';
        if(neighbor&&!passage) shared+='Já há abertura do outro lado. ';
        gap.checked=!!passage||(!same.length&&!neighbor&&spec?.mode!=='half');refresh();
    }
    const events=new AbortController(),on={signal:events.signal};
    for(const el of [room,side]) el.addEventListener('change',read,on);
    for(const el of [mode,gap,canopy]) el.addEventListener('change',refresh,on);
    find('cancel').addEventListener('click',()=>dialog.close(),on);
    dialog.addEventListener('close',()=>{events.abort();room.replaceChildren();},{once:true});
    form.addEventListener('submit',e=>{
        e.preventDefault();
        const reject=(s:string)=>{error.textContent=s;error.hidden=false;};
        const next={...state,canopy:canopy.value==='open'};
        if(!next.canopy){
            const values=skins.filter(v=>!here(v)),r=current();
            const owner={id:r.id,side:localSide()};
            if(mode.value==='glass') values.push({...owner,mode:'glass'});
            if(mode.value==='half'){
                const h=parseLength(height.value);
                if(!(h>=400&&h<=2000)) return reject('Use uma altura entre 0,40 e 2 m.');
                values.push({...owner,mode:'half',height:h});
                const rest=openings.filter(o=>o!==passage);
                if(gap.checked){
                    const shown:Opening={kind:'passage',id:r.id,bath:false,side:side.value as Side,
                        width:parseLength(width.value),offset:parseLength(offset.value)};
                    const o=r.turn?orientOpening(shown,r,true):shown;
                    const issue=openingError(o,r.turn?{w:r.h,h:r.w}:r,rest);
                    if(issue) return reject(issue);
                    if(rest.length>=600) return reject('Limite de aberturas atingido.');
                    if(o.width<500&&!passage) return reject('Deixe pelo menos 0,50 m para conseguir passar.');
                    rest.push(o);
                }
                next.openings=rest;
            }
            next.skins=values;
        }
        save(next);dialog.close();
    },on);
    read();dialog.showModal();
}
