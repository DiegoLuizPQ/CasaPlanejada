import {local,position,solid,type Solid,type World} from './volumes';

// Muro de estudo na linha do lote. Uma fachada sobre a divisa já define
// a esquadria e o peitoril. Evitar erguer um segundo muro na frente deles.
export function perimeter(world:World,corners:number[][]){
    const result:Solid[]=[];
    for(let i=0;i<corners.length;i++){
        const edge=solid(corners[i],corners[(i+1)%corners.length],2.1,.10);
        if(!edge.w) continue;
        const gaps:number[][]=[];
        for(const g of [...world.portals,...world.free]){
            if(g.box) continue;
            if(Math.abs(edge.c*g.s-edge.s*g.c)>1e-6) continue;
            const p=local(edge,g);
            if(Math.abs(p.z)>g.d/2+.002) continue;
            gaps.push([p.x-g.w/2-.045,p.x+g.w/2+.045]);
        }
        let start=-edge.w/2;
        const add=(end:number)=>{
            if(end>start) result.push({...edge,...position(edge,(start+end)/2,0,0),w:end-start});
        };
        for(const [a,b] of gaps.sort((x,y)=>x[0]-y[0])){
            if(b<=start||a>=edge.w/2) continue;
            add(a);start=b;
        }
        add(edge.w/2);
    }
    return result;
}
