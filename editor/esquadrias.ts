import {catalog} from './symbols';
import {position,local,ray,hits,clamp,type Point,type Portal,type Solid,type World} from './volumes';
export type Door={gap:Portal,open:boolean,amount:number,panels:Solid[],direction:number};
export type Layer={mesh:Float32Array,glass:number};
const half=Math.PI/2;
export const fixed=(d:Door)=>d.gap.kind==='fixedWindow';
export function createDoors(world:World):Door[]{
    // O recorte da alvenaria já resolveu os encontros e os cadastros espelhados.
    return world.portals.map(gap=>({gap,open:false,amount:0,direction:1,panels:leaves(gap,0,1)}));
}

// Coordenadas no plano da esquadria. Cada peça vai ao mesmo tempo para a
// malha, para a colisão e para o teste da mira. O vão permanece selecionável.
export function leaves(g:Portal,f:number,side:number):Solid[]{
    const {w,h,kind}=g,depth=Math.min(.046,g.d*.7),out:Solid[]=[];
    const theta=half*f;
    function panel(x:number,y:number,z:number,width:number,height:number,turn=0,tilt=0){
        if(width<.0001||height<.0001) return;
        const c=Math.cos(turn),s=Math.sin(turn);
        out.push({...position(g,x,y,z),w:width,h:height,d:depth,c:g.c*c-g.s*s,s:g.s*c+g.c*s,tilt});
    }
    function swing(edge:number,len:number,sign:number,pivot=0){
        const reach=(.5-pivot)*len;
        panel(edge+sign*(len*pivot+reach*Math.cos(theta)),0,side*reach*Math.sin(theta),len,h,sign*side*theta);
    }
    if(g.box){
        // As duas folhas correm em trilhos distintos. O eixo local começa no painel fixo.
        const track=g.d*.49;
        panel(-w/4-f*w/2,0,track,w/2,h);
        panel(w/4-f*w,0,-track,w/2,h);
        return out;
    }
    switch(kind){
        case 'door':case 'pivotDoor':
            swing(-w/2,w,1,kind==='pivotDoor'?.16:0);break;
        case 'doubleDoor':case 'gateSwing':case 'swingWindow':
            swing(-w/2,w/2,1);swing(w/2,w/2,-1);break;
        case 'foldDoor':{
            const a=theta*.97;
            for(const i of [0,1]) panel(-w/2+(i+.5)*w/2*Math.cos(a),0,side*w/4*Math.sin(a),w/2,h,(i?-1:1)*side*a);
            break;
        }
        case 'slideDoor':
            // Mostrar e colidir só com a parte fora do bolso da parede.
            panel(-f*w/2,0,0,w*(1-f),h);break;
        case 'glassSlide':case 'gateSlide':
            panel(-f*w,0,0,w,h);break;
        case 'window':case 'slideWindow':
            panel(-w/4,0,-depth*.54,w/2,h);
            panel(w/4-f*w/2,0,depth*.54,w/2,h);break;
        case 'fixedWindow':panel(0,0,0,w,h);break;
        case 'awningWindow':case 'tiltWindow':case 'gateLift':{
            const a=theta*(kind==='gateLift'?1:kind==='tiltWindow'?.62:.80);
            const pivot=kind==='tiltWindow'?0:h/2;
            panel(0,pivot*(1-Math.cos(a)),side*pivot*Math.sin(a),w,h,0,-side*a);
            break;
        }
        case 'gateRoll':
            for(let i=0;i<12;i++){
                const start=h*(f+i/12),height=Math.min(h/12,h-start);
                if(height>0) panel(0,start+height/2-h/2,0,w,height*.99);
            }
            break;
        case 'gateSection':{
            // Painéis sobre uma guia que vira na altura do trilho superior.
            const count=8,len=h/count;
            const track=(v:number)=>[Math.min(h,v)-h/2,side*Math.max(0,v-h)];
            for(let i=0;i<count;i++){
                const [y,z]=track(h*f+len*i),[yy,zz]=track(h*f+len*(i+1));
                panel(0,(y+yy)/2,(z+zz)/2,w,Math.hypot(yy-y,zz-z)*.99,0,Math.atan2(zz-z,yy-y));
            }
            break;
        }
    }
    return out;
}
export function toggle(d:Door,eye:Point){
    if(fixed(d)) return;
    // A dobradiça não tem sentido salvo. Na primeira abertura, afastar a folha do visitante.
    if(!d.amount && !d.open) d.direction=local(d.gap,eye).z>0?-1:1;
    d.open=!d.open;
}
export function advance(d:Door,seconds:number,eye:Point,fly:boolean){
    const goal=Number(d.open);
    if(d.amount===goal) return false;
    const speed=d.gap.kind.startsWith('gate')?1:1.95;
    const next=clamp(d.amount+Math.sign(goal-d.amount)*speed*seconds,0,1);
    const f=next*next*(3-2*next);
    const panels=leaves(d.gap,f,d.direction);
    if(panels.some(b=>hits(b,eye,fly)) || (!d.open&&hits(d.gap,eye,fly))){
        d.open=!d.open;
        return true;
    }
    d.amount=next;d.panels=panels;
    return false;
}
export function aim(world:World,doors:Door[],eye:Point,dir:Point){
    let near=2.65,found:Door|undefined;
    for(const b of world.fence) near=Math.min(near,ray(b,eye,dir));
    for(const b of world.walls) near=Math.min(near,ray(b,eye,dir));
    for(const d of doors){
        let t=ray(d.gap,eye,dir);
        for(const b of d.panels) t=Math.min(t,ray(b,eye,dir));
        if(t<near){near=t;found=d;}
    }
    // Um vão já aberto não deve esconder a folha fechada da parede vizinha.
    if(found?.open){
        let limit=near+.42;
        for(const b of world.walls) limit=Math.min(limit,ray(b,eye,dir));
        for(const d of doors) if(!d.open && ray(d.gap,eye,dir)<limit){
            limit=ray(d.gap,eye,dir);found=d;
        }
    }
    return found;
}
// Uma soleira de acesso fora da divisa só onde há portão de uma construção alinhado à borda.
export function thresholds(world:World,corners:number[][]){
    for(const g of [...world.portals,...world.free]){
        if(g.box||g.y-g.h/2>.1) continue;
        for(let i=0;i<corners.length;i++){
            const [x,,z]=corners[i],[u,,v]=corners[(i+1)%corners.length];
            const span=Math.hypot(u-x,v-z);
            if(span===0||Math.abs((u-x)*g.s-(v-z)*g.c)>.001*span) continue;
            const a=local(g,{x,y:0,z}),b=local(g,{x:u,y:0,z:v});
            if(Math.abs(a.z)>g.d/2+.04||Math.min(a.x,b.x)>-g.w/2+.01||Math.max(a.x,b.x)<g.w/2-.01) continue;
            world.pads.push({...g,...position(g,0,0,a.z+Math.sign(a.z)*.74),y:0,h:.04,d:1.58,w:g.w+.15});
            break;
        }
    }
}

export function surfaces(world:World,doors:Door[],target?:Door):Layer{
    const opaque:number[]=[],glass:number[]=[];
    function panel(b:Solid,x:number,y:number,w:number,h:number,d:number,color:number,z=0,pane=false){
        const out=pane?glass:opaque;
        const corners:Point[]=[];
        for(let i=0;i<8;i++) corners.push(position(b,x+(i&1?w:-w)/2,y+(i&2?h:-h)/2,z+(i&4?d:-d)/2));
        function face(a:number,b:number,c:number,d:number,shade:number){
            const r=(color>>16)*shade,g=(color>>8&255)*shade,blue=(color&255)*shade;
            for(const i of [a,b,c,a,c,d]){
                const p=corners[i];out.push(p.x,p.y,p.z,r,g,blue);
            }
        }
        face(0,1,3,2,1);
        if(!pane){
            face(4,5,7,6,.94);face(0,4,6,2,.72);face(1,5,7,3,.77);
            face(2,3,7,6,1);face(0,1,5,4,.67);
        }
    }
    function rim(b:Solid,t:number,color:number){
        t=Math.min(t,b.h/4,b.w/4);
        for(const s of [-1,1]){
            panel(b,s*(b.w-t)/2,0,t,b.h,b.d+.008,color);
            panel(b,0,s*(b.h-t)/2,b.w-2*t,t,b.d+.008,color);
        }
    }
    if(world.ground){
        const b=world.ground;
        panel(b,0,0,b.w,b.h,b.d,0xc5c4ab);
    }
    for(const b of world.fence){
        panel(b,0,0,b.w,b.h,b.d,0xd5c8ae);
        panel(b,0,b.h/2-.04,b.w,.08,b.d+.024,0x486c60);
    }
    for(const b of world.pads) panel(b,0,0,b.w,b.h,b.d,0xbab6ac);
    for(const d of doors){
        const k=d.gap.kind,gate=k.startsWith('gate'),window=catalog[k].group==='Janelas';
        if(d===target) rim({...d.gap,d:d.gap.d+.048},.025,0xffb647);
        for(const b of d.panels){
            if(window||k==='glassSlide'){
                rim(b,d.gap.box?.016:.046,d===target?0xffb647:0x27534d);
                if(d.gap.box&&b===d.panels[1]) panel(b,b.w/2-.055,0,.025,.21,.064,0x365053);
                panel(b,0,0,b.w,b.h,.005,0x82cbdf,0,true);
            }else{
                const wood=d===target?0xb87949:0x966044;
                panel(b,0,0,b.w,b.h,b.d,gate?0x47655e:wood);
                if(b.h>.16) rim(b,.026,d===target?0xffb647:gate?0x294940:0x754329);
                if(!gate&&b.w>.24){
                    for(const s of [-1,1]) panel(b,.32*b.w,-.045,.12,.035,.055,0xebc284,s*b.d*.8);
                }
            }
        }
    }
    const mesh=new Float32Array(opaque.length+glass.length);
    mesh.set(opaque);mesh.set(glass,opaque.length);
    return {mesh,glass:opaque.length/6};
}
