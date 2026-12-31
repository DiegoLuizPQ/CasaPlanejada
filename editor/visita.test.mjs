// Movimento em metros, com as malhas e os dados reais do catálogo.
import {strict as assert} from 'node:assert';
import {build} from 'esbuild';
const {outputFiles:[bundle]}=await build({write:false,bundle:true,format:'esm',
    stdin:{resolveDir:process.cwd(),contents:[
        'maquete','caminhada','esquadrias','volumes','symbols','acabamento'
    ].map(path=>'export * from "./'+path+'";').join('\n')}});
const {buildScene,world,simulation,advance,aim,toggle,catalog,marks,symbol}=await import(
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
console.log('OK · 20 tipos, folhas e vãos, colisão, mira, giro, pouso e portão na divisa');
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

// Teste de trajeto usando a mesma mira, ação, malha e colisões da visita.
// Duas faixas de 15 cm em contato. A abertura só existe no quarto norte.
const north={id:'n',x:150,y:150,w:3700,h:3000,index:0,name:'Quarto'};
const south={...north,id:'s',y:3450,index:1,name:'Sala'};
const door={id:'n',kind:'door',bath:false,side:'s',width:900,offset:1400};
function walkThrough(items,buildings){
    const land={name:'Antigo',measures:box(14000,14000),buildings};
    const copy=structuredClone({items,land});
    const data=world(),scene=buildScene(land,items,data),sim=simulation(scene,data);
    const step=(keys='',n=42)=>{
        let result;
        for(let i=0;i<n;i++) result=sim.update(1/30,new Set(keys));
        return result;
    };
    const start=(x=2,z=4.45,yaw=0)=>Object.assign(sim.cam,{x,z,y:1.735,yaw,pitch:0});
    start();
    assert.deepEqual({items,land},copy);
    return {data,scene,sim,start,step};
}
function pair(openings=[door],neighbor=south,wall=150){
    return walkThrough([{id:'a',name:'Casa',wall,measures:box(5400,6700),
        plan:[north,neighbor],openings}],[{id:'a',x:0,y:0}]);
}
function cross({data,sim,step,start},x=2){
    assert.equal(data.portals.length,1,'Uma esquadria física');
    assert.equal(sim.doors.length,1);
    start(x);
    step('w',35);
    assert.ok(sim.cam.z>3.3,'Fechada bloqueia');
    start(x);
    assert.match(step('',1).hint,/abrir/,'Mira pelo cômodo sem cadastro');
    sim.use();step();
    step('w');
    assert.ok(sim.cam.z<3,'Porta aberta libera o outro cômodo');
    start(x,.76,Math.PI); // Fora do arco do portão basculante
    assert.match(step('',1).hint,/fechar/);
    sim.use();step();step('w',60);
    assert.ok(sim.cam.z<3.3,'Fechada bloqueia na volta '+JSON.stringify([sim.doors[0].gap.kind,sim.doors[0].amount,sim.cam]));
    start(x,.76,Math.PI); // Fora do arco do portão basculante
    step('',1);sim.use();step();step('w',60);
    assert.ok(sim.cam.z>3.6,'Volta a pé');
}
cross(pair());
// Testar também a malha estática (triângulos). Atravessar uma parede
// invisível ou enxergar através de uma parede sólida são erros distintos.
function blocked(scene,x,y,z=3.3){
    const m=scene.body;
    for(let i=0;i<m.length;i+=18){
        const side=(a,b)=>(m[i+b]-m[i+a])*(y-m[i+a+1])-(m[i+b+1]-m[i+a+1])*(x-m[i+a]);
        const s=[side(0,6),side(6,12),side(12,0)];
        if(Math.abs(s[0]+s[1]+s[2])<1e-7) continue;
        if(s.some(d=>d<0)&&s.some(d=>d>0)) continue;
        if(Math.abs(m[i+2]-z)<.4) return true;
    }
    return false;
}
const mirror={...door,id:'s',side:'n'};
cross(pair([mirror]));
cross(pair([door,mirror]));
cross(pair([door],{...south,x:950,w:3400}));
cross(pair([door],{...south,y:3300})); // divisória única, eixos coincidentes
cross(pair([door],{...south,y:3350})); // sobreposição parcial de espessuras
cross(pair([door],{...south,y:3150},0)); // planta antiga sem espessura
cross(pair([{...door,offset:0}]),.6);
assert.deepEqual(pair([door,mirror]).scene.body,pair().scene.body);
const different={...mirror,width:700,offset:1500,kind:'tiltWindow'};
for(const list of [[door,different],[different,door]]){
    const fixture=pair(list);
    cross(fixture);
    assert.equal(fixture.data.portals[0].kind,'door');
    assert.equal(blocked(fixture.scene,2,1.75),false);
    assert.equal(blocked(fixture.scene,2,2.45),true);
}
{
    const moved=pair([{...door,offset:2400}]);
    cross(moved,3);
    for(const v of [moved,pair([])]){
        assert.ok(blocked(v.scene,2,1.7),'Repor parede após mover ou apagar');
        v.start();v.step('w');assert.ok(v.sim.cam.z>3.6);
    }
    assert.equal(pair([]).data.portals.length,0);
    const corridor=pair([door],{...south,y:3550});
    assert.ok(blocked(corridor.scene,2,1.7),'Não furar a parede do outro lado do espaço livre');
    const corner=pair([door],{...south,x:3850,w:1200});
    assert.ok(corner.data.portals[0].d<.151);
    assert.equal(blocked(corner.scene,4.55,1.7),true);
}
{
    const w=pair([{...door,kind:'slideWindow',width:1500,offset:1100}]);
    assert.equal(blocked(w.scene,2.35,1.65),false);
    for(const y of [.8,2.45]) assert.ok(blocked(w.scene,2.35,y),'Peitoril e verga');
    w.start(2.35); w.step('',1); w.sim.use(); w.step();
    w.step('w');assert.ok(w.sim.cam.z>3.6);
    w.sim.gravity(false);w.step('w',13);assert.ok(w.sim.cam.z<3);
    assert.equal(w.data.portals.length,1);
}
for(const kind of ['gateSection','gateRoll','gateSwing','gateSlide','gateLift']){
    cross(pair([{...door,kind,offset:450,width:2800}]));
}
for(const kind of ['passage','arch']){
    const v=pair([{...door,kind}]);v.step('w');
    assert.equal(v.sim.doors.length,0);
    assert.ok(v.sim.cam.z<3);
    assert.equal(blocked(v.scene,2,1.75),false);
}
{
    // Fachadas com espessuras diferentes e eixos locais girados.
    const a={id:'a',name:'Casa',measures:box(4000,3300),wall:150,plan:[north],openings:[door]};
    const b={id:'b',name:'Garagem',measures:box(3100,3600),wall:200};
    for(const angle of [0,90,180,270]){
        const result=walkThrough([a,b],[{id:'a',x:0,y:0},{id:'b',x:850,y:3300,angle}]);
        cross(result);
        assert.ok(Math.abs(result.data.portals[0].d-.35)<1e-6);
        assert.equal(blocked(result.scene,2,1.735),false);
    }
}
console.log('OK · travessia bilateral, malha, peitoril, verga, aberturas antigas, giros e fachadas parciais');
{
    // Mesmo encontro lateral com o prédio girado em relação ao lote.
    const room={id:'a',x:150,y:150,w:3000,h:3700,name:'A',index:0};
    const house={id:'c',name:'Casa',wall:150,measures:box(6600,4000),
        plan:[room,{...room,x:3450,id:'b',index:1}],
        openings:[{...door,id:'a',side:'e'}]};
    for(const angle of [0,37,90,180,270]){
        const {data,sim,scene,step}=walkThrough([house],[{id:'c',x:1000,y:1000,angle}]);
        const {x,z}=scene.homes[0],rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
        assert.equal(data.portals.length,1);
        Object.assign(sim.cam,{x:x+c,z:z+s,yaw:Math.PI/2-rad});
        assert.match(step('',1).hint,/abrir/);
        sim.use();step();step('w');
        assert.ok((sim.cam.x-x)*c+(sim.cam.z-z)*s<-.5,'Travessia lateral a '+angle+' graus');
    }
}
{
    const wide={...mirror,width:1100,offset:1300};
    const overlap=pair([wide,door]);
    assert.equal(overlap.data.portals.length,1);
    assert.ok(Math.abs(overlap.data.portals[0].w-1.01)<1e-6);
    assert.deepEqual(overlap.scene.body,pair([door,wide]).scene.body);
    cross(overlap);
    const adjacent=pair([door,{...mirror,offset:2300}]);
    assert.equal(adjacent.data.portals.length,2,'Vãos que só se tocam continuam distintos');
    const partial=pair([{...door,kind:'passage',offset:200,width:2500}],{...south,x:1250});
    assert.ok(!blocked(partial.scene,.9,1.6)&&!blocked(partial.scene,2,1.6));
    assert.ok(blocked(partial.scene,3.15,1.6),'Fim do recorte na parede comum');
}
console.log('OK · divisória lateral, giro livre, vãos vizinhos e larguras divergentes');

// 1.12.0. A passagem tem de funcionar mesmo quando não há um par de
// cadastros perfeitamente simétrico ou um único eixo físico na planta.
function setup(options={}){
    return walkThrough([{id:'a',name:'Sala e cozinha',wall:150,measures:box(4000,6700),
        plan:[north,south],openings:[door],...options}],[{id:'a',x:0,y:0}]);
}
for(const wall of [100,150,200]) for(const drift of [0,1,20,50]){
    for(const opening of [door,mirror]){
        const v=setup({wall,plan:[{...north,y:3150-north.h},{...south,y:3150+2*wall+drift}],openings:[opening]});
        cross(v);
    }
}
for(const offset of [950,1250,1500,1950]){
    const other={...mirror,kind:'passage',offset};
    for(const openings of [[other,door],[door,other]]){
        const v=setup({openings});
        assert.equal(v.data.portals.length,1);
        assert.ok(!blocked(v.scene,.15+offset/1000+.45,1.7));
        cross(v);
    }
}
for(const side of ['e','w']){
    const id=side==='e'?'a':'b';
    for(const angle of [0,37,90,180,270]){
        const a={...north,id:'a',w:3000,h:3700},b={...a,id:'b',x:3460};
        const obj={id:'c',name:'Casa',wall:150,plan:[a,b],measures:box(6610,4000),
            openings:[{...door,id,side}]};
        const {sim,step,scene}=walkThrough([obj],[{id:'c',x:1000,y:1000,angle}]);
        const {x,z}=scene.homes[0],rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
        Object.assign(sim.cam,{x:x+c,z:z+s,yaw:Math.PI/2-rad});
        step('w');assert.ok((sim.cam.x-x)*c+(sim.cam.z-z)*s>0);
        sim.use();step();step('w');assert.ok((sim.cam.x-x)*c+(sim.cam.z-z)*s<-.5);
    }
}
{
    const v=setup({plan:[north,{...south,w:1775},{...south,id:'r',x:2075,w:1775}]});
    v.start(2,2,Math.PI);v.step('',1);v.sim.use();v.step();v.step('w',36);
    assert.ok(v.sim.cam.z>3.7&&!blocked(v.scene,2,1.65),'Entrar no encontro em T');
    v.step('a',13);v.step('w',15);
    assert.ok(v.sim.cam.z>4.3,'Contornar a ponta do T');
    assert.ok(!v.sim.clear({x:2,y:1.7,z:5},false),'Divisória longe da passagem permanece');
}
console.log('OK · matriz norte/sul/leste/oeste, juntas, sobreposições e T');
{
    for(const height of [900,1100,1500]){
        const v=setup({skins:[{id:'n',side:'s',mode:'half',height}],openings:[{...door,kind:'passage'}]});
        assert.ok(!blocked(v.scene,1,.08+height/1000+.04)&&blocked(v.scene,1,.08+height/1000-.04));
        assert.ok(!blocked(v.scene,2,.7));
        v.start(1);v.step('w');assert.ok(v.sim.cam.z>3.55);
        v.start();v.step('w');assert.ok(v.sim.cam.z<3);
    }
    const v=setup({skins:[{id:'s',side:'n',mode:'glass'}],openings:[{...door,kind:'glassSlide',width:1600,offset:1050}]});
    assert.ok(v.scene.staticGlass>0&&v.scene.panes.length>v.scene.staticGlass&&v.scene.panes.every(Number.isFinite));
    assert.ok(!blocked(v.scene,.7,1.6),'Não há alvenaria atrás do vidro');
    v.start(.7);v.step('w');assert.ok(v.sim.cam.z>3.4);
    const {layer}=v.step('',1);
    assert.ok(layer.mesh.length/6>layer.glass,'Folha translúcida');
    cross(v);
    assert.ok(!v.sim.clear({x:3.3,y:1.5,z:3.3},true),'Vidro sólido mesmo em voo');
}
{
    const v=setup({canopy:true});
    assert.equal(v.sim.doors.length,0);assert.ok(v.scene.roof.length);
    assert.equal(v.data.walls.length,6,'Cantos e dois apoios intermediários');
    assert.ok(!v.sim.clear({x:.1,y:1.7,z:3.35},false));
    v.start(2,5.8,Math.PI);v.step('w');assert.ok(v.sim.cam.z>7);
    v.start(2,1);v.step('w');assert.ok(v.sim.cam.z>.2,'Muro inicial ligado');
    const original=v.step('',1).layer.mesh.length;
    v.sim.setFence(false);assert.equal(v.data.fence.length,0);
    assert.ok(v.step('',1).layer.mesh.length<original);
    v.step('w',15);assert.ok(v.sim.cam.z<0,'Sair pela divisa livre');
    v.step('s',20);assert.ok(v.sim.cam.z>.2,'Voltar sem colisão invisível');
    v.sim.setFence(true);v.step('w',15);assert.ok(v.sim.cam.z>.2);
    v.sim.setFence(false);v.step('w',20);v.sim.setFence(true);
    assert.ok(v.sim.cam.z>0&&v.sim.clear(v.sim.cam,false),'Religar do lado de fora');
}
console.log('OK · meia parede, passagem, vidro e porta de vidro, colunas, laje e muro');

for(const side of [door,mirror]){
    const slider={...side,kind:'slideDoor',width:800,offset:1450};
    const v=pair([slider]);
    assert.ok(v.scene.preview.length>0);
    cross(v);
    const shared=pair([side===door?mirror:door,{...side,kind:'slideDoor'}]);
    assert.equal(shared.data.portals[0].kind,'slideDoor');
    cross(shared);
}
console.log('OK · porta de correr de 80 cm e cadastro espelhado sem folha de giro duplicada');

// Troca de tipo mantém o vão e tira a área varrida do desenho.
for(const kind of ['door','slideDoor']){
    let arcs=0;
    const pen={line(){},swing(){arcs++},rect(){},pivot(){},dashed(){}};
    symbol(pen,kind,80,120,4,5);
    assert.equal(arcs,kind==='door'?1:0);
}
for(const opening of [door,mirror]){
    const skins=[{id:'n',side:'s',mode:'half',height:1100,counter:450}];
    for(const width of [900,1000,1200]){
        const openings=[{...opening,kind:'passage',width,offset:1850-width/2}];
        const segments=marks({skins,openings,wall:150},[north,south],{w:4000,h:6700});
        assert.equal(segments.length,2);
        assert.ok(segments.every(m=>m.depth===450&&Math.abs(m.y-3300)<.001));
        assert.equal(segments[1].x-segments[0].u,width,'vão preservado na planta');
        const v=setup({skins,openings});
        assert.equal(v.sim.clear({x:1,y:1.16,z:3.51},true),false,'borda do tampo');
        assert.equal(v.sim.clear({x:1,y:.8,z:3.59},true),true,'livre sob a borda');
        assert.equal(v.sim.clear({x:1,y:1.4,z:3.3},true),true,'livre acima do balcão');
        assert.ok(!blocked(v.scene,2,1.16),'sem pedra sobre a passagem');
        v.start(1);v.step('w');assert.ok(v.sim.cam.z>3.7);
        v.start(2.28);v.step('w');assert.equal(v.sim.cam.z<3,width>=1000,'a nova largura libera a borda');
    }
}
console.log('OK · balcão 2D e 3D, passagem própria ou do vizinho de 90 a 120 cm, colisão e porta sem arco');
