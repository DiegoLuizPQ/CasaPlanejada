// Movimento em metros, com as malhas e os dados reais do catálogo.
import {strict as assert} from 'node:assert';
import {build} from 'esbuild';
const {outputFiles:[bundle]}=await build({write:false,bundle:true,format:'esm',
    stdin:{resolveDir:process.cwd(),contents:[
        'maquete','caminhada','esquadrias','volumes','symbols'
    ].map(path=>'export * from "./'+path+'";').join('\n')}});
const {buildScene,world,simulation,advance,aim,toggle,catalog}=await import(
    'data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'));
const box=(width,depth)=>({width:{value:width},depth:{value:depth},setbacks:{}});
function site(kind,angle=0,edge=false){
    const house={id:'a',name:'Casa',measures:box(5000,4000),wall:150,plan:[],
        openings:[{kind,side:'n',id:'frame',bath:false,width:catalog[kind].width,offset:2500-catalog[kind].width/2}]};
    const land={name:'Lote',measures:box(12000,12000),buildings:[{id:'a',x:2000,y:edge?0:2000,angle}]};
    const data=world(),original=structuredClone({house,land});
    const scene=buildScene(land,[house],data);
    const sim=simulation(scene,data);
    sim.place(scene.homes[0].stops[0]);
    const eye=(x,z,y=1.735)=>Object.assign(sim.cam,{x,z,y,yaw:0,pitch:0});
    function step(keys='',frames=30){
        let out;
        for(let i=0;i<frames;i++) out=sim.update(1/30,new Set(keys));
        return out;
    }
    return {data,scene,sim,eye,step,unchanged:()=>assert.deepEqual({house,land},original)};
}
for(const kind of Object.keys(catalog)){
    const {data,eye,step,sim,unchanged}=site(kind),d=sim.doors[0];
    const p=eye(4.5,3.52,kind==='tiltWindow'?1.9:1.72);
    if(['passage','arch','hatch'].includes(kind)){
        assert.equal(d,undefined);
        step('w',40);
        assert.equal(sim.cam.z>2,kind==='hatch');
        continue;
    }
    assert.equal(sim.doors.length,1);
    assert.equal(d.gap.kind,kind);
    assert.equal(aim(data,[d],p,{x:0,y:0,z:-1}),d,kind);
    const closed=d.panels;
    const frame=step('',1);
    assert.ok(frame.layer.mesh.every(Number.isFinite));
    assert.match(frame.hint,kind==='fixedWindow'?/Sem abertura/:/abrir/);
    sim.use();
    if(kind==='fixedWindow'){
        assert.equal(d.open,false);
        assert.equal(sim.clear({x:4.5,y:1.7,z:2.075},true),false);
        continue;
    }
    step('',6);
    assert.ok(d.amount>0&&d.amount<1,kind);
    assert.notDeepEqual(d.panels,closed);
    step('',32);
    assert.equal(d.amount,1,kind);
    assert.match(step('',1).hint,/fechar/);
    if(catalog[kind].group!=='Janelas'){
        assert.ok(sim.clear({x:4.5,y:1.735,z:2.075},false),kind);
        step('w',35);
        assert.ok(sim.cam.z<2,kind+' deve liberar passagem');
        eye(4.5,3.52);
    }else{
        assert.ok(!sim.clear({x:4.5,y:1.735,z:2.075},false),'Peitoril '+kind);
    }
    step('',1);sim.use();step('',40);assert.equal(d.amount,0,kind);
    assert.equal(JSON.stringify(d.panels),JSON.stringify(closed));
    step('w',44);
    assert.ok(sim.cam.z>2.2,kind+' fechado deve bloquear');
    unchanged();
}
{
    const {sim,step,eye}=site('door');
    eye(4.5,3.2);
    step();sim.use();step();
    eye(4.5,2.075);step('',1);sim.use();step();
    assert.ok(sim.doors[0].open,'Não fechar sobre o usuário');
    eye(3,3.2);step('w',60);assert.ok(sim.cam.z>2.3,'Parede');
    eye(4.5,3.3);sim.gravity(false);step(' ',30);assert.ok(sim.cam.y>4);
    step('w',10);sim.gravity(true);step('',5);assert.ok(sim.cam.y>2);
    step();assert.ok(!sim.flying&&sim.clear(sim.cam,false));
    assert.ok(sim.cam.y<=1.74);
    sim.gravity(false);eye(3,2.075,6);
    sim.gravity(true);step();assert.ok(sim.clear(sim.cam,false),'Pouso perto da parede');
    sim.gravity(false);eye(-3,-2,5);sim.gravity(true);step();assert.ok(sim.clear(sim.cam,false),'Pouso fora do lote');
}
{
    const {sim,step,eye}=site('slideWindow');
    sim.gravity(false);eye(4.82,3,1.65);
    step('w',10);assert.ok(sim.cam.z>2.075);
    step();sim.use();step();step('w',9);assert.ok(sim.cam.z<2,'Voo por janela aberta');
}
{
    const {sim,step,eye,data}=site('gateSection',0,true);
    assert.equal(data.pads.length,1);
    eye(4.5,1.6);step();sim.use();step('',40);step('w',75);
    assert.ok(sim.cam.z<-.5&&sim.cam.z>=-1.56,'Portão na divisa');
    step('s',50);assert.ok(sim.cam.z>.2);
}
{
    const {data,sim}=site('door',37);
    const d=sim.doors[0],g=d.gap;
    const p={x:g.x-g.s,y:g.y,z:g.z+g.c};
    assert.equal(aim(data,[d],p,{x:g.s,y:0,z:-g.c}),d);
    assert.ok(!sim.clear(g,false));
    toggle(d,p);for(let i=0;i<40;i++) advance(d,1/30,p,false);
    assert.ok(sim.clear(g,false),'Giro arbitrário');
    assert.equal(aim({...data,walls:[{...g,x:g.x-g.s/2,z:g.z+g.c/2}]},[d],p,{x:g.s,y:0,z:-g.c}),undefined);
    assert.equal(aim(data,[d],{x:g.x-4*g.s,y:g.y,z:g.z+4*g.c},{x:g.s,y:0,z:-g.c}),undefined);
}
console.log('OK · 19 tipos, folhas e vãos, colisão, mira, giro, pouso e portão na divisa');
{
    const entrance={kind:'door',side:'s',offset:1000,width:900,bath:false,id:'frame'};
    const a={id:'a',name:'Casa',measures:box(3000,4000),wall:150,openings:[entrance]};
    const b={...a,id:'b',name:'Garagem',openings:[{...entrance,side:'n'}]};
    const data=world();
    const scene=buildScene({name:'Lote',measures:box(4000,9000),buildings:[
        {id:'a',x:0,y:0},{id:'b',x:0,y:4000}]},[a,b],data);
    const s=simulation(scene,data);
    assert.equal(s.doors.length,1);
    Object.assign(s.cam,{x:1.45,y:1.735,z:5.1,yaw:0,pitch:0});
    s.update(.03,new Set());s.use();
    for(let i=0;i<70;i++) s.update(1/30,new Set(i>20?'w':''));
    assert.ok(s.cam.z<3.7,'Ligação entre construções encostadas');
    console.log('OK · porta única entre casa e garagem');
}
