// HTTPS isolado para simular uma resposta antiga e uma divergência persistente.
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { createServer } from 'node:https';
import { once } from 'node:events';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(tmpdir()+'/casa-deploy-');
const root = fileURLToPath(new URL('../',import.meta.url));
const file = path => readFileSync(dir+'/'+path,'utf8');
let server;
try {
    for (const path of ['VERSION.txt','bin','public/assets']) cpSync(root+path,dir+'/'+path,{recursive:true});
    const version = file('VERSION.txt').trim();
    const pathFor=(ext,name='site')=>'/assets/'+name+'.'+createHash('sha256').update(file('public/assets/'+name+'.'+ext)).digest('hex')+'.'+ext;
    const css=pathFor('css'), js=pathFor('js'), editor=pathFor('js','editor'), visit=pathFor('js','visita');
    const links='<link rel="stylesheet" href="'+css+'"><script defer src="'+js+'"></script>';
    let compressed=0, plain=0;
    execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1',
        '-addext','subjectAltName=IP:127.0.0.1','-keyout','key','-out','cert'],{cwd:dir,stdio:'pipe'});
    let mode='transient', hits=0;
    server = createServer({key:file('key'),cert:file('cert')}, (req,res)=>{
        const url=new URL(req.url,origin);
        const fresh=url.searchParams.has('deploy');
        if (fresh) assert.match(req.headers['cache-control'],/no-cache/);
        if (url.pathname==='/' && !fresh) hits++;
        const old=!fresh && (mode==='persistent' || mode==='transient' && hits===1);
        const value=old?'1.0.1':version;
        res.setHeader('X-App-Version',value);
        res.setHeader('X-Cache',old?'HIT':'MISS');
        res.setHeader('Set-Cookie','internal=test_private; Secure');
        switch (url.pathname) {
        case '/': return res.end('<html lang="pt-BR" data-version="'+value+'">'+
            (mode==='wrong-link'?links.replace(css,'/assets/site.css?v='+value):links));
        case '/estado.php': res.setHeader('X-Projects-Ready','1'); return res.end(JSON.stringify({version:value,login:''}));
        case css: case js: case editor: case visit: {
            const isCSS=url.pathname===css;
            const ext=isCSS?'css':'js';
            let content=file(url.pathname===visit?'public/assets/visita.js':url.pathname===editor?'public/assets/editor.js':'public/assets/site.'+ext);
            if(mode==='stale-visit' && url.pathname===visit) content='old';
            if(mode==='stale-editor' && url.pathname===editor) content='old';
            res.setHeader('Content-Type',isCSS?'text/css; charset=utf-8':'application/javascript');
            if (mode==='wrong-mime' && isCSS) res.setHeader('Content-Type','text/html');
            if (mode==='stale-css' && !fresh && isCSS) content='old';
            if (mode==='stale-js' && !isCSS) content='old';
            if (!fresh && req.headers['accept-encoding'].includes('gzip')) {
                compressed++;
                res.setHeader('Content-Encoding','gzip');
                return res.end(gzipSync(content));
            }
            plain++;
            return res.end(content);
        }
        case '/foto.php': res.statusCode=mode==='exposed'?200:401;return res.end();
        case '/entrar.php': {
            const query=new URLSearchParams({client_id:'casaplanejada-web',redirect_uri:origin+'/oidc/callback.php',
                response_type:'code',scope:'openid email profile goootech:avatar goootech:session',code_challenge_method:'S256',
                state:'test_private',nonce:'test_private',code_challenge:'test_private'});
            res.writeHead(303,{Location:'https://quati.goootech.net/oidc/module.php/oidc/authorization?'+query});
            return res.end();
        }
        default: res.writeHead(404); return res.end();
        }
    });
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const origin='https://127.0.0.1:'+server.address().port;
    // A cópia de teste só pode consultar o servidor local. Nenhum redirecionamento é seguido.
    const source=file('bin/testar-site.php');
    assert.ok(source.includes("const SITE = 'https://casaplanejada.goootech.net';"));
    writeFileSync(dir+'/bin/testar-site.php',source.replace('https://casaplanejada.goootech.net',origin)
        .replaceAll('sleep($delay);','usleep(5000);'));
    async function run(arg='--publicacao') {
        const result=await promisify(execFile)('php',['-d','curl.cainfo='+dir+'/cert','bin/testar-site.php',arg],
            {cwd:dir,env:{...process.env,NO_PROXY:'127.0.0.1',no_proxy:'127.0.0.1'}}).catch(error=>error);
        assert.doesNotMatch(result.stdout+result.stderr,/test_private/);
        return result;
    }
    let result=await run();
    assert.equal(result.code??0,0,result.stderr);
    assert.match(result.stdout,/corpo=1\.0\.1.*cache=HIT/);
    assert.equal(hits,3);
    assert.ok(compressed>0 && plain>0);
    assert.equal((await run('--recursos')).code??0,0);
    for (mode of ['stale-css','stale-js','stale-editor','stale-visit','wrong-mime']) {
        result=await run('--recursos');
        assert.equal(result.code,1);
        assert.match(result.stdout,/DIVERGENTE/);
        assert.match(result.stdout,/ASSET site.js/);
        assert.match(result.stdout,/ASSET editor.js/);
        assert.match(result.stdout,/ASSET visita.js/);
        assert.match(result.stdout,/ASSET site.css/);
        assert.match(result.stderr,/Recursos não confirmados/);
    }
    mode='wrong-link';
    result=await run();
    assert.equal(result.code,1);
    assert.match(result.stdout,/HTML normal não aponta/);
    console.log('OK · gzip, identity, CSS e JS divergentes, MIME e HTML desatualizado');
    mode='persistent'; hits=0;
    result=await run();
    assert.equal(result.code,1);
    assert.match(result.stderr,/Publicação não confirmada/);
    assert.ok(hits>1);
    mode='exposed'; hits=0;
    result=await run();
    assert.equal(result.code,1);
    assert.match(result.stderr,/foto\.php/);
    assert.equal(hits,1);
    console.log('OK · atraso transitório, versão antiga persistente, foto exposta e sigilo dos diagnósticos');
} finally {
    if (server) server.close();
    rmSync(dir,{recursive:true,force:true});
}
