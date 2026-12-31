import {strict as assert} from 'node:assert';
import {build} from 'esbuild';
const {outputFiles:[file]}=await build({write:false,bundle:true,format:'esm',
    stdin:{resolveDir:process.cwd(),contents:['itens','maquete','volumes','caminhada','geometry']
        .map(path=>'export * from "./'+path+'";').join('\n')}});
const {glass,isCabin,glyph,orient,boundsOf,projected,itemFits,createItem,kinds,isBox,isHeavy,world,buildScene,simulation,measureProblem}=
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
assert.equal(kinds.length,24);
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
assert.ok(walk('granite',.3)>3.88);
assert.ok(walk('tank',.18)>3.9);
assert.ok(walk('double',.6)>3.87);
assert.ok(walk('linear',.35)<3.8);
console.log('OK · 24 modelos × 4 giros, suíte, medidas, 3D e colisões');

// O ponto de partida é calculado a partir do vão já transformado para o terreno.
for(const kind of kinds.filter(isBox)) for(const q of [0,1,2,3]) for(const angle of [0,37]){
    const f={...createItem(kind,'a',false),q,x:1200,y:1200};
    const legacy=buildIt([f],angle);
    assert.equal(legacy.data.portals.length,Number(isCabin(kind)));
    const {scene,data}=isCabin(kind)?legacy:buildIt([{...f,slider:true}],angle);
    assert.equal(scene.panes.length-scene.staticGlass,2*6*6);
    assert.ok(scene.preview.length>0);
    const sim=simulation(scene,data);
    assert.equal(sim.doors.length,1);
    const d=sim.doors[0],g=d.gap;
    assert.equal(g.box,true);
    assert.ok(Math.abs(g.w-f.w/1500)<.0001);
    const sign=kind==='mirror'||kind==='cabinLeft'?-1:1;
    const ax=-g.s*sign,az=g.c*sign;
    if(isCabin(kind)){
        assert.equal(glass(f).length,4);
        assert.equal(scene.staticGlass,4*6*6);
        // Deslocar do meio do vão em direção ao centro da cabine.
        const center={x:g.x-g.c*.15-ax*.42,z:g.z-g.s*.15-az*.42};
        for(const [dx,dz] of [[-ax,-az],[g.c,g.s],[-g.c,-g.s]]){
            Object.assign(sim.cam,center,{y:1.735,yaw:Math.atan2(-dx,-dz),pitch:0});
            assert.ok(sim.clear(sim.cam,false));
            sim.move(0,1.1);
            assert.ok(Math.hypot(sim.cam.x-center.x,sim.cam.z-center.z)<.3,'laterais e fundo não atravessáveis');
        }
    }
    const dist=()=>ax*(sim.cam.x-g.x)+az*(sim.cam.z-g.z);
    const step=(keys='',n=1)=>{
        let frame;
        for(let i=0;i<n;i++) frame=sim.update(1/30,new Set(keys));
        return frame;
    };
    Object.assign(sim.cam,{x:g.x+ax*.68,z:g.z+az*.68,y:1.735,yaw:Math.atan2(ax,az),pitch:0});
    assert.match(step().action,/Abrir · Porta do box/);
    step('w',16);
    assert.ok(dist()>.2,'fechado bloqueia');
    sim.useAt({x:-ax,y:0,z:-az});
    step('',6);
    assert.ok(d.amount>0&&d.amount<1);
    step('',18);
    assert.equal(d.amount,1);
    assert.equal(d.panels.length,2);
    assert.ok(!sim.clear({x:g.x-g.c*g.w*.75,z:g.z-g.s*g.w*.75,y:1.735},false));
    step('w',4);
    sim.use();step('',20);
    assert.equal(d.amount,1,'não fechar sobre o visitante');
    step('w',7);
    assert.ok(dist()<-.3,'entrou');
    sim.cam.yaw+=Math.PI;
    assert.match(step().action,/Fechar/);
    sim.use();step('',22);step('w',12);
    assert.equal(d.amount,0);
    assert.ok(dist()<-.2,'fechado bloqueia a saída');
    sim.use();step('',22);step('w',12);
    assert.ok(dist()>.25,'saiu');
}
console.log('OK · cinco boxes, incluindo duas cabines × 4 giros × 2 implantações, toque, mira, travessia bilateral e legado');

const sink={...createItem('granite','a',false),x:0,y:0,w:2000};
assert.equal(itemFits({...sink,q:1,x:3400},room),true);
assert.ok(!glyph(sink).match(/undefined|NaN/));
const kitchen=buildIt([sink]);
const topY=(x,z)=>kitchen.scene.body.filter((y,i,a)=>i%6===1&&Math.abs(a[i-1]-x)<.002&&Math.abs(a[i+1]-z)<.002);
assert.ok(topY(3.2,2.43).some(h=>h<.85&&h>.75),'cuba rebaixada');
assert.ok(kitchen.scene.body.some((y,i,a)=>i%6===1&&y>1.24&&y<1.32&&Math.abs(a[i-1]-3.2)<.02&&a[i+2]>220),'bica alta branca');
assert.ok(kitchen.data.walls.some(w=>Math.abs(w.w-2)<1e-5&&Math.abs(w.h-.9)<1e-5),'colisão da bancada');
console.log('OK · pia de pedra sob medida, cuba embutida e bica alta integrada');
