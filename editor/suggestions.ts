type Sides={w:number,h:number};
export type Area=Sides & {x:number,y:number};
type Block=Area & {type:string,bath?:Area,turn?:boolean};
const clamp=(n:number,low:number,high:number)=>Math.min(high,Math.max(low,n));
const snap=(n:number)=>Math.floor(n/50)*50;
const hallway=(t:string)=>t==='Corredor'||t==='Circulação';
const bedroom=(t:string)=>t==='Quarto'||t==='Suíte';

export function bathroom(w:number,h:number):Area {
    const swap=w>h;
    const short=Math.max(1,snap(Math.min(1500,Math.min(w,h)*.46)));
    const long=Math.max(1,snap(Math.min(2400,Math.max(w,h)*.64)));
    const width=swap?long:short,depth=swap?short:long;
    return {w:width,h:depth,x:w-width,y:0};
}

// Duas fileiras ligadas por uma faixa contínua. Testar os dois eixos.
// Limites de sugestão em mm, sem impor essas dimensões ao cadastro manual.
export function standard(frame:Sides,t:number):Block[] {
    const orientations=[frame.w<frame.h,frame.w>=frame.h];
    for(const vertical of orientations) {
        const span=Math.min(vertical?frame.h:frame.w,13600+4*t)-4*t;
        const depth=Math.min(vertical?frame.w:frame.h,10800+4*t)-4*t;
        if(span<7600 || depth<5900) continue;
        const hall=clamp(snap(depth*.135),900,1200);
        const bed=snap((depth-hall)*.52),living=depth-hall-bed;
        const width=snap(span*.30),suite=span-2*width;
        const kitchen=snap(span*.35),bath=clamp(snap(span*.19),1500,2100);
        const second=bed+hall+3*t;
        function block(type:string,x:number,y:number,w:number,h:number):Block {
            const r=vertical?{type,x:y,y:x,w:h,h:w}:{type,x,y,w,h};
            return type==='Suíte'?{...r,bath:bathroom(r.w,r.h)}:r;
        }
        return [
            block('Quarto',t,t,width,bed),
            block('Quarto',width+2*t,t,width,bed),
            block('Suíte',2*width+3*t,t,suite,bed),
            block('Corredor',t,bed+2*t,span+2*t,hall),
            block('Cozinha',t,second,kitchen,living),
            block('Sala',kitchen+2*t,second,span-kitchen-bath,living),
            block('Banheiro',span-bath+3*t,second,bath,Math.min(living,2700))
        ];
    }
    // Casa estreita: quartos e banheiro ao longo do corredor lateral.
    const vertical=frame.w<frame.h;
    const span=Math.min(vertical?frame.h:frame.w,16000+6*t)-6*t;
    const depth=(vertical?frame.w:frame.h)-3*t;
    if(span<13000 || depth<4500) return [];
    const kitchen=snap(depth*.47);
    const social=snap(span*.26),common=1500,privateSpan=span-social-common;
    const w=snap(privateSpan*.30),d=depth-950;
    const end=span-social+5*t;
    const row:Block[]=[
        {type:'Quarto',x:t,y:t,w,h:d},
        {type:'Quarto',x:w+2*t,y:t,w,h:d},
        {type:'Suíte',x:2*w+3*t,y:t,w:privateSpan-2*w,h:d},
        {type:'Corredor',x:t,y:d+2*t,w:end-2*t,h:950},
        {type:'Cozinha',x:end,y:t,w:social,h:kitchen},
        {type:'Sala',x:end,y:kitchen+2*t,w:social,h:depth-kitchen},
        {type:'Banheiro',x:privateSpan+4*t,y:d+t-2400,w:common,h:2400}
    ];
    return row.map(block=>{
        const {type,x,y,w,h}=block;
        const r=vertical?{type,x:y,y:x,w:h,h:w}:block;
        return type==='Suíte'?{...r,bath:bathroom(r.w,r.h)}:r;
    });
}

const defaults:Record<string,[number,number]>={
    Quarto:[3000,3200],'Suíte':[3800,4000],Sala:[3500,4000],Cozinha:[3000,3200],
    Banheiro:[1500,2400],Lavabo:[1300,1600],'Escritório':[2600,3000],Lavanderia:[2000,2500],
    Garagem:[3000,5000],Varanda:[3800,1800],Despensa:[1600,1700],Closet:[1800,2000],Outro:[2500,2500]
};
function free(frame:Sides,t:number,all:Block[]):Area[] {
    let spaces=[{x:t,y:t,w:frame.w-2*t,h:frame.h-2*t}];
    for(const r of all) {
        const next:Area[]=[];
        for(const s of spaces) {
            const right=s.x+s.w,bottom=s.y+s.h,a=r.x-t,b=r.y-t,c=r.x+r.w+t,d=r.y+r.h+t;
            if(a>=right||b>=bottom||c<=s.x||d<=s.y) {next.push(s);continue;}
            if(a>s.x) next.push({...s,w:a-s.x});
            if(b>s.y) next.push({...s,h:b-s.y});
            if(c<right) next.push({...s,x:c,w:right-c});
            if(d<bottom) next.push({...s,y:d,h:bottom-d});
        }
        spaces=next.filter((s,i)=>!next.some((o,j)=>i!==j && o.x<=s.x && o.y<=s.y &&
            o.x+o.w>=s.x+s.w && o.y+o.h>=s.y+s.h && (j<i || o.w>s.w || o.h>s.h)));
    }
    return spaces;
}

function contact(a:Area,b:Area,t:number) {
    if(a.x+a.w+t===b.x || b.x+b.w+t===a.x)
        return Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
    if(a.y+a.h+t===b.y || b.y+b.h+t===a.y)
        return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x));
    return 0;
}
function score(r:Block,frame:Sides,t:number,others:Block[]) {
    const cx=(r.x+r.w/2)/frame.w,cy=(r.y+r.h/2)/frame.h;
    const target=bedroom(r.type)?[.75,.15]:r.type==='Cozinha'?[.15,.8]:
        r.type==='Sala'?[.55,.85]:r.type==='Banheiro'?[.85,.5]:[.15,.2];
    let value=2-Math.abs(cx-target[0])-Math.abs(cy-target[1]);
    for(const o of others) {
        const edge=contact(r,o,t);
        if(edge<500) continue;
        const pair=[r.type,o.type];
        if(hallway(r.type)) value+=bedroom(o.type)?10+edge/1000:1;
        else if(hallway(o.type)) value+=4;
        else if(pair.includes('Cozinha') && (pair.includes('Sala')||pair.includes('Lavanderia'))) value+=3;
        else if(bedroom(o.type) && bedroom(r.type)) {
            const flush=(o.x===r.x && o.w===r.w)||(o.y===r.y && o.h===r.h);
            value+=flush?3:2;
        }
        else if(r.type==='Banheiro' && bedroom(o.type)) value+=1;
    }
    return value;
}

// O primeiro item define os lados para todas as cópias do cadastro.
// Só sugerir se o lote inteiro couber. Posições existentes ficam fixas.
export function suggest(type:string,frame:Sides,occupied:Block[],t:number,remaining:number,count:number,custom?:Sides) {
    if(count<1 || count>20 || !Number.isInteger(count) || remaining<=0) return [];
    const halls=hallway(type),bedrooms=occupied.filter(o=>bedroom(o.type));
    const span=(axis:'x'|'y',side:'w'|'h')=>bedrooms.length?
        Math.max(...bedrooms.map(o=>o[axis]+o[side]))-Math.min(...bedrooms.map(o=>o[axis])):4000;
    const factor=clamp(Math.sqrt(frame.w*frame.h/90000000),.86,1.18);
    const [a,b]=defaults[type]??defaults.Outro;
    const goals=custom?[custom]:halls?[{w:span('x','w'),h:1000},{w:1000,h:span('y','h')}]:
        [factor,factor*.9,.8].map(k=>({w:snap(a*k),h:snap(b*k)}));
    let winner:Block[]=[],top=-Infinity;
    for(const goal of goals) {
        let totalScore=0;
        const placed:Block[]=[];
        let sides=goal;
        for(let i=0;i<count;i++) {
            const all=occupied.concat(placed);
            let best:Block|undefined,bestScore=-Infinity;
            for(const space of free(frame,t,all)) {
                for(const turn of [false,true]) {
                    let w=turn?sides.h:sides.w,h=turn?sides.w:sides.h;
                    if(!custom && i===0) {
                        w=Math.min(w,space.w);h=Math.min(h,space.h);
                        if(halls?(Math.min(w,h)<850||Math.max(w,h)<1400):
                            (w<(turn?b:a)*.75 || h<(turn?a:b)*.75)) continue;
                    }
                    if(w>space.w || h>space.h || w*h*count>remaining) continue;
                    const right=space.x+space.w-w,bottom=space.y+space.h-h;
                    const points=[[space.x,space.y],[right,space.y],[space.x,bottom],[right,bottom]];
                    if(halls) for(const o of bedrooms) {
                        for(const x of [o.x,o.x+o.w-w]) for(const y of [o.y+o.h+t,o.y-h-t])
                            points.push([clamp(x,space.x,right),clamp(y,space.y,bottom)]);
                        for(const x of [o.x+o.w+t,o.x-w-t]) for(const y of [o.y,o.y+o.h-h])
                            points.push([clamp(x,space.x,right),clamp(y,space.y,bottom)]);
                    }
                    for(const [x,y] of points) {
                        const r={x,y,w,h,turn,type};
                        const value=score(r,frame,t,all)+w*h/(goal.w*goal.h)*3-(turn?.01:0);
                        if(value>bestScore) {best=r;bestScore=value;}
                    }
                }
            }
            if(!best) break;
            totalScore+=bestScore;
            placed.push(best);
            sides=best.turn?{w:best.h,h:best.w}:best;
        }
        if(placed.length===count) {
            if(!halls || custom) return placed;
            if(totalScore>top) {winner=placed;top=totalScore;}
        }
    }
    return winner;
}
