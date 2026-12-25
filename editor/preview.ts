import {openingBounds,pixels} from './labels';
import {placedOpenings,openingGeometry,type Opening} from './openings';
import {symbol,catalog} from './symbols';
import type {Rect,Box} from './geometry';

// Coordenadas do viewBox, independentes do zoom e da densidade de pixels da tela.
export function openingPreview(openings:Opening[],rooms:Rect[],frame:Box|null,x:number,y:number,scale:number,wall:number) {
    return placedOpenings(openings,rooms,frame).map(({item,area})=>{
        const box=pixels(area,scale,x,y);
        // Duas unidades de desenho por unidade SVG para manter o traço fino.
        const t=item.bath || item.id==='frame'?0:wall*2;
        const g=openingGeometry(item,area,box.x*2,box.y*2,scale*2,t);
        const {span,limit,sign,weight,outer}=g;
        const transform='translate('+g.left/2+' '+g.top/2+') '+
            (g.vertical?'matrix(0 .5 '+sign/2+' 0 0 0)':'scale(.5 '+sign/2+')');
        let path='',dash='';
        symbol({
            line:(...points)=>{path+='M'+points.join(' ');},
            rect:(a,b,w,h)=>{path+='M'+a+' '+b+'h'+w+'v'+h+'h'+(-w)+'Z';},
            swing:(a,dx,h)=>{
                // O sentido do arco acompanha o lado da dobradiça.
                path+='M'+(a+dx)+' 0A'+Math.abs(dx)+' '+h+' 0 0 '+(dx>0?1:0)+' '+a+' '+h;
            },
            pivot:a=>{path+='M'+(a-2)+' 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0';},
            dashed:w=>{dash='M0 0H'+w;}
        },item.kind,span,limit,weight,outer);
        // A parede do cômodo fica para fora da caixa. A do contorno fica para dentro.
        const outside=Math.max(outer,3,t);
        const inside=Math.max(g.end,3,item.id==='frame'?2*wall:0);
        const blocked=openingBounds(item,box,scale,Math.max(3,weight/4+1.5,inside/2));
        return {item,name:catalog[item.kind].name,transform,path,dash,color:g.color,span,outside,inside,blocked};
    });
}
