// Coordenadas mundiais. O eixo local X percorre a largura do vão, Y sobe.
import type {Kind} from './symbols';
export type Point={x:number,y:number,z:number};
export type Solid=Point & {c:number,s:number,w:number,h:number,d:number,tilt:number};
export type Portal=Solid & {kind:Kind,box?:true};
export type World={ground?:Solid,free:Portal[],fence:Solid[],walls:Solid[],portals:Portal[],pads:Solid[]};
export const world=():World=>({free:[],fence:[],walls:[],portals:[],pads:[]});
export const clamp=(a:number,b:number,c:number)=>Math.max(b,Math.min(a,c));

export function solid(a:number[],b:number[],height:number,depth:number):Solid {
    const dx=b[0]-a[0],dz=b[2]-a[2],w=Math.hypot(dx,dz);
    return {x:(a[0]+b[0])/2,y:a[1]+height/2,z:(a[2]+b[2])/2,c:dx/w,s:dz/w,w,h:height,d:depth,tilt:0};
}
export function position(b:Solid,x:number,y:number,z:number):Point{
    const c=Math.cos(b.tilt),s=Math.sin(b.tilt),v=z*c+y*s;
    return {x:b.x+b.c*x-b.s*v,y:b.y+y*c-z*s,z:b.z+b.s*x+b.c*v};
}
export function local(b:Solid,p:Point,vector=false):Point{
    const x=p.x-(vector?0:b.x),y=p.y-(vector?0:b.y),z=p.z-(vector?0:b.z);
    const v=z*b.c-x*b.s,c=Math.cos(b.tilt),s=Math.sin(b.tilt);
    return {x:x*b.c+z*b.s,y:y*c+v*s,z:v*c-y*s};
}
export function ray(b:Solid,p:Point,dir:Point){
    const a=local(b,p),v=local(b,dir,true);
    let lo=0,hi=Infinity;
    for(const k of ['x','y','z'] as const){
        const half=(k==='x'?b.w:k==='y'?b.h:b.d)/2;
        if(Math.abs(v[k])<1e-8){
            if(Math.abs(a[k])>half) return Infinity;
        }else{
            const t=(-half-a[k])/v[k],u=(half-a[k])/v[k];
            lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
        }
    }
    return hi>=lo?lo:Infinity;
}
export function hits(b:Solid,p:Point,fly:boolean){
    const r=fly?.075:.20;
    if(Math.abs(b.x-p.x)+Math.abs(b.z-p.z)>b.w+b.h+b.d+1) return false;
    // A presença do corpo é um cilindro em pé. Em voo apenas a lente precisa de espaço.
    const c=Math.abs(Math.cos(b.tilt)),s=Math.abs(Math.sin(b.tilt));
    if(!fly && (b.y+(b.h*c+b.d*s)/2<=.11 || b.y-(b.h*c+b.d*s)/2>=1.84)) return false;
    const a=local(b,p);
    const dx=Math.max(0,Math.abs(a.x)-b.w/2);
    const dy=fly?Math.max(0,Math.abs(a.y)-b.h/2):0;
    const dz=fly?Math.max(0,Math.abs(a.z)-b.d/2):
        Math.max(0,Math.abs((p.z-b.z)*b.c-(p.x-b.x)*b.s)-(b.d*c+b.h*s)/2);
    return dx*dx+dy*dy+dz*dz<r*r;
}
export function contains(p:Point,corners:number[][]){
    let inside=false;
    for(let i=0,j=corners.length-1;i<corners.length;j=i++){
        const [x,,z]=corners[i],[u,,v]=corners[j];
        if((z>p.z)!==(v>p.z)&&p.x<x+(p.z-z)*(u-x)/(v-z)) inside=!inside;
    }
    return inside;
}
