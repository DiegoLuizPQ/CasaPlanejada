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
