// Teste local do pacote compilado. Requer Playwright e Chromium.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const read=file=>readFileSync(__dirname+'/../'+file,'utf8');
const dialog=read('app/workspace-view.php').match(/<dialog id="tour"[\s\S]*?<\/dialog>/)[0].replace(/<\?=.*?\?>/,'');
async function check(browser,mode){
    const page=await browser.newPage({viewport:{width:1050,height:720}});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
        const path=new URL(route.request().url()).pathname;
        if(path==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/site.css">'+dialog});
        if(['/site.css','/visita.js'].includes(path)) return route.fulfill({contentType:path.endsWith('.js')?'application/javascript':'text/css',body:read('public/assets'+path)});
        return route.abort();
    });
    await page.goto('https://localhost/');
    await page.evaluate(async mode=>{
        const {visit}=await import('/visita.js');
        const d=document.querySelector('dialog');
        const controller=new AbortController();
        d.addEventListener('cancel',e=>{e.preventDefault();d.close();controller.abort();});
        window.calls=[];
        if(mode!=='native'){
            let lock=null,full=null;
            Object.defineProperty(document,'pointerLockElement',{get:()=>lock});
            Object.defineProperty(document,'fullscreenElement',{get:()=>full});
            const send=name=>queueMicrotask(()=>document.dispatchEvent(new Event(name)));
            Element.prototype.requestPointerLock=function(){
                calls.push('lock');
                if(mode==='denied') return Promise.reject(Error('denied'));
                lock=this;send('pointerlockchange');
            };
            document.exitPointerLock=()=>{lock=null;send('pointerlockchange');};
            Element.prototype.requestFullscreen=async function(){
                calls.push('full');
                if(mode==='denied'||mode==='no-full') throw Error('denied');
                full=this;send('fullscreenchange');
            };
            document.exitFullscreen=async()=>{full=null;send('fullscreenchange');};
        }
        d.showModal();
        const measures=(w,h)=>({width:{value:w},depth:{value:h},setbacks:{}});
        if((mode==='shared'||mode==='glass')){
            const room={x:150,w:3700,h:3000};
            visit(d,{name:'Lote',measures:measures(8000,9000),buildings:[{id:'a',x:0,y:0}]},[
                {id:'a',name:'Casa',measures:measures(4000,6600),wall:150,
                    skins:mode==='glass'?[{id:'n',side:'s',mode:'glass'}]:[],
                    plan:[{...room,id:'s',name:'Sala',index:0,y:3450},{...room,id:'n',name:'Quarto',index:1,y:150}],
                    openings:[{id:'n',bath:false,side:'s',offset:2100,width:900,kind:mode==='glass'?'glassSlide':'door'},
                        {id:'n',bath:false,side:'n',offset:1900,width:1300,kind:'fixedWindow'}]}],controller.signal);
            return;
        }
        visit(d,{name:'Lote',measures:measures(9000,11000),buildings:[{id:'a',x:2300,y:2200}]},[
            {id:'a',name:'Casa',measures:measures(2600,3000),wall:150,openings:[
                {id:'frame',bath:false,side:'n',offset:230,width:1550,kind:'doubleDoor'},
                {id:'frame',bath:false,side:'e',offset:700,width:1400,kind:'slideWindow'}]}],controller.signal);
    },mode);
    const wait=ms=>page.waitForTimeout(ms);
    const snap=async()=>{await wait(230);return page.locator('canvas').screenshot();};
    const shot=async name=>{if(process.env.VISIT_SHOTS) await page.screenshot({path:process.env.VISIT_SHOTS+'/'+name+'.png'});};
    const status=()=>page.evaluate(()=>[!!document.pointerLockElement,!!document.fullscreenElement]);
    await page.click('#tour-roof');await page.click('#tour-more');
    await page.mouse.move(500,400);await page.mouse.down();await page.mouse.move(535,412);await page.mouse.up();
    const before=await snap();
    await page.click('#tour-mode');await page.waitForSelector('#tour-state');
    await wait(260);
    console.log(mode,'mouse / tela cheia',await status());
    if((mode==='shared'||mode==='glass')){
        // A câmera começa na sala. Centralizar no vão cadastrado só no quarto.
        await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousemove',{
            movementX:Math.round(Math.atan2(3700,3000)/.0026),movementY:-46})));
        const hint=text=>page.waitForFunction(s=>document.querySelector('#tour-target').textContent.includes(s),text);
        await hint('abrir');
        if(mode==='glass'){
            await hint('Porta de vidro de correr');
            await shot('glass-closed');
        }
        await page.keyboard.down('w');await wait(1900);await page.keyboard.up('w');
        await hint('abrir');
        await page.keyboard.press('e');await hint('fechar');await wait(750);
        await page.keyboard.down('w');
        // A janela fixa da outra extremidade só entra no alcance dentro do quarto.
        await hint('Sem abertura');await page.keyboard.up('w');
        await shot(mode);assert.deepEqual(errors,[]);
        console.log(mode,'OK · pacote compilado, porta fechada, E e travessia a pé da sala ao quarto');
        await page.close();return;
    }
    if(mode!=='native'){
        assert.deepEqual(await page.evaluate(()=>window.calls),['lock','full']);
        assert.deepEqual(await status(),[mode==='mock',mode==='mock']);
    }
    await shot(mode);
    if(mode==='mock'){
        const prev=await snap();
        await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousemove',{movementX:210,movementY:-10})));
        assert.ok(!(await snap()).equals(prev));
        await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousemove',{movementX:-24,movementY:10})));
    }
    if(mode==='denied'||mode==='no-full'){
        const prev=await snap();
        await page.mouse.move(410,400);await page.mouse.down();await page.mouse.move(480,390);await page.mouse.up();
        assert.ok(!(await snap()).equals(prev));
        await page.mouse.down();await page.mouse.move(503,400);await page.mouse.up();
    }
    if(mode!=='native'){
        await wait(200);await page.waitForFunction(()=>document.querySelector('#tour-target').textContent.includes('abrir'));
        await page.keyboard.press('e');await wait(900);
        await shot('open');
        assert.match(await page.textContent('#tour-target'),/fechar/);
        if(mode==='mock') await page.evaluate(()=>document.querySelector('canvas').click());
        else await page.mouse.click(510,349);await wait(850);
        assert.match(await page.textContent('#tour-target'),/abrir/);
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector('#tour-resume');await shot('pause');
    assert.ok(await page.locator('dialog[open]').count());
    assert.ok(await page.isChecked('#tour-fence'));
    await page.uncheck('#tour-fence');
    await page.uncheck('#tour-gravity');await page.click('#tour-resume');
    await page.waitForFunction(()=>document.querySelector('#tour-state').textContent==='Voo livre');
    await page.keyboard.down('Space');await wait(900);await page.keyboard.up('Space');await wait(190);
    if(mode==='mock') await page.evaluate(()=>document.exitPointerLock());
    else await page.keyboard.press('Escape');
    await page.waitForSelector('#tour-resume');
    assert.ok(!await page.isChecked('#tour-fence'));
    await page.check('#tour-fence');
    await page.check('#tour-gravity');await page.click('#tour-resume');
    await page.waitForFunction(()=>document.querySelector('#tour-state').textContent==='A pé');
    if(mode==='mock') await page.evaluate(()=>document.exitFullscreen());
    else await page.keyboard.press('Escape');
    await page.click('#tour-exit');await wait(350);
    assert.deepEqual(await status(),[false,false]);
    assert.equal(await page.locator('dialog[open]').count(),1);
    assert.ok(before.equals(await snap()),'O enquadramento original deve voltar sem alteração');
    await page.keyboard.press('Escape');await page.waitForSelector('dialog',{state:'hidden'});
    assert.deepEqual(errors,[]);
    console.log('OK ·',mode,'pausa, retomada, voo, pouso e câmera restaurada');
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-gpu']});
    try{for(const mode of ['shared','glass','mock','denied','no-full','native']) await check(browser,mode);}
    finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
