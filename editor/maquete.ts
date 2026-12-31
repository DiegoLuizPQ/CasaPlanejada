import {projected} from './itens';
import {drawItem} from './itens-3d';
import {columns,visibleSide} from './acabamento';
import {partitions,type Run} from './divisorias';
import {solid, type World} from './volumes';
import {initial, rectangle, boxes, type Land, type Item} from './lot-map';
import {bounds, type Edge, type Box} from './parcel';
import {placedOpenings, type Opening} from './openings';
import {catalog} from './symbols';
import {labelSpace} from './geometry';

type Rect={x:number,y:number,w:number,h:number};
type Stop={name:string,x:number,z:number,yaw:number};
type Focus={name:string,x:number,z:number,radius:number,corners:V[],stops:Stop[]};
export type Scene={staticGlass:number,panes:Float32Array,body:Float32Array,roof:Float32Array,preview:Float32Array,all:Focus,homes:Focus[],draft:boolean};
export const maxTriangles=60000;
const top=2700;
const sides=['n','e','s','w'] as const;
type Side=typeof sides[number];
const horizontal=(side:Side)=>side==='n'||side==='s';
const end=(side:Side)=>side==='s'||side==='e';

export function openingHeight(kind:Opening['kind']){
    if(kind==='hatch') return [1000,2000];
    if(catalog[kind].group==='Janelas') return [kind==='tiltWindow'?1600:1100,2100];
    if(catalog[kind].group==='Portões de garagem') return [0,2300];
    return [0,2100];
}

// Todas as distâncias permanecem em mm. Uma divisória partilhada tem uma só
// faixa física, inclusive quando a abertura foi cadastrada em apenas um lado.
export function walls(item:Item,b:Rect){
    const runs=new Map<string,Run>(),rooms=item.plan??[];
    const thickness=Math.min(item.wall||100,b.w/3,b.h/3);
    function run(r:Rect,side:Side,owner:'frame'|'room'|'bath'){
        const vertical=!horizontal(side), sign=end(side)?1:-1;
        const extent=vertical?b.w:b.h;
        const edge=vertical?r.x+(sign>0?r.w:0):r.y+(sign>0?r.h:0);
        const t=thickness;
        const offset=owner==='frame'?-sign*t/2:item.wall?sign*t/2:0;
        const axis=Math.max(t/2,Math.min(extent-t/2,edge+offset));
        const key=[vertical,axis].join('/');
        if(!runs.has(key)) runs.set(key,{vertical,axis,t,spans:[],cuts:[],styles:[]});
        return runs.get(key)!;
    }
    function outline(r:Rect,owner:'frame'|'room'|'bath'){
        for(const side of sides){
            const line=run(r,side,owner);
            const a=line.vertical?r.y:r.x,length=line.vertical?r.h:r.w;
            const extra=owner==='frame'?0:(item.wall?line.t:line.t/2);
            line.spans.push([Math.max(0,a-extra),Math.min(line.vertical?b.h:b.w,a+length+extra)]);
        }
    }
    outline(b,'frame');
    for(const room of rooms){
        outline(room,'room');
        const bath=room.bath;
        if(bath) outline({...bath,x:room.x+bath.x,y:room.y+bath.y},'bath');
    }
    for(const spec of item.skins??[]){
        const frame=spec.id==='frame',r=frame?b:rooms.find(room=>room.id===spec.id);
        if(!r) continue;
        const side=visibleSide(spec.side,rooms.find(room=>room.id===spec.id)?.turn);
        const line=run(r,side,frame?'frame':'room');
        const a=line.vertical?r.y:r.x;
        line.styles.push({...spec,a,b:a+(line.vertical?r.h:r.w)});
    }
    for(const {item:o,area} of placedOpenings(item.openings??[],rooms,{w:b.w,h:b.h})){
        const line=run(area,o.side,o.id==='frame'?'frame':o.bath?'bath':'room');
        const a=(line.vertical?area.y:area.x)+o.offset;
        const [low,high]=openingHeight(o.kind);
        if(!line.cuts.some(c=>c.a===a && c.b===a+o.width && c.low===low && c.high===high && c.kind===o.kind))
            line.cuts.push({a,b:a+o.width,low,high,kind:o.kind});
    }
    return [...runs.values()];
}

// Fatias verticais em vez de um leque de triângulos, inclusive em terrenos côncavos.
export function strips(p:Edge[]){
    const xs=[...new Set(p.map(q=>q[0]))].sort((a,b)=>a-b);
    const result:number[][]=[];
    for(let i=1;i<xs.length;i++){
        const x=xs[i-1],right=xs[i],z:number[][]=[];
        p.forEach(([a,b],k)=>{
            const [c,d]=p[(k+1)%p.length];
            if(Math.min(a,c)>x || Math.max(a,c)<right) return;
            const at=(v:number)=>b+(d-b)*(v-a)/(c-a);
            z.push([at(x),at(right)]);
        });
        z.sort((a,b)=>a[0]+a[1]-b[0]-b[1]);
        for(let j=0;j+1<z.length;j+=2) result.push([x,right,...z[j],...z[j+1]]);
    }
    return result;
}

type V=[number,number,number];
const stone=0xe8dcc6,trim=0x42665d,wood=0x995f40;
const floors=[0xe9c99e,0xdcc5aa,0xc3d8cd,0xe9d3af,0xd5c6ba];
export function buildScene(land:Land,items:Item[],world?:World):Scene{
    const state=initial(land),p=state.boundary??rectangle(land);
    if(p.length<3) throw Error('Defina o contorno do terreno no editor 2D.');
    const f=bounds(p),body:number[]=[],doorGlass:number[]=[],panes:number[]=[],roof:number[]=[],preview:number[]=[],homes:Focus[]=[];
    let draft=false,mesh=body,building:Box|undefined;
    const all:Focus={x:(f.x+f.w/2)/1000,z:(f.y+f.h/2)/1000,radius:Math.hypot(f.w,f.h)/2000,name:land.name,corners:p.map(([x,z])=>[x/1000,0,z/1000]),stops:[]};
    const walls3D=partitions();
    let basis:{c:number,s:number}|undefined;
    function point(x:number,h:number,z:number):V{
        if(basis) return [(x*basis.c-z*basis.s)/1000,h/1000,(x*basis.s+z*basis.c)/1000];
        if(!building) return [x/1000,h/1000,z/1000];
        const {cx,cy,c,s,w,h:depth}=building;
        x-=w/2;z-=depth/2;
        return [(cx+x*c-z*s)/1000,h/1000,(cy+x*s+z*c)/1000];
    }
    function face(a:V,b:V,c:V,d:V,color:number,light=1,shade=1){
        if(body.length+doorGlass.length+panes.length+roof.length+preview.length>=maxTriangles*18) throw new RangeError('Projeto muito detalhado para esta prévia. A planta 2D continua disponível.');
        const r=(color>>16)*light,g=(color>>8&255)*light,blue=(color&255)*light;
        const add=(v:V,k:number)=>mesh.push(...v,r*k,g*k,blue*k);
        add(a,shade);add(b,shade);add(c,1);add(a,shade);add(c,1);add(d,1);
    }
    function tile(x:number,z:number,w:number,d:number,h:number,color:number,light=1){
        face(point(x,h,z),point(x+w,h,z),point(x+w,h,z+d),point(x,h,z+d),color,light);
    }
    function block(x:number,z:number,w:number,d:number,lo:number,hi:number,color:number,cap=color){
        if(w<=0||d<=0||lo>=hi) return;
        const corners=(y:number)=>[point(x,y,z),point(x+w,y,z),point(x+w,y,z+d),point(x,y,z+d)];
        const base=corners(lo),up=corners(hi);
        for(let k=0;k<4;k++){
            const j=(k+1)%4,dx=base[j][0]-base[k][0],dz=base[j][2]-base[k][2];
            const light=.88+.11*(dx+dz*.55)/Math.hypot(dx,dz);
            face(base[k],base[j],up[j],up[k],color,light,hi-lo>500?.79:.95);
        }
        face(up[0],up[1],up[2],up[3],cap);
        face(base[0],base[1],base[2],base[3],color,.82);
    }
    for(const [x,r,a,b,c,d] of strips(p))
        face(point(x,0,a),point(r,0,b),point(r,0,d),point(x,0,c),0xa8c593);
    const drop=Math.min(600,Math.max(130,all.radius*16));
    p.forEach(([x,z],i)=>{
        const [u,v]=p[(i+1)%p.length];
        face(point(x,-drop,z),point(u,-drop,v),point(u,0,v),point(x,0,z),0x908070,.96,.6);
        face(point(x,0,z),point(u,0,v),point(u,35,v),point(x,35,z),0x57765b);
    });
    for(const b of boxes(state,items)){
        building=b;
        const item=items.find(o=>o.id===b.id)!;
        const {w,h}=b;
        const home:Focus={name:item.name,x:b.cx/1000,z:b.cy/1000,radius:Math.hypot(w,h)/2000,
            corners:[point(0,0,0),point(w,0,0),point(w,0,h),point(0,0,h)],stops:[]};
        homes.push(home);
        function stop(r:Rect,name:string){
            const [x,,z]=point(r.x+r.w*.69,0,r.y+r.h*.69);
            home.stops.push({name,x,z,yaw:Math.atan2(r.w,r.h)-b.angle*Math.PI/180});
        }
        block(0,0,w,h,0,80,0xb9aa92,0xddd6c5);
        if(item.plan?.length && !(item as Item & {floor?:{saved:boolean}}).floor?.saved) draft=true;
        for(const r of item.plan??[]){
            const free=labelSpace(r.w,r.h,r.bath);
            stop({...free,x:r.x+free.x,y:r.y+free.y},r.name);
            tile(r.x,r.y,r.w,r.h,84,0xb7a187);
            if(r.w>120&&r.h>120) tile(r.x+50,r.y+50,r.w-100,r.h-100,87,floors[r.index%floors.length]);
            // Juntas esquemáticas a cada 60 cm dão escala durante a visita.
            if(r.w>200 && r.h>200 && r.w+r.h<48000){
                for(let i=600;i<r.w-60;i+=600) tile(r.x+i,r.y+50,7,r.h-100,88,0xbda990);
                for(let i=600;i<r.h-60;i+=600) tile(r.x+50,r.y+i,r.w-100,7,88,0xbda990);
            }
            if(r.bath){
                const bath={...r.bath,x:r.x+r.bath.x,y:r.y+r.bath.y};
                tile(bath.x,bath.y,bath.w,bath.h,91,0x9fcac6);
                stop(bath,'Banho · '+r.name);
            }
        }
        for(const f of projected(item.fixtures??[],item.plan??[])){
            drawItem(f,point,block,face,(...args)=>{ mesh=panes;face(...args);mesh=body; },world);
        }
        if(!home.stops.length) stop({x:0,y:0,w,h},item.name);
        if(item.canopy){
            for(const {x,y,t} of columns(b)){
                block(x,y,t,t,80,80+top,stone,trim);
                world?.walls.push(solid(point(x,80,y+t/2),point(x+t,80,y+t/2),top/1000,t/1000));
            }
        }else walls3D.add(b,walls(item,{x:0,y:0,w,h}));
        mesh=roof;
        block(0,0,w,h,80+top,80+top+180,0xb56847,0xd39370);
        if(w>300 && h>300) tile(100,100,w-200,h-200,80+top+185,0xf0dcc3);
        mesh=body;
    }
    building=undefined;
    for(const plane of walls3D.resolve()){
        basis=plane;
        let t=0,axis=0;
        function section({near,far}:{near:number,far:number}){
            t=far-near;
            axis=(near+far)/2;
        }
        function volume(a:number,b:number,lo:number,hi:number,depth:number){
            return solid(point(a,80+lo,axis),point(b,80+lo,axis),(hi-lo)/1000,depth/1000);
        }
        function piece(a:number,b:number,lo:number,hi:number,color=stone,depth=t,cap=color){
            if(world && mesh!==preview && hi>lo && b>a && hi>90) world.walls.push(volume(a,b,lo,hi,depth));
            block(a,axis-depth/2,b-a,depth,80+lo,80+hi,color,cap);
        }
        for(const strip of plane.strips){
            if(strip.a>=strip.b) continue;
            section(strip);
            const {a:start,b:end,cuts}=strip;
            const limits=[...new Set([start,end,...cuts.flatMap(v=>[Math.max(start,v.a),Math.min(end,v.b)])])].sort((a,b)=>a-b);
            for(let i=1;i<limits.length;i++){
                const a=limits[i-1],b=limits[i];
                let low=top,high=0;
                for(const c of cuts) if(c.a<=a&&b<=c.b){low=Math.min(low,c.low);high=Math.max(high,c.high);}
                const height=strip.style?.mode==='half'?strip.style.height!:top;
                function panel(lo:number,hi:number){
                    hi=Math.min(hi,height);
                    if(lo>=hi) return;
                    if(strip.style?.mode!=='glass'){
                        piece(a,b,lo,hi,stone,t,hi===height?trim:stone);
                        return;
                    }
                    // Um plano translúcido, com batentes e colisão no vidro inteiro.
                    world?.walls.push(volume(a,b,lo,hi,Math.min(t,50)));
                    mesh=panes;
                    face(point(a,80+lo,axis),point(b,80+lo,axis),point(b,80+hi,axis),point(a,80+hi,axis),0x81c6d6);
                    mesh=body;
                    const bar=Math.min(36,(b-a)/3,(hi-lo)/3),n=Math.ceil((b-a)/1400);
                    piece(a,b,lo,lo+bar,trim,48);piece(a,b,hi-bar,hi,trim,48);
                    for(let k=0;k<=n;k++){
                        const pos=a+(b-a-bar)*k/n;
                        piece(pos,pos+bar,lo,hi,trim,48);
                    }
                }
                if(!high) panel(0,height);
                else {panel(0,low);panel(high,height);}
                if(low>0&&strip.style?.mode!=='glass') piece(a,b,0,90,0xb09c82,t+20);
            }
        }
        for(const [{a,b,low,high,kind,reverse},depth] of plane.frames){
            section(depth);
            if(kind==='passage'||kind==='arch'||kind==='hatch'){
                world?.free.push({...volume(a,b,low,high,t),kind});
                if(kind!=='hatch') continue;
            }
            const window=catalog[kind].group==='Janelas';
            const color=window||kind==='glassSlide'||kind.startsWith('gate')?trim:wood;
            const edge=Math.min(45,(b-a)/5);
            piece(a,a+edge,low,high,color,t+12);
            piece(b-edge,b,low,high,color,t+12);
            piece(a,b,high-edge,high,color,t+12);
            if(low) piece(a,b,low,low+edge,color,t+22);
            if(world&&kind!=='hatch'){
                const aperture=volume(a+edge,b-edge,low+(low?edge:0),high-edge,t);
                if(reverse){aperture.c*=-1;aperture.s*=-1;}
                world.portals.push({...aperture,kind});
            }
            if(kind==='glassSlide'){
                mesh=doorGlass;
                face(point(a,80,axis),point(b,80,axis),point(b,80+high,axis),point(a,80+high,axis),0x82cbdf);
                mesh=body;
            }
            if(window && b-a>120 && kind!=='fixedWindow'){
                // A maquete mantém os montantes originais. No PC, em primeira
                // pessoa, eles se movem com a esquadria e não bloqueiam o vão.
                if(world) mesh=preview;
                piece((a+b)/2-15,(a+b)/2+15,low,high,trim,32);
                mesh=body;
            }
        }
    }
    return {staticGlass:panes.length,panes:new Float32Array(panes.concat(doorGlass)),body:new Float32Array(body),preview:new Float32Array(preview),roof:new Float32Array(roof),all,homes,draft};
}
