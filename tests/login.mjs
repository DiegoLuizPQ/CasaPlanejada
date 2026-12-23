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
    provider = createServer({cert:read('cert'),key:read('key')},async (req,res)=>{
        res.setHeader('Content-Type','application/json');
        function send(value,status=200) {res.statusCode=status;res.end(JSON.stringify(value));}
        switch(req.url) {
        case '/oidc/module.php/oidc/.well-known/openid-configuration':
            return send({issuer,authorization_endpoint:issuer+'/login',token_endpoint:issuer+'/token',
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
            return send({id_token:data+'.'+signature.toString('base64url'),access_token:'token.local',
                token_type:'Bearer',expires_in:300});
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
        '-S','127.0.0.1:0','-t','public'],{cwd:dir,env:{...process.env,NO_PROXY:'127.0.0.1',no_proxy:'127.0.0.1'}});
    const [message] = await once(server.stderr,'data');
    const base = String(message).match(/http:\/\/127.0.0.1:\d+/)?.[0];
    assert.ok(base,'Falha ao iniciar servidor PHP isolado');
    server.stderr.resume();
    const origin = base.replace('http:','https:');
    php('bin/configurar.php',origin);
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
        assert.equal(flow.scope,'openid email profile goootech:avatar');
        assert.equal(flow.redirect_uri,origin+'/oidc/callback.php');
        const original = cookie;
        const callback = '/oidc/callback.php?code=ok&state='+(fault==='state'?'erro':flow.state);
        assert.equal((await get(callback)).next,'/');
        assert.notEqual(cookie,original);
        const page = (await get('/')).text;
        if (fault) {
            assert.doesNotMatch(page,/ana@example|name="csrf"/);
            assert.match(page,/role="status"/);
        } else {
            assert.match(page,/ana@example.test/);
            assert.match(page,/Ana &lt;Lima&gt;/);
            assert.doesNotMatch(page,/token\.local/);
        }
        return {page,callback};
    }
    const initial = (await get('/')).text;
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
    assert.equal((await get('/sair.php',{csrf:'errado'})).status,403);
    assert.equal((await get('/sair.php',{csrf})).next,'/');
    const before = tokens;
    await get(callback);
    assert.equal(tokens,before);
    assert.doesNotMatch((await get('/')).text,/ana@example/);
    console.log('OK · Code + PKCE, perfil, rotação da sessão, saída e reuso do retorno');
    for (const failure of ['revoked','unavailable','timeout']) {
        await login();
        mode = failure;
        const id = cookie.split('=')[1];
        const key = failure==='timeout'?'expires':'checked';
        php('-d','session.save_path='+dir,'-r','session_id($argv[1]); session_start(); $_SESSION["auth"][$argv[2]]=0; session_write_close();',id,key);
        assert.equal(JSON.parse((await get('/estado.php')).text).login,'');
        assert.doesNotMatch((await get('/')).text,/ana@example/);
    }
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
