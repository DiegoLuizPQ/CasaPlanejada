import {installFixture} from './database.mjs';
// Teste local. Toda configuração, chave, sessão e identidade é temporária.
import {strict as assert} from 'node:assert';
import {spawn, execFileSync} from 'node:child_process';
import {createHash, generateKeyPairSync, sign} from 'node:crypto';
import {once} from 'node:events';
import {cpSync, readFileSync, writeFileSync, symlinkSync, mkdtempSync, rmSync} from 'node:fs';
import {createServer} from 'node:https';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const dir = mkdtempSync(tmpdir()+'/casa-test-');
const read = path => readFileSync(dir+'/'+path,'utf8');
const write = (path,data) => writeFileSync(dir+'/'+path,data);
const php = (...args) => execFileSync('php',args,{cwd:dir,stdio:'pipe'}).toString();
let provider, server;
try {
    for (const file of ['app','bin','public','VERSION.txt']) cpSync(repo+file,dir+'/'+file,{recursive:true});
    symlinkSync(repo+'vendor', dir+'/vendor', 'dir');
    execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
        '-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout','key','-out','cert'],{cwd:dir,stdio:'pipe'});
    const {privateKey,publicKey} = generateKeyPairSync('rsa',{modulusLength:2048});
    const jwk = {...publicKey.export({format:'jwk'}),alg:'RS256',use:'sig',kid:'local'};
    const encode = v => Buffer.from(JSON.stringify(v)).toString('base64url');
    let mode = '', flow, tokens = 0;
    let rotations = 0, signals = 0, refresh, deadline;
    const epoch = () => Math.floor(Date.now()/1000);
    const lifetime = () => ({token_type:'Bearer',expires_in:300,refresh_token:refresh,
        session_expires_at:epoch()+43200,idle_deadline:deadline});
    provider = createServer({cert:read('cert'),key:read('key')},async (req,res)=>{
        res.setHeader('Content-Type','application/json');
        function send(value,status=200) {res.statusCode=status;res.end(JSON.stringify(value));}
        switch(req.url) {
        case '/oidc/module.php/oidc/.well-known/openid-configuration':
            return send({issuer,scopes_supported:['goootech:session'],grant_types_supported:['refresh_token'],authorization_endpoint:issuer+'/login',token_endpoint:issuer+'/token',
                jwks_uri:issuer+'/keys',userinfo_endpoint:issuer+'/me'});
        case '/oidc/module.php/quati/avatar':
            assert.equal(req.headers.authorization,'Bearer token.local');
            if (mode==='missing') return send({},404);
            if (mode==='old') return send({},403);
            if (mode==='bad-type') return send({},200);
            res.setHeader('Content-Type','image/jpeg');
            if (mode==='large') return res.end(Buffer.alloc(1048577));
            if (mode==='bad-image') return res.end('invalid');
            return res.end(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAGAAYABAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AJAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//2Q==','base64'));
        case '/keys': return send({keys:[jwk]});
        case '/token': {
            tokens++;
            let body = '';
            for await (const part of req) body += part;
            const form = Object.fromEntries(new URLSearchParams(body));
            assert.equal(form.client_secret,undefined);
            assert.equal(req.headers.authorization,'Basic '+Buffer.from(config.client+':'+config.secret).toString('base64'));
            assert.equal(form.client_id,config.client);
            if (form.grant_type === 'refresh_token') {
                assert.equal(form.refresh_token,refresh);
                rotations++;
                if (mode==='invalid-refresh') return send({},400);
                refresh = 'rotated-'+rotations;
                return send({access_token:'token.local',...lifetime()});
            }
            assert.equal(form.grant_type,'authorization_code');
            assert.equal(form.code,'ok');
            assert.equal(form.redirect_uri,flow.redirect_uri);
            assert.equal(createHash('sha256').update(form.code_verifier).digest('base64url'),flow.code_challenge);
            const now = Math.floor(Date.now()/1000);
            const claims = {iss:issuer,sub:'identidade',aud:config.client,iat:now,exp:now+300,nonce:flow.nonce};
            claims.at_hash = createHash('sha256').update('token.local').digest().subarray(0,16).toString('base64url');
            if (mode === 'at_hash') claims.at_hash = 'divergente';
            if (mode === 'expired') claims.exp = now-1;
            if (['nonce','iss','aud'].includes(mode)) claims[mode] = 'outro';
            const data = encode({alg:'RS256',kid:'local'})+'.'+encode(claims);
            const signature = sign('RSA-SHA256',Buffer.from(mode==='signature'?'outro':data),privateKey);
            refresh = 'initial-secret';
            deadline = epoch()+3600;
            return send({id_token:data+'.'+signature.toString('base64url'),access_token:'token.local',
                ...lifetime()});
        }
        case '/oidc/module.php/quati/activity-challenge':
        case '/oidc/module.php/quati/activity': {
            let body = '';
            for await (const part of req) body += part;
            assert.equal(req.headers.authorization,'Basic '+Buffer.from(config.client+':'+config.secret).toString('base64'));
            const form = new URLSearchParams(body);
            assert.equal(form.get('access_token'),'token.local');
            if (req.url.endsWith('-challenge')) return send({challenge:'f'.repeat(64)});
            assert.equal(form.get('challenge'),'f'.repeat(64));
            signals++;
            deadline = epoch()+3600;
            return send({idle_deadline:deadline});
        }
        case '/me':
            assert.equal(req.headers.authorization,'Bearer token.local');
            if (mode==='revoked') return send({},401);
            if (mode==='unavailable') return send({},503);
            return send({name:'Ana <Lima>', email:'ana@example.test',email_verified:mode!=='unverified',
                sub:mode==='sub'?'outra':'identidade'});
        default: return send({},404);
        }
    });
    provider.listen(0,'127.0.0.1');
    await once(provider,'listening');
    const issuer = 'https://127.0.0.1:'+provider.address().port;
    server = spawn('php',['-d','curl.cainfo='+dir+'/cert','-d','session.save_path='+dir,
        '-S','127.0.0.1:0','-t','public'],{cwd:dir,env:{...process.env,CASA_KEYS_TEST:dir,NO_PROXY:'127.0.0.1',no_proxy:'127.0.0.1'}});
    const [message] = await once(server.stderr,'data');
    const base = String(message).match(/http:\/\/127.0.0.1:\d+/)?.[0];
    assert.ok(base,'Falha ao iniciar servidor PHP isolado');
    server.stderr.resume();
    const origin = base.replace('http:','https:');
    php('bin/configurar.php',origin);
    installFixture(dir,'--install');
    const hash = php('-r', "require 'app/Menu.php'; echo MenuQuati::HTML;");
    const menuPath = process.env.QUATI_MENU || repo+'var/menu-'+hash+'.html';
    const html = readFileSync(menuPath);
    assert.equal(createHash('sha256').update(html).digest('hex'), hash);
    write('var/menu-'+hash+'.html',html);
    const config = JSON.parse(read('var/config.json'));
    write('var/config.json',JSON.stringify({...config,issuer}));
    assert.throws(()=>php('bin/configurar.php',origin));
    assert.equal(JSON.parse(read('var/client.json')).redirect_uris[0],origin+'/oidc/callback.php');
    let cookie = '';
    async function get(path,body) {
        const res = await fetch(base+path,{redirect:'manual',headers:{Cookie:cookie},
            ...(body?{method:'POST',body:new URLSearchParams(body)}:{})});
        const updated = res.headers.get('set-cookie');
        if (updated) {
            assert.match(updated,/secure; HttpOnly; SameSite=Lax/i);
            cookie = updated.split(';')[0];
        }
        assert.match(res.headers.get('cache-control') || '',/no-store/);
        return {status:res.status,text:await res.text(),next:res.headers.get('location')};
    }
    async function login(fault='') {
        mode = fault;
        const start = await get('/entrar.php');
        assert.ok(start.next.startsWith(issuer+'/login?'), 'Descoberta local falhou');
        flow = Object.fromEntries(new URL(start.next).searchParams);
        assert.equal(flow.code_challenge_method,'S256');
        assert.equal(flow.scope,'openid email profile goootech:avatar goootech:session');
        assert.equal(flow.redirect_uri,origin+'/oidc/callback.php');
        const original = cookie;
        const callback = '/oidc/callback.php?code=ok&state='+(fault==='state'?'erro':flow.state);
        assert.equal((await get(callback)).next,'/');
        assert.notEqual(cookie,original);
        const page = (await get('/')).text;
        if (fault) {
            assert.doesNotMatch(page,/ana@example|name="csrf"/);
            toast(page,'error');
        } else {
            assert.match(page,/ana@example.test/);
            assert.match(page,/Ana &lt;Lima&gt;/);
            assert.doesNotMatch(page,/token\.local/);
        }
        return {page,callback};
    }
    function toast(html, kind, message) {
        assert.ok(html.includes('class="toast" data-kind="'+kind+'"'));
        const role = ['warning','error'].includes(kind) ? 'alert' : 'status';
        assert.ok(html.includes('class="toast-text" role="'+role+'"'));
        assert.ok(html.includes('aria-label="Fechar aviso"'));
        assert.ok(!html.includes('wrap notice'));
        if (message) assert.ok(html.includes(message));
    }
    const initial = (await get('/')).text;
    assert.ok(!initial.includes('class="toast"'));
    assert.doesNotMatch(initial,/data-account-menu/);
    assert.equal((await get('/foto.php')).status,401);
    const version = read('VERSION.txt').trim();
    for (const name of ['site.css','site.js','casa.webp','logo.svg','favicon.svg','manifest.php']) {
        assert.ok(initial.includes(name+'?v='+version));
    }
    assert.equal((await get('/sair.php')).status,403);
    await login('state');
    assert.equal(tokens,0);
    for (const fault of ['nonce','aud','iss','expired','signature','at_hash','sub','unverified']) await login(fault);
    console.log('OK · CSRF, state, nonce, destinatário, emissor, expiração, assinatura, perfil e e-mail');
    const {page,callback} = await login();
    assert.match(page,/data-account-menu/);
    assert.match(page,/Ana &lt;Lima&gt;/);
    assert.doesNotMatch(page,/Ana <Lima>/);
    assert.equal((page.match(/data-account-menu/g)||[]).length,1);
    write('var/menu-'+hash+'.html','<script>alterado()</script>');
    const safePage = (await get('/')).text;
    assert.doesNotMatch(safePage,/alterado\(\)|data-account-menu/);
    assert.match(safePage,/action="\/sair.php"/);
    write('var/menu-'+hash+'.html',html);
    assert.ok(page.includes('https://quati.goootech.net/conta?secao=perfil'));
    assert.equal((await get('/foto.php?user=other')).status,400);
    assert.equal((await get('/foto.php')).status,200);
    for (mode of ['missing','old','bad-type','bad-image','large']) {
        assert.equal((await get('/foto.php')).status,204);
        assert.match((await get('/')).text,/data-account-menu/);
    }
    mode = '';
    console.log('OK · menu, foto privada, ausência, permissão, tamanho e formato');
    const csrf = page.match(/name="csrf" value="([^"]+)"/)[1];
    const setAuth = args => php('-d','session.save_path='+dir,'-r',
        'session_id($argv[1]); session_start(); foreach(json_decode($argv[2],true) as $k=>$v) $_SESSION["auth"][$k]=$v; session_write_close();',
        cookie.split('=')[1],JSON.stringify(args));
    assert.doesNotMatch(page,/initial-secret/);
    assert.equal((await get('/estado.php',{csrf:'invalid'})).status,403);
    setAuth({expires:epoch()-3240,idle:epoch()+60,refreshUntil:epoch()+60});
    deadline = epoch()+60;
    assert.ok(JSON.parse((await get('/estado.php')).text).login);
    assert.equal(rotations,0);
    assert.equal(signals,0);
    const renewed = JSON.parse((await get('/estado.php',{csrf})).text);
    assert.ok(renewed.remaining>=3598 && renewed.remaining<=3600);
    assert.equal(rotations,1);
    assert.equal(signals,1);
    await get('/estado.php');
    assert.equal(signals,1);
    console.log('OK · retorno aos 59 min, rotação, CSRF e consulta passiva');
    const create = {action:'create',name:'Casa <A>',description:'"Teste" & sol',csrf};
    const invalid = await get('/',{...create,csrf:'invalid'});
    assert.equal(invalid.status,403);
    toast(invalid.text,'error','Sessão inválida');
    assert.doesNotMatch(invalid.text,/ana@example|name="csrf"/);
    assert.equal((await get('/',create)).next,'/');
    const list = (await get('/')).text;
    toast(list,'success','Projeto criado.');
    assert.ok(!(await get('/')).text.includes('class="toast"'));
    assert.match(list,/Casa &lt;A&gt;/);
    assert.match(list,/&quot;Teste&quot; &amp; sol/);
    const id = list.match(/data-id="([a-f0-9]{32})"/)[1];
    const target='/?projeto='+id+'&area=house';
    const inside=(await get(target)).text;
    assert.match(inside,/Anotações/);
    assert.match(inside,/<details id="note-panel">/);
    const note={id,csrf,action:'note',section:'house',revision:'1',note:'Casa <privada> 🏡'};
    assert.equal((await get(target,note)).next,target);
    assert.match((await get(target)).text,/Casa &lt;privada&gt; 🏡/);
    const landPage=(await get('/?projeto='+id+'&area=land')).text;
    assert.doesNotMatch(landPage,/privada|data-demo-tour|data-example/);
    assert.equal((landPage.match(/<dialog id="tour"/g)??[]).length,1);
    assert.doesNotMatch(inside,/data-demo-tour|data-example|<dialog id="tour"/);
    assert.equal((await get(target,{...note,csrf:'bad'})).status,403);
    await get(target,{...note,note:'invasão'});
    toast((await get(target)).text,'warning','já foi excluído');
    const edit = {id,revision:'2',csrf,action:'edit',name:'Casa do campo'};
    setAuth({sub:'outra'});
    mode='sub';
    assert.doesNotMatch((await get('/')).text,/Casa &lt;A&gt;/);
    assert.equal((await get(target)).next,'/');
    await get(target,{...note,revision:'2',note:'Outra conta'});
    assert.equal((await get(target)).next,'/');
    for (const action of ['edit','delete']) {
        await get('/',{...edit,action});
        toast((await get('/')).text,'warning','já foi excluído');
    }
    setAuth({sub:'identidade'});
    mode='';
    await get('/',edit);
    const edited = (await get('/')).text;
    assert.match(edited,/Casa do campo/);
    assert.match((await get(target)).text,/Casa &lt;privada&gt; 🏡/);
    console.log('OK · abertura, notas por área, revisão, isolamento, CSRF e preservação das notas');
    toast(edited,'success','Projeto atualizado.');
    await get('/',{...edit,action:'delete'});
    toast((await get('/')).text,'warning','já foi excluído');
    const plan={mode:'workspace',action:'plan',id,csrf,section:'house',kind:'house',op:'create',
        label:'Modelo <A>',width:'7',depth:'12',area:'84'};
    let revision='3';
    async function save(values,expected=200) {
        const response=await get('/',{...plan,revision,...values});
        assert.equal(response.status,expected);
        if (expected!==200) return;
        const doc=JSON.parse(response.text);
        assert.equal(Number(doc.revision),Number(revision)+1);
        revision=doc.revision;
        return doc;
    }
    const signalsBefore=signals;
    await save({csrf:'falha'},403);
    await save({width:'7,0001'},422);
    await save({width:'1e3'},422);
    await save({widthMode:'range',widthMin:'9',widthMax:'3'},422);
    await save({width:'7,001'},422);
    const house=(await save({})).houses[0];
    await save({revision:'3'},409);
    const room={kind:'room',house:house.id,type:'Quarto',label:'Quarto',quantity:'3',
        widthMode:'range',widthMin:'2,80',widthMax:'3,20',width:'3',depth:'3,00',
        areaMode:'range',areaMin:'9',areaMax:'11',area:''};
    await save({...room,width:'2,80'},422);
    await save({...room,quantity:'21'},422);
    await save({...room,house:'f'.repeat(32)},409);
    const rooms=(await save(room)).houses[0].rooms;
    assert.equal(rooms.length,3);
    assert.equal(new Set(rooms.map(r=>r.id)).size,3);
    assert.equal(rooms[0].measures.area.min,9000000);
    assert.equal(rooms[0].measures.width.max,3200);
    await save({...room,op:'edit',item:rooms[0].id,type:'Suíte',label:'Suíte principal'});
    await save({...room,op:'delete',item:rooms[1].id});
    const restored=await save({op:'restore',previous:'6'});
    assert.equal(restored.houses[0].rooms.length,3);
    assert.equal(restored.houses[0].rooms[0].type,'Suíte');
    const lot={kind:'land',section:'land',label:'Lote A',width:'10',depth:'20',area:'200',
        left:'1',right:'1',front:'3',back:'2'};
    await save({...lot,left:'9'},422);
    const land=(await save(lot)).lands[0];
    assert.equal(land.measures.setbacks.front,3000);
    await save({...lot,op:'edit',item:land.id,front:'0'});
    await save({...lot,op:'delete',item:land.id});
    await save({op:'create',label:'Segunda casa',width:'',depth:'',area:''});
    await save({op:'edit',item:house.id,label:'Casa reformada'});
    assert.equal(signals,signalsBefore);
    const state=await save({action:'note',note:'Lista protegida'});
    assert.equal(state.houses.length,2);
    assert.equal(state.houses[0].rooms.length,3);
    assert.equal(signals,signalsBefore);
    setAuth({sub:'outra'});
    mode='sub';
    await save({op:'delete',item:house.id},409);
    setAuth({sub:'identidade'});
    mode='';
    const after=await save({op:'delete',item:house.id});
    assert.equal(after.houses.length,1);
    assert.equal(after.history.length,12);
    await save({basis:'inválida'},422);
    const dimensions={basis:'sides',width:'3,50',depth:'4,00',area:'7'};
    const sample=(await save(dimensions)).houses.at(-1);
    assert.equal(sample.measures.width.value*sample.measures.depth.value,14000000);
    assert.equal(sample.measures.area.value,null);
    const freeArea={basis:'area',op:'edit',item:sample.id,area:'14'};
    const free=(await save(freeArea)).houses.at(-1).measures;
    assert.equal(free.area.value,14000000);
    assert.equal(free.width.value,null);
    assert.equal(free.depth.value,null);
    await save({...room,basis:'both',house:sample.id,width:'2,8'},422);
    const flex={...room,basis:'area',house:sample.id};
    await save(flex,422); // 3 × 9 m² em uma casa de 14 m²
    const single=(await save({...flex,quantity:'1'})).houses.at(-1).rooms[0];
    const roomArea=single.measures;
    assert.equal(roomArea.width.min,null);
    assert.equal(roomArea.area.min,9000000);
    await save({...freeArea,area:'8,999999'},422);
    await save({...flex,quantity:'1',areaMode:'fixed',area:'5,000001'},422);
    const full=await save({...flex,quantity:'1',areaMode:'fixed',area:'5'});
    assert.equal(full.houses.at(-1).rooms.length,2);
    const replacement={...flex,op:'edit',item:single.id,areaMode:'fixed'};
    await save({...replacement,area:'9,000001'},422);
    await save({...replacement,area:'9'});
    await save({...replacement,op:'delete'});
    await save({...freeArea,areaMode:'range',areaMin:'5',areaMax:'10',area:''});
    await save({...flex,basis:'sides',widthMode:'fixed',width:'1,001',depth:'5',quantity:'1'},422);
    await save({...flex,basis:'sides',widthMode:'fixed',width:'1',depth:'5',quantity:'1'});
    await save({...freeArea,areaMode:'range',areaMin:'5',areaMax:'12',area:'9'},422);
    await save({...freeArea,basis:'sides',width:'2',depth:'4,999'},422);
    await save({...freeArea,basis:'sides',width:'2',depth:'5'});
    await save({...flex,house:state.houses[1].id,quantity:'1',areaMode:'fixed',area:'20'});
    console.log('OK · lotação, limites exatos, 1 mm² a mais, edição, exclusão, quantidade e casas independentes');
    const lotSides=(await save({...lot,basis:'sides',area:'1'})).lands[0].measures;
    assert.equal(lotSides.area.value,null);
    assert.equal(lotSides.setbacks.front,3000);
    console.log('OK · lados, área livre, limites combinados e exclusão dos campos inativos');
    console.log('OK · projetos cifrados, faixas, suíte, recuos, duplicação, histórico, conflito e gravação sem atividade');
    const house2d=(await save({basis:'sides',width:'10',depth:'8',area:''})).houses.at(-1);
    const create2d={...room,basis:'sides',house:house2d.id,quantity:'2',widthMode:'fixed',width:'3',depth:'4'};
    const [one,two]=(await save(create2d)).houses.at(-1).rooms;
    const first={id:one.id,x:0,y:0,turn:false},second={id:two.id,x:3000,y:0,turn:true};
    const board=(places,wall=0,sizes=[])=>({op:'layout',house:house2d.id,layout:JSON.stringify({places,wall,sizes})});
    const prior=revision;
    assert.deepEqual((await save(board([first,second]))).houses.at(-1).layout.places,[first,second]);
    await save({...board([]),revision:prior},409);
    for(const places of [[first,{...second,x:2999}],[{...first,x:7001}],[first,first],
        [{...second,id:rooms[0].id}],[{...first,y:-1}],[{...first,x:0.1}],[{...first,turn:1}]])
        await save(board(places),422);
    await save(board([],501),422);
    await save(board([{...first,x:100,y:100},{...second,x:3199,y:100}],100),422);
    const pair=[{...first,x:100,y:100},{...second,x:3200,y:100}];
    await save(board(pair,100));
    const resized={id:first.id,width:2850,depth:4000};
    await save(board(pair,100,[resized]),422);
    await save(board(pair,100,[{...resized,unlock:true,width:20000}]),422);
    const changed=(await save(board(pair,100,[{...resized,unlock:true}]))).houses.at(-1);
    assert.equal(changed.rooms[0].measures.width.value,2850);
    assert.deepEqual(changed.layout.places,pair);
    const afterEdit=(await save({...create2d,op:'edit',item:first.id,width:'4'})).houses.at(-1);
    assert.deepEqual(afterEdit.layout.places,[pair[1]]);
    const afterDelete=(await save({...create2d,op:'delete',item:second.id})).houses.at(-1);
    assert.deepEqual(afterDelete.layout.places,[]);
    console.log('OK · planta 2D, revisão, rotação, limites, paredes, dimensões, edição e remoção');
    const demoHouse=(await save({basis:'sides',width:'10',depth:'8',area:''})).houses.at(-1);
    const standardBlocks=[
        ['Quarto',0,0,3000,3500],['Quarto',3000,0,3000,3500],['Suíte',6000,0,4000,3500],
        ['Corredor',0,3500,10000,1000],['Cozinha',0,4500,3000,3500],
        ['Sala',3000,4500,5000,3500],['Banheiro',8000,4500,2000,3500]
    ].map(([type,x,y,w,h])=>({type,x,y,w,h}));
    const bath={x:2500,y:0,w:1500,h:2300};
    standardBlocks[2].bath=bath;
    const template={op:'standard',house:demoHouse.id,template:JSON.stringify(standardBlocks)};
    await save({...template,template:'{}'},422);
    await save({...template,template:template.template.replace('"x":2500','"x":2501')},422);
    await save({...template,template:template.template.replace('"y":3500','"y":3499')},422);
    await save({action:'note',house:demoHouse.id,note:'Original'});
    const standard=(await save(template)).houses.at(-1);
    assert.equal(standard.note,'Original');
    assert.equal(standard.rooms.length,7);
    assert.equal(standard.layout.places.length,7);
    assert.deepEqual(standard.rooms[2].bath,bath);
    assert.equal(standard.rooms.filter(r=>r.type==='Banheiro').length,1);
    await save(template,422);
    const copied=(await save({...template,copy:'1'})).houses;
    assert.deepEqual(copied.at(-2),standard);
    assert.notEqual(copied.at(-1).id,standard.id);
    assert.equal(copied.at(-1).note,undefined);
    const suiteID=standard.rooms[2].id;
    const layoutBath=(bathMoves,sizes=[])=>({op:'layout',house:standard.id,
        layout:JSON.stringify({...standard.layout,bathMoves,sizes})});
    const moveBath={id:suiteID,x:50,y:1200};
    await save(layoutBath([{...moveBath,y:1201}]),422);
    await save(layoutBath([{...moveBath,id:standard.rooms[1].id}]),422);
    await save(layoutBath([{...moveBath,id:copied.at(-1).rooms[2].id}]),422);
    await save(layoutBath([moveBath,moveBath]),422);
    await save(layoutBath([],[{id:suiteID,width:3500,depth:3500,unlock:true}]),422);
    const movedBath=(await save(layoutBath([moveBath]))).houses.at(-2);
    assert.equal(movedBath.rooms[2].bath.y,1200);
    assert.deepEqual(movedBath.layout,standard.layout);
    const newBath={id:suiteID,x:250,y:100,w:1750,h:1800};
    for(const patch of [{w:0},{h:-2},{x:-1},{w:1.5},{h:'1800'},{w:undefined},{h:null},
        {x:0,y:0,w:4000,h:3500},{x:2251},{y:1701},{id:standard.rooms[1].id}])
        await save(layoutBath([{...newBath,...patch}]),422);
    const resizedBath=(await save(layoutBath([newBath]))).houses.at(-2);
    assert.deepEqual(resizedBath.rooms[2].bath,{x:250,y:100,w:1750,h:1800});
    assert.deepEqual(resizedBath.rooms[2].measures,standard.rooms[2].measures);
    assert.deepEqual(resizedBath.layout,standard.layout);
    assert.equal(resizedBath.rooms.length,7);
    const legacy=(await save(layoutBath([moveBath]))).houses.at(-2);
    assert.deepEqual(legacy.rooms[2].bath,{x:50,y:1200,w:1750,h:1800});
    const spare=(await save({basis:'sides',width:'9',depth:'9',area:''})).houses.at(-1);
    const addBath={...create2d,house:spare.id,type:'Suíte',quantity:'1',width:'4',depth:'4',
        label:'Suíte',bath:JSON.stringify(bath),placement:JSON.stringify({new:[{x:1000,y:0,turn:true}]})};
    await save({...addBath,type:'Sala'},422);
    await save({...addBath,bath:JSON.stringify({...bath,w:4000,h:4000,x:0})},422);
    await save({...addBath,bath:JSON.stringify({...bath,x:1.1})},422);
    await save({...addBath,placement:'{"new":[]}'},422);
    const placedSuite=(await save(addBath)).houses.at(-1);
    assert.equal(placedSuite.layout.places[0].turn,true);
    await save(addBath,422);
    const corridor={...addBath,bath:'',label:'Corredor',type:'Corredor',width:'8',depth:'1',
        placement:JSON.stringify({new:[{x:0,y:4000,turn:false}]})};
    const withHall=(await save(corridor)).houses.at(-1);
    assert.equal(withHall.layout.places.length,2);
    assert.deepEqual(withHall.layout.places[0],placedSuite.layout.places[0]);
    assert.deepEqual(withHall.rooms[0].bath,bath);
    const piece={id:withHall.rooms[0].id,bath:true,kind:'tank',x:100,y:200,w:380,d:640,z:780,q:1};
    const fixed=(fixtures,section='house')=>({op:'layout',section,house:spare.id,
        layout:JSON.stringify({...withHall.layout,fixtures})});
    for(const change of [{bath:1},{kind:'other'},{id:suiteID},{x:-1},{y:4000},{q:4},{z:2700},{d:0},{w:'380'}])
        await save(fixed([{...piece,...change}]),422);
    const granite={...piece,kind:'granite',w:1000,d:600,z:900};
    await save(fixed([{...granite,d:250}]),422);
    assert.deepEqual((await save(fixed([granite]))).houses.at(-1).layout.fixtures,[granite]);
    const box={...piece,kind:'corner',w:800,d:800,z:1900};
    for(const invalid of [{...piece,slider:true},{...box,slider:1},{...box,slider:true,w:500}])
        await save(fixed([invalid]),422);
    const cabin={...box,kind:'cabin'};
    for(const invalid of [{...cabin,slider:true},{...cabin,w:699},{...cabin,d:499},{...cabin,z:999}])
        await save(fixed([invalid]),422);
    for(const entry of [box,{...box,slider:true},cabin,{...cabin,kind:'cabinLeft'},box]){
        assert.deepEqual((await save(fixed([entry]))).houses.at(-1).layout.fixtures,[entry]);
        assert.deepEqual((await save(fixed(undefined,'land'))).houses.at(-1).floor.fixtures,[entry]);
    }
    await save(fixed(Array(101).fill(piece)),422);
    assert.deepEqual((await save(fixed([piece]))).houses.at(-1).layout.fixtures,[piece]);
    assert.deepEqual((await save(fixed(undefined,'land'))).houses.at(-1).floor.fixtures,[piece]);
    assert.equal((await save(fixed([]))).houses.at(-1).layout.fixtures,undefined);
    const door={id:withHall.rooms[0].id,bath:false,kind:'door',side:'n',offset:100,width:800};
    const windowBath={...door,bath:true,kind:'window',width:1000};
    const apertures=openings=>({op:'layout',house:spare.id,layout:JSON.stringify({...withHall.layout,openings})});
    for(const patch of [{width:0},{width:3901},{width:900.1},{offset:-1},{side:'x'},{kind:'other'},
        {id:'a'.repeat(32)},{id:suiteID},{bath:'false'},{bath:true,width:1500}])
        await save(apertures([{...door,...patch}]),422);
    await save(apertures([door,{...door,offset:899}]),422);
    const passage={...door,kind:'passage',offset:1700,width:1000};
    await save(apertures([door,{...passage,offset:899}]),422);
    await save(apertures([{...passage,offset:3999}]),422);
    const openList=[door,windowBath,{...door,offset:900,kind:'window'},passage];
    assert.deepEqual((await save(apertures(openList))).houses.at(-1).layout.openings,openList);
    assert.deepEqual((await save(apertures(undefined))).houses.at(-1).layout.openings,openList);
    await save(apertures(Array(601).fill(door)),422);
    console.log('OK · portas, janelas, passagens, paredes, banheiro, dimensões e vínculo com a construção');
    const projectLot=(await save({...lot,section:'study',width:'25',depth:'20',area:'',basis:'sides'})).lands.at(-1);
    const annex={buildingType:'Ateliê',label:'Pintura',basis:'sides',width:'5',depth:'3',area:''};
    await save({...annex,buildingType:'   '},422);
    const studio=(await save(annex)).houses.at(-1);
    assert.equal(studio.buildingType,'Ateliê');
    const localNote={action:'note',house:studio.id,note:'Só do ateliê <texto>'};
    const noteState=await save(localNote);
    assert.equal(noteState.houses.at(-1).note,localNote.note);
    assert.equal(noteState.houses.at(-2).note,undefined);
    await save({...localNote,house:'f'.repeat(32)},409);
    await save({...localNote,house:spare.id,section:'land'},422);
    await save({...localNote,note:'x'.repeat(4001)},422);
    await save({...localNote,house:spare.id,note:'Outro prédio'});
    const editedStudio=await save({...annex,op:'edit',item:studio.id,label:'Garagem'});
    assert.equal(editedStudio.houses.at(-2).note,'Outro prédio');
    assert.equal(editedStudio.houses.at(-1).note,localNote.note);
    const legacyNotes=(await get(target)).text;
    assert.match(legacyNotes,/Lista protegida/);
    assert(!legacyNotes.includes('Só do ateliê <texto>'));
    for(const section of ['land','study']) {
        const otherArea=(await get('/?projeto='+id+'&area='+section)).text;
        assert(!otherArea.includes('Outro prédio') && !otherArea.includes('Outro pr\\u00e9dio'));
    }
    await save({...localNote,note:''});
    const rolled=await save({op:'restore',previous:editedStudio.revision});
    assert.equal(rolled.houses.at(-1).note,localNote.note);
    assert.equal(rolled.houses.at(-2).note,'Outro prédio');
    console.log('OK · notas antigas, por construção, limites, renomeação, histórico e isolamento');

    const gate={...door,id:'frame',kind:'gateLift',width:2600,offset:200};
    const boundary=openings=>({op:'layout',house:studio.id,layout:JSON.stringify({wall:0,places:[],openings})});
    await save(boundary([{...gate,bath:true}]),422);
    await save(boundary([{...gate,kind:'constructor'}]),422);
    await save(boundary([{...gate,offset:2401}]),422);
    await save(boundary([gate,{...gate,kind:'passage',offset:2500,width:500}]),422);
    const finish=(options,section='house')=>({...boundary([]),section,layout:JSON.stringify({
        wall:150,places:[],openings:[{...gate,kind:'glassSlide'}],...options})});
    const half={id:'frame',side:'w',mode:'half',height:1100};
    const skins=[{...half,counter:400},{id:'frame',side:'e',mode:'glass'}];
    for(const skins of [[{...half,counter:199}],[{...half,counter:1001}],[{...half,mode:'glass',counter:400}],[half,half],[{...half,height:2010}],[{...half,height:100}],
        [{...half,side:'z'}],[{...half,id:'unknown'}],[{...half,mode:'unknown'}]])
        await save(finish({skins}),422);
    await save(finish({canopy:'false'}),422);
    const styled=(await save(finish({skins,canopy:true},'land'))).houses.at(-1).floor;
    assert.deepEqual(styled.skins,skins);assert.equal(styled.canopy,true);
    assert.equal(styled.openings[0].kind,'glassSlide');
    assert.deepEqual((await save(boundary([]))).houses.at(-1).layout.skins,skins);
    await save(finish({skins:[],canopy:false},'land'));
    console.log('OK · acabamentos, vidro, cobertura, validação e cliente legado');
    const catalog=JSON.parse(read('app/openings.json'));
    assert.equal(Object.keys(catalog).length,20);
    const samples=Object.keys(catalog).map((kind,i)=>({...gate,kind,offset:i*250,width:250}));
    const outer=(await save(boundary(samples))).houses.at(-1);
    assert.deepEqual(outer.layout.openings,samples);
    assert.deepEqual(outer.rooms,[]);
    await save({...annex,op:'edit',item:studio.id,width:'3'},422);
    const changedGate=(await save(boundary([{...gate,kind:'gateSection',side:'e'}]))).houses.at(-1);
    assert.equal(changedGate.layout.openings[0].kind,'gateSection');
    assert.equal(changedGate.note,localNote.note);
    assert.equal((await save(boundary([]))).houses.at(-1).layout.openings,undefined);
    console.log('OK · catálogo completo, limites, colisão e contorno sem cômodos');
    const mainBlock={id:spare.id,x:0,y:0,turn:false},outbuilding={id:studio.id,x:9000,y:0,turn:true};
    const site=places=>({op:'site',section:'study',land:projectLot.id,places:JSON.stringify(places)});
    for(const patch of [{x:8999},{x:20001},{y:10001},{id:spare.id},{id:door.id},{x:2.3},{turn:1}])
        await save(site([mainBlock,{...outbuilding,...patch}]),422);
    const pairSite=[mainBlock,outbuilding];
    const siteState=await save(site(pairSite));
    assert.deepEqual(siteState.lands.at(-1).buildings,pairSite);
    assert.deepEqual(siteState.houses.at(-2).layout.openings,openList);
    await save({...annex,op:'edit',item:studio.id,depth:'15'},422);
    await save({...lot,op:'edit',item:projectLot.id},422);
    await save({op:'delete',item:studio.id});
    await save(localNote,409);
    assert.deepEqual((await save({...site([mainBlock])})).lands.at(-1).buildings,[mainBlock]);
    const implant=(boundary,places)=>({op:'implant',section:'land',land:projectLot.id,implant:JSON.stringify({boundary,places})});
    await save({action:'note',section:'study',note:'Implantação anterior'});
    const oldLot=await save(implant(null,[mainBlock]));
    assert.equal(oldLot.studyNote,'Implantação anterior');
    assert.deepEqual(oldLot.lands.at(-1).buildings,[mainBlock]);
    assert(!oldLot.houses.some(h=>h.rooms || h.note || h.layout));
    const view=oldLot.houses.find(h=>h.id===spare.id).floor;
    assert.equal(view.saved,true);
    assert.equal(view.parts.length,2);
    assert.equal(view.parts[0].turn,true);
    assert.deepEqual(view.parts[0].bath,bath);
    assert.deepEqual(view.openings,openList);
    assert(!view.parts.some(r=>r.measures || r.note));
    assert.deepEqual(view.parts.map(r=>[r.name,r.x,r.y]),[['Suíte',1000,0],['Corredor',0,4000]]);
    const renamedHall=await save({...corridor,op:'edit',item:withHall.rooms[1].id,label:'Circulação',section:'land'});
    assert.equal(renamedHall.houses.find(h=>h.id===spare.id).floor.parts[1].name,'Circulação');
    assert.deepEqual(renamedHall.lands,oldLot.lands);
    console.log('OK · planta no terreno acompanha a revisão sem copiar cômodos para a implantação');
    const updated=await save({action:'note',section:'land',scope:'study',note:'Implantação revisada'});
    assert.equal(updated.studyNote,'Implantação revisada');
    const notch=[[0,0,0],[2000,0,0],[2000,5000,0],[3000,5000,0],[3000,0,0],[25000,0,0],[25000,20000,0],[0,20000,0]];
    await save(implant(notch,[mainBlock]),422);
    await save(implant([[0,0,0],[9000,9500,0],[9500,0,0],[0,9000,0]],[]),422);
    await save(implant(Array(65).fill([0,0,0]),[]),422);
    const polygon=[[0,0,1000],[25000,0,0],[22000,20000,0],[0,20000,0]];
    const angled={...mainBlock,x:3500,y:1000,angle:35};
    for(const fields of [{y:999},{angle:360},{angle:1.5},{turn:true},{x:18000}])
        await save(implant(polygon,[{...angled,...fields}]),422);
    await save(implant([[0,0,null],...polygon.slice(1)],[angled]),422);
    const placed=await save(implant(polygon,[angled]));
    assert.deepEqual(placed.lands.at(-1).buildings,[angled]);
    assert.deepEqual(placed.lands.at(-1).boundary,polygon);
    await save(site([]),422);
    const renamed=await save({...lot,op:'edit',item:projectLot.id,label:'Divisas'});
    assert.deepEqual(renamed.lands.at(-1),{...placed.lands.at(-1),name:'Divisas'});
    const oldAgain=await save({op:'restore',section:'land',previous:String(oldLot.revision)});
    assert.deepEqual(oldAgain.lands.at(-1),oldLot.lands.at(-1));
    assert.equal(oldAgain.studyNote,'Implantação anterior');
    console.log('OK · implantação, recuos, giros, notas do Encaixe e restauração do terreno original');
    const partial=(await save({...lot,basis:'sides',width:'20',depth:'25',area:'',left:'',right:'',back:''})).lands.at(-1);
    const fillGaps=(points,places)=>({...implant(points,places),land:partial.id});
    const edges=[[0,0,1500],[20000,0,500],[20000,25000,3000],[0,25000,1000]];
    const absolute={...mainBlock,x:1000,y:1500};
    await save(fillGaps(edges,[{...absolute,x:999}]),422);
    const completed=(await save(fillGaps(edges,[absolute]))).lands.at(-1);
    assert.equal(completed.boundary,undefined);
    assert.deepEqual(completed.measures.setbacks,{front:3000,left:1000,right:500,back:1500});
    assert.deepEqual(completed.buildings,[mainBlock]);
    const irregular=(await save({...lot,basis:'sides',width:'20',depth:'25',area:'',left:''})).lands.at(-1);
    const skewed=[[0,0,2000],[19000,0,1000],...edges.slice(2)];
    const drawn=(await save({...implant(skewed,[{...absolute,y:2000}]),land:irregular.id})).lands.at(-1);
    assert.deepEqual(drawn.boundary,skewed);
    console.log('OK · inserção com recuos pendentes, origem retangular e divisas irregulares');
    console.log('OK · tipos personalizados, várias construções, giro, recuos e colisões');
    console.log('OK · planta padrão completa, cópia, banheiro interno, corredor, posicionamento e validações');
    await get('/',{...edit,action:'delete',revision});
    const removed = (await get('/')).text;
    assert.match(removed,/Nenhum projeto ainda/);
    toast(removed,'success','Projeto excluído.');
    for (const name of ['  ','a'.repeat(101)]) {
        await get('/',{...create,name});
        const rejected = (await get('/')).text;
        assert.match(rejected,/Nenhum projeto ainda/);
        toast(rejected,'warning');
    }
    console.log('OK · CRUD, isolamento entre contas, concorrência, limites e escape HTML');
    const forbidden = await get('/sair.php',{csrf:'errado'});
    assert.equal(forbidden.status,403);
    toast(forbidden.text,'error');
    assert.equal((await get('/sair.php',{csrf})).next,'/');
    toast((await get('/')).text,'info','Você saiu do CasaPlanejada');
    assert.ok(!(await get('/')).text.includes('class="toast"'));
    console.log('OK · toasts de projeto, conflito, validação, erro e saída, sem repetição');
    const before = tokens;
    await get(callback);
    assert.equal(tokens,before);
    assert.doesNotMatch((await get('/')).text,/ana@example/);
    console.log('OK · Code + PKCE, perfil, rotação da sessão, saída e reuso do retorno');
    for (const failure of ['revoked','unavailable','timeout','absolute','invalid-refresh']) {
        await login();
        mode = failure;
        const id = cookie.split('=')[1];
        if (failure==='invalid-refresh') {
            setAuth({expires:epoch()-1});
            assert.doesNotMatch((await get('/')).text,/ana@example/);
            continue;
        }
        const key = failure==='timeout'?'idle':failure==='absolute'?'absolute':'checked';
        php('-d','session.save_path='+dir,'-r','session_id($argv[1]); session_start(); $_SESSION["auth"][$argv[2]]=0; session_write_close();',id,key);
        assert.equal(JSON.parse((await get('/estado.php')).text).login,'');
        assert.doesNotMatch((await get('/')).text,/ana@example/);
    }
    const fresh = (await login()).page.match(/name="csrf" value="([^"]+)"/)[1];
    setAuth({idle:epoch()});
    assert.equal(JSON.parse((await get('/estado.php',{csrf:fresh})).text).login,'');
    toast((await get('/')).text,'warning','Sua sessão expirou');
    const fresh2 = (await login()).page.match(/name="csrf" value="([^"]+)"/)[1];
    mode='revoked';
    await get('/',{...create,csrf:fresh2});
    assert.doesNotMatch((await get('/')).text,/ana@example/);
    assert.match((await login()).page,/Nenhum projeto ainda/);
    write('VERSION.txt','99.0.1');
    assert.equal(JSON.parse((await get('/estado.php')).text).version,'99.0.1');
    assert.match((await get('/fontes.php')).text,/woff2\?v=99.0.1/);
    assert.match((await get('/manifest.php')).text,/png\?v=99.0.1/);
    console.log('OK · revogação, indisponibilidade, sessão expirada e atualização da versão');
} finally {
    if (server) server.kill();
    if (provider) provider.close();
    rmSync(dir,{recursive:true,force:true});
}
