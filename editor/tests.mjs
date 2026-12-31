import {strict as assert} from 'node:assert';
import {build} from 'esbuild';
const {outputFiles:[module]}=await build({entryPoints:['geometry.ts'],write:false,bundle:true,format:'esm'});
const {align,parseLength,problem,rects}=await import('data:text/javascript;base64,'+Buffer.from(module.contents).toString('base64'));

const frame={w:10000,h:8000,free:false};
const room=id=>({id,box:{w:3000,h:4000,free:false},area:12000000});
const rooms=[room('a'),room('b')];
const index=new Map(rooms.map(r=>[r.id,r]));
const opt={rooms,frame,limit:80000000};
const plan={wall:100,sizes:[],places:[
    {id:'a',x:100,y:100,turn:false},
    {id:'b',x:3200,y:100,turn:true}
]};
assert.equal(parseLength('2,853'),2853);
assert.equal(parseLength('2.85'),2850);
assert.ok(Number.isNaN(parseLength('2,8531')));
assert.equal(parseLength('12,5',true),125);
assert.equal(problem(plan,opt,index),'');
const list=rects(plan,index);
assert.equal(list[1].w,4000);
assert.equal(list[1].h,3000);
const snap=(p,step=250)=>align(list[1],p,false,step,.06,frame,list,plan.wall);
assert.deepEqual(snap({x:3217,y:131}),{x:3200,y:100});
assert.deepEqual(snap({x:5880,y:4882}),{x:5900,y:4900});
assert.deepEqual(snap({x:4351,y:2042}),{x:4250,y:2000});
assert.deepEqual(snap({x:4351,y:2042},0),{x:4351,y:2042});
plan.places[1].x=3199;
assert.match(problem(plan,opt,index),/parede/);
plan.places[1].x=5901;
assert.match(problem(plan,opt,index),/limites/);
plan.places[1].x=3200;
console.log('OK · metros, centímetros, encaixe, giro e paredes');

const {outputFiles:[design]}=await build({entryPoints:['suggestions.ts'],write:false,bundle:true,format:'esm'});
const {standard,suggest}=await import('data:text/javascript;base64,'+Buffer.from(design.contents).toString('base64'));
const {orientBath,moveBath}=await import('data:text/javascript;base64,'+Buffer.from(module.contents).toString('base64'));
function fits(frame,t,blocks) {
    for(const [i,r] of blocks.entries()) {
        assert(r.x>=t && r.y>=t && r.x+r.w+t<=frame.w && r.y+r.h+t<=frame.h);
        for(const b of blocks.slice(0,i))
            assert(r.x>=b.x+b.w+t || b.x>=r.x+r.w+t || r.y>=b.y+b.h+t || b.y>=r.y+r.h+t);
    }
}
for(const w of [5000,6400,7000,8000,9000,12000,17000]) for(const h of [5000,8000,10000,12000,15500])
    for(const wall of [0,100,125,200,500]) {
        const set=standard({w,h},wall);
        if(!set.length) continue;
        fits({w,h},wall,set);
        assert.deepEqual(set.map(b=>b.type),['Quarto','Quarto','Suíte','Corredor','Cozinha','Sala','Banheiro']);
        const suite=set[2],bath=suite.bath;
        assert(bath.w+bath.x<=suite.w && bath.h+bath.y<=suite.h);
        const rotated=orientBath(bath,suite.h,true);
        const p=moveBath({id:'s',turn:true,w:suite.h,h:suite.w,bath:rotated},{x:0,y:0},0);
        assert.deepEqual(p,{id:'s',...bath});
    }
for(const [w,h] of [[7000,12000],[5000,15000],[10000,8000],[8000,8000]])
    assert.equal(standard({w,h},100).length,7);
assert.deepEqual(standard({w:3500,h:3500},0),[]);
for(const vertical of [true,false]) {
    const rooms=[0,1,2].map(i=>({type:'Quarto',x:vertical?100:100+3000*i,y:vertical?100+3000*i:100,w:2900,h:2900}));
    const frame={w:10000,h:10000};
    const [hall]=suggest('Corredor',frame,rooms,100,70000000,1);
    assert.equal(vertical?hall.h:hall.w,8900);
    assert.equal(vertical?hall.x:hall.y,3100);
    fits(frame,100,[...rooms,hall]);
}
assert.deepEqual(suggest('Sala',frame,[],0,200,1),[]);
const group=suggest('Quarto',frame,[],120,80000000,3);
assert.equal(group.length,3);
fits(frame,120,group);
console.log('OK · modelos, corredor contíguo, rotação de banheiro, encaixe em grupo');
const longHouse={w:7000,h:12000};
const pair=suggest('Quarto',longHouse,[],0,84000000,2);
const [passage]=suggest('Corredor',longHouse,pair,0,64000000,1);
assert.equal(pair[0].x,pair[1].x);
assert.equal(passage.h,pair[0].h+pair[1].h);
assert.equal(passage.x+passage.w,pair[0].x);

// Testar a transformação sem criar um canvas no ambiente Node.
const {outputFiles:[source]}=await build({entryPoints:['view.ts'],write:false,bundle:true,format:'esm'});
const {View}=await import('data:text/javascript;base64,'+Buffer.from(source.contents).toString('base64'));
const viewport=Object.assign(Object.create(View.prototype),{
    width:0,height:0,left:0,top:0,scale:1,fitted:1,
    opt:{frame:{w:7000,h:12000}},host:{clientWidth:390,clientHeight:727},
    stage:{size(){}},layer:{batchDraw(){}},label:{},scene:()=>({rectangles:[]})
});
const middle=()=>viewport.world({x:(viewport.width+26)/2,y:(viewport.height-2)/2});
viewport.fit();
viewport.zoom(1.5,{x:150,y:200},{x:110,y:225});
const anchor=middle();
for(const [width,height] of [[390,415],[606,296],[844,343],[390,727]]) {
    Object.assign(viewport.host,{clientWidth:width,clientHeight:height});
    viewport.resize();
    assert.equal(viewport.label.textContent,'150%');
    assert(Math.abs(middle().x-anchor.x)<1e-6 && Math.abs(middle().y-anchor.y)<1e-6);
}
viewport.fit();
assert.equal(viewport.label.textContent,'100%');
assert(Math.abs(middle().x-3500)<1e-6);
assert(Math.abs(middle().y-6000)<1e-6);
console.log('OK · zoom e centro da planta ao recolher, expandir, girar e ajustar');

{
    const {outputFiles:[source]}=await build({entryPoints:['placement.ts'],write:false,bundle:true,format:'esm'});
    const {settle,nearest,conflicts}=await import('data:text/javascript;base64,'+Buffer.from(source.contents).toString('base64'));
    const outside={...plan,places:[{...plan.places[0],x:-1200,y:-1000},plan.places[1]]};
    assert.deepEqual([...conflicts(rects(outside,index),frame,100)],['a']);
    assert.deepEqual(settle(outside,plan,opt,index),plan);
    const stacked={...plan,places:[{...plan.places[0],x:3200},plan.places[1]]};
    assert.deepEqual([...conflicts(rects(stacked,index),frame,100)].sort(),['a','b']);
    const repaired=settle(stacked,plan,opt,index);
    assert.equal(problem(repaired,opt,index),'');
    assert.deepEqual(repaired.places[1],plan.places[1]);
    assert.equal(stacked.places[0].x,3200);
    for(const width of [0,3100,12000]) {
        assert.ok(problem({...plan,sizes:[{id:'a',width,depth:4000,unlock:true}]},opt,index));
    }
    const square=id=>({id,box:{w:3000,h:3000,free:false},area:9000000});
    const set=['a','b','c'].map(square),map=new Map(set.map(r=>[r.id,r]));
    const house={frame:{w:10000,h:6000},rooms:set,limit:60000000};
    const pos=(id,x,y)=>({id,x,y,turn:false});
    for(const shift of [200,500,501,1000]) {
        const safe={wall:0,sizes:[],places:[pos('a',0,3000),pos('b',6000-shift,0),pos('c',0,0)]};
        const next={...safe,places:[pos('a',3000,0),...safe.places.slice(1)]};
        const result=settle(next,safe,house,map);
        assert.equal(problem(result,house,map),'');
        assert.equal(result.places[1].x,shift<=500?6000:6000-shift);
        if(shift<=500) assert.deepEqual(result.places[0],next.places[0]);
        assert.deepEqual(result.places[2],safe.places[2]);
    }
    const full={...house,frame:{w:9000,h:3000}};
    const safe={wall:0,sizes:[],places:[pos('a',0,0),pos('b',3000,0),pos('c',6000,0)]};
    const multiple={...safe,places:[pos('a',6000,0),pos('b',-4000,0),pos('c',6000,0)]};
    assert.equal(problem(settle(multiple,safe,full,map),full,map),'');
    const blocked={...safe,places:[pos('a',-3100,0),pos('b',1500,0),pos('c',6000,0)]};
    assert.equal(settle(blocked,safe,full,map),safe);
    // Comparar a distância à solução exaustiva em uma malha pequena.
    const tiny={w:11,h:9},o={id:'b',x:3,y:2,w:3,h:4};
    for(const wall of [0,1]) for(let x=-1;x<=12;x++) for(let y=-1;y<=10;y++) {
        const r={id:'a',x,y,w:2,h:2},best=nearest(r,[o],tiny,wall);
        let d=Infinity;
        for(let i=0;i<=11;i++) for(let j=0;j<=9;j++) {
            if(!conflicts([{...r,x:i,y:j},o],tiny,wall).size) d=Math.min(d,Math.hypot(x-i,y-j));
        }
        assert.equal(Math.hypot(x-best.x,y-best.y),d);
    }
    console.log('OK · encaixe próximo, paredes, limites, vizinhos, várias pendências e retorno seguro');
}

// A seleção desenha uma única alça. Testar os quatro lados, inclusive no zoom
// mínimo e em corredores tão estreitos que a alça precisa ficar deslocada.
for(const gripSize of [18,24]) for(const scale of [.005,.025,.1,1]) {
    Object.assign(viewport,{left:80,top:100,gripSize,scale});
    for(const r of [{x:0,y:0,w:3000,h:4000},{x:300,y:200,w:800,h:1200}]) {
        const corner={x:viewport.left+(r.x+r.w)*scale,y:viewport.top+(r.y+r.h)*scale};
        const {x,y,size}=viewport.grip(r);
        assert.equal(size,gripSize);
        assert(viewport.onGrip(r,corner));
        assert(!viewport.onGrip(r,{x:corner.x-r.w*scale/2,y:corner.y-r.h*scale/2}));
        assert(!viewport.onGrip(undefined,corner));
        for(const [a,b] of [[0,0],[0,size-.1],[size-.1,0],[size-.1,size-.1]])
            assert(viewport.onGrip(r,{x:x+a,y:y+b}));
        for(const [a,b] of [[-.1,1],[1,-.1],[size,1],[1,size]])
            assert(!viewport.onGrip(r,{x:x+a,y:y+b}));
    }
}
assert(!viewport.onGrip({x:0,y:0,w:1,h:1},{x:10,y:15}));
console.log('OK · alça de redimensionamento, bordas, zoom e centro livre nos corredores');

{
    const {bathLocal,bathRect}=await import('data:text/javascript;base64,'+Buffer.from(module.contents).toString('base64'));
    const suite={...room('s'),bath:{x:0,y:500,w:1500,h:2000}};
    const map=new Map([['s',suite]]);
    const house={rooms:[suite],limit:suite.area,frame};
    for(const turn of [false,true]) {
        const layout={places:[{id:'s',x:400,y:250,turn}],sizes:[],wall:0,bathMoves:[{id:'s',...suite.bath}]};
        const [r]=rects(layout,map);
        const update=b=>({...layout,bathMoves:[bathLocal(r,b)]});
        const visible={x:300,y:150,w:1600,h:1000};
        const changed=update(visible);
        assert.equal(problem(changed,house,map),'');
        const [after]=rects(changed,map);
        assert.deepEqual(bathRect(after),{id:'s',turn:false,free:false,x:700,y:400,w:1600,h:1000});
        assert.deepEqual(layout.bathMoves[0],{id:'s',...suite.bath});
        for(const patch of [{w:0},{h:0},{x:-1},{y:-1},{w:r.w},{h:r.h},{x:0,y:0,w:r.w,h:r.h}])
            assert.ok(problem(update({...visible,...patch}),house,map));
        const edge=moveBath(after,{x:100000,y:100000},100);
        assert.deepEqual(orientBath(edge,suite.box.h,turn).x,r.w-visible.w);
        assert.deepEqual(orientBath(edge,suite.box.h,turn).y,r.h-visible.h);
    }
    console.log('OK · banheiro selecionável, limites da suíte, giro, área e coordenadas');
}

{
    const {resizeAt}=await import('data:text/javascript;base64,'+Buffer.from(module.contents).toString('base64'));
    const {outputFiles:[lib]}=await build({entryPoints:['openings.ts'],write:false,bundle:true,format:'esm'});
    const {orientOpening,openingError,freeOpening,hitOpening}=await import('data:text/javascript;base64,'+Buffer.from(lib.contents).toString('base64'));
    const room={x:1200,y:800,w:4000,h:3200};
    Object.assign(viewport,{left:40,top:45,scale:.1});
    for(const corner of ['nw','ne','sw','se']) {
        const left=corner.endsWith('w'),top=corner.startsWith('n');
        const moved=resizeAt(room,corner,{x:200,y:300},p=>p);
        assert.equal(moved.x+(left?moved.w:0),room.x+(left?room.w:0));
        assert.equal(moved.y+(top?moved.h:0),room.y+(top?room.h:0));
        assert.equal(moved.w,left?3800:4200);assert.equal(moved.h,top?2900:3500);
        const at={x:40+(left?120:520),y:45+(top?80:400)};
        assert.equal(viewport.nearCorner(room,at,false),corner);
        assert(viewport.onGrip(room,at,corner));
        assert.equal(viewport.nearCorner(room,{x:360,y:285},true),null);
    }
    for(const side of ['n','s','w','e']) {
        const o={id:'a',kind:'door',side,offset:250,width:1100,bath:false};
        const turned=orientOpening(o,room);
        assert.deepEqual(orientOpening(turned,{w:3200,h:4000},true),o);
        assert.equal(openingError(o,room,[{...o,offset:1350}]),'');
        assert.ok(openingError(o,room,[{...o,offset:1349}]));
        assert.ok(openingError({...o,width:4001},room,[]));
        assert.equal(openingError(o,room,[{...o,bath:true}]),'');
    }
    console.log('OK · quatro cantos, canto oposto fixo, vãos e rotação');

    const first={id:'a',bath:false,kind:'door',...freeOpening(room,[],800)};
    assert.deepEqual([first.side,first.offset,first.width],['n',1600,800]);
    const second={...first,kind:'window',...freeOpening(room,[first],1200)};
    assert.equal(openingError(second,room,[first]),'');
    assert.equal(hitOpening(room,[first,second],{x:1600,y:500},50),0); // Folha
    assert.equal(hitOpening(room,[first,second],{x:2166,y:566},50),0); // Arco
    assert.equal(hitOpening(room,[first,second],{x:800,y:-40},50),1);
    assert.equal(hitOpening(room,[first,second],{x:2000,y:1600},50),-1);
    const full=['n','s','w','e'].map(side=>({...first,side,offset:0,width:'ns'.includes(side)?room.w:room.h}));
    assert.equal(freeOpening(room,full,800),undefined);
    full[2].width-=750;
    assert.deepEqual(freeOpening(room,full,800),{side:'w',offset:2450,width:750});
    for(const [i,p] of [{x:2000,y:0},{x:2000,y:3200},{x:0,y:1000},{x:4000,y:1000}].entries())
        assert.equal(hitOpening(room,full,p,80),i);
    console.log('OK · seleção em quatro paredes, folha e arco, inserção em espaços livres');
}

{
    const lib=async file=>{
        const {outputFiles:[out]}=await build({entryPoints:[file],write:false,bundle:true,format:'esm'});
        return import('data:text/javascript;base64,'+Buffer.from(out.contents).toString('base64'));
    };
    const {openingBounds,labelPosition}=await lib('labels.ts');
    const {orientOpening,hitOpening,openingError,drawOpening,openingViewport}=await lib('openings.ts');
    const bath={x:60,y:120,w:44,h:33};
    const door={id:'suite',kind:'door',side:'s',offset:575,width:850,bath:true};
    const arc=openingBounds(door,bath,.022,3);
    const shifted=labelPosition(bath,32,11,[arc]);
    assert.ok(shifted && shifted.y+5.5<=arc.y && shifted.y>=bath.y+5.5);
    assert.equal(labelPosition(bath,32,11,[bath]),null);
    const box={x:0,y:0,w:100,h:100};
    assert.deepEqual(labelPosition(box,40,14,[]),{x:50,y:50});
    for(const side of ['n','e','s','w']) {
        const blocked=openingBounds({...door,side,offset:25,width:50},box,1);
        const pos=labelPosition(box,40,14,[blocked]);
        assert.ok(pos && (pos.x+20<=blocked.x || pos.x-20>=blocked.x+blocked.w ||
            pos.y+7<=blocked.y || pos.y-7>=blocked.y+blocked.h));
    }
    const passage={...door,kind:'passage'},room={w:2000,h:1500};
    assert.equal(openingError(passage,room,[door]).length>0,true);
    assert.equal(hitOpening(room,[passage],{x:1000,y:1500},30),0);
    assert.equal(hitOpening(room,[passage],{x:575,y:1100},30),-1);
    const turned=orientOpening(passage,room);
    assert.deepEqual(orientOpening(turned,{w:1500,h:2000},true),passage);
    const calls=[];
    const ctx=new Proxy({},{get:(_,key)=>()=>calls.push(key)});
    drawOpening(ctx,passage,room,0,0,.1);
    assert.ok(!calls.includes('ellipse') && !calls.includes('strokeRect'));
    assert.equal(calls.filter(x=>x==='lineTo').length,2);
    console.log('OK · desvio de textos, banheiro pequeno e passagem sem folha ou vidro');

    for(const r of [room,{w:4000,h:4000},{w:1000,h:9000},{w:9000,h:1000}]) {
        const normal=openingViewport(r,false),large=openingViewport(r,true);
        assert.equal(normal.height,420);
        assert.equal(normal.scale,Math.min(732/r.w,312/r.h));
        assert.ok(large.scale>=normal.scale);
        for(const {x,y,height,scale} of [normal,large]) {
            assert.ok(x>=53 && x+r.w*scale<=840-53);
            assert.ok(y>=53 && y+r.h*scale<=height-53);
        }
        assert.deepEqual(openingViewport(r,false),normal);
    }
    assert.ok(openingViewport(room,true).scale>openingViewport(room,false).scale*1.5);
    console.log('OK · desenho ampliado nas aberturas do celular, proporções e limites');

    const {catalog,projection}=await lib('symbols.ts');
    const b={w:5000,h:4000};
    const gate={id:'frame',kind:'gateLift',bath:false,side:'n',offset:300,width:2600};
    for(const [kind,{width}] of Object.entries(catalog)) for(const side of ['n','s','e','w']) {
        const o={...gate,kind,side,width},calls=[];
        const ctx=new Proxy({},{get:(_,name)=>(...args)=>{
            calls.push(name);
            assert.ok(args.flat().every(Number.isFinite));
        }});
        drawOpening(ctx,o,b,0,0,.07);
        assert.ok(calls.includes('stroke') || calls.includes('strokeRect'));
        assert.equal(openingError(o,b,[]),'');
        assert.deepEqual(orientOpening(orientOpening(o,b),{w:b.h,h:b.w},true),o);
        const along=300+width/2;
        const point={x:side==='w'?0:side==='e'?b.w:along,y:side==='n'?0:side==='s'?b.h:along};
        assert.equal(hitOpening(b,[o],point,10),0);
    }
    assert.equal(projection('doubleDoor',1600,2000),800);
    assert.equal(hitOpening(b,[{...gate,kind:'gateSwing'}],{x:2900,y:1000},5),0);
    assert.equal(hitOpening(b,[{...gate,kind:'foldDoor'}],{x:950,y:1040},5),0);
    const outer={...plan,places:[],sizes:[],openings:[gate]};
    assert.equal(problem(outer,{...opt,rooms:[]},new Map()),'');
    assert.ok(problem(outer,{...opt,frame:null},index));
    assert.ok(problem({...outer,openings:[gate,{...gate,kind:'passage'}]},opt,index));
    assert.ok(openingError({...gate,kind:'toString'},b,[]));
    console.log('OK · 20 tipos nas quatro paredes, folhas, desenho, toque e contorno');
    const {openingPreview}=await lib('preview.ts');
    const suite={id:'suite',x:1000,y:2000,w:3000,h:4500,turn:true,bath:{x:1400,y:300,w:1600,h:1000}};
    const refs=[
        {...gate,id:'suite',kind:'door',offset:250,width:800},
        {...gate,id:'suite',bath:true,kind:'window',side:'w',offset:300,width:700},
        {...gate,side:'s'},
        {...gate,id:'fora'}
    ];
    const copy=structuredClone(refs);
    const marks=openingPreview(refs,[suite],frame,10,15,.02,3);
    assert.deepEqual(refs,copy);
    assert.deepEqual(marks.map(m=>m.item.side),['e','n','s']);
    assert.deepEqual(marks.map(m=>m.span),[32,28,104]);
    assert.equal(marks[0].transform,'translate(90 60) matrix(0 .5 -0.5 0 0 0)');
    assert.equal(marks[1].transform,'translate(70 61) scale(.5 0.5)');
    assert.equal(marks[2].transform,'translate(16 175) scale(.5 -0.5)');
    assert.equal(marks[0].outside,6);
    assert.equal(marks[2].inside,6);
    assert.equal(openingPreview(refs,[],null,0,0,1,0).length,0);
    for(const [kind,{width}] of Object.entries(catalog)) for(const side of ['n','s','e','w']) {
        const [mark]=openingPreview([{...gate,kind,width,side}],[],frame,0,0,.04,0);
        assert.ok(mark.path.startsWith('M'));
        assert.doesNotMatch(mark.transform+mark.path+mark.dash,/NaN|undefined|Infinity/);
        assert.equal(Boolean(mark.dash),kind==='arch');
        assert.equal(mark.span,width*.08);
    }
    console.log('OK · Ampliar em SVG, 20 tipos, quatro paredes, contorno, suíte girada e banheiro');

}

{
    const load=async name=>{
        const {outputFiles:[compiled]}=await build({entryPoints:[name],write:false,bundle:true,format:'esm'});
        return import('data:text/javascript;base64,'+Buffer.from(compiled.contents).toString('base64'));
    };
    const {box,shapeError,valid,overlap,suggest}=await load('parcel.ts');
    const {initial,serialize}=await load('lot-map.ts');
    const old=[{id:'a',x:1100,y:2300,turn:true}];
    const lot={measures:{setbacks:{back:2000,left:4000}},buildings:old};
    const start=initial(lot);
    assert.deepEqual(start.places,[{id:'a',angle:90,x:5100,y:4300}]);
    assert.deepEqual(serialize(start,lot),{boundary:null,places:old});
    const rect=(w,h,g=0)=>[[0,0,g],[w,0,g],[w,h,g],[0,h,g]];
    const a=box({id:'a',angle:0,x:0,y:0},{w:6000,h:4000});
    const notch=[[0,0,0],[1000,0,0],[1000,1000,0],[1500,1000,0],[1500,0,0],[8000,0,0],[8000,5000,0],[0,5000,0]];
    assert(!shapeError(notch) && !valid(a,notch,[]));
    assert(shapeError([[0,0,0],[80,85,0],[90,0,0],[0,90,0]]));
    assert(valid(a,rect(6000,4000),[]));
    const service=box({id:"service",angle:0,x:0,y:11600},{w:4300,h:2050});
    const leisure=box({id:"leisure",angle:0,x:0,y:6300},{w:4300,h:5300});
    assert(valid(service,rect(14400,19450),[leisure]));
    assert(!valid(service,rect(14400,19450,100),[leisure]));
    assert(!valid({...service,cy:service.cy-10},rect(14400,19450),[leisure]));
    assert(!valid(a,rect(6000,4000,1),[]));
    const narrow=rect(5000,7000,500);
    const [turn]=suggest(narrow,[],a);
    assert.equal(turn.angle,90);
    assert.equal(turn.w,6000);
    assert(valid(turn,narrow,[]));
    const guest={...a,id:'b'};
    const [beside]=suggest(rect(12000,4000),[a],guest);
    assert.equal(beside.x,6000);
    assert(!overlap(a,beside));
    assert(overlap(a,{...beside,cx:beside.cx-1}));
    const diag=box({...guest,angle:45,x:3000},guest);
    assert(overlap(a,diag));
    const small=rect(4500,4000,100);
    const suggestions=suggest(small,[],a);
    assert(suggestions.length && suggestions.every(b=>valid(b,small,[]) && b.w<=a.w && b.h<=a.h && b.w*b.h<a.w*a.h));
    assert.equal(a.w,6000);
    assert.deepEqual(suggest(rect(5000,5000,null),[],a),[]);
    console.log('OK · lote côncavo, divisas, contato, giro, vizinhos, simulação e coordenadas antigas');
}

{
    const {outputFiles:[code]}=await build({entryPoints:['maquete.ts'],write:false,bundle:true,format:'esm'});
    const {walls,openingHeight,buildScene,strips,maxTriangles}=await import('data:text/javascript;base64,'+Buffer.from(code.contents).toString('base64'));
    const sizes=(w,h)=>({width:{value:w},depth:{value:h}});
    const site={name:'Lote',measures:{...sizes(18000,28000),setbacks:{left:1500,back:1000}},
        buildings:[{id:'casa',x:0,y:0,turn:true}]};
    const outline={x:0,y:0,w:6450,h:4300};
    const part={id:'a',name:'Sala',x:150,y:150,w:3000,h:4000,index:0};
    const door={id:'a',side:'e',kind:'door',offset:350,width:900};
    const item={id:'casa',name:'Casa',wall:150,measures:sizes(6450,4300),floor:{saved:true},
        plan:[part,{...part,id:'b',x:3300,index:1}],openings:[door]};
    const copy=structuredClone({site,item});
    const scene=buildScene(site,[item]);
    assert.deepEqual({site,item},copy);
    assert.equal(scene.homes.length,1);
    assert.equal(scene.homes[0].stops.length,2);
    assert.equal(scene.homes[0].x,3.65);
    assert.equal(scene.homes[0].z,4.225);
    assert.ok(scene.body.every(Number.isFinite)&&scene.roof.length>0);
    const shared=walls(item,outline).filter(r=>r.vertical&&r.axis===3225);
    assert.equal(shared.length,1);
    assert.equal(shared[0].spans.length,2);
    assert.deepEqual(shared[0].cuts,[{a:500,b:1400,low:0,high:2100,kind:'door'}]);
    const pair={...item,openings:[door,{...door,id:'b',side:'w'}]};
    assert.deepEqual(buildScene(site,[pair]).body,scene.body);
    const rotated=walls({...item,plan:[{...part,turn:true}]},outline).find(r=>r.cuts.length);
    assert.equal(rotated.vertical,false);
    assert.equal(rotated.cuts[0].a,1900);
    const gate={...door,id:'frame',side:'s',kind:'gateSection',width:2800};
    const garage={...item,plan:[],openings:[gate]};
    assert.equal(walls(garage,outline).find(r=>r.cuts.length).cuts[0].high,2300);
    assert.deepEqual(openingHeight('tiltWindow'),[1600,2100]);
    assert.deepEqual(openingHeight('window'),[1100,2100]);
    assert.deepEqual(openingHeight('hatch'),[1000,2000]);
    const boundary=[[0,0],[18000,0],[18000,10000],[10000,10000],[10000,28000],[0,28000]];
    assert.equal(strips(boundary).reduce((sum,[x,r,a,b,c,d])=>sum+(r-x)*(c+d-a-b)/2,0),360000000);
    const irregular=buildScene({...site,boundary,buildings:[{id:item.id,x:0,y:0,angle:37}]},[item]);
    assert.ok(Math.abs(Math.min(...irregular.homes[0].corners.map(p=>p[0])))<1e-8);
    assert.equal(buildScene({...site,buildings:[]},[item]).homes.length,0);
    assert.throws(()=>buildScene({...site,buildings:Array(1000).fill(site.buildings[0])},[item]),RangeError);
    console.log('OK · visita 3D, giros, vãos compartilhados, recuos, lote côncavo, imutabilidade e limite de '+maxTriangles);
}
await import('./visita.test.mjs');
await import('./itens.test.mjs');
