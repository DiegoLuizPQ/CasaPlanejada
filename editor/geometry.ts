import {itemFits,type Fixture} from './itens';
import {openingError,type Opening} from './openings';
import type {Area} from './suggestions';
export type XY = {x:number,y:number};
export type Box = {w:number,h:number,free:boolean};
export type Place = XY & {id:string,turn:boolean};
export type Rect = Place & Box & {bath?:Area};
export type Size = {id:string,width:number,depth:number,unlock:true};
export type Layout = {fixtures?:Fixture[],skins?:import('./acabamento').Skin[],canopy?:boolean,openings?:Opening[],wall:number,places:Place[],sizes:Size[],bathMoves:(Area & {id:string})[]};
export type Room = {
    id:string,name:string,box:Box|null,color:string[],index:number,
    area:number,resize:boolean,bath?:Area
};
export type Options = {
    site?:boolean,land:boolean,name:string,frame:Box|null,inset:(XY & Box)|null,rooms:Room[],
    limit:number,initial:Layout,save:(layout:Layout)=>Promise<void>,
    arrange:(items:(Box & {id:string})[],wall:number)=>Place[],
    close:(edit?:string)=>void
};

export const meters=(mm:number)=>String(Math.round(mm)/1000).replace('.',',');
export function parseLength(raw:string,cm=false) {
    const s=raw.trim().replace(',','.');
    if (!(cm?/^\d+(\.\d)?$/:/^\d+(\.\d{1,3})?$/).test(s)) return NaN;
    return Math.round(Number(s)*(cm?10:1000));
}

export function box(room:Room,layout:Layout):Box|null {
    const size=layout.sizes.find(s=>s.id===room.id);
    return size?{w:size.width,h:size.depth,free:false}:room.box;
}

export function orientBath(b:Area,depth:number,turn:boolean):Area {
    return turn?{x:depth-b.y-b.h,y:b.x,w:b.h,h:b.w}:b;
}

function localBath(room:Room,layout:Layout) {
    const move=layout.bathMoves?.find(p=>p.id===room.id);
    return room.bath && (move??room.bath);
}

// A legenda ocupa o maior retângulo livre ao lado do banheiro.
export function labelSpace(w:number,h:number,b?:Area) {
    if(!b) return {x:0,y:0,w,h};
    return [{x:0,y:0,w:b.x,h},{x:b.x+b.w,y:0,w:w-b.x-b.w,h},
        {x:0,y:0,w,h:b.y},{x:0,y:b.y+b.h,w,h:h-b.y-b.h}]
        .sort((a,b)=>Math.min(b.w,2*b.h)-Math.min(a.w,2*a.h))[0];
}

// Converter a caixa orientada da tela em medidas locais, mesmo depois de
// redimensionar. A origem na suíte girada depende da nova largura visível.
export function bathLocal(r:Rect,b:Area) {
    return r.turn?{id:r.id,x:b.y,y:r.w-b.x-b.w,w:b.h,h:b.w}:
                  {id:r.id,x:b.x,y:b.y,w:b.w,h:b.h};
}

export function bathRect(r:Rect):Rect {
    const b=r.bath!;
    return {id:r.id,x:r.x+b.x,y:r.y+b.y,w:b.w,h:b.h,free:false,turn:false};
}

export function moveBath(r:Rect,delta:XY,step:number) {
    const b=r.bath!;
    const limit=(n:number,max:number)=>{
        const rounded=step?Math.round(n/step)*step:Math.round(n);
        return Math.max(0,Math.min(max,n>=max-step/2?max:rounded));
    };
    const x=limit(b.x+delta.x,r.w-b.w),y=limit(b.y+delta.y,r.h-b.h);
    return bathLocal(r,{x,y,w:b.w,h:b.h});
}

export function rects(plan:Layout,rooms:Map<string,Room>):Rect[] {
    return plan.places.map(p=>{
        const {w,h,free}=box(rooms.get(p.id)!,plan)!;
        const b=localBath(rooms.get(p.id)!,plan);
        return {...p,w:p.turn?h:w,h:p.turn?w:h,free,bath:b && orientBath(b,h,p.turn)};
    });
}

export function measureProblem(plan:Layout,opt:Options,rooms:Map<string,Room>) {
    if(plan.sizes.some(s=>s.width<1 || s.depth<1 || s.width>1000000 || s.depth>1000000))
        return 'Medidas fora dos limites.';
    const t=plan.wall, frame=opt.frame;
    if(frame && Math.min(frame.w,frame.h)<=2*t) return 'As paredes ocupam todo o contorno.';
    for(const room of rooms.values()) {
        const b=localBath(room,plan),r=box(room,plan);
        if(b && (b.x<0 || b.y<0 || b.w<1 || b.h<1 || b.w>1000000 || b.h>1000000))
            return 'Medidas ou posição do banheiro inválidas.';
        if(b && r && (b.x+b.w>r.w || b.y+b.h>r.h || b.w*b.h>=r.w*r.h))
            return 'O banheiro precisa caber na suíte e deixar espaço para o quarto.';
    }
    for(const item of plan.fixtures??[]) {
        const owner=rooms.get(item.id);
        if(!owner) return 'Confira o cômodo do item fixo.';
        const bath=localBath(owner,plan),area=item.bath?bath:box(owner,plan);
        if(!area || !itemFits(item,area,item.bath?undefined:bath))
            return 'Um item fixo não cabe. Mova ou ajuste a peça antes de reduzir o cômodo.';
    }
    for(const o of plan.openings??[]) {
        const owner=rooms.get(o.id);
        const size=o.id==='frame' && !o.bath && !opt.land && !opt.site?frame:owner && (o.bath?localBath(owner,plan):box(owner,plan));
        const issue=openingError(o,size??undefined,plan.openings!);
        if(issue) return issue;
    }
    const total=opt.rooms.reduce((sum,room)=>{
        const size=plan.sizes.find(s=>s.id===room.id);
        return sum+(size?size.width*size.depth:room.area);
    },0);
    if(total>opt.limit) return 'A soma dos cômodos ultrapassa a área da construção.';
    return '';
}

export function problem(plan:Layout,opt:Options,rooms:Map<string,Room>) {
    const error=measureProblem(plan,opt,rooms);
    if(error) return error;
    const t=plan.wall, frame=opt.frame;
    const list=rects(plan,rooms);
    for(const [i,r] of list.entries()) {
        if(r.x<t || r.y<t || r.x+r.w+t>(frame?.w??1000000) || r.y+r.h+t>(frame?.h??1000000))
            return opt.site?'Fora da área útil do terreno.':'Fora dos limites da construção.';
        for(let j=0;j<i;j++) {
            const b=list[j];
            if(r.x<b.x+b.w+t && r.x+r.w+t>b.x && r.y<b.y+b.h+t && r.y+r.h+t>b.y)
                return t?'Reserve espaço para a parede.':'Os cômodos se sobrepõem.';
        }
    }
    return '';
}

// As bordas próximas têm prioridade sobre a malha. Nunca quantizar campos digitados.
export function align(r:Rect,point:XY,resize:boolean,step:number,scale:number,
                      frame:Box|null,list:Rect[],wall:number) {
    function axis(value:number,axis:'x'|'y',side:'w'|'h') {
        if(!step) return Math.round(value);
        const length=resize?0:r[side];
        const edges=[wall];
        if(frame) edges.push(frame[side]-wall-length);
        for(const other of list) {
            if(other.id===r.id) continue;
            const start=other[axis],end=start+other[side];
            edges.push(start-wall-length,end+wall,start,end-length);
        }
        let best=Math.round(value/step)*step, distance=Math.min(8/scale,step*.65);
        for(const edge of edges) {
            if(Math.abs(value-edge)<=distance) {
                distance=Math.abs(value-edge);
                best=edge;
            }
        }
        return best;
    }
    return {x:axis(point.x,'x','w'),y:axis(point.y,'y','h')};
}

export type Corner='nw'|'ne'|'se'|'sw';
export function resizeAt(r:Area,corner:Corner,delta:XY,snap:(p:XY)=>XY):Area {
    const west=corner.endsWith('w'),north=corner.startsWith('n');
    const edge=snap({x:r.x+(west?0:r.w)+delta.x,y:r.y+(north?0:r.h)+delta.y});
    const x=west?edge.x:r.x,y=north?edge.y:r.y;
    return {x,y,w:Math.max(0,(west?r.x+r.w:edge.x)-x),h:Math.max(0,(north?r.y+r.h:edge.y)-y)};
}
