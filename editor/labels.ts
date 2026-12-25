import {projection} from './symbols';
import type {Opening} from './openings';
import type {Area} from './suggestions';

export function pixels(b:Area,s:number,x=0,y=0):Area {
    return {x:x+b.x*s,y:y+b.y*s,w:b.w*s,h:b.h*s};
}

// Todas as medidas abaixo estão no mesmo sistema de coordenadas do desenho.
// Reservar também a área varrida pela folha, não apenas a linha da parede.
export function openingBounds(o:Opening,b:Area,s:number,margin=5):Area {
    const vertical=o.side==='e'||o.side==='w',offset=o.offset*s,span=o.width*s;
    const depth=projection(o.kind,span,vertical?b.w:b.h);
    const x=b.x+(vertical?(o.side==='e'?b.w-depth:0):offset);
    const y=b.y+(vertical?offset:(o.side==='s'?b.h-depth:0));
    return {x:x-margin,y:y-margin,w:(vertical?depth:span)+2*margin,h:(vertical?span:depth)+2*margin};
}

// O centro mais próximo fica na linha desejada ou junto à borda de um obstáculo.
// Em cada linha, analisar os intervalos livres da esquerda para a direita.
export function labelPosition(box:Area,w:number,h:number,blocked:Area[],preferred=box) {
    const dx=w/2,dy=h/2;
    const left=box.x+dx,right=box.x+box.w-dx,top=box.y+dy,bottom=box.y+box.h-dy;
    if(left>right || top>bottom) return null;
    const cx=preferred.x+preferred.w/2,cy=preferred.y+preferred.h/2;
    const rows=new Set([Math.max(top,Math.min(bottom,cy))]);
    const obstacles=blocked.filter(a=>a.x<box.x+box.w && a.x+a.w>box.x && a.y<box.y+box.h && a.y+a.h>box.y)
        .sort((a,b)=>a.x-b.x);
    for(const a of obstacles) {
        rows.add(a.y-dy);rows.add(a.y+a.h+dy);
    }
    let best=null,distance=Infinity;
    for(const y of rows) {
        const d=(y-cy)**2;
        if(y<top || y>bottom || d>=distance) continue;
        let start=left;
        for(const a of obstacles) {
            if(y<=a.y-dy || y>=a.y+a.h+dy) continue;
            const end=Math.min(right,a.x-dx);
            if(end>=start) {
                const x=Math.max(start,Math.min(cx,end)),score=d+(x-cx)**2;
                if(score<distance) {distance=score;best={x,y};}
            }
            start=Math.max(start,a.x+a.w+dx);
            if(start>right) break;
        }
        if(start<=right) {
            const x=Math.max(start,Math.min(cx,right)),score=d+(x-cx)**2;
            if(score<distance) {distance=score;best={x,y};}
        }
        if(distance===0) break;
    }
    return best;
}
