import {area,bounds,box,type Edge,type Box,type Place,type State} from './parcel';

type Dimension={value:number|null,min:number|null,max:number|null};
export type Item={id:string,name:string,buildingType?:string,measures:{width:Dimension,depth:Dimension}};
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
        g.append(el('title',{},title),el('rect',{x:-w/2,y:-h/2,width:w,height:h,stroke:color,
            'stroke-width':active?2.6:1.5,fill:ghost?'#d8edff':bad?'#ffdbcf':palette[i%palette.length],
            'stroke-dasharray':ghost?'6 4':'none'}));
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
    const width=large?550:355,height=large?420:268;
    const svg=el('svg',{id:'lot-map-'+(++serial),role:'img','aria-label':land.name+' · '+sqm(area(p))+' · '+
        state.places.map(r=>items.find(h=>h.id===r.id)?.name).join(', ')}) as SVGSVGElement;
    paint(svg,p,boxes(state,items),items,{cam:fit(p,width,height),width,height});
    return svg;
}
