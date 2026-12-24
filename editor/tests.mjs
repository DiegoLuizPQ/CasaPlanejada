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
        assert.deepEqual(p,{id:'s',x:bath.x,y:bath.y});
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
