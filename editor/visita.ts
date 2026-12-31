import {simulation} from './caminhada';
import {desktop} from './primeira-pessoa';
import {world} from './volumes';
import {buildScene} from './maquete';
import {graphics,software,basis,lens,type Camera,type View} from './projecao';
import type {Land,Item} from './lot-map';

const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export function visit(dialog:HTMLDialogElement,land:Land,items:Item[],signal:AbortSignal){
    const pc=matchMedia('(pointer: fine)').matches||navigator.maxTouchPoints===0;
    const geometry=world();
    const scene=buildScene(land,items,geometry);
    const find=<T extends HTMLElement=HTMLButtonElement>(name:string)=>dialog.querySelector<T>('#tour-'+name)!;
    const on={signal};
    const place=find<HTMLSelectElement>('place'),room=find<HTMLSelectElement>('room');
    const panel=find<HTMLDivElement>('view'),hint=find('hint'),mode=find('mode'),roof=find('roof');
    const places=[scene.all,...scene.homes];
    const cam:Camera={x:0,y:0,z:0,distance:1,yaw:0,pitch:0};
    let focus=scene.all,inside=false,covered=false,zoom=1;
    let frame=0,last=0,slow=false,light=false;
    const fingers=new Map<number,{x:number,y:number}>();
    const keys=new Set<string>();
    let canvas:HTMLCanvasElement,view:View|undefined;
    const moving=()=>keys.size>0||fingers.size>0;
    const clear=()=>{keys.clear();fingers.clear();};
    const request=()=>{if(!frame&&!signal.aborted) frame=requestAnimationFrame(draw);};
    const fps=pc?desktop(dialog,scene,geometry,signal,()=>canvas,request,clear):undefined;
    const touch=pc?undefined:simulation(scene,geometry);
    const action=document.createElement('button'),dot=document.createElement('span');
    action.type='button';action.className='tour-action';action.hidden=true;
    dot.className='tour-dot';dot.hidden=true;dot.setAttribute('aria-hidden','true');
    action.addEventListener('click',()=>{if(inside){touch?.use();request();}},on);
    const cleanup=()=>{
        clear();cancelAnimationFrame(frame);
        observer.disconnect();view?.dispose();panel.replaceChildren();
        place.replaceChildren();room.replaceChildren();hint.textContent='';
        find('status').textContent='';
    };
    const observer=new ResizeObserver(request);
    signal.addEventListener('abort',cleanup,{once:true});
    function attach(cpu=false){
        canvas=document.createElement('canvas');
        canvas.tabIndex=0;
        canvas.setAttribute('aria-label','Maquete 3D. Use as setas para navegar ou os controles da tela.');
        panel.replaceChildren(canvas);
        if(touch) panel.append(dot,action);
        let tap:{id:number,x:number,y:number}|undefined;
        if(!cpu) {
            try{view=graphics(canvas,scene)??undefined;}catch{view=undefined;}
            if(!view) return attach(true);
            const attached=canvas;
            canvas.addEventListener('webglcontextlost',event=>{
                if(canvas!==attached) return;
                event.preventDefault();fps?.pause();view?.dispose();clear();attach(true);request();
            },on);
        }else view=software(canvas,scene);
        light=cpu;
        find('status').textContent=[scene.draft?'Planta sugerida':'',light?'Modo leve':''].filter(Boolean).join(' · ');
        canvas.addEventListener('pointerdown',e=>{
            if(fps?.active) return;
            if(e.button!==0 && e.button!==2) return;
            canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
            tap=inside&&!fingers.size&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:undefined;
            fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
        },on);
        const pair=()=>{
            const [a,b]=[...fingers.values()];
            return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.max(5,Math.hypot(a.x-b.x,a.y-b.y))};
        };
        canvas.addEventListener('pointermove',e=>{
            const old=fingers.get(e.pointerId);
            if(!old) return;
            if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>7) tap=undefined;
            const before=fingers.size===2?pair():null;
            fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
            if(before){
                const now=pair();
                if(!inside) changeZoom(now.span/before.span);
                pan(now.x-before.x,now.y-before.y);
            }else if(fingers.size===1){
                const dx=e.clientX-old.x,dy=e.clientY-old.y;
                if(e.buttons===2 || e.shiftKey) pan(dx,dy);
                else turn(dx,dy);
            }
            request();
        },on);
        const up=(e:PointerEvent)=>{
            if(!fingers.delete(e.pointerId)) return;
            if(inside&&touch&&tap?.id===e.pointerId&&e.type==='pointerup'&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=7){
                // Desprojetar o toque pelos mesmos eixos usados na renderização.
                const rect=canvas.getBoundingClientRect(),axes=basis(touch.cam,rect.width/rect.height);
                const u=(e.clientX-rect.left)*2/rect.width-1,v=1-(e.clientY-rect.top)*2/rect.height;
                const a=u/Math.hypot(...axes.right)**2,b=v/Math.hypot(...axes.up)**2;
                const dir=axes.front.map((f,i)=>f+a*axes.right[i]+b*axes.up[i]);
                const length=Math.hypot(...dir);
                touch.useAt({x:dir[0]/length,y:dir[1]/length,z:dir[2]/length});
            }
            tap=undefined;request();
        };
        canvas.addEventListener('pointerup',up,on);
        canvas.addEventListener('pointercancel',up,on);
        canvas.addEventListener('lostpointercapture',up,on);
        canvas.addEventListener('contextmenu',e=>e.preventDefault(),on);
        canvas.addEventListener('wheel',e=>{
            e.preventDefault();
            if(fps?.active) return;
            if(inside) move(0,e.deltaY<0?.32:-.32);
            else changeZoom(e.deltaY<0?1.14:1/1.14);
            request();
        },{...on,passive:false});
    }
    function turn(dx:number,dy:number){
        const camera=inside?touch!.cam:cam;
        camera.yaw-=dx*.008;
        camera.pitch=inside?clamp(camera.pitch-dy*.006,-1.25,1.4):clamp(camera.pitch+dy*.006,.12,1.565);
    }
    function move(side:number,forward:number){
        if(inside){touch?.move(side,forward);return;}
        const c=Math.cos(cam.yaw),s=Math.sin(cam.yaw);
        cam.x+=side*c-forward*s;cam.z-=side*s+forward*c;
        const {x,z,radius}=scene.all,edge=radius+4;
        cam.x=clamp(cam.x,x-edge,x+edge);cam.z=clamp(cam.z,z-edge,z+edge);
    }
    function pan(dx:number,dy:number){
        const k=inside?.012:2*cam.distance/(lens*panel.clientHeight);
        move(-dx*k,dy*k);
    }
    function changeZoom(ratio:number){zoom=clamp(zoom*ratio,.45,14);request();}
    // A distância de enquadramento usa os cantos, inclusive após girar a tela.
    // Usar o ângulo inicial evita que a câmera se afaste durante a órbita.
    function fitDistance(aspect:number){
        const axes=basis({...cam,yaw:.48,pitch:focus===scene.all?.86:1.13,distance:1},aspect);
        let distance=0;
        for(const [x,,z] of focus.corners) for(const y of [0,3]){
            const dot=(v:number[])=>v[0]*(x-focus.x)+v[1]*(y-1.2)+v[2]*(z-focus.z);
            distance=Math.max(distance,1.10*Math.max(Math.abs(dot(axes.right)),Math.abs(dot(axes.up)))-dot(axes.front));
        }
        return distance;
    }
    function draw(time:number){
        frame=0;
        if(!view || !dialog.open || !panel.clientHeight || !panel.clientWidth) return;
        const dt=Math.min(.055,(time-last)/1000);
        last=time;
        const w=panel.clientWidth,h=panel.clientHeight;
        if(!inside&&!fps?.active){
            cam.distance=fitDistance(w/h)/zoom;
        }
        if(keys.size){
            const n=(k:string)=>+keys.has(k);
            const side=n('d')-n('a'),ahead=n('w')-n('s');
            if(!inside) turn(side*dt*200,ahead*dt*180);
            request();
        }
        const mobile=inside?touch?.update(dt,keys):undefined;
        const layer=fps?.active?fps.draw(dt):mobile?.layer;
        if(mobile){
            if(mobile.active) request();
            action.hidden=!mobile.action;
            if(action.textContent!==mobile.action) action.textContent=mobile.action;
            const text=mobile.warning||'Arraste para olhar. Use as setas para andar. Toque na porta para abrir ou fechar.';
            if(hint.textContent!==text) hint.textContent=text;
        }
        const active=fps?.active?fps.moving:moving()||mobile?.active;
        const pixels=light?(active?155000:680000):(active?900000:2100000);
        const ratio=Math.min(devicePixelRatio,light?1:1.75,Math.sqrt(pixels/(w*h)))*(slow&&active?.72:1);
        const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
        if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
        const start=performance.now();
        try{if(fps?.active) view.draw(fps.cam,fps.roof,layer);else view.draw(mobile?touch!.cam:cam,covered,layer);}catch{
            if(!light){fps?.pause();view.dispose();clear();attach(true);request();}
            else {find('status').textContent='Falha ao desenhar. Volte à planta 2D.';clear();}
        }
        if(active && performance.now()-start>32) slow=true;
    }
    function reset(){
        clear();zoom=1;
        if(inside){
            const stop=focus.stops[room.selectedIndex];
            touch!.place(stop);touch!.cam.pitch=.29;
        }else Object.assign(cam,{x:focus.x,z:focus.z,y:1.2,yaw:.48,pitch:focus===scene.all?.86:1.13});
        request();
    }
    function update(){
        mode.textContent=inside?'Vista aérea':'Entrar';
        mode.disabled=focus===scene.all&&!scene.homes.length;
        room.hidden=!inside;
        find('walk').hidden=!inside;find('zoom').hidden=inside;
        roof.setAttribute('aria-pressed',String(covered));
        roof.textContent=covered?'Ocultar laje':'Ver laje';
        roof.hidden=!scene.homes.length;
        dot.hidden=!inside;action.hidden=true;
        hint.textContent=inside?'Arraste para olhar. Toque na porta para abrir ou fechar.':
            !scene.homes.length?'Terreno vazio. Insira construções no editor 2D.':
            'Arraste para girar. Use a pinça ou a roda do mouse para aproximar.';
        reset();
    }
    function choose(){
        focus=places[place.selectedIndex];inside=false;covered=false;
        room.replaceChildren(...focus.stops.map((s,i)=>new Option(s.name,String(i))));
        if(room.length) room.selectedIndex=0;
        update();
    }
    place.replaceChildren(...places.map((h,i)=>new Option(i?h.name:'Todo o terreno',String(i))));
    place.selectedIndex=0;
    place.addEventListener('change',choose,on);
    room.addEventListener('change',reset,on);
    mode.addEventListener('click',()=>{
        if(fps){fps.enter(place.selectedIndex-1);return;}
        if(focus===scene.all){place.selectedIndex=1;choose();}
        inside=!inside;covered=inside;update();
    },on);
    roof.addEventListener('click',()=>{
        covered=!covered;roof.textContent=covered?'Ocultar laje':'Ver laje';
        roof.setAttribute('aria-pressed',String(covered));request();
    },on);
    find('fit').addEventListener('click',reset,on);
    find('more').addEventListener('click',()=>changeZoom(1.32),on);
    find('less').addEventListener('click',()=>changeZoom(1/1.32),on);
    const arrows:Record<string,string>={arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d'};
    const key=(e:KeyboardEvent)=>arrows[e.key.toLowerCase()]??e.key.toLowerCase();
    dialog.addEventListener('keydown',e=>{
        if(fps?.active||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLSelectElement) return;
        if(inside&&key(e)==='e'&&!e.repeat){touch?.use();request();return;}
        if(!/^[wasd]$/.test(key(e))) return;
        e.preventDefault();keys.add(key(e));request();
    },on);
    dialog.addEventListener('keyup',e=>{if(keys.delete(key(e))) request();},on);
    for(const btn of Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-step]'))){
        const k=btn.dataset.step!;
        const step=()=>{move(k==='a'?-.16:k==='d'?.16:0,k==='w'?.16:k==='s'?-.16:0);request();};
        const stop=()=>{keys.delete(k);request();};
        btn.addEventListener('pointerdown',e=>{
            btn.setPointerCapture(e.pointerId);keys.add(k);step();
        },on);
        btn.addEventListener('lostpointercapture',stop,on);
        btn.addEventListener('pointerup',stop,on);
        btn.addEventListener('pointercancel',stop,on);
        btn.addEventListener('click',e=>{
            if(!e.detail) step();
        },on);
    }
    const pause=()=>{clear();request();};
    window.addEventListener('blur',pause,on);
    document.addEventListener('visibilitychange',pause,on);
    attach();choose();observer.observe(panel);
}
