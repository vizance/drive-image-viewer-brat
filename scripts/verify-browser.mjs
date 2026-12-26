// Offline acceptance on bundled code. Obsidian UI, credentials and network are synthetic.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';
const require=createRequire(import.meta.url),pw=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fixture=(await build({entryPoints:['scripts/host-fixture.js'],bundle:true,format:'iife',write:false})).outputFiles[0].text;
const {name:pluginName}=JSON.parse(await readFile('manifest.json','utf8'));
const bundle=await readFile('main.js','utf8'),styles=await readFile('styles.css','utf8');
assert(!/\p{Script=Han}/u.test(bundle+styles), 'English release still includes Chinese UI text');
assert(!/iPhone(?! or iPad)/.test(bundle), 'Interface text names iPhone without iPad');
const offline='https://drive-preview.invalid/demo',synthetic='https://drive.google.com/file/d/ExampleDriveId0000001/view?usp=sharing';
const shots=process.env.SCREENSHOTS_DIR;
if(shots)await mkdir(shots,{recursive:true});
const chrome=':root{--background-primary:white;--background-secondary:#f6f6f6;--text-normal:#272729;--text-muted:#515255;--text-error:#aa3838;--radius-m:10px;--font-ui-medium:15px;--background-modifier-border:#d7d7db;--text-accent:#6554b9}*{box-sizing:border-box}body{margin:0;color:var(--text-normal);font:16px/1.55 system-ui,sans-serif} main{margin:0 auto;max-width:750px;padding:20px} h2{font-size:18px;margin:0 0 18px;padding-bottom:14px;border-bottom:1px solid #eee}h3{font-size:17px} code{font-size:13px;background:#f4f4f6;padding:5px;border-radius:6px}input,button{font:inherit;border-radius:7px;border:1px solid #d3d3da;background:white;padding:6px 12px;color:inherit}button{font-size:14px;font-weight:500}.mod-cta{background:#6554b9;color:white;border-color:#6554b9}a{color:#6153b4;overflow-wrap:anywhere}.cm-editor{height:580px;max-width:100%}.cm-scroller{overflow:auto!important}.cm-line{line-height:26px}.cm-content{font:15px system-ui;overflow-wrap:anywhere;white-space:pre-wrap!important}#reading p{margin:0}';
// Close to Obsidian's default setting rows: cards with a muted description, stacked when narrow.
const rows='.setting-item{position:relative;display:flex;align-items:flex-start;row-gap:12px;border-radius:12px;background:#f6f6f6;padding:16px;margin-bottom:8px}.setting-item-heading{background:none;padding:12px 0 4px;margin-bottom:4px}.setting-item-info{flex:1 1 auto;min-width:0;margin-inline-end:16px}.setting-item-name{color:var(--text-normal);font-size:15px;line-height:1.3}.setting-item-heading .setting-item-name{font-weight:600}.setting-item-description{color:var(--text-muted);font-size:13px;line-height:1.3;padding-top:4px;overflow:hidden}.setting-item-description:empty,.setting-item-control:empty{display:none}.setting-item-description code{background:#e9e9ec;padding:0 3px 2px}.setting-item-control{flex:1 1 auto;display:flex;justify-content:flex-end;align-items:center;gap:8px}.setting-item-control button{white-space:nowrap}.mod-warning{background:#c93a3a;color:white;border-color:#c93a3a}@media(max-width:400px){.setting-item:not(.setting-item-heading){flex-direction:column}.setting-item:not(.setting-item-heading) .setting-item-info{margin-inline-end:0;align-self:flex-start}.setting-item:not(.setting-item-heading) .setting-item-control{width:100%;justify-content:flex-start}.setting-item:not(.setting-item-heading) .setting-item-control :is(button,input){width:100%;max-width:100%}}';
async function shell(browser,width,phone,login=false){
 const p=await browser.newPage({viewport:{width,height:880},isMobile:phone,hasTouch:phone,deviceScaleFactor:1});
 const errors=[];p.on('pageerror',e=>{console.warn(e.message.slice(0,120));errors.push(e.message.slice(0,150))});
 p.setDefaultTimeout(5000);
 await p.route('**/*',route=>{
   const url=route.request().url();
   if(url==='https://fixture.invalid/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><main><h2></h2><div id="settings"></div><div id="editor"></div><div id="reading"></div></main></html>'});
   if(url.startsWith('blob:https://fixture.invalid/'))return route.continue();
   // Native cards attempt the URL as a CSS background before the overlay mounts.
   // Respond offline even to that normal host request.
   if([offline,synthetic,synthetic.replace('ExampleDriveId','NotFound0000'),'https://example.invalid/other.jpg'].includes(url)&&route.request().resourceType()==='image')
     return route.fulfill({status:404,body:''});
   errors.push('Unexpected external resource');return route.abort();
 });
 await p.goto('https://fixture.invalid/');
 await p.evaluate(name=>{document.querySelector('h2').textContent=name},pluginName);
 await p.evaluate(phone=>{window.phone=phone;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.lastCopy=t}}})},phone);
 await p.addStyleTag({content:chrome+rows+'\n'+styles});
 for(const content of [fixture,bundle])await p.addScriptTag({content});
 await p.evaluate(login=>window.qa.boot(login),login);
 return {p,async close(){await p.evaluate(()=>window.qa.close());await p.close();assert.deepEqual(errors,[])}};
}
async function shot(p,label){
 if(shots)await p.locator('main').screenshot({path:shots+'/'+label+'.png',animations:'disabled'});
}
const btn=(p,name)=>p.getByText(name,{exact:true});
async function visibleSources(p,needle,n){
 await p.waitForFunction(([needle,n])=>[...document.querySelectorAll('#editor .cm-line')]
   .filter(el=>el.getBoundingClientRect().height>0 && el.innerText.includes(needle)).length===n,[needle,n]);
}
async function activate(locator,phone){
 if(phone)await locator.tap();else await locator.click();
}
async function checkWidth(p){
 assert(await p.locator('.cm-scroller').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 assert(await p.locator('#editor .div-preview-image').first().evaluate(el=>{
   const bounds=el.closest('.cm-scroller').getBoundingClientRect(), rect=el.getBoundingClientRect();
   return rect.left>=bounds.left-1&&rect.right<=bounds.right+1&&rect.height>0;
 }));
}
async function checkSetup(browser,width,phone,label){
 const s=await shell(browser,width,phone), p=s.p;
 await p.evaluate(()=>qa.showTab());
 assert(await p.locator('.div-auth').isVisible());
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert(await p.evaluate(()=>[...document.querySelectorAll('.div-auth button')].filter(b=>!b.hidden).every(b=>b.getBoundingClientRect().height>=44)));
 if(phone&&width<=400)assert(await p.locator('.div-auth-field input').evaluateAll(all=>all.length===2&&all.every(el=>el.getBoundingClientRect().width>=el.closest('.setting-item').clientWidth-33)));
 await shot(p,label);
 await btn(p,'Copy demo link').click();
 assert.equal(await p.evaluate(()=>window.lastCopy),offline);
 if(phone){
  await btn(p,'Finish pairing').click();
  await p.locator('.div-auth-error').waitFor();
  if(await btn(p,'Show code').count()){await btn(p,'Show code').click();await btn(p,'Hide code').click()}
 }else{
  const f=p.waitForEvent('filechooser');
  await btn(p,'Choose JSON and sign in').click();
  await (await f).setFiles({name:'wrong.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await p.locator('.div-auth-error').waitFor();
 }
 assert.equal(await p.evaluate(()=>qa.traffic.length),0);
 await s.close();
}
async function checkZoom(p,phone,root,tag,saveAs){
 const area=p.locator(root);
 const pic=area.locator('.div-preview-image').first(),button=area.locator('.div-preview-magnify').first();
 const initial=await p.evaluate(()=>[qa.doc(),qa.traffic.length]);
 if(!phone)await pic.hover();
 await button.waitFor();
 assert.equal(await button.getAttribute('aria-label'),'Zoom in');
 const b=await button.boundingBox();
 assert(b.width>=44&&b.height>=44);
 const original=await pic.getAttribute('src');
 await activate(button,phone);
 const large=p.locator('dialog.div-preview-zoom[open] '+tag);
 await large.waitFor();
 if(tag==='img')assert.equal(await large.getAttribute('src'),original);
 assert(await large.evaluate(el=>{
   const r=el.getBoundingClientRect();
   return r.width>0&&r.height>0&&r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1;
 }));
 if(shots&&saveAs)await p.screenshot({path:shots+'/'+saveAs+'.png',animations:'disabled'});
 if(phone)await large.tap();else await p.keyboard.press('Escape');
 await p.locator('dialog[open]').waitFor({state:'detached'});
 assert.deepEqual(await p.evaluate(()=>[qa.doc(),qa.traffic.length]),initial);
 assert.equal(p.context().pages().length,1);
 await pic.waitFor();
}
async function checkEditor(browser,phone,label,width){
 const s=await shell(browser,width,phone),p=s.p;
 const source='Daily note\n'+offline+'\nNotes from today';
 await p.evaluate(([src,end])=>{
   qa.edit(src,end);qa.focus();
   document.querySelector('.cm-editor').style.height='355px';
 },[source,source.lastIndexOf('\n')]);
 const card=p.locator('#editor button.div-preview-reveal canvas');
 await card.waitFor();
 await visibleSources(p,offline,0);
 await checkWidth(p);
 if(!phone)await card.hover();
 await shot(p,label.replace('demo-','live-'));
 await checkZoom(p,phone,'#editor','canvas',label.replace('demo-','zoom-'));
 await visibleSources(p,offline,0);
 await activate(card,phone);
 await visibleSources(p,offline,1);
 await checkWidth(p);
 assert.equal(await p.locator('dialog').count(),0);
 assert(await p.locator('.cm-content').evaluate(el=>el.ownerDocument.activeElement===el));
 await shot(p,label.replace('demo-','revealed-'));
 await activate(p.getByText('Notes from today',{exact:true}),phone);
 await visibleSources(p,offline,0);
 assert.equal(await p.evaluate(()=>qa.doc()),source);
 assert.equal(await p.evaluate(()=>qa.traffic.length),0);
 await p.evaluate(()=>qa.commands.find(c=>c.id==='refresh-previews').callback());
 await p.locator('#editor canvas').first().waitFor();
 await p.evaluate(()=>{qa.edit('plain');document.querySelector('#editor').hidden=true});
 await p.evaluate(url=>qa.read(url),offline);
 await p.locator('#reading canvas').first().waitFor();
 assert.equal(await p.evaluate(()=>qa.traffic.length),0);
 await shot(p,label);
 await p.locator('#reading canvas').click();
 await p.locator('dialog canvas').click();
 await p.locator('#reading canvas').first().waitFor();
 await s.close();
}
async function checkDisclosure(browser,phone){
 const s=await shell(browser,phone?390:960,phone,true),p=s.p;
 const prefix='Daily note\n', source=prefix+synthetic+'\n'+synthetic+'\nEnd';
 const second=source.lastIndexOf(synthetic);
 await p.evaluate(([doc,end])=>{qa.edit(doc,end);qa.focus()},[source,second+synthetic.length]);
 const photo=p.locator('#editor button.div-preview-reveal img');
 await photo.nth(1).waitFor();
 await visibleSources(p,synthetic,0);
 await checkWidth(p);
 const media=await photo.evaluateAll(images=>images.map(im=>im.src));
 assert.equal(media.length,2);
 await checkZoom(p,phone,'#editor','img');
 await visibleSources(p,synthetic,0);
 await activate(photo.nth(1),phone);
 await visibleSources(p,synthetic,1);
 await checkWidth(p);
 const anchor=await p.evaluate(()=>qa.selection());
 assert(anchor>=second && anchor<=second+synthetic.length);
 assert(await p.locator('.cm-content').evaluate(el=>el.ownerDocument.activeElement===el));
 await activate(photo.first(),phone);
 await visibleSources(p,synthetic,1);
 const first=await p.evaluate(()=>qa.selection());
 assert(first>=prefix.length && first<=prefix.length+synthetic.length);
 await p.evaluate(()=>qa.cursor(0));
 await visibleSources(p,synthetic,0);
 if(!phone){
   const button=p.locator('#editor .div-preview-reveal').first();
   for(const key of ['Enter','Space']){
     await button.focus();await p.keyboard.press(key);
     await visibleSources(p,synthetic,1);
     await p.evaluate(()=>qa.cursor(0));await visibleSources(p,synthetic,0);
   }
 }
 assert.deepEqual(await photo.evaluateAll(images=>images.map(im=>im.src)),media);
 assert.equal(await p.evaluate(()=>qa.traffic.filter(t=>t==='image').length),2);
 assert.equal(await p.evaluate(()=>qa.doc()),source);
 assert.equal(p.context().pages().length,1);
 await p.evaluate(()=>qa.mode(false));
 await visibleSources(p,synthetic,2);
 assert.equal(await p.locator('#editor img.div-preview-image').count(),0);
 await p.evaluate(()=>qa.mode(true));
 await photo.nth(1).waitFor();
 await visibleSources(p,synthetic,0);
 assert.equal(await p.evaluate(()=>qa.doc()),source);
 await activate(photo.nth(1),phone);
 await visibleSources(p,synthetic,1);
 await p.keyboard.type('7');
 await visibleSources(p,synthetic+'7',1);
 assert.equal(await p.evaluate(()=>qa.doc()),source.replace(synthetic+'\nEnd',synthetic+'7\nEnd'));
 await p.keyboard.press('Backspace');
 await p.waitForFunction(text=>qa.doc()===text,source);
 await visibleSources(p,synthetic,1);
 await p.evaluate(()=>qa.cursor(0));
 await visibleSources(p,synthetic,0);
 await p.evaluate(url=>qa.read(url),synthetic);
 await p.locator('#reading .div-preview-original img').waitFor();
 assert.equal(await p.locator('#reading .external-link').textContent(),synthetic);
 await checkZoom(p,phone,'#reading','img');
 await s.close();
}
async function checkGallery(browser,width,phone,label){
 const s=await shell(browser,width,phone,true),p=s.p;
 await p.addStyleTag({content:'.bases-cards-group{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px}.bases-cards-item{position:relative;overflow:hidden;border:1px solid #ddd;border-radius:9px;background:white}.bases-cards-item>div:last-child{padding:7px 9px;font-size:14px}.bases-cards-cover{position:relative;width:100%;aspect-ratio:2/1;background:#f5f4f1 no-repeat center}'});
 await p.evaluate(urls=>qa.gallery(urls),[offline,synthetic,'https://example.invalid/other.jpg','']);
 const cover=p.locator('.bases-cards-cover');
 await cover.first().locator('canvas').waitFor();
 await cover.nth(1).locator('img.div-preview-image').waitFor();
 assert.equal(await p.locator('.div-bases-preview').count(),2);
 assert.equal(await p.locator('.div-bases-preview button,.div-bases-preview a').count(),0);
 assert.deepEqual(await p.evaluate(()=>qa.traffic),['oauth','metadata','image']);
 for(const index of [0,1]){
   const el=cover.nth(index);
   const info=await el.evaluate(parent=>{
     const child=parent.querySelector('.div-preview-image'),rect=parent.getBoundingClientRect(),pic=child.getBoundingClientRect();
     return {fit:getComputedStyle(child).objectFit,inside:pic.top>=rect.top-1&&pic.bottom<=rect.bottom+1&&pic.right<=rect.right+1&&pic.left>=rect.left-1};
   });
   assert(info.inside);
   assert.equal(info.fit,index?'cover':'contain');
   await activate(el,phone);
 }
 assert.deepEqual(await p.evaluate(()=>qa.opened),[0,1]);
 await shot(p,'cards-'+label);
 await cover.nth(1).evaluate((el,link)=>{el.style.backgroundImage='url("'+link+'")'},offline);
 await cover.nth(1).locator('canvas').waitFor();
 assert.equal(await cover.nth(1).locator('img').count(),0);
 await cover.nth(1).evaluate(el=>{el.style.backgroundImage='none'});
 await cover.nth(1).locator('.div-bases-preview').waitFor({state:'detached'});
 await p.evaluate(()=>qa.leaveGallery());
 await p.locator('.div-bases-preview').waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>qa.traffic.length),3);
 await s.close();
}
async function checkMedia(browser,phone){
 const s=await shell(browser,phone?390:960,phone,true),p=s.p;
 await p.evaluate(url=>qa.edit('[Receipt]('+url+')'),synthetic);
 await p.locator('#editor img.div-preview-image').first().waitFor();
 await visibleSources(p,'Receipt',0);
 assert.equal(await p.locator('#editor img.div-preview-image').first().evaluate(im=>im.src.startsWith('blob:')&&im.naturalWidth===480),true);
 assert.deepEqual(await p.evaluate(()=>qa.traffic),['oauth','metadata','image']);
 await p.evaluate(url=>qa.edit(url.replace('ExampleDriveId','NotFound0000')),synthetic);
 await p.locator('#editor img.div-preview-image').waitFor({state:'detached'});
 await p.waitForFunction(()=>qa.traffic.length===4);
 assert((await p.evaluate(()=>qa.doc())).includes('NotFound0000'));
 await visibleSources(p,'NotFound0000',1);
 await btn(p,'Retry').click();await p.waitForFunction(()=>qa.traffic.length===5);
 await p.evaluate(()=>qa.edit('plain'));
 await p.evaluate(url=>qa.edit(Array.from({length:100},(_,n)=>url.replace('ExampleDriveId','ExampleDriveId'+n)).join('\n')),synthetic);
 await p.waitForFunction(()=>!!document.querySelector('#editor img.div-preview-image')?.naturalWidth);
 await p.waitForFunction(()=>document.querySelectorAll('#editor img.div-preview-image').length>=2);
 const counts=await p.evaluate(()=>[qa.traffic.filter(s=>s==='image').length-1,document.querySelectorAll('#editor img.div-preview-image').length]);
 assert(counts[0]<12);
 const original=await p.evaluate(()=>qa.doc());
 const firstURL=await p.locator('#editor img.div-preview-image').first().getAttribute('src');
 await p.evaluate(()=>{document.querySelector('.cm-scroller').scrollTop=9000});
 await p.waitForFunction(old=>{
   const images=[...document.querySelectorAll('#editor img.div-preview-image')];
   return images.length>=2 && images.every(im=>im.src!==old);
 },firstURL);
 // Let two rendering cycles settle before checking that the idle page
 // doesn't keep re-requesting photos as wrapped lines change their height.
 const settle=()=>p.evaluate(()=>new Promise(resolve=>{
   let n=12;
   const next=()=>--n?requestAnimationFrame(next):resolve(qa.traffic.length);
   requestAnimationFrame(next);
 }));
 const afterScroll=await settle();
 assert.equal(await settle(),afterScroll);
 assert(await p.locator('#editor img.div-preview-image').count()<12);
 assert.equal(await p.evaluate(()=>qa.doc()),original);
 await p.evaluate(()=>qa.edit('done'));
 assert.equal(await p.locator('#editor img.div-preview-image').count(),0);
 await s.close();return counts;
}
const results=[];
const chromium=await pw.chromium.launch({headless:true}),webkit=await pw.webkit.launch({headless:true});
try{
 for(const [kind,b,w,m] of [['mac',chromium,1050,false],['tablet',webkit,768,true],['phone',webkit,375,true]]){
   await checkSetup(b,w,m,'setup-'+kind);
   await checkEditor(b,m,'demo-'+kind,w);
   await checkGallery(b,w,m,kind);
   if(kind!=='tablet'){
     await checkDisclosure(b,m);
     results.push([kind,await checkMedia(b,m)]);
   }
   console.log(kind,'passed');
 }
 const desktop=await shell(chromium,1000,false,true),mobile=await shell(webkit,390,true);
 const a=desktop.p,b=mobile.p;
 await a.evaluate(()=>qa.showTab());await b.evaluate(()=>qa.showTab());
 await btn(a,'Start pairing').click();await btn(a,'Copy encrypted data').click();
 assert(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 const packet=await a.evaluate(()=>window.lastCopy);
 const key=await a.locator('.div-auth-key').textContent();
 assert(packet.startsWith('DIV1.')&&!packet.includes(key)&&!packet.includes('mock-long-session'));
 await b.locator('input[type=password]').first().fill(packet);
 await b.locator('input[type=password]').nth(1).fill(key);
 await btn(b,'Finish pairing').click();
 await btn(b,'Disconnect').waitFor();
 assert.deepEqual(await b.evaluate(()=>qa.traffic),['oauth']);
 await btn(a,'Hide pairing details').click();
 for(const p of [a,b]){
   await btn(p,'Disconnect').click();
   assert(!await p.evaluate(()=>[...qa.secretMap.values()].some(Boolean)));
 }
 await desktop.close();await mobile.close();
 console.log('Cross-engine pairing, disconnect and synthetic media OK',JSON.stringify(results));
}finally{await chromium.close();await webkit.close()}
