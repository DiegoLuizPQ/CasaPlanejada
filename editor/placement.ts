import {rects,problem,type Layout,type Options,type Rect,type Room,type XY} from './geometry';

type Frame=Options['frame'];
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const distance=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y);
const bounds=(r:Rect,f:Frame,t:number)=>({x:(f?.w??1000000)-r.w-t,y:(f?.h??1000000)-r.h-t});
const crosses=(a:Rect,b:Rect,t:number)=>a.x<b.x+b.w+t && a.x+a.w+t>b.x;
const overlaps=(a:Rect,b:Rect,t:number)=>crosses(a,b,t) && a.y<b.y+b.h+t && a.y+a.h+t>b.y;

export function conflicts(list:Rect[],frame:Frame,t:number) {
    const ids=new Set<string>();
    for(let i=0;i<list.length;i++) {
        const r=list[i],max=bounds(r,frame,t);
        if(r.x<t || r.y<t || r.x>max.x || r.y>max.y) ids.add(r.id);
        for(let j=0;j<i;j++) if(overlaps(r,list[j],t)) {
            ids.add(r.id);ids.add(list[j].id);
        }
    }
    return ids;
}

// No intervalo entre duas bordas verticais, os obstáculos em Y são os mesmos.
// Testar o X desejado e as bordas basta, sem percorrer a malha milímetro a milímetro.
export function nearest(r:Rect,others:Rect[],frame:Frame,t:number):Rect|undefined {
    const max=bounds(r,frame,t);
    if(max.x<t || max.y<t) return;
    const xs=new Set([clamp(r.x,t,max.x),t,max.x]);
    for(const b of others) {
        xs.add(b.x+b.w+t);
        xs.add(b.x-r.w-t);
    }
    const sorted=others.slice().sort((a,b)=>a.y-b.y);
    let best:Rect|undefined,cost=Infinity;
    for(const x of xs) {
        if(x<t || x>max.x || Math.abs(x-r.x)>cost) continue;
        const column={...r,x};
        let start=t;
        function gap(end:number) {
            if(end<start) return;
            const y=clamp(r.y,start,end);
            const d=Math.hypot(x-r.x,y-r.y);
            if(d<cost || (d===cost && best && Math.abs(y-r.y)<Math.abs(best.y-r.y))) {
                best={...column,y};cost=d;
            }
        }
        for(const b of sorted) {
            if(!crosses(column,b,t)) continue;
            gap(Math.min(max.y,b.y-t-r.h));
            start=Math.max(start,b.y+b.h+t);
            if(start>max.y) break;
        }
        gap(max.y);
        if(cost===0) break;
    }
    return best;
}

const MAX_SHIFT=500,MAX_NEIGHBORS=2;
type Result={placed:Rect[],shifted:number,cost:number};

// Primeiro tentar sem tocar nos vizinhos. Em espaços apertados, comparar um
// ajuste local de até dois vizinhos com o deslocamento do próprio cômodo.
function insert(r:Rect,placed:Rect[],frame:Frame,t:number,budget:number,fixed:Set<string>):Result|undefined {
    const max=bounds(r,frame,t);
    if(max.x<t || max.y<t) return;
    const wanted={...r,x:clamp(r.x,t,max.x),y:clamp(r.y,t,max.y)};
    const free=nearest(wanted,placed,frame,t);
    let best:Result|undefined=free?{placed:[...placed,free],shifted:0,cost:distance(wanted,free)}:undefined;
    if(!budget || (best && best.cost<=MAX_SHIFT)) return best;
    const hit=placed.filter(b=>overlaps(wanted,b,t));
    if(!hit.length || hit.length>budget || hit.some(b=>fixed.has(b.id))) return best;
    for(const order of hit.length===1?[hit]:[hit,hit.slice().reverse()]) {
        const next=[...placed,wanted];
        let cost=0,shifted=0;
        for(const b of order) {
            const moved=nearest(b,next.filter(o=>o!==b),frame,t);
            if(!moved || distance(b,moved)>MAX_SHIFT) break;
            next[next.indexOf(b)]=moved;
            cost+=distance(b,moved)+100;
            shifted++;
        }
        if(shifted===hit.length && cost<(best?.cost??Infinity)) best={placed:next,shifted,cost};
    }
    return best;
}

// Preservar a ordem original e todos os dados que não são de posicionamento.
// O último estado válido é sempre uma saída segura, mesmo com a casa lotada.
export function settle(draft:Layout,safe:Layout,opt:Options,rooms:Map<string,Room>):Layout {
    if(!problem(draft,opt,rooms)) return draft;
    const all=rects(draft,rooms),bad=conflicts(all,opt.frame,draft.wall);
    const original=new Map(safe.places.map(p=>[p.id,p]));
    const changed=new Set(all.filter(r=>{
        const p=original.get(r.id);
        return !p || p.x!==r.x || p.y!==r.y || p.turn!==r.turn;
    }).map(r=>r.id));
    const loose=all.filter(r=>bad.has(r.id) && changed.has(r.id));
    if(!loose.length) return safe;
    const stable=all.filter(r=>!loose.includes(r));
    const large=loose.slice().sort((a,b)=>b.w*b.h-a.w*a.h);
    let best=safe,minimum=Infinity;
    const orders=loose.length===1?[large]:[large,large.slice().reverse()];
    for(const order of orders) {
        let placed=stable,cost=0,budget=MAX_NEIGHBORS;
        const fixed=new Set(changed);
        for(const r of order) {
            const result=insert(r,placed,opt.frame,draft.wall,budget,fixed);
            if(!result) break;
            if(result.shifted) {
                for(const item of result.placed) if(!placed.includes(item)) fixed.add(item.id);
            }
            placed=result.placed;
            cost+=result.cost;
            budget-=result.shifted;
        }
        if(placed.length!==all.length || cost>=minimum) continue;
        const coords=new Map(placed.map(r=>[r.id,r]));
        const places=draft.places.map(p=>{
            const {x,y}=coords.get(p.id)!;
            return {...p,x,y};
        });
        const candidate={...draft,places};
        if(!problem(candidate,opt,rooms)) {best=candidate;minimum=cost;}
    }
    return best;
}
