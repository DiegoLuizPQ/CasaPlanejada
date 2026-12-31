import type {Rect as Room} from './geometry';
import type {Run} from './divisorias';
import type {Skin} from './acabamento';
import {placedOpenings,type Opening} from './openings';
import {catalog} from './symbols';

export type Design={wall?:number,skins?:Skin[],openings?:Opening[],canopy?:boolean};
type Rect={x:number,y:number,w:number,h:number};
const sides=['n','e','s','w'] as const;
type Side=typeof sides[number];
export const visibleSide=(side:Side,turn=false)=>sides[(sides.indexOf(side)+(turn?1:0))%4];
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
export function walls(item:Design & {plan?:Room[]},b:Rect){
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
