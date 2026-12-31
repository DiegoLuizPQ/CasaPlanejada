import {drawFixtures,type Fixture} from './itens';
import {marks,type Skin} from './acabamento';
import {labelPosition,openingBounds,pixels} from './labels';
import type {Area} from './suggestions';
import {drawOpening,placedOpenings,type Opening} from './openings';
import Konva from 'konva/lib/Core.js';
import {bathRect,labelSpace,meters, type Corner,type Options,type Rect,type XY} from './geometry';

const gutter=26,ink='#173e33',accent='#b95431';
type Scene={fixtures?:Fixture[],skins?:Skin[],canopy?:boolean,rectangles:Rect[],openings:Opening[],selected:string,bathSelected:boolean,handle:boolean,bad:Set<string>,wall:number,
    grid:number,dims:boolean,dragging:boolean};
const interval=(n:number)=>{
    const base=10**Math.floor(Math.log10(n));
    return ([1,2,5,10].find(k=>base*k>=n)??10)*base;
};

export class View {
    stage:Konva.Stage;
    corner:Corner|null=null;
    private readonly gripSize=matchMedia('(any-pointer: coarse)').matches?24:18;
    layer=new Konva.Layer({listening:false});
    left=0; top=0; scale=.05; fitted=.05;
    width=0; height=0;
    constructor(public host:HTMLDivElement,public opt:Options,private scene:()=>Scene,private label:HTMLElement) {
        this.stage=new Konva.Stage({container:host,listening:false});
        this.layer.add(new Konva.Shape({listening:false,sceneFunc:ctx=>this.paint(ctx._context)}));
        this.stage.add(this.layer);
    }
    redraw() {
        this.label.textContent=Math.round(this.scale/this.fitted*100)+'%';
        this.layer.batchDraw();
    }
    resize() {
        if(this.host.clientWidth===this.width && this.host.clientHeight===this.height) return;
        this.fit(true);
    }
    fit(preserve=false) {
        const width=this.host.clientWidth,height=this.host.clientHeight;
        if(!width || !height) return;
        // Centro útil da planta, descontando régua e espaço dos botões.
        const origin=this.world({x:(this.width+gutter)/2,y:(this.height-2)/2});
        const ratio=this.scale/this.fitted;
        this.width=width;
        this.height=height;
        this.stage.size({width:this.width,height:this.height});
        const list=this.scene().rectangles;
        const w=this.opt.frame?.w??Math.max(10000,...list.map(r=>r.x+r.w));
        const h=this.opt.frame?.h??Math.max(8000,...list.map(r=>r.y+r.h));
        this.fitted=this.scale=Math.min(Math.max(40,this.width-100)/w,Math.max(40,this.height-110)/h);
        if(preserve) this.scale=Math.min(this.fitted*ratio,Math.max(this.fitted*16,1));
        this.left=(width+gutter)/2-(preserve?origin.x:w/2)*this.scale;
        this.top=(height-2)/2-(preserve?origin.y:h/2)*this.scale;
        this.redraw();
    }
    world(p:XY) {return {x:(p.x-this.left)/this.scale,y:(p.y-this.top)/this.scale};}
    center() {return {x:(this.width+gutter)/2,y:(this.height+gutter)/2};}
    zoom(factor:number,anchor=this.center(),target=anchor) {
        const p=this.world(anchor);
        this.scale=Math.max(this.fitted*.2,Math.min(Math.max(this.fitted*16,1),factor*this.scale));
        this.left=target.x-p.x*this.scale;
        this.top=target.y-p.y*this.scale;
        this.redraw();
    }
    // A área de toque coincide com o quadrado visível em qualquer zoom.
    // Em blocos estreitos, deixar o centro livre para reposicionamento.
    private grip(r:Rect,corner:Corner='se') {
        const size=this.gripSize;
        const edge=(start:number,length:number,far:boolean)=>{
            const inset=Math.min(size/2,length/3);
            return start+(far?length-inset:inset-size);
        };
        return {x:edge(this.left+r.x*this.scale,r.w*this.scale,corner.endsWith('e')),
                y:edge(this.top+r.y*this.scale,r.h*this.scale,corner.startsWith('s')),size};
    }
    onGrip(r:Rect|undefined,p:XY,corner:Corner='se') {
        if(!r || p.x<gutter || p.y<gutter) return false;
        const {x,y,size}=this.grip(r,corner);
        return p.x>=x && p.y>=y && p.x<x+size && p.y<y+size;
    }
    nearCorner(r:Rect|undefined,p:XY,touch:boolean):Corner|null {
        if(!r || p.x<gutter || p.y<gutter) return null;
        // Mesmo em uma planta reduzida, preserve o centro para mover o item.
        const {x,y}=this.world(p);
        if(Math.abs(x-r.x-r.w/2)<r.w/6 && Math.abs(y-r.y-r.h/2)<r.h/6) return null;
        let best:Corner|null=null,distance=touch?26:21;
        for(const corner of ['nw','ne','se','sw'] as const) {
            const {x,y,size}=this.grip(r,corner);
            const d=Math.hypot(p.x-x-size/2,p.y-y-size/2);
            if(d<=distance) {distance=d;best=corner;}
        }
        return best;
    }
    indicate(corner:Corner|null) {
        if(this.corner===corner) return;
        this.corner=corner;
        this.redraw();
    }
    private paint(c:CanvasRenderingContext2D) {
        if(!this.width) return;
        const {canopy,skins,fixtures,rectangles,openings,wall,selected,bathSelected,bad,handle,grid,dims,dragging}=this.scene();
        const {frame,inset,rooms}=this.opt;
        const w=this.width,h=this.height,s=this.scale,x=this.left,y=this.top;
        const line=(a:number,b:number,d:number,e:number,color:string,width=1)=>{
            c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke();
        };
        const text=(label:string,a:number,b:number,size=12,color=ink,bold=false)=>{
            c.font=(bold?'bold ':'')+size+'px DM, Arial, sans-serif';
            c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(label,a,b);
        };
        const outline=(a:number,b:number,rw:number,rh:number,color:string,dash=false,width=1.5)=>{
            c.lineWidth=width;c.strokeStyle=color;c.setLineDash(dash?[6,4]:[]);
            c.strokeRect(a,b,rw,rh);c.setLineDash([]);
        };
        c.fillStyle='#eff3ed';c.fillRect(0,0,w,h);
        if(frame) {
            c.fillStyle='#fffefa';c.fillRect(x,y,frame.w*s,frame.h*s);
            if(inset) {
                const a=x+inset.x*s,b=y+inset.y*s;
                c.fillStyle='#d4e9da';c.fillRect(a,b,inset.w*s,inset.h*s);
                outline(a,b,inset.w*s,inset.h*s,'#528069',true);
                if(inset.w*s>120 && inset.h*s>25)
                    text(meters(inset.w)+' × '+meters(inset.h)+' m',a+inset.w*s/2,b+inset.h*s/2);
            }
        }
        // Desenhar apenas as divisões visíveis, mesmo no zoom máximo.
        const ticks=(start:number,end:number,mm:number,fn:(pos:number,value:number)=>void)=>{
            const pitch=mm*s;
            const first=Math.ceil((gutter-start)/pitch);
            const count=Math.ceil(end/pitch)+1;
            for(let i=0;i<count;i++) {
                const v=first+i;
                // Estabilizar o arredondamento de meio pixel após redimensionar a vista.
                fn(Math.round(start+v*pitch+1e-7)+.5,v*mm);
            }
        };
        const major=Math.max(1,interval(68/s));
        if(grid) {
            const minor=grid*Math.max(1,interval(7/(s*grid)));
            const color=(v:number)=>v%major===0?'#c3d2c9':'#e0e8e1';
            ticks(x,w,minor,(pos,v)=>line(pos,gutter,pos,h,color(v)));
            ticks(y,h,minor,(pos,v)=>line(gutter,pos,w,pos,color(v)));
        }
        const t=canopy?0:wall*s;
        if(frame) {
            const fw=frame.w*s,fh=frame.h*s;
            if(t) outline(x+t/2,y+t/2,fw-t,fh-t,'#596f64',false,t);
            outline(x,y,fw,fh,ink,frame.free,2);
            if(dims) {
                if(fw>48 && y>gutter+12) text(meters(frame.w)+' m',x+fw/2,y-13,12,ink,true);
                if(fh>48 && x>gutter+12) {
                    c.save();c.translate(x-13,y+fh/2);c.rotate(-Math.PI/2);
                    text(meters(frame.h)+' m',0,0,12,ink,true);c.restore();
                }
            }
        }
        const active=rectangles.find(r=>r.id===selected);
        const focus=bathSelected && active?.bath?bathRect(active):active;
        if(focus && dragging) {
            for(const a of [focus.x,focus.x+focus.w]) line(x+a*s,gutter,x+a*s,h,accent);
            for(const b of [focus.y,focus.y+focus.h]) line(gutter,y+b*s,w,y+b*s,accent);
        }
        for(const r of rectangles) {
            if(t) outline(x+r.x*s-t/2,y+r.y*s-t/2,r.w*s+t,r.h*s+t,'#596f64',false,t);
        }
        // Usar os mesmos vãos orientados para posicionar os textos e desenhar.
        const symbols=placedOpenings(canopy?[]:openings,rectangles,frame);
        const obstacles=new Map<string,Area[]>();
        for(const {item,area} of symbols) {
            const blocked=obstacles.get(item.id)??[];
            const margin=item.id!=='frame' && item.kind==='door'?3:5;
            blocked.push(openingBounds(item,pixels(area,s,x,y),s,margin));
            obstacles.set(item.id,blocked);
        }
        const caption=(box:Area,preferred:Area,blocked:Area[],name:string,short:string,dimensions:string,bath=false)=>{
            const size=bath?11:13,small=size-1,color=bath?'#12504e':ink;
            const width=(str:string,px:number,bold=false)=>{
                c.font=(bold?'bold ':'')+px+'px DM, Arial, sans-serif';
                return c.measureText(str).width+6;
            };
            const first=width(name,size,true);
            const line=bath?8:9;
            if(dims && box.h>=(bath?38:42)) {
                const pos=labelPosition(box,Math.max(first,width(dimensions,small)),line*2+20,blocked,preferred);
                if(pos) {
                    text(name,pos.x,pos.y-line,size,color,true);
                    text(dimensions,pos.x,pos.y+line,small,color);
                    return;
                }
            }
            for(const str of [name,short]) {
                for(const px of [size,bath?9:11]) {
                    const pos=labelPosition(box,width(str,px,true)-(px===size?0:3),px+(px===size?4:2),blocked,preferred);
                    if(pos) {text(str,pos.x,pos.y,px,color,true);return;}
                }
            }
        };
        for(const r of [...rectangles.filter(r=>r!==active),...(active?[active]:[])]) {
            const a=x+r.x*s,b=y+r.y*s,rw=r.w*s,rh=r.h*s;
            const room=rooms.find(o=>o.id===r.id)!;
            const [fill,stroke]=room.color;
            const isActive=r===active,conflict=bad.has(r.id);
            c.fillStyle=conflict?'#f7c6c4':fill;c.globalAlpha=conflict ? .64 : .88;c.fillRect(a,b,rw,rh);c.globalAlpha=1;
            const parentActive=isActive && !bathSelected;
            outline(a,b,rw,rh,conflict?'#ae2d20':parentActive?accent:stroke,!!canopy||r.free||conflict,parentActive?3:1.4);
            const area=pixels(labelSpace(r.w,r.h,r.bath),s,a,b);
            const blocked=[...(obstacles.get(r.id)??[]),...(obstacles.get('frame')??[])];
            if(handle && isActive && focus && this.corner) {
                const grip=this.grip(focus,this.corner);
                blocked.push({x:grip.x,y:grip.y,w:grip.size,h:grip.size});
            }
            c.save();c.beginPath();c.rect(a+1,b+1,Math.max(0,rw-2),Math.max(0,rh-2));c.clip();
            if(conflict && active && !isActive && bad.has(active.id)) {
                // Não misturar os nomes de dois cômodos empilhados.
                c.beginPath();c.rect(a,b,rw,rh);
                c.rect(x+active.x*s,y+active.y*s,active.w*s,active.h*s);
                c.clip('evenodd');
            }
            const bath=r.bath && pixels(r.bath,s,a,b);
            const short=room.name==='Banheiro comum' && area.w>42?'Banho':String(room.index+1);
            caption({x:a,y:b,w:rw,h:rh},area,bath?[...blocked,bath]:blocked,room.name,short,
                meters(r.w)+' × '+meters(r.h)+' m');
            if(r.bath && bath) {
                c.fillStyle='#dbf4f2';c.fillRect(bath.x,bath.y,bath.w,bath.h);
                outline(bath.x,bath.y,bath.w,bath.h,'#196766',false,1.6);
                caption(bath,bath,blocked,'Banho','B',meters(r.bath.w)+' × '+meters(r.bath.h),true);
            }
            c.restore();
            if(isActive && bathSelected && focus) {
                outline(x+focus.x*s,y+focus.y*s,focus.w*s,focus.h*s,conflict?'#ae2d20':accent,conflict,3);
            }
        }
        if(fixtures?.length) drawFixtures(c,fixtures,rectangles,x,y,s);
        if(frame&&(canopy||skins?.length)){
            if(canopy) outline(x,y,frame.w*s,frame.h*s,ink,true,2);
            for(const m of marks({canopy,skins,openings,wall},rectangles,frame)){
                const px=x+m.x*s,py=y+m.y*s;
                if(m.t){c.fillStyle=m.color;c.fillRect(px,py,Math.max(4,m.t*s),Math.max(4,m.t*s));continue;}
                const u=x+m.u*s,v=y+m.v*s;
                c.setLineDash(m.dash?[7,3]:[]);line(px,py,u,v,m.color,m.depth?Math.max(2,m.depth*s):4);c.setLineDash([]);
                if(Math.hypot(px-u,py-v)>145 && !m.depth){
                    c.save();c.translate((px+u)/2,(py+v)/2);if(px===u)c.rotate(-Math.PI/2);
                    c.fillStyle='#fffefa';c.fillRect(-65,-9,130,18);text(m.label,0,0,11,m.color,true);c.restore();
                }
            }
        }
        for(const {item,area} of symbols) {
            drawOpening(c,item,area,x+area.x*s,y+area.y*s,s,false,item.bath || item.id==='frame'?0:t);
        }
        if(handle && focus && this.corner) {
            const {x:gx,y:gy,size}=this.grip(focus,this.corner);
            c.fillStyle=accent;c.fillRect(gx,gy,size,size);
            outline(gx+.75,gy+.75,size-1.5,size-1.5,'white');
            c.save();
            c.translate(gx+size/2,gy+size/2);
            c.scale(this.corner.endsWith('w')?-1:1,this.corner.startsWith('n')?-1:1);
            const d=size/2-4;
            for(const offset of [0,4]) line(-d+offset,d,d,-d+offset,'white',1.5);
            c.restore();
        }
        c.fillStyle='#fcfaf4';c.fillRect(0,0,w,gutter);c.fillRect(0,0,gutter,h);
        line(0,gutter,w,gutter,'#b5c6bc');line(gutter,0,gutter,h,'#b5c6bc');
        ticks(x,w,major/5,(a,v)=>{
            const big=v%major===0;
            line(a,big?18:22,a,gutter,ink);
            if(big && a>gutter+10) text(meters(v),a,10,11);
        });
        ticks(y,h,major/5,(b,v)=>{
            const big=v%major===0;
            line(big?18:22,b,gutter,b,ink);
            if(big && b>gutter+10) {
                c.save();c.translate(10,b);c.rotate(-Math.PI/2);text(meters(v),0,0,11);c.restore();
            }
        });
        text('m',13,13,12,ink,true);
    }
}
