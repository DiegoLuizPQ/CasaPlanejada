// Executar com Node, Playwright, Chromium e PHP. Não usa conta, cofre nem banco de dados.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {join}=require('node:path');

async function check(browser,origin,touch) {
    const page=await browser.newPage({viewport:touch?{width:390,height:800}:{width:1050,height:720},
        isMobile:touch,hasTouch:touch});
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin!==origin || req.method()!=='GET' ||
            !/^\/(?:assets\/[^/]+|fontes\.php|favicon\.ico|manifest\.php|estado\.php)?$/.test(url.pathname)){
            errors.push(req.method()+' '+url.pathname);
            return route.abort();
        }
        requests.push(url.pathname);
        return route.continue();
    });
    // Mesmo com parâmetros de projeto na URL a visita sempre usa a casa de exemplo.
    await page.goto(origin+'/?area=land&projeto='+'a'.repeat(32)+'&construcao=outra');
    const canvas=page.locator('#tour-view canvas');
    const open=page.locator('.sample-controls [data-demo-tour]');
    const close=page.locator('#tour-close');
    const mode=page.locator('#tour-mode');
    const moduleCount=()=>requests.filter(p=>p==='/assets/visita.js').length;
    assert.equal(await page.locator('#planner,[data-model],[name=csrf],form.notes').count(),0);
    assert.equal(await page.locator('html').getAttribute('data-login'),'');
    const login=page.locator('header a[href="/entrar.php"]');
    assert.ok(await login.isVisible());
    assert.equal((await login.innerText()).trim(),'Entrar');
    assert.equal(await page.locator('.hero a[href="/entrar.php"]').count(),0);
    await open.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const controls=page.locator('.sample-controls button');
    assert.deepEqual(await controls.allInnerTexts().then(texts=>texts.map(t=>t.trim())),
        ['Terreno','Planta 2D','Testar em 3D']);
    for (const width of touch?[320,360,375,390]:[768,1050,1440,1050]) {
        await page.setViewportSize({width,height:touch?800:720});
        const aligned=await controls.evaluateAll(buttons=>{
            const box=buttons[0].closest('.sample').getBoundingClientRect();
            const rects=buttons.map(b=>b.getBoundingClientRect());
            return rects.every((r,i)=>r.height>=44 && Math.abs(r.top-rects[0].top)<1 &&
                r.left>=box.left && r.right<=box.right && (!i || r.left>=rects[i-1].right) &&
                buttons[i].scrollWidth<=buttons[i].clientWidth+1);
        });
        assert.ok(aligned,'Controles em uma linha dentro do exemplo em '+width+'px');
    }
    const tabs=page.locator('.sample-controls [aria-pressed]');
    assert.equal(await tabs.count(),2);
    await tabs.nth(1).click();
    await tabs.first().click();
    assert.equal(await tabs.first().getAttribute('aria-pressed'),'true');
    await tabs.nth(1).click();
    assert.equal(moduleCount(),0);
    if(touch) await open.tap(); else await open.click();
    await canvas.waitFor();
    assert.equal(moduleCount(),1);
    assert.deepEqual(await page.locator('#tour-place option').allTextContents(),
        ['Todo o terreno','Casa','Lazer','Academia','Garagem']);
    assert.equal(await page.locator('#tour-title').textContent(),'Casa de exemplo');
    await page.click('#tour-more');
    await page.click('#tour-roof');
    assert.equal(await page.getAttribute('#tour-roof','aria-pressed'),'true');
    await mode.click();
    if(touch) {
        await page.locator('#tour-walk').waitFor();
        assert.equal(await page.locator('#tour-room option:checked').textContent(),'Sala e jantar');
        await page.locator('[data-step=w]').tap();
        await page.selectOption('#tour-place',{label:'Academia'});
        await mode.tap();
        await page.setViewportSize({width:800,height:390});
        assert.equal(await page.locator('#tour-room option:checked').textContent(),'Academia');
        await mode.tap();
    } else {
        await page.waitForSelector('#tour[data-fps]');
        assert.equal(await page.locator('header').isVisible(),false);
        await page.keyboard.down('w');
        await page.keyboard.up('w');
        await page.keyboard.press('Escape');
        await page.waitForSelector('#tour-resume');
        assert.equal(await page.locator('#tour-stop option:checked').textContent(),'Sala e jantar');
        await page.click('#tour-exit');
    }
    await close.click();
    assert.equal(await canvas.count(),0);
    assert.equal(await page.locator('header').isVisible(),true);
    assert.equal(await page.locator('.sample [aria-pressed=true]').textContent(),'Planta 2D');
    assert.equal(await open.getAttribute('aria-pressed'),null);
    assert.equal(await tabs.count(),2);
    await page.locator('.demo-invite [data-demo-tour]').click();
    await canvas.waitFor();
    assert.equal(await page.getAttribute('#tour-roof','aria-pressed'),'false');
    assert.equal(await page.locator('#tour-place').inputValue(),'0');
    assert.equal(moduleCount(),1);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#tour',{state:'hidden'});
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(errors,[]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.close();
    console.log('OK · visita pública, isolamento, entrada e reabertura · '+(touch?'toque':'PC'));
}

async function interrupted(browser,origin){
    const page=await browser.newPage();
    let fail=false,release;
    const wait=new Promise(resolve=>{release=resolve;});
    await page.route('**/assets/visita.js*',async route=>{
        if(fail) return route.abort();
        await wait;
        return route.continue();
    });
    await page.goto(origin);
    const pending=page.waitForRequest(r=>r.url().includes('/assets/visita.js'));
    await page.click('.sample-controls [data-demo-tour]');
    await pending;
    await page.click('#tour-close');
    const done=page.waitForResponse(r=>r.url().includes('/assets/visita.js'));
    release();await done;
    await page.click('.sample-controls [data-demo-tour]');
    await page.waitForSelector('#tour-view canvas');
    assert.equal(await page.locator('#tour-view canvas').count(),1);
    await page.click('#tour-close');
    fail=true;
    await page.reload();
    await page.click('.sample-controls [data-demo-tour]');
    await page.getByText('Não foi possível abrir o 3D.',{exact:false}).waitFor();
    await page.click('#tour-close');
    assert.ok(await page.locator('header a[href="/entrar.php"]').isVisible());
    await page.close();
    console.log('OK · fechar durante a importação e voltar após falha de rede');
}

(async()=>{
    const php=spawn('php',['-S','127.0.0.1:0','-t',join(__dirname,'../public')],{stdio:['ignore','ignore','pipe']});
    let browser;
    try{
        const origin=await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(new Error('Servidor PHP indisponível')),15000);
            timer.unref();
            php.once('error',reject);
            php.once('exit',()=>reject(new Error('Servidor PHP encerrado')));
            php.stderr.on('data',chunk=>{
                const url=chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
                if(url){clearTimeout(timer);resolve(url[0]);}
            });
        });
        browser=await chromium.launch({executablePath:process.env.CHROMIUM});
        await check(browser,origin,false);
        await check(browser,origin,true);
        await interrupted(browser,origin);
    }finally{php.kill();await browser?.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
