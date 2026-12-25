export type Edge=[number,number,number|null];
export type XY=[number,number];
export type Size={w:number,h:number};
export type Place={id:string,x:number,y:number,angle:number};
export type State={boundary:Edge[]|null,places:Place[]};
export type Box=Place & Size & {cx:number,cy:number,c:number,s:number,rw:number,rh:number};
const eps=1e-6;
const cross=(a:Edge,b:Edge,c:Edge)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const next=(p:Edge[],i:number)=>p[(i+1)%p.length];
export function area(p:Edge[]) {
    return Math.abs(p.reduce((sum,a,i)=>sum+a[0]*next(p,i)[1]-a[1]*next(p,i)[0],0))/2;
}
export function bounds(p:Edge[]) {
    const xs=p.map(a=>a[0]),ys=p.map(a=>a[1]);
    const x=Math.min(...xs),y=Math.min(...ys);
    return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y};
}
export function shapeError(p:Edge[]) {
    if(p.length<3 || p.length>64) return 'Use de 3 a 64 vértices.';
    for(const [i,a] of p.entries()) {
        if(a.some(v=>v!==null && (!Number.isInteger(v)||v<0||v>1e6))) return 'Confira as coordenadas e os recuos.';
        const b=next(p,i),c=next(p,i+1);
        if(a[0]===b[0] && a[1]===b[1]) return 'Vértices repetidos.';
        if(!cross(a,b,c) && (b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1])<=0) return 'Divisas sobrepostas.';
        for(let j=i+2;j<p.length;j++){
            if(i===0 && j===p.length-1) continue;
            const d=p[j],e=next(p,j);
            if([0,1].some(k=>Math.max(a[k]!,b[k]!)<Math.min(d[k]!,e[k]!) ||
                Math.max(d[k]!,e[k]!)<Math.min(a[k]!,b[k]!))) continue;
            if(cross(a,b,d)*cross(a,b,e)<=0 && cross(d,e,a)*cross(d,e,b)<=0) return 'As divisas se cruzam.';
        }
    }
    return area(p)?'':'Contorno sem área.';
}
export function box(p:Place,{w,h}:Size):Box {
    const a=p.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const rw=Math.abs(c)*w+Math.abs(s)*h,rh=Math.abs(s)*w+Math.abs(c)*h;
    return {...p,w,h,c,s,rw,rh,cx:p.x+rw/2,cy:p.y+rh/2};
}
export function overlap(a:Box,b:Box) {
    const c=Math.abs(a.c*b.c+a.s*b.s),s=Math.abs(a.s*b.c-a.c*b.s);
    const dx=b.cx-a.cx,dy=b.cy-a.cy;
    return Math.abs(dx*a.c+dy*a.s)+eps<(a.w+c*b.w+s*b.h)/2 &&
        Math.abs(dy*a.c-dx*a.s)+eps<(a.h+s*b.w+c*b.h)/2 &&
        Math.abs(dx*b.c+dy*b.s)+eps<(b.w+c*a.w+s*a.h)/2 &&
        Math.abs(dy*b.c-dx*b.s)+eps<(b.h+s*a.w+c*a.h)/2;
}
// Mesmo teste que Parcel.php: centro, cruzamento e distância a cada segmento finito.
export function fits(r:Box,p:Edge[]) {
    let inside=false;
    const u=r.w/2,v=r.h/2;
    for(let i=0;i<p.length;i++) {
        const a=p[i],b=next(p,i);
        if(a[2]===null) return false;
        if((a[1]>r.cy)!==(b[1]>r.cy) && r.cx<a[0]+(r.cy-a[1])*(b[0]-a[0])/(b[1]-a[1])) inside=!inside;
        const x=(a[0]-r.cx)*r.c+(a[1]-r.cy)*r.s,y=(a[1]-r.cy)*r.c-(a[0]-r.cx)*r.s;
        const xx=(b[0]-r.cx)*r.c+(b[1]-r.cy)*r.s,yy=(b[1]-r.cy)*r.c-(b[0]-r.cx)*r.s;
        const dx=xx-x,dy=yy-y,d=a[2]-eps;
        const gx=Math.max(Math.min(x,xx),-Math.max(x,xx))-u,gy=Math.max(Math.min(y,yy),-Math.max(y,yy))-v;
        if(gx>=d || gy>=d) continue;
        const len=dx*dx+dy*dy;
        if(gx < -eps && gy < -eps && Math.abs(x*dy-y*dx)<u*Math.abs(dy)+v*Math.abs(dx)-eps*Math.sqrt(len)) return false;
        if(d<=0) continue;
        if(Math.hypot(Math.max(0,Math.abs(x)-u),Math.max(0,Math.abs(y)-v))<d ||
            Math.hypot(Math.max(0,Math.abs(xx)-u),Math.max(0,Math.abs(yy)-v))<d) return false;
        for(const px of [-u,u]) for(const py of [-v,v]) {
            const t=Math.max(0,Math.min(1,((px-x)*dx+(py-y)*dy)/len));
            if(Math.hypot(px-x-t*dx,py-y-t*dy)<d) return false;
        }
    }
    return inside;
}
export const valid=(r:Box,p:Edge[],others:Box[])=>fits(r,p) && !others.some(b=>b.id!==r.id && overlap(r,b));

// Busca limitada. Priorizar a escala real e o deslocamento mínimo entre os candidatos.
// Explorar os alinhamentos das divisas e das construções antes da malha de amostragem.
export function suggest(p:Edge[],others:Box[],original:Box) {
    if(shapeError(p) || p.some(a=>a[2]===null)) return [];
    const f=bounds(p),angles=new Set([original.angle,0,90]);
    for(const [i,a] of p.entries()) {
        const b=next(p,i),angle=(Math.round(Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI)+360)%180;
        angles.add(angle);angles.add((angle+90)%180);
        if(angles.size>=10) break;
    }
    for(const a of [45,135,15,75,30,60,105,120,150,165]) angles.add(a);
    const steps=p.length>20?8:14;
    function search(w:number,h:number,full:boolean) {
        if(!w||!h||w*h>area(p)) return;
        for(const angle of full?angles:[...angles].slice(0,5)) {
            const r=box({...original,angle},{w,h});
            if(r.rw>f.w+eps || r.rh>f.h+eps) continue;
            function anchors(k:0|1,min:number,size:number,len:number) {
                const max=min+size-len;
                const coords=new Set<number>();
                const add=(v:number)=>{
                    for(const a of [Math.floor(v+eps),Math.ceil(v-eps)]) if(a>=min && a<=max+eps) coords.add(a);
                };
                const wanted=k===0?original.cx:original.cy;
                add(wanted-len/2);add((min+max)/2);add(min);add(max);
                for(const o of others) {
                    const start=k===0?o.x:o.y;
                    add(start-len);add(start+(k===0?o.rw:o.rh));
                }
                for(const [i,a] of p.entries()) {
                    const b=next(p,i);
                    if(a[k]===b[k]) {add(a[k]+a[2]!);add(a[k]-a[2]!-len);}
                    if(coords.size>38) break;
                }
                for(let j=1;j<steps;j++) add(min+j*(max-min)/steps);
                return [...coords].sort((a,b)=>Math.abs(a+len/2-wanted)-Math.abs(b+len/2-wanted));
            }
            const xs=anchors(0,f.x,f.w,r.rw),ys=anchors(1,f.y,f.h,r.rh);
            let best:Box|undefined,dist=Infinity;
            for(const y of ys) for(const x of xs) {
                const cx=x+r.rw/2,cy=y+r.rh/2,d=(cx-original.cx)**2+(cy-original.cy)**2;
                if(d>=dist) break;
                const test={...r,x,y,cx,cy};
                if(valid(test,p,others)) {best=test;dist=d;break;}
            }
            if(best) return best;
        }
    }
    const same=search(original.w,original.h,true);
    if(same) return [same];
    const proposals:Box[]=[];
    for(const mode of ['width','depth','both']) {
        let lo=0,hi=1,best:Box|undefined;
        for(let j=0;j<13;j++) {
            const ratio=(lo+hi)/2;
            const w=mode==='depth'?original.w:Math.floor(original.w*ratio);
            const h=mode==='width'?original.h:Math.floor(original.h*ratio);
            const found=search(w,h,false);
            if(found){lo=ratio;best=found;}else hi=ratio;
        }
        if(best && !proposals.some(b=>b.w===best!.w && b.h===best!.h)) proposals.push(best);
    }
    return proposals.sort((a,b)=>b.w*b.h-a.w*a.h);
}
