import {strict as assert} from 'node:assert';
import {build} from 'esbuild';
const {outputFiles:[file]}=await build({write:false,bundle:true,format:'esm',
    stdin:{resolveDir:process.cwd(),contents:['itens','maquete','volumes','caminhada','geometry']
        .map(path=>'export * from "./'+path+'";').join('\n')}});
const {orient,boundsOf,projected,itemFits,createItem,kinds,isBox,isHeavy,world,buildScene,simulation,measureProblem}=
    await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const m=(width,depth)=>({width:{value:width},depth:{value:depth},setbacks:{}});
const room={id:'a',name:'Banho',x:100,y:100,w:4000,h:4000,index:0,turn:false,free:false};
function buildIt(fixtures,angle=0){
    const land={name:'Lote',measures:m(12000,12000),buildings:[{id:'b',x:2000,y:2000,angle}]};
    const house={id:'b',name:'Casa',measures:m(4200,4200),wall:100,plan:[room],fixtures};
    const data=world(),copy=structuredClone(house),scene=buildScene(land,[house],data);
    assert.deepEqual(house,copy);
    return {scene,data};
}
const empty=buildIt();
assert.equal(kinds.length,21);
for(const k of kinds){
    for(const q of [0,1,2,3]){
        const f={...createItem(k,'a',false),q,x:310,y:120};
        const turned={...room,w:3100,h:4200,turn:true};
        const rotated=orient(f,turned,true);
        assert.deepEqual(orient(rotated,turned,true,true),f);
        assert.equal(rotated.x,turned.w-f.y-boundsOf(f).h);
        assert.equal(projected([f],[turned])[0].x,rotated.x+room.x);
        const {scene,data}=buildIt([f],q*23);
        assert.ok(scene.body.length>empty.scene.body.length && scene.body.every(Number.isFinite),k);
        assert.equal(scene.panes.length>0,isBox(k));
        assert.equal(data.walls.length>empty.data.walls.length,isBox(k)||isHeavy(k));
        assert.equal(itemFits({...f,x:-1},room),false);
    }
}
const item=createItem('tank','a',true),suite={...room,bath:{x:600,y:500,w:1500,h:1700},turn:true};
const [attached]=projected([item],[suite]);
assert.equal(attached.x,room.x+600+1500-640);
assert.equal(attached.y,room.y+500);
assert.deepEqual(projected([item],[room]),[]);
const plan={sizes:[],wall:100,fixtures:[{...item,x:1550}]};
const owner={...suite,box:room};
assert.match(measureProblem(plan,{rooms:[owner]},new Map([['a',owner]])),/não cabe/);
function walk(k,dx){
    const f={...createItem(k,'a',false),x:1100,y:1000};
    const {scene,data}=buildIt([f]);
    const sim=simulation(scene,data);
    sim.place(scene.homes[0].stops[0]);
    Object.assign(sim.cam,{x:3.2+dx,z:4.7,y:1.735,yaw:0,pitch:0});
    for(let i=0;i<18;i++) sim.update(1/30,new Set('w'));
    return sim.cam.z;
}
assert.ok(walk('corner',.18)>4.15,'vidro impede travessia');
assert.ok(walk('corner',.65)<3.98,'entrada do box livre');
assert.ok(walk('tank',.18)>3.9);
assert.ok(walk('double',.6)>3.87);
assert.ok(walk('linear',.35)<3.8);
console.log('OK · 21 modelos × 4 giros, suíte, medidas, 3D e colisões');
