import type {Box} from './parcel';
import type {Kind} from './symbols';

type Finish={a:number,b:number,mode:'half'|'glass',height?:number,counter?:number};
type Cut={a:number,b:number,low:number,high:number,kind:Kind};
export type Run={vertical:boolean,axis:number,t:number,spans:number[][],cuts:Cut[],styles:Finish[]};
type Depth={near:number,far:number};
type Opening=Cut & Depth & {reverse:boolean};
type Strip=Depth & {a:number,b:number,cuts:Opening[],style?:Finish};
type Layer=Depth & {cuts:Opening[],styles:Finish[]};
type Event={u:number,layer:Layer,delta:number};
type Plane={c:number,s:number,events:Event[]};

// Coordenadas do terreno em mm. Remover só o ruído numérico das rotações.
// u percorre a parede e v mede sua profundidade na direção perpendicular.
const snap=(mm:number)=>Math.round(mm*1e6)/1e6;
// Juntas de desenho de até 5 cm, em mm. Preservar os corredores.
const seam=50;
export function partitions(){
    const planes=new Map<number,Plane>();
    function add(box:Box,lines:Run[]){
        for(const line of lines){
            const angle=(box.angle+(line.vertical?90:0)+360)%180;
            const rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
            if(!planes.has(angle)) planes.set(angle,{c,s,events:[]});
            const plane=planes.get(angle)!;
            const sign=Math.sign(line.vertical?box.c*s-box.s*c:box.c*c+box.s*s);
            const u0=box.cx*c+box.cy*s-sign*(line.vertical?box.h:box.w)/2;
            const depth=line.vertical?box.w:box.h;
            const v=box.cy*c-box.cx*s+(line.vertical?-sign:sign)*(line.axis-depth/2);
            const interval=(from:number,to:number)=>({
                a:snap(u0+sign*(sign>0?from:to)),b:snap(u0+sign*(sign>0?to:from))
            });
            const limits={near:snap(v-line.t/2),far:snap(v+line.t/2)};
            const cuts=line.cuts.map(o=>({...o,...interval(o.a,o.b),...limits,reverse:sign<0}));
            const styles=line.styles.map(o=>({...o,...interval(o.a,o.b)}));
            const layer={...limits,cuts,styles};
            for(const {a,b} of styles) plane.events.push({u:a,layer,delta:0},{u:b,layer,delta:0});
            for(const span of line.spans){
                const {a,b}=interval(span[0],span[1]);
                plane.events.push({u:a,layer,delta:1},{u:b,layer,delta:-1});
            }
        }
    }

    // A cada início/fim de parede, unir apenas as espessuras em contato
    // no trecho ativo. Um corredor ou um encontro só de canto não dá passagem.
    function sections(plane:Plane){
        const active=new Map<Layer,number>(),strips:Strip[]=[];
        const events=plane.events.sort((a,b)=>a.u-b.u);
        const openings=new Set<Opening>();
        const conflicts=new Map<Opening,Set<Opening>>();
        for(let i=0;i<events.length-1;i++){
            const {u:a,layer,delta}=events[i],b=events[i+1].u;
            const count=(active.get(layer)??0)+delta;
            if(count) active.set(layer,count);else active.delete(layer);
            if(a===b) continue;
            let strip:Strip|undefined;
            for(const part of [...active.keys()].sort((x,y)=>x.near-y.near)){
                if(!strip||part.near>strip.far+seam){
                    strip={a,b,near:part.near,far:part.far,cuts:[]};
                    strips.push(strip);
                }else strip.far=Math.max(strip.far,part.far);
                for(const style of part.styles){
                    if(style.a<=a&&style.b>=b&&(!strip.style||style.mode==='half'&&(!strip.style.counter||style.counter))) strip.style=style;
                }
                for(const cut of part.cuts){
                    if(cut.a>=b||cut.b<=a) continue;
                    openings.add(cut);
                    for(const other of strip.cuts){
                        if(other.b<=cut.a||cut.b<=other.a) continue;
                        for(const [x,y] of [[cut,other],[other,cut]]){
                            if(!conflicts.has(x)) conflicts.set(x,new Set());
                            conflicts.get(x)!.add(y);
                        }
                    }
                    strip.cuts.push(cut);
                }
            }
        }
        // Resolver por patamar. Uma janela não pode unir duas portas
        // independentes só porque se sobrepõe aos dois cadastros.
        const aliases=new Map<Opening,Opening>();
        const free=(o:Opening)=>Number(['passage','arch','hatch'].includes(o.kind));
        const ordered=[...openings].sort((x,y)=>x.low-y.low || free(x)-free(y) || y.high-x.high ||
            (y.b-y.a)-(x.b-x.a) || x.a-y.a ||
            // Um cadastro de correr prevalece sobre o de giro no mesmo vão espelhado.
            Number(y.kind==='slideDoor'||y.kind==='glassSlide')-Number(x.kind==='slideDoor'||x.kind==='glassSlide') ||
            x.near-y.near ||
            x.kind.localeCompare(y.kind));
        for(const cut of ordered){
            if(aliases.has(cut)) continue;
            // Percorrer a componente inteira. Um par desencontrado deixa de
            // perder as pontas do vão quando o outro cadastro é mais curto.
            const common={...cut},todo=[cut];
            while(todo.length){
                const o=todo.pop()!;
                if(aliases.has(o)) continue;
                aliases.set(o,common);
                if(o.low===common.low){
                    common.a=Math.min(common.a,o.a);common.b=Math.max(common.b,o.b);
                    common.high=Math.max(common.high,o.high);
                }
                for(const next of conflicts.get(o)??[]) if(!aliases.has(next)){
                    if(next.low===common.low) todo.push(next);
                    else aliases.set(next,common);
                }
            }
        }
        // A moldura atravessa a espessura comum a toda a largura do vão.
        const frames=new Map<Opening,Depth>();
        for(const strip of strips){
            strip.cuts=[...new Set(strip.cuts.map(o=>aliases.get(o)!))].filter(o=>o.a<strip.b&&o.b>strip.a);
            for(const o of strip.cuts){
                const prev=frames.get(o);
                frames.set(o,{near:Math.max(prev?.near??-Infinity,strip.near),
                    far:Math.min(prev?.far??Infinity,strip.far)});
            }
        }
        return {c:plane.c,s:plane.s,strips,frames};
    }
    // Não fragmentar paredes distantes a cada vértice de outra construção.
    function* groups(){
        for(const {c,s,events} of planes.values()){
            let group:Event[]=[],far=-Infinity;
            for(const event of events.sort((x,y)=>x.layer.near-y.layer.near)){
                if(group.length && event.layer.near>far+seam){
                    yield sections({c,s,events:group});
                    group=[];
                }
                far=Math.max(far,event.layer.far);
                group.push(event);
            }
            if(group.length) yield sections({c,s,events:group});
        }
    }
    function resolve(){
        const planes=[...groups()];
        // No encontro em T a ponta da divisória transversal pode ocupar o
        // miolo do vão. Recortar só a ponta ligada à abertura, nunca o corpo
        // de uma parede que atravessa o conjunto ou um canto fora da largura.
        for(const p of planes){
            if(!p.frames.size) continue;
            for(const q of planes){
                if(Math.abs(p.c*q.c+p.s*q.s)>1e-7) continue;
                const sign=Math.sign(p.c*q.s-p.s*q.c);
                for(const [o,depth] of p.frames){
                    const [lo,hi]=sign>0?[depth.near,depth.far]:[-depth.far,-depth.near];
                    for(const t of q.strips){
                        const center=-sign*(t.near+t.far)/2;
                        if(center<=o.a||center>=o.b||t.b<lo-.001||t.a>hi+.001) continue;
                        const room=o.low?0:650;
                        if(t.a>=lo-.001&&t.a<=hi+.001) t.a=Math.min(t.b,hi+room);
                        if(t.b>=lo-.001&&t.b<=hi+.001) t.b=Math.max(t.a,lo-room);
                    }
                }
            }
        }
        return planes;
    }
    return {add,resolve};
}
