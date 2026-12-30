import type {Scene} from './maquete';
import {simulation} from './caminhada';
import type {World} from './volumes';

export function desktop(dialog:HTMLDialogElement,scene:Scene,world:World,signal:AbortSignal,
    canvas:()=>HTMLCanvasElement,request:()=>void,clear:()=>void){
    const find=<T extends HTMLElement=HTMLButtonElement>(id:string)=>dialog.querySelector<T>('#tour-'+id)!;
    const game=find('game'),shade=find('shade'),pauseButton=find('pause'),resumeButton=find('resume');
    const fence=find<HTMLInputElement>('fence');
    const gravity=find<HTMLInputElement>('gravity'),slab=find<HTMLInputElement>('slab');
    const home=find<HTMLSelectElement>('home'),stop=find<HTMLSelectElement>('stop');
    const hint=find('target'),aim=find('aim'),state=find('state'),controls=find('controls'),input=find('input');
    const hud=game.querySelector<HTMLElement>('.fps-hud')!;
    const view=find<HTMLDivElement>('view');
    const sim=simulation(scene,world),keys=new Set<string>();
    const on={signal},root=document.documentElement;
    let active=false,paused=false,owned=false,wasLocked=false,wasFull=false;
    let drag:{x:number,y:number,moved:boolean}|undefined;
    let running=false,dragOnly=false,looking=0,lockedCanvas:HTMLCanvasElement|undefined;
    const locked=()=>!!lockedCanvas&&document.pointerLockElement===lockedCanvas;
    const dismiss=()=>{
        if(locked()) document.exitPointerLock?.();
        if(owned&&document.fullscreenElement===root) document.exitFullscreen?.()?.catch(()=>{});
        owned=false;
    };
    function setText(element:HTMLElement,text:string){
        if(element.textContent!==text) element.textContent=text;
    }
    function captureState(){
        if(!active||paused||dragOnly){if(locked()) document.exitPointerLock?.();return;}
        if(!locked()&&wasLocked){pause();return;}
        wasLocked=locked();
        setText(input,wasLocked?'':'Arraste para olhar');
        pauseButton.tabIndex=wasLocked?-1:0;
        drag=undefined;
    }
    function fullState(){
        if(!owned) return;
        if(!active||paused){dismiss();return;}
        if(document.fullscreenElement!==root&&wasFull){pause();return;}
        wasFull=document.fullscreenElement===root;
    }
    function fallback(){
        dragOnly=true;wasLocked=false;
        setText(input,'Arraste para olhar');
        pauseButton.tabIndex=0;
        if(locked()) document.exitPointerLock?.();
    }
    function capture(){
        // As duas solicitações precisam do gesto atual. Não aguardar a primeira.
        wasLocked=wasFull=dragOnly=false;
        lockedCanvas=canvas();
        lockedCanvas.focus({preventScroll:true});
        setText(input,'Arraste para olhar');
        try{
            lockedCanvas.requestPointerLock?.()?.then(captureState,captureState);
        }catch{captureState();}
        if(!document.fullscreenElement){
            owned=true;
            if(!root.requestFullscreen) fallback();
            else try{
                root.requestFullscreen()?.then(()=>{
                    if((!active||paused)&&document.fullscreenElement===root){
                        document.exitFullscreen?.()?.catch(()=>{});
                    }else fullState();
                },fallback);
            }catch{fallback();}
        }
    }
    function reset(){
        keys.clear();clear();drag=undefined;running=false;looking=0;
    }
    function pause(){
        if(!active||paused) return;
        paused=true;reset();dismiss();
        gravity.checked=!sim.flying;
        explain();
        hud.hidden=true;shade.hidden=false;view.inert=true;
        resumeButton.focus({preventScroll:true});request();
    }
    function resume(){
        if(!paused||!active) return;
        reset();sim.gravity(gravity.checked);
        paused=false;shade.hidden=true;hud.hidden=false;view.inert=false;
        capture();request();
    }
    function leave(){
        if(!active) return;
        active=paused=false;reset();dismiss();
        delete dialog.dataset.fps;game.hidden=true;view.inert=false;
        if(!signal.aborted){find('mode').focus({preventScroll:true});request();}
    }
    function rooms(){
        stop.replaceChildren(...scene.homes[home.selectedIndex].stops.map(s=>new Option(s.name)));
        stop.selectedIndex=0;
    }
    function relocate(){
        sim.place(scene.homes[home.selectedIndex].stops[stop.selectedIndex]);request();
    }
    function enter(index:number){
        if(active||!scene.homes.length) return;
        reset();active=true;paused=false;slab.checked=true;
        home.replaceChildren(...scene.homes.map(h=>new Option(h.name)));
        home.selectedIndex=Math.max(0,index);
        fence.checked=true;sim.setFence(true);rooms();relocate();gravity.checked=!sim.flying;
        hud.hidden=false;shade.hidden=true;game.hidden=false;dialog.dataset.fps='';
        capture();request();
    }
    function explain(){
        setText(find('explain'),gravity.checked?'A pé. Use WASD ou setas. Segure Shift para correr.':
            'Voo livre. Espaço sobe e C ou Ctrl desce. Atravesse a laje para ver a casa de cima.');
    }
    function draw(dt:number){
        const frame=sim.update(paused?0:dt,keys);
        const mode=frame.mode;
        running=!paused&&(frame.active||keys.size>0||performance.now()<looking);
        if(running) request();
        setText(state,mode);
        game.toggleAttribute('data-flight',sim.flying);
        setText(controls,'WASD ou setas · Shift acelera'+(sim.flying?' · Espaço sobe · C ou Ctrl desce':'')+' · E ou clique interage · Esc pausa');
        setText(hint,frame.hint);aim.toggleAttribute('data-hit',!!frame.hint);
        return frame.layer;
    }
    gravity.addEventListener('change',explain,on);
    home.addEventListener('change',()=>{rooms();relocate();},on);
    stop.addEventListener('change',relocate,on);
    fence.addEventListener('change',()=>{sim.setFence(fence.checked);request();},on);
    slab.addEventListener('change',request,on);
    pauseButton.addEventListener('click',pause,on);
    resumeButton.addEventListener('click',resume,on);
    find('exit').addEventListener('click',leave,on);
    document.addEventListener('pointerlockchange',captureState,on);
    document.addEventListener('pointerlockerror',captureState,on);
    document.addEventListener('fullscreenchange',fullState,on);
    window.addEventListener('blur',pause,on);
    document.addEventListener('visibilitychange',()=>{if(document.hidden) pause();},on);
    dialog.addEventListener('cancel',e=>{
        if(active){e.preventDefault();e.stopImmediatePropagation();pause();}
    },{signal,capture:true});
    document.addEventListener('mousemove',e=>{
        if(active&&!paused&&locked()){looking=performance.now()+90;sim.look(e.movementX,e.movementY);request();}
    },on);
    view.addEventListener('pointerdown',e=>{
        if(!active||paused||locked()||e.button!==0) return;
        canvas().focus({preventScroll:true});canvas().setPointerCapture(e.pointerId);
        drag={x:e.clientX,y:e.clientY,moved:false};
    },on);
    view.addEventListener('pointermove',e=>{
        if(!active||!drag||paused||locked()||!(e.buttons&1)) return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(!drag.moved&&Math.abs(dx)+Math.abs(dy)<3) return;
        drag={x:e.clientX,y:e.clientY,moved:true};
        looking=performance.now()+90;sim.look(dx*2,dy*2);request();
    },on);
    view.addEventListener('pointercancel',()=>{drag=undefined;},on);
    view.addEventListener('click',()=>{
        if(active&&!paused&&(locked()||drag&&!drag.moved)){sim.use();request();}
        drag=undefined;
    },on);
    const key=(e:KeyboardEvent)=>({ArrowUp:'w',ArrowLeft:'a',ArrowRight:'d',ArrowDown:'s'} as Record<string,string>)[e.key]??e.key.toLowerCase();
    document.addEventListener('keydown',e=>{
        if(!active) return;
        if(e.key==='Escape'){e.preventDefault();pause();return;}
        if(paused||e.altKey||e.metaKey||e.target instanceof HTMLSelectElement) return;
        const k=key(e);
        if(k==='e'){
            if(!e.repeat) sim.use();
            e.preventDefault();request();
        }else if(['w','a','s','d','shift','control','c',' '].includes(k)){
            if(e.target===pauseButton&&k===' ') return;
            e.preventDefault();keys.add(k);request();
        }
    },{signal,capture:true});
    document.addEventListener('keyup',e=>{if(keys.delete(key(e))) request();},on);
    signal.addEventListener('abort',()=>{
        leave();home.replaceChildren();stop.replaceChildren();hint.textContent='';
    },{once:true});
    return {get active(){return active;},get moving(){return running;},
        get roof(){return slab.checked;},cam:sim.cam,draw,enter,pause};
}
