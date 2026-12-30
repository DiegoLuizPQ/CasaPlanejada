import catalog from '../app/openings.json';
export {catalog};
export type Kind=keyof typeof catalog;

// Projeção em planta. O mesmo alcance alimenta o desenho, os rótulos e o toque.
export function leaves(kind:Kind,span:number) {
    switch(kind) {
        case 'door': return [{x:0,dx:span}];
        case 'doubleDoor': case 'gateSwing': case 'swingWindow':
            return [{x:0,dx:span/2},{x:span,dx:-span/2}];
        case 'pivotDoor': return [{x:span*.2,dx:span*.8}];
        default: return [];
    }
}
export function projection(kind:Kind,span:number,limit:number) {
    if(kind==='foldDoor') return Math.min(span*.4,limit);
    return Math.min(Math.abs(leaves(kind,span)[0]?.dx??0),limit);
}

// A planta interativa e a ampliação vetorial compartilham o mesmo traçado.
export type Pen={
    line:(...xy:number[])=>void;
    rect:(x:number,y:number,w:number,h:number)=>void;
    swing:(x:number,dx:number,depth:number)=>void;
    pivot:(x:number)=>void;
    dashed:(span:number)=>void;
};

export function symbol(pen:Pen,kind:Kind,w:number,limit:number,weight:number,outer:number) {
    const {line}=pen;
    const depth=projection(kind,w,limit);
    const d=weight/2;
    const slide=()=>{
        line(0,-d,w*.55,-d,w*.55,0);
        line(w*.45,0,w*.45,d,w,d);
        if(w>14) line(.22*w,-d-3,.32*w,-d,.22*w,-d+3);
    };
    const gate=kind.startsWith('gate');
    if(gate) {
        line(0,-d-2,0,d+2);line(w,-d-2,w,d+2);
    }
    const wings=leaves(kind,w);
    if(wings.length) {
        line(w,-d,w,d);
        for(const {x,dx} of wings) {
            line(x,0,x,depth);
            pen.swing(x,dx,depth);
        }
        if(kind==='pivotDoor') {
            line(0,0,.2*w,0);
            pen.pivot(.2*w);
        }
        return;
    }
    switch(kind) {
        case 'glassSlide': case 'slideDoor': case 'gateSlide': slide();break;
        case 'foldDoor': line(0,0,w*.25,depth,w*.5,0,w*.75,depth,w,0);break;
        case 'gateRoll': case 'gateSection': case 'gateLift': {
            pen.rect(0,-d,w,weight);
            if(kind==='gateLift') line(0,d,w/2,-d,w,d);
            else if(kind==='gateRoll') line(0,0,w,0);
            else for(let i=1;i<5;i++) line(w*i/5,-d,w*i/5,d);
            break;
        }
        case 'passage':
            for(const edge of [0,w]) line(edge,-outer,edge,Math.max(3,d));
            break;
        case 'arch':
            pen.dashed(w);
            line(0,-d,0,d);line(w,-d,w,d);break;
        case 'hatch':
            line(0,-d,w,-d);line(0,d,w,d);break;
        case 'slideWindow':
            pen.rect(0,-d-1,w,weight+2);slide();break;
        case 'tiltWindow': case 'awningWindow':
            pen.rect(0,-d,w,weight);
            if(kind==='tiltWindow') line(0,d,w,-d);
            else line(0,-d,w*.5,d,w,-d);
            break;
        case 'fixedWindow':
            pen.rect(0,-d,w,weight);line(w*.5,-d,w*.5,d);break;
        case 'window':
            pen.rect(0,-d,w,weight);line(0,0,w,0);break;
    }
}
