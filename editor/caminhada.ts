import {perimeter} from './muro';
import {clamp,contains,hits,local,type Point,type World} from './volumes';
import {advance,aim,createDoors,fixed,surfaces,thresholds,toggle,type Door,type Layer} from './esquadrias';
import {catalog} from './symbols';
import type {Scene} from './maquete';
import type {Camera} from './projecao';

type Stop=Scene['homes'][number]['stops'][number];
export function simulation(scene:Scene,world:World){
    const cam:Camera={x:0,y:1.65,z:0,distance:0,pitch:0,yaw:0};
    const doors=createDoors(world);
    thresholds(world,scene.all.corners);
    const span=scene.all.radius*2+20;
    world.ground={x:scene.all.x,y:-.08,z:scene.all.z,c:1,s:0,w:span,h:.10,d:span,tilt:0};
    const fence=perimeter(world,scene.all.corners);
    world.fence=fence;
    let enclosed=true;
    let flying=false,target:Door|undefined,layer:Layer|undefined,lastSafe:Point|undefined;
    let landing:{from:Point,to:Point,t:number}|undefined;
    let warning='',delay=0;
    const warn=(text:string)=>{warning=text;delay=1.8;};
    function floor(p:Point){
        return scene.homes.some(h=>contains(p,h.corners))?1.735:1.65;
    }
    function clear(p:Point,fly:boolean){
        if(enclosed && !fly && !contains(p,scene.all.corners) && !world.pads.some(b=>{
            const q=local(b,p);return Math.abs(q.x)<b.w/2&&Math.abs(q.z)<b.d/2;
        })) return false;
        if((fly||!enclosed)&&Math.hypot(p.x-scene.all.x,p.z-scene.all.z)>scene.all.radius+6) return false;
        return !world.fence.some(b=>hits(b,p,fly))&&!world.walls.some(b=>hits(b,p,fly))&&!doors.some(d=>d.panels.some(b=>hits(b,p,fly)));
    }
    function safe(at:Point){
        const point=(x:number,z:number)=>{const p={x,z,y:0};p.y=floor(p);return p;};
        if(clear(at,false)) return point(at.x,at.z);
        for(let i=1;i<=14;i++) for(let j=0;j<16;j++){
            const a=j*Math.PI/8,p=point(at.x+i*.125*Math.cos(a),at.z+i*.125*Math.sin(a));
            if(clear(p,false)) return p;
        }
        if(lastSafe&&clear(lastSafe,false)) return lastSafe;
        for(const h of scene.homes) for(const s of h.stops){
            const p=point(s.x,s.z);if(clear(p,false)) return p;
        }
    }
    function setFence(on:boolean){
        if(on===enclosed) return;
        enclosed=on;world.fence=on?fence:[];
        target=undefined;layer=undefined;
        if(on){
            if(landing) {landing=undefined;flying=false;}
            if(!clear(cam,flying)){
                const dest=safe(cam);
                if(dest) Object.assign(cam,dest);
                else {flying=true;cam.y=3.6;}
            }
        }
    }
    function place(stop:Stop){
        landing=undefined;
        Object.assign(cam,{x:stop.x,z:stop.z,yaw:stop.yaw,pitch:.12,y:1.735});
        const dest=safe(cam);
        if(dest){Object.assign(cam,dest);lastSafe=dest;}
        else{flying=true;cam.y=3.6;warn('Sem espaço para caminhar aqui. Voe até uma área livre.');}
    }
    function gravity(on:boolean){
        if(!on){flying=true;landing=undefined;return;}
        if(!flying) return;
        const to=safe(cam);
        if(!to){warn('Procure uma área livre para pousar.');return;}
        flying=false;landing={from:{...cam},to,t:0};
    }
    function look(x:number,y:number){
        cam.yaw-=x*.0026;
        cam.pitch=clamp(cam.pitch+y*.0026,-1.52,1.55);
    }
    function walk(dt:number,keys:Set<string>){
        const n=(k:string)=>+keys.has(k);
        const ahead=n('w')-n('s'),side=n('d')-n('a'),rise=flying?n(' ')-Math.max(n('c'),n('control')):0;
        const step=dt*(flying?4.3:1.7)*(keys.has('shift')?1.95:1)/Math.max(1,Math.hypot(ahead,side,rise));
        move(side*step,ahead*step,rise*step);
    }
    function move(side:number,ahead:number,lift=0){
        const s=Math.sin(cam.yaw),c=Math.cos(cam.yaw),dx=side*c-ahead*s,dz=-side*s-ahead*c;
        // Deslocamento subdividido e deslizamento ao longo das paredes.
        const count=Math.ceil(Math.hypot(dx,dz,lift)/.045);
        for(let i=0;i<count;i++){
            if(lift){
                const y=clamp(cam.y+lift/count,.25,Math.max(24,scene.all.radius*2));
                if(clear({...cam,y},true)) cam.y=y;
            }
            const x=cam.x+dx/count,z=cam.z+dz/count;
            if(clear({x,z,y:cam.y},flying)){cam.x=x;cam.z=z;}
            else{
                if(dx&&clear({x,z:cam.z,y:cam.y},flying)) cam.x=x;
                if(dz&&clear({x:cam.x,z,y:cam.y},flying)) cam.z=z;
            }
        }
        if(!flying){
            cam.y=floor(cam);
            lastSafe={x:cam.x,y:cam.y,z:cam.z};
        }
    }
    function update(dt:number,keys:Set<string>){
        delay=Math.max(0,delay-dt);
        if(landing){
            const l=landing;
            l.t=Math.min(1,l.t+dt/.8);
            const k=l.t*l.t*(3-2*l.t);
            for(const axis of ['x','y','z'] as const) cam[axis]=l.from[axis]+(l.to[axis]-l.from[axis])*k;
            if(l.t===1){lastSafe=l.to;landing=undefined;}
        }else walk(dt,keys);
        let animate=false;
        for(const d of doors){
            if(d.amount===Number(d.open)) continue;
            if(!landing && advance(d,dt,cam,flying)) warn('Afaste-se um pouco para mover a folha.');
            animate=true;
        }
        const p=Math.cos(cam.pitch);
        const hit=landing?undefined:aim(world,doors,cam,{x:-Math.sin(cam.yaw)*p,y:-Math.sin(cam.pitch),z:-Math.cos(cam.yaw)*p});
        if(!layer||hit!==target||animate) layer=surfaces(world,doors,hit);
        target=hit;
        const label=hit?.gap.box?'Porta do box':hit?catalog[hit.gap.kind].name:'';
        const action=hit&&!fixed(hit)?(hit.open?'Fechar':'Abrir')+' · '+label:'';
        const hint=delay?warning:!hit?'':fixed(hit)?label+' · Sem abertura':
            label+' · E ou clique para '+(hit.open?'fechar':'abrir');
        return {layer,hint,action,warning:delay?warning:'',active:!!landing||animate||delay>0,mode:landing?'Pousando…':flying?'Voo livre':'A pé'};
    }
    return {cam,place,move,
        useAt(dir:Point){
            const door=aim(world,doors,cam,dir);
            if(door&&!landing) toggle(door,cam);
        },setFence,gravity,look,update,doors,clear,get flying(){return flying;},
        use(){if(target&&!landing) toggle(target,cam);}};
}
