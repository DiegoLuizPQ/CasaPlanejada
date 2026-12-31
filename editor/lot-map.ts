import {fixtureSVG,type Fixture} from './itens';
import {finishesSVG} from './acabamento';
import {labelSpace,type Rect} from './geometry';
import {labelPosition,pixels} from './labels';
import {openingPreview} from './preview';
import type {Area} from './suggestions';
import type {Opening} from './openings';
import {area,bounds,box,type Edge,type Box,type Place,type State} from './parcel';

type Dimension={value:number|null,min:number|null,max:number|null};
type Part=Rect & {index:number,name:string,colors:[string,string]};
export type Item={fixtures?:Fixture[],skins?:import('./acabamento').Skin[],canopy?:boolean,plan?:Part[],wall?:number,openings?:Opening[],id:string,name:string,buildingType?:string,measures:{width:Dimension,depth:Dimension}};
export type Land=Item & {measures:{setbacks:Record<string,number|null>},boundary?:Edge[],
    buildings?:(Omit<Place,'angle'> & {turn:boolean,angle?:number})[]};
export const num=(v:number)=>String(Math.round(v)/1000).replace('.',',');
export const sqm=(v:number)=>(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:6})+' m²';
const chosen=(d:Dimension)=>d.value??(d.min===d.max?d.min:null);
export function dimensions(o:Item) {
    const w=chosen(o.measures.width),h=chosen(o.measures.depth);
    return w && h?{w,h}:null;
}
export function rectangle(land:Land):Edge[] {
    const size=dimensions(land);
    if(!size) return [];
    const {w,h}=size,s=land.measures.setbacks;
    return [[0,0,s.back],[w,0,s.right],[w,h,s.front],[0,h,s.left]];
}
export function initial(land:Land):State {
    const s=land.measures.setbacks;
    return {
        boundary:land.boundary?.map(([x,y,d])=>[x,y,d])??null,
        places:(land.buildings??[]).map(p=>({id:p.id,angle:p.angle??(p.turn?90:0),
            x:p.x+(land.boundary?0:s.left??0),y:p.y+(land.boundary?0:s.back??0)}))
    };
}
export function serialize(state:State,land:Land) {
    const s=land.measures.setbacks;
    return {boundary:state.boundary,places:state.places.map(({id,x,y,angle})=>({
        id,x:x-(state.boundary?0:s.left??0),y:y-(state.boundary?0:s.back??0),
        turn:angle===90,...(angle===0||angle===90?{}:{angle})
    }))};
}
export const boxes=(state:State,items:Item[])=>state.places.map(p=>box(p,dimensions(items.find(h=>h.id===p.id)!)!));
export type Camera={cx:number,cy:number,scale:number};
export function fit(p:Edge[],width:number,height:number):Camera {
    const f=p.length>1?bounds(p):{x:0,y:0,w:20000,h:30000};
    return {cx:f.x+f.w/2,cy:f.y+f.h/2,scale:Math.min((width-74)/Math.max(f.w,1),(height-68)/Math.max(f.h,1))};
}
function el(tag:string,attrs:Record<string,string|number>={},text='') {
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs)) node.setAttribute(k,String(v));
    if(text) node.textContent=text;
    return node;
}
const ink='#164f42',clay='#ae4b25';
const palette=['#b4d9c7','#f3c6a1','#c3dcef','#dbd2ed','#eee1a3'];
let serial=0;
type View={cam:Camera,width:number,height:number,edit?:boolean,draw?:boolean,vertex?:number,
    selected?:string,invalid?:Set<string>,ghost?:Box,step?:number};
// Coordenadas locais em mm. A planta acompanha o mesmo giro e deslocamento da construção.
// Manter o grupo em cache durante o arraste. Uma revisão nova troca os objetos de origem.
const layers=new WeakMap<Item,{scale:number,flip:boolean,node:SVGElement}>();
let pen:CanvasRenderingContext2D|null|undefined;
function planLayer(item:Item,r:Box,s:number) {
    const flip=r.angle>90 && r.angle<=270;
    const cached=layers.get(item);
    if(cached && cached.scale===s && cached.flip===flip) return cached.node.cloneNode(true);
    const w=r.w*s,h=r.h*s,wall=(item.wall??0)*s;
    const rooms=item.plan??[];
    const layer=el('g',{'data-floor':rooms.length,'pointer-events':'none',transform:'translate('+(-w/2)+' '+(-h/2)+')'});
    if(item.canopy){
        if(item.fixtures?.length) layer.append(fixtureSVG(item.fixtures,rooms,0,0,s));
        layer.append(finishesSVG(item,rooms,r,0,0,s));
        return layer;
    }
    const marks=s>=.009?openingPreview(item.openings??[],rooms,{w:r.w,h:r.h,free:false},0,0,s,wall)
        .filter(m=>m.span>=7):[];
    const blocked=marks.map(m=>m.blocked);
    const stroke=Math.min(1.15,Math.max(.32,s*78));
    const caption=(group:SVGElement,space:Area,name:string,color:string)=>{
        if(space.h<10 || space.w<10 || name.length>80) return;
        if(pen===undefined) pen=document.createElement('canvas').getContext('2d');
        const words=[name];
        if(name==='Banheiro comum'||name==='Banheiro') words.push('Banho','B');
        if(name==='Banheiro da suíte') words.push('Banho','B');
        for(const word of words){
            const font=Math.min(12,space.h-3.1,Math.max(8.5,space.w/(word.length*.57+1)));
            if(font<8) continue;
            if(pen) pen.font='650 '+font+'px DM,Arial,sans-serif';
            const width=(pen?.measureText(word).width??word.length*font*.68)+4;
            const pos=labelPosition(space,width,font+3,blocked);
            if(!pos) continue;
            group.append(el('text',{x:pos.x,y:pos.y,stroke:'none',fill:color,'font-size':font,'font-weight':650,
                'text-anchor':'middle','dominant-baseline':'central',transform:flip?'rotate(180 '+pos.x+' '+pos.y+')':'rotate(0)'},word));
            return;
        }
    };
    if(wall>0){
        layer.append(el('rect',{x:wall/2,y:wall/2,width:w-wall,height:h-wall,stroke:ink,fill:'none','stroke-width':wall}));
        for(const room of rooms) layer.append(el('rect',{x:room.x*s-wall/2,y:room.y*s-wall/2,width:room.w*s+wall,
            height:room.h*s+wall,stroke:ink,fill:'none','stroke-width':wall}));
    }
    for(const room of rooms){
        const [fill,color]=room.colors;
        const x=room.x*s,y=room.y*s;
        const g=el('g',{'data-room':room.index+1});
        g.append(el('title',{},room.name+' · '+num(room.w)+' × '+num(room.h)+' m'),
            el('rect',{x,y,width:room.w*s,height:room.h*s,stroke:color,fill,'stroke-width':stroke,
                'stroke-dasharray':room.free?'3 2':'none'}));
        if(room.bath){
            const b=pixels(room.bath,s,x,y);
            g.append(el('rect',{'data-bath':'true',x:b.x,y:b.y,width:b.w,height:b.h,
                stroke:'#196766',fill:'#dbf4f2','stroke-width':stroke}));
            caption(g,b,'Banheiro da suíte','#12504e');
        }
        caption(g,pixels(labelSpace(room.w,room.h,room.bath),s,x,y),room.name,ink);
        layer.append(g);
    }
    if(item.fixtures?.length) layer.append(fixtureSVG(item.fixtures,rooms,0,0,s));
    if(item.skins?.length) layer.append(finishesSVG(item,rooms,r,0,0,s));
    for(const m of marks) layer.append(el('rect',{x:0,y:-m.outside,width:m.span,height:m.inside+m.outside,
        transform:m.transform,stroke:'none',fill:'#fffefa'}));
    for(const m of marks){
        const g=el('g',{'data-opening':m.item.kind,transform:m.transform,stroke:m.color,'stroke-width':2*stroke,fill:'none'});
        g.append(el('path',{d:m.path}));
        if(m.dash) g.append(el('path',{d:m.dash,'stroke-dasharray':'4 3'}));
        layer.append(g);
    }
    layers.set(item,{scale:s,flip,node:layer});
    return layer;
}
export function paint(svg:SVGSVGElement,p:Edge[],buildings:Box[],items:Item[],v:View) {
    const {cam,width,height}=v,s=cam.scale;
    const X=(x:number)=>width/2+(x-cam.cx)*s,Y=(y:number)=>height/2+(y-cam.cy)*s;
    const scene=document.createDocumentFragment();
    const label=(x:number,y:number,text:string,size=12,color=ink)=>el('text',{x,y,fill:color,stroke:'none',
        'text-anchor':'middle','dominant-baseline':'central','font-size':size,'font-weight':650,'pointer-events':'none'},text);
    svg.setAttribute('viewBox','0 0 '+width+' '+height);
    const points=p.map(a=>X(a[0])+','+Y(a[1])).join(' ');
    const clip=svg.id+'-clip';
    if(points && !v.draw) {
        const path=el('clipPath',{id:clip});
        path.append(el('polygon',{points}));
        scene.append(path,el('polygon',{points,fill:'#e4efdf',stroke:'none'}));
        const gaps=el('g',{'clip-path':'url(#'+clip+')',stroke:'#dcc8a5','stroke-linecap':'round',opacity:.78});
        p.forEach(([x,y,d],i)=>{
            const b=p[(i+1)%p.length];
            if(d) gaps.append(el('line',{x1:X(x),y1:Y(y),x2:X(b[0]),y2:Y(b[1]),'stroke-width':2*d*s}));
        });
        scene.append(gaps);
    }
    let grid=v.step??1000;
    while(grid*s<16) grid*=2;
    while(grid*s>70 && grid>1) grid/=2;
    const spacing=grid*s;
    let path='';
    for(let i=X(0)%spacing;i<width;i+=spacing) path+='M'+i+' 0V'+height;
    for(let i=Y(0)%spacing;i<height;i+=spacing) path+='M0 '+i+'H'+width;
    scene.append(el('path',{d:path,stroke:'#577d6e','stroke-width':.6,opacity:.23}));
    if(points) scene.append(el(v.draw?'polyline':'polygon',{points,stroke:ink,'stroke-width':2.1,fill:'none'}));
    const rotation=p.reduce((n,a,i)=>{const b=p[(i+1)%p.length];return n+a[0]*b[1]-b[0]*a[1];},0)>=0?1:-1;
    p.forEach(([x,y],i)=>{
        if(v.draw && i===p.length-1) return;
        const b=p[(i+1)%p.length],dx=b[0]-x,dy=b[1]-y,len=Math.hypot(dx,dy);
        const active=i===v.vertex;
        if(active) scene.append(el('line',{x1:X(x),y1:Y(y),x2:X(b[0]),y2:Y(b[1]),stroke:clay,'stroke-width':4}));
        if(len*s<54 || !len) return;
        const tx=X(x+dx/2)+rotation*dy/len*14,ty=Y(y+dy/2)-rotation*dx/len*14;
        const t=label(tx,ty,num(len)+' m',11,active?clay:ink);
        let a=Math.atan2(dy,dx)*180/Math.PI;
        if(a>90 || a<=-90) a+=180;
        t.setAttribute('transform','rotate('+a+' '+tx+' '+ty+')');
        t.setAttribute('paint-order','stroke');t.setAttribute('stroke','#f5f7ef');t.setAttribute('stroke-width','3');
        scene.append(t);
    });
    for(const r of [...buildings,...(v.ghost?[v.ghost]:[])]) {
        const i=items.findIndex(h=>h.id===r.id),item=items[i];
        const ghost=r===v.ghost,active=r.id===v.selected,bad=v.invalid?.has(r.id);
        const color=ghost?'#175fa3':bad?'#a02e21':active?clay:ink;
        const g=el('g',{'data-placement':item.id,transform:'translate('+X(r.cx)+' '+Y(r.cy)+') rotate('+r.angle+')',
            opacity:(!ghost && v.ghost?.id===r.id)?0.25:1});
        const w=r.w*s,h=r.h*s;
        const title=item.name+' · '+num(r.w)+' × '+num(r.h)+' m';
        // Uma redução simulada não representa a planta interna original.
        const plan=!!(item.canopy||item.skins?.length||item.plan?.length||item.openings?.length) && r.w===dimensions(item)?.w && r.h===dimensions(item)?.h;
        g.append(el('title',{},title));
        const frame=el('rect',{x:-w/2,y:-h/2,width:w,height:h,stroke:color,'stroke-width':active?2.6:1.5,
            fill:ghost?'#d8edff':bad?'#ffdbcf':plan?'#fffefa':palette[i%palette.length],
            'stroke-dasharray':ghost?'6 4':'none','pointer-events':'all'});
        if(item.canopy) frame.setAttribute('stroke-dasharray','6 4');
        if(plan){
            g.append(el('rect',{x:-w/2,y:-h/2,width:w,height:h,fill:'#fffefa',stroke:'none'}),planLayer(item,r,s));
            frame.setAttribute('fill',ghost?'#4398ed33':bad?'#f7553438':'none');
            g.append(frame);
            if(buildings.length>1 && w>=21 && h>=21){
                const x=-w/2+2,y=-h/2+2;
                const number=el('g',{transform:'translate('+x+' '+y+') rotate('+(-r.angle)+')','pointer-events':'none'});
                number.append(el('circle',{r:7.6,fill:color,stroke:'#fffefa','stroke-width':1.1}),label(0,0,String(i+1),9,'#fff'));
                g.append(number);
            }
            if(w>25 && h>25) g.append(el('path',{d:'M-4 '+(h/2+4)+'l4 -5 4 5Z',fill:color,stroke:'none'}));
            scene.append(g);continue;
        }
        g.append(frame);
        if(h>25 && w>25) g.append(el('path',{d:'M-5 '+(h/2-2)+'l5 -5 5 5Z',fill:color,stroke:'none'}));
        const text=el('g',{transform:r.angle>90 && r.angle<=270?'rotate(180)':'rotate(0)'});
        const full=w>=item.name.length*7.8+12,both=h>54 && w>105;
        if(!(v.edit && bad) && h>17 && w>13) text.append(label(0,both?-8:0,full?item.name:String(i+1),12,color));
        if(!(v.edit && bad) && both) text.append(label(0,9,num(r.w)+' × '+num(r.h)+' m',10,color));
        g.append(text);scene.append(g);
    }
    if(v.edit) p.forEach(([x,y],i)=>{
        const a=i===v.vertex;
        scene.append(el('circle',{cx:X(x),cy:Y(y),r:a?10:8,fill:a?clay:'#fffefa',stroke:a?clay:ink,'stroke-width':1.8}),
            label(X(x),Y(y),String(i+1),10,a?'#fff':ink));
    });
    if(v.step) {
        const bar=Math.min(90,width*.27),units=Math.max(1,Math.floor(bar/spacing));
        scene.append(el('path',{d:'M16 '+(height-18)+'v5h'+units*spacing+'v-5',stroke:ink}),
            label(16+units*spacing/2,height-27,num(grid*units)+' m',10));
    }
    svg.replaceChildren(scene);
}
export function thumbnail(land:Land,items:Item[],large=false) {
    const state=initial(land),p=state.boundary??rectangle(land);
    if(!p.length) return null;
    const width=large?520:355;
    const f=bounds(p);
    const height=Math.round(Math.min(large?570:400,Math.max(large?300:220,68+(width-74)*f.h/f.w)));
    const svg=el('svg',{id:'lot-map-'+(++serial),role:'img','aria-label':land.name+' · '+sqm(area(p))+' · '+
        state.places.map(r=>{
            const item=items.find(h=>h.id===r.id);
            return [item?.name,...(item?.plan??[]).map(room=>room.name)].join(', ');
        }).join(' · ')}) as SVGSVGElement;
    paint(svg,p,boxes(state,items),items,{cam:fit(p,width,height),width,height});
    return svg;
}
