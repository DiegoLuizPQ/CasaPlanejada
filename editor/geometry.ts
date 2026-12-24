export type XY = {x:number,y:number};
export type Box = {w:number,h:number,free:boolean};
export type Place = XY & {id:string,turn:boolean};
export type Rect = Place & Box;
export type Size = {id:string,width:number,depth:number,unlock:true};
export type Layout = {wall:number,places:Place[],sizes:Size[]};
export type Room = {
    id:string,name:string,box:Box|null,color:string[],index:number,
    area:number,resize:boolean
};
export type Options = {
    land:boolean,name:string,frame:Box|null,inset:(XY & Box)|null,rooms:Room[],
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

export function rects(plan:Layout,rooms:Map<string,Room>):Rect[] {
    return plan.places.map(p=>{
        const {w,h,free}=box(rooms.get(p.id)!,plan)!;
        return {...p,w:p.turn?h:w,h:p.turn?w:h,free};
    });
}

export function problem(plan:Layout,opt:Options,rooms:Map<string,Room>) {
    const t=plan.wall, frame=opt.frame;
    if(frame && Math.min(frame.w,frame.h)<=2*t) return 'As paredes ocupam todo o contorno.';
    const total=opt.rooms.reduce((sum,room)=>{
        const size=plan.sizes.find(s=>s.id===room.id);
        return sum+(size?size.width*size.depth:room.area);
    },0);
    if(total>opt.limit) return 'A soma dos cômodos ultrapassa a área da casa.';
    const list=rects(plan,rooms);
    for(const [i,r] of list.entries()) {
        if(r.x<t || r.y<t || r.x+r.w+t>(frame?.w??1000000) || r.y+r.h+t>(frame?.h??1000000))
            return 'Fora dos limites da casa.';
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
