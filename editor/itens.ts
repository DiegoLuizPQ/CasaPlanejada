import models from '../app/fixtures.json';
import type {Rect,XY} from './geometry';
export type Model=keyof typeof models;
export type Fixture=XY & {id:string,bath:boolean,kind:Model,w:number,d:number,z:number,q:number};
type Area=XY & {w:number,h:number};
export const kinds=Object.keys(models) as Model[];
export const category=(kind:Model)=>String(models[kind][0]);
export const title=(kind:Model)=>String(models[kind][1]);
export function createItem(kind:Model,id:string,bath:boolean):Fixture{
    const [,,w,d,z]=models[kind];
    return {kind,id,bath,w:Number(w),d:Number(d),z:Number(z),x:0,y:0,q:0};
}
export function boundsOf(f:Fixture):Area{
    return {x:f.x,y:f.y,w:f.q%2?f.d:f.w,h:f.q%2?f.w:f.d};
}
export const intersects=(a:Area,b:Area)=>a.x<b.x+b.w&&a.y<b.y+b.h&&b.x<a.x+a.w&&b.y<a.y+a.h;
export function itemFits(f:Fixture,room:{w:number,h:number},exclude?:Area){
    const b=boundsOf(f);
    return b.x>=0&&b.y>=0&&b.x+b.w<=room.w&&b.y+b.h<=room.h&&(!exclude||!intersects(b,exclude));
}
// O giro do cômodo não altera as coordenadas salvas.
export function orient(f:Fixture,room:Area,turn:boolean,inverse=false){
    if(!turn) return {...f};
    const b=boundsOf(f);
    return inverse?{...f,x:f.y,y:room.w-f.x-b.w,q:(f.q+3)%4}:
        {...f,x:room.w-f.y-b.h,y:f.x,q:(f.q+1)%4};
}
export function projected(items:Fixture[],rooms:Rect[]){
    const result:Fixture[]=[];
    for(const f of items){
        const r=rooms.find(r=>r.id===f.id);
        if(!r || (f.bath&&!r.bath)) continue;
        const b=f.bath?r.bath:undefined;
        const v=orient(f,b??r,r.turn);
        result.push({...v,x:v.x+r.x+(b?.x??0),y:v.y+r.y+(b?.y??0)});
    }
    return result;
}
export function origin(f:Fixture){
    const {x,y,w,h}=boundsOf(f);
    return {x:x+([1,2].includes(f.q)?w:0),y:y+(f.q>=2?h:0)};
}
export function at(f:Fixture,u:number,v:number){
    const o=origin(f);
    return {x:o.x+[u,-v,-u,v][f.q],y:o.y+[v,u,-v,-u][f.q]};
}
export const isBox=(k:Model)=>category(k)==='Box';
export const isSink=(k:Model)=>category(k).startsWith('Pia');
export const isHeavy=(k:Model)=>isSink(k)||category(k)==='Vaso sanitário';
export function glass(f:Fixture){
    const gap=Math.min(f.w*.58,650),left=f.kind==='mirror';
    const panels=[{x:left?gap:0,y:f.d-15,w:f.w-gap,h:15}];
    if(f.kind!=='screen') panels.push({x:left?f.w-15:0,y:0,w:15,h:f.d});
    return panels;
}
// Traços em milímetros compartilhados entre SVG e canvas.
export function glyph(f:Fixture){
    const {kind:k,w,d}=f;
    const box=(x:number,y:number,a:number,b:number)=>'M'+x+' '+y+'h'+a+'v'+b+'h-'+a+'Z';
    const oval=(x:number,y:number,a:number,b:number)=>'M'+(x-a)+' '+y+'a'+a+' '+b+' 0 1 0 '+2*a+' 0a'+a+' '+b+' 0 1 0 '+(-2*a)+' 0Z';
    const body=box(0,0,w,d),circle=oval(w/2,d/2,w/2,d/2);
    const bowl=(x:number)=>oval(x*w,d*.54,Math.min(w*.18,220),d*.32);
    const grid=Array.from({length:k==='linear'?12:4},(_,i)=>'M'+(w*(i+1)/(k==='linear'?13:5))+' '+d*.23+'v'+d*.54).join('');
    if(isBox(k)) return glass(f).map(b=>box(b.x,b.y,b.w,b.h)).join('');
    if(category(k)==='Vaso sanitário') return oval(w/2,d*.6,w/2,d*.4)+oval(w/2,d*.6,w*.32,d*.27)+box(0,0,w,d*.2);
    if(k==='round'||k==='rain') return circle+oval(w/2,d/2,w*.31,d*.31);
    if(k==='square'||k==='linear') return body+grid;
    if(k==='electric') return box(.4*w,0,.2*w,d*.4)+oval(w/2,.65*d,w/2,d*.35);
    if(category(k)==='Torneira') return box(w*.3,d*.12,w*.4,d*.88)+oval(w/2,d*.12,w*.5,d*.12);
    if(category(k)==='Pia de banheiro') return body+oval(w/2,d*.54,Math.min(w*.42,200),d*.38);
    if(k==='double') return body+bowl(.29)+bowl(.71);
    return body+bowl(k==='right'?.76:.24)+(k==='single'?[.28,.43,.58,.73].map(y=>'M'+.52*w+' '+d*y+'h'+.4*w).join(''):'');
}
export function svgNode<T extends keyof SVGElementTagNameMap>(name:T,attrs:Record<string,string|number>){
    const el=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [key,v] of Object.entries(attrs)) el.setAttribute(key,String(v));
    return el;
}
export function symbol(f:Fixture,active=false){
    const pos=origin(f);
    const path=svgNode('path',{d:glyph(f),transform:'translate('+pos.x+' '+pos.y+') rotate('+90*f.q+')',
        'vector-effect':'non-scaling-stroke',stroke:active?'#bc4b23':'#17524d','stroke-width':active?2.3:1.2,
        'stroke-linejoin':'round','fill-opacity':category(f.kind)==='Chuveiro'?0.35:1,fill:active?'#fce2c7':isBox(f.kind)?'#80cfcf':'#fffefa'});
    const t=svgNode('title',{});t.textContent=title(f.kind);path.append(t);
    return path;
}
export function fixtureSVG(items:Fixture[],rooms:Rect[],x:number,y:number,s:number){
    const layer=svgNode('g',{'pointer-events':'none',transform:'translate('+x+' '+y+') scale('+s+')','data-fixtures':items.length});
    for(const f of projected(items,rooms)) layer.append(symbol(f));
    return layer;
}
export function drawFixtures(c:CanvasRenderingContext2D,items:Fixture[],rooms:Rect[],x:number,y:number,s:number){
    for(const f of projected(items,rooms)){
        const o=origin(f);
        c.save();c.translate(x+o.x*s,y+o.y*s);c.rotate(f.q*Math.PI/2);c.scale(s,s);
        c.lineWidth=1.3/s;c.lineJoin='round';c.fillStyle='#fffefa';c.strokeStyle='#17524d';
        const path=new Path2D(glyph(f));if(category(f.kind)!=='Chuveiro') c.fill(path);c.stroke(path);c.restore();
    }
}
