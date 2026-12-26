// Offline acceptance on bundled code. Obsidian UI, credentials and network are synthetic.
// The QR code in the screenshots holds a made-up credential that opens nothing.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';
const require=createRequire(import.meta.url),jsQR=require('jsqr'),pw=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fixture=(await build({entryPoints:['scripts/host-fixture.js'],bundle:true,format:'iife',write:false})).outputFiles[0].text;
const {name:pluginName}=JSON.parse(await readFile('manifest.json','utf8'));
const bundle=await readFile('main.js','utf8'),styles=await readFile('styles.css','utf8');
assert(!/\p{Script=Han}/u.test(bundle+styles), 'English release still includes Chinese UI text');
assert(/qrcode-generator[^]{0,200}MIT License/.test(bundle), 'Missing third-party licence');
assert(!/iPhone(?! or iPad)/.test(bundle), 'Interface text names iPhone without iPad');
const offline='https://drive-preview.invalid/demo',synthetic='https://drive.google.com/file/d/ExampleDriveId0000001/view?usp=sharing';
const large='https://drive.google.com/file/d/LargeDriveId0000001/view';
const shots=process.env.SCREENSHOTS_DIR;
if(shots)await mkdir(shots,{recursive:true});
const chrome=':root{--background-primary:white;--background-secondary:#f6f6f6;--text-normal:#272729;--text-muted:#515255;--text-error:#aa3838;--radius-m:10px;--font-ui-medium:15px;--background-modifier-border:#d7d7db;--text-accent:#6554b9}*{box-sizing:border-box}body{margin:0;color:var(--text-normal);font:16px/1.55 system-ui,sans-serif} main{margin:0 auto;max-width:750px;padding:20px} h2{font-size:18px;margin:0 0 18px;padding-bottom:14px;border-bottom:1px solid #eee}h3{font-size:17px} code{font-size:13px;background:#f4f4f6;padding:5px;border-radius:6px}input,button,select{font:inherit;border-radius:7px;border:1px solid #d3d3da;background:white;padding:6px 12px;color:inherit}select{appearance:none;padding-right:30px;background:white url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'10\' height=\'6\' fill=\'none\' stroke=\'%23515255\' stroke-width=\'1.5\'%3E%3Cpath d=\'M1 1l4 4 4-4\'/%3E%3C/svg%3E") no-repeat right 11px center}button{font-size:14px;font-weight:500}.mod-cta{background:#6554b9;color:white;border-color:#6554b9}a{color:#6153b4;overflow-wrap:anywhere}.cm-editor{height:580px;max-width:100%}.cm-scroller{overflow:auto!important}.cm-line{line-height:26px}.cm-content{font:15px system-ui;overflow-wrap:anywhere;white-space:pre-wrap!important}#reading p{margin:0}.modal{position:fixed;inset:50% auto auto 50%;transform:translate(-50%,-50%);width:min(440px,calc(100vw - 32px));padding:20px;border-radius:14px;background:white;box-shadow:0 8px 40px rgb(0 0 0/25%),0 0 0 100vmax rgb(0 0 0/35%)}.modal h3{margin:0 0 8px}.modal .setting-item{background:none;padding:8px 0 0;margin:0}';
// Close to Obsidian's default setting rows: cards with a muted description, stacked when narrow.
const rows='.setting-item{position:relative;display:flex;align-items:flex-start;row-gap:12px;border-radius:12px;background:#f6f6f6;padding:16px;margin-bottom:8px}.setting-item-heading{background:none;padding:12px 0 4px;margin-bottom:4px}.setting-item-info{flex:1 1 auto;min-width:0;margin-inline-end:16px}.setting-item-name{color:var(--text-normal);font-size:15px;line-height:1.3}.setting-item-heading .setting-item-name{font-weight:600}.setting-item-description{color:var(--text-muted);font-size:13px;line-height:1.3;padding-top:4px;overflow:hidden}.setting-item-description:empty,.setting-item-control:empty{display:none}.setting-item-description code{background:#e9e9ec;padding:0 3px 2px}.setting-item-control{flex:1 1 auto;display:flex;justify-content:flex-end;align-items:center;gap:8px}.setting-item-control button{white-space:nowrap}.mod-warning{background:#c93a3a;color:white;border-color:#c93a3a}@media(max-width:400px){.setting-item:not(.setting-item-heading){flex-direction:column}.setting-item:not(.setting-item-heading) .setting-item-info{margin-inline-end:0;align-self:flex-start}.setting-item:not(.setting-item-heading) .setting-item-control{width:100%;justify-content:flex-start}.setting-item:not(.setting-item-heading) .setting-item-control :is(button,input){width:100%;max-width:100%}}';
// The same setting components are exercised in both themes.
const themes=`
:root{--text-on-accent:#fff;--font-ui-small:13px;--font-ui-smaller:12px;--font-ui-large:18px;--font-monospace:monospace;--radius-s:7px;--interactive-accent:#6554b9;--background-modifier-hover:#e6e6ea}
.theme-dark{color-scheme:dark;--text-normal:#dfdfe3;--text-muted:#b0b0b7;--text-error:#ff8585;--background-primary:#1e1e1e;--background-secondary:#2b2b2b;--background-modifier-border:#505054;--background-modifier-hover:#434348;--text-accent:#b6a7ff;background:var(--background-primary)}
.theme-dark h2{border-color:var(--background-modifier-border)}
.theme-dark :is(.setting-item,.setting-item-description code,code){background:var(--background-secondary)}
.theme-dark :is(input,textarea,button:not(.mod-cta,.mod-warning),select,.modal){background-color:var(--background-primary);border-color:var(--background-modifier-border)}
.theme-dark a{color:var(--text-accent)}
.theme-dark .modal .setting-item{background:transparent}
`;
async function shell(browser,width,phone,login=false,modern=false){
 const p=await browser.newPage({viewport:{width,height:880},isMobile:phone,hasTouch:phone,deviceScaleFactor:1});
 const errors=[],said=[];p.on('console',m=>said.push(m.text()));p.on('pageerror',e=>{console.warn(e.message.slice(0,120));errors.push(e.message.slice(0,150))});
 p.setDefaultTimeout(5000);
 await p.route('**/*',route=>{
   const url=route.request().url();
   if(url==='https://fixture.invalid/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><main><h2></h2><div id="settings"></div><div id="editor"></div><div id="reading"></div></main></html>'});
   if(url.startsWith('blob:https://fixture.invalid/'))return route.continue();
   // Native cards attempt the URL as a CSS background before the overlay mounts.
   // Respond offline even to that normal host request.
   if([offline,synthetic,large,synthetic.replace('ExampleDriveId','NotFound0000'),'https://example.invalid/other.jpg'].includes(url)&&route.request().resourceType()==='image')
     return route.fulfill({status:404,body:''});
   errors.push('Unexpected external resource');return route.abort();
 });
 await p.goto('https://fixture.invalid/');
 await p.evaluate(name=>{document.querySelector('h2').textContent=name},pluginName);
 await p.evaluate(([phone,modern])=>{window.phone=phone;window.modern=modern;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.lastCopy=t}}})},[phone,modern]);
 await p.addStyleTag({content:chrome+rows+themes+'\n'+styles});
 for(const content of [fixture,bundle])await p.addScriptTag({content});
 await p.evaluate(login=>window.qa.boot(login),login);
 return {p,said,async close(){await p.evaluate(()=>window.qa.close());await p.close();assert.deepEqual(errors,[])}};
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
const noOverflow=p=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
const tallEnough=p=>p.evaluate(()=>[...document.querySelectorAll('.div-auth :is(button,select,input,textarea)')].filter(b=>b.checkVisibility()).every(b=>{
 const rect=b.getBoundingClientRect();return rect.width>=44&&rect.height>=44;
}));
const action=(p,name)=>p.getByRole('button',{name,exact:true});
const manual="Can't scan? Use a code instead",scan='Scan a QR code instead';
async function settingsShot(p,label,modal=false){
 for(const theme of ['light','dark']){
  await p.evaluate(theme=>document.documentElement.className='theme-'+theme,theme);
  assert(await noOverflow(p),label+' overflows in '+theme);
  assert(await tallEnough(p),label+' control smaller than 44px in '+theme);
  const file=label+(theme==='dark'?'-dark':'');
  if(modal){
   if(shots)await p.screenshot({path:shots+'/'+file+'.png',animations:'disabled'});
  }else await shot(p,file);
 }
 await p.evaluate(()=>document.documentElement.className='theme-light');
}
async function measure(p,label){
 const summary=await p.evaluate(()=>{
  const rows=[...document.querySelectorAll('.div-auth > .setting-item,.div-auth > .setting-items > .setting-item')];
  const group=rows.slice(0,rows.findIndex(row=>row.querySelector('.setting-item-name').innerText==='Image size in notes'));
  const height=group.at(-1).getBoundingClientRect().bottom-group[0].getBoundingClientRect().top;
  return {height:Math.round(height),buttons:group.flatMap(row=>[...row.querySelectorAll('button,summary')].filter(el=>el.checkVisibility())).length};
 });
 console.log(label,summary);
}
async function checkCode(p,code){
 const groups=code.replace(/-/g,'').match(/.{4}/g);
 assert.equal(groups.length,8);
 const key=p.locator('.div-auth-key');
 assert(await key.isVisible(),'The complete pairing code should be visible');
 assert.equal(await key.textContent(),groups.slice(0,4).join('-')+'\n'+groups.slice(4).join('-'));
 assert(await key.evaluate(el=>{
  const rect=el.getBoundingClientRect();
  return Math.abs(rect.height-2*parseFloat(getComputedStyle(el).lineHeight))<1
   &&el.scrollWidth<=el.clientWidth&&rect.left>=0&&rect.right<=innerWidth;
 }),'Pairing key does not fit on two lines');
}
async function checkSetup(browser,width,phone,label,modern){
 const s=await shell(browser,width,phone,false,modern), p=s.p;
 await p.evaluate(()=>qa.showTab());
 assert(await p.locator('.div-auth').isVisible());
 assert(await noOverflow(p));
 assert(await tallEnough(p));
 assert(await p.evaluate(()=>[...document.querySelectorAll('.div-auth button')].filter(b=>!b.hidden).every(b=>b.getBoundingClientRect().height>=44)));
 if(phone){
  assert.equal(await p.locator('#settings input').count(),0);
  assert.equal(await p.locator('.div-auth-mobile li').first().innerText(),
   "On your Mac, sign in to Google Drive in this plugin's settings, then select Show QR code");
  if(modern)await measure(p,label);
 }
 await settingsShot(p,label);
 if(phone){
  const device=label.slice('setup-'.length);
  await action(p,manual).tap();
  await settingsShot(p,'manual-'+device);
  const encrypted=p.getByLabel('Encrypted data',{exact:true}),key=p.getByLabel('Pairing code',{exact:true});
  if(width<=400)assert(await p.locator('.div-auth input').evaluateAll(all=>all.length===2&&all.every(el=>el.getBoundingClientRect().width>=el.closest('.setting-item').clientWidth-80)));
  const sample='0123456789ABCDEFFEDCBA9876543210';
  const shown=p.locator('.div-auth-key');
  await encrypted.fill('synthetic');
  await key.fill(sample);
  assert.equal(await shown.count(),0);
  const eye=action(p,'Show code');
  assert(await eye.locator('svg').isVisible());
  const icon=await eye.boundingBox(),field=await key.boundingBox();
  assert(icon.x>=field.x&&icon.x+icon.width<=field.x+field.width+1);
  await eye.tap();
  assert.equal(await key.getAttribute('type'),'text');
  await checkCode(p,sample);
  await settingsShot(p,'revealed-code-'+device);
  await action(p,'Hide code').tap();
  assert.equal(await key.getAttribute('type'),'password');
  assert.equal(await shown.count(),0);
  await eye.tap();
  await checkCode(p,sample);
  await action(p,scan).tap();
  assert.equal(await p.locator('#settings input').count(),0);
  assert.equal(await shown.count(),0);
  await action(p,manual).tap();
  assert.equal(await key.inputValue()+await encrypted.inputValue(),'');
  await action(p,'Connect').tap();
  const error=p.locator('.div-auth-error');
  await error.waitFor();
  assert.match(await error.innerText(),/Enter both the encrypted data and the pairing code/);
  await settingsShot(p,'missing-code-'+device);
  await encrypted.fill('synthetic');
  await key.fill(sample);
  assert(!await error.isVisible(),'Missing-field warning survived a correction');
  assert.equal(await p.evaluate(()=>qa.traffic.length),0);
  await eye.tap();
  await checkCode(p,sample);
  await action(p,'Connect').tap();
  await p.getByText(/encrypted data or pairing code is incorrect/).waitFor();
  assert.equal(await key.inputValue()+await encrypted.inputValue(),'');
  assert.equal(await key.getAttribute('type'),'password');
  assert.equal(await shown.count(),0);
  await settingsShot(p,'wrong-code-'+device);
 }
 await p.getByLabel('Image size in notes').selectOption('Large');
 assert.deepEqual(await p.evaluate(()=>qa.saved),[{imageSize:'large'}]);
 await btn(p,'Copy demo link').click();
 assert.equal(await p.evaluate(()=>window.lastCopy),offline);
 if(!phone){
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
 // One tap leaves the view open. Then close it with the button or the keyboard.
 await activate(large,phone);
 assert(await large.isVisible());
 if(phone)await p.getByLabel('Close image').tap();else await p.keyboard.press('Escape');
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
 await p.getByLabel('Close image').click();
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
// Limits in CSS pixels, from the setting's three choices.
async function checkSizes(browser,width,phone,kind){
 const s=await shell(browser,width,phone,true),p=s.p;
 // Tall enough to keep settings, Live Preview and Reading view on screen together.
 await p.setViewportSize({width,height:3000});
 const source=large+'\n'+'Line of text\n'.repeat(120);
 await p.evaluate(doc=>qa.edit(doc,doc.indexOf('\n')+1),source);
 await p.evaluate(()=>{document.querySelector('.cm-editor').style.height='820px'});
 await p.evaluate(url=>qa.read(url),large);
 await p.evaluate(()=>qa.showTab());
 const live=p.locator('#editor .div-preview'),read=p.locator('#reading .div-preview');
 await live.locator('img').waitFor();await read.locator('img').waitFor();
 const media=await p.evaluate(()=>qa.traffic.length);
 for(const [name,limit] of [['Medium',400],['Large',720],['Small',196],['Large',720]]){
   await p.getByLabel('Image size in notes').selectOption(name);
   for(const box of [live,read]){
     const [img,room]=await box.evaluate(el=>[el.querySelector('img').getBoundingClientRect(),el.getBoundingClientRect()].map(b=>({w:b.width,h:b.height})));
     // The photo is 4:3. It meets either the height limit or the width of the note.
     const expected=Math.min(limit,room.w*.75);
     assert(Math.abs(img.h-expected)<=1.5,`${kind} ${name}: ${img.h} instead of ${expected}`);
     assert(Math.abs(img.w-img.h/.75)<=1.5&&img.w<=room.w+1);
     assert(Math.abs(room.h-(name==='Small'?212:expected+16))<=1.5);
   }
   assert(await noOverflow(p));
 }
 assert.equal(await p.evaluate(()=>qa.traffic.length),media);
 assert.equal(await p.evaluate(()=>qa.doc()),source);
 // Release the photo by scrolling away. The page around it must not move.
 const tall=await read.evaluate(el=>el.getBoundingClientRect().height);
 await p.evaluate(()=>{document.querySelector('main').style.paddingBottom='4000px';scrollTo(0,99999)});
 await read.locator('img').waitFor({state:'detached'});
 assert(Math.abs(await read.evaluate(el=>el.getBoundingClientRect().height)-tall)<=1);
 await s.close();
}
async function checkInspect(browser,width,phone){
 const s=await shell(browser,width,phone,true),p=s.p;
 await p.evaluate(url=>qa.edit(url+'\nEnd'),large);
 const pic=p.locator('#editor img.div-preview-image');
 await pic.waitFor();
 if(!phone)await pic.hover();
 await activate(p.locator('#editor .div-preview-magnify'),phone);
 const img=p.locator('dialog[open] img');
 await img.waitFor();
 await p.waitForFunction(()=>document.querySelector('dialog img')?.naturalWidth===2560);
 assert.equal(await pic.evaluate(el=>el.naturalWidth),1280);
 assert.deepEqual(await p.evaluate(()=>qa.traffic),['oauth','metadata','thumbnail 1280','thumbnail 2560']);
 const at=()=>img.evaluate(el=>{const b=el.getBoundingClientRect();return {left:b.left,top:b.top,width:b.width,height:b.height,scale:b.width/el.offsetWidth}});
 const start=await at();
 const near=(a,b,slack=1.5)=>assert(Math.abs(a-b)<=slack,`${a} is not near ${b}`);
 // The same part of the photo stays under the finger or cursor.
 const x=start.left+start.width*.6,y=start.top+start.height*.55,share=b=>[(x-b.left)/b.width,(y-b.top)/b.height];
 if(phone){await p.touchscreen.tap(x,y);await p.touchscreen.tap(x,y)}
 else await p.mouse.dblclick(x,y);
 const double=await at();
 near(double.scale,2.5,.01);near(share(double)[0],.6,.02);
 if(!phone){
   await p.mouse.move(x,y);
   const before=share(await at());
   await p.mouse.wheel(0,-200);
   await p.waitForFunction(old=>document.querySelector('dialog img').getBoundingClientRect().width>old+5,double.width);
   const wheel=await at();
   near(share(wheel)[0],before[0],.02);near(share(wheel)[1],before[1],.02);
   await p.mouse.down();await p.mouse.move(x-60,y-40,{steps:4});await p.mouse.up();
   const moved=await at();
   near(moved.left,wheel.left-60);near(moved.top,wheel.top-40);
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(width-2,870,{steps:8});await p.mouse.move(2,870,{steps:2});await p.mouse.up();
   const edge=await at();
   assert(edge.left<=1&&edge.left+edge.width>=width-1&&edge.top<=1,'Dragged past the edge of the image');
   assert(await img.isVisible(),'A drag closed the view');
   await p.mouse.wheel(0,9000);
   await p.waitForFunction(old=>Math.abs(document.querySelector('dialog img').getBoundingClientRect().width-old)<1,start.width);
   await p.mouse.wheel(0,-9000);
   await p.waitForFunction(old=>Math.abs(document.querySelector('dialog img').getBoundingClientRect().width-old*6)<2,start.width);
   await p.mouse.wheel(0,9000);
   await p.waitForFunction(old=>Math.abs(document.querySelector('dialog img').getBoundingClientRect().width-old)<1,start.width);
   // The empty area beside or above the photo closes the view.
   await p.mouse.click(start.left>4?start.left/2:width/2,start.left>4?440:start.top/2);
 }else{
   await p.touchscreen.tap(x,y);await p.touchscreen.tap(x,y);
   near((await at()).scale,1,.01);
   if(browser.browserType().name()==='chromium'){
     // Real two-finger input. WebKit has no command for it.
     const touch=await p.context().newCDPSession(p);
     const send=(type,points)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([px,py],id)=>({x:px,y:py,id}))});
     await send('touchStart',[[x-40,y],[x+40,y]]);
     for(let gap=50;gap<=120;gap+=10)await send('touchMove',[[x-gap,y],[x+gap,y]]);
     await send('touchEnd',[]);
     const pinch=await at();
     near(pinch.scale,3,.1);near(share(pinch)[0],.6,.02);
     assert.equal(await p.evaluate(()=>visualViewport.scale),1);
   }
   await p.touchscreen.tap(width/2,12);
 }
 await p.locator('dialog[open]').waitFor({state:'detached'});
 await s.close();
}
async function readQr(p,canvas){
 const shot=await canvas.screenshot({animations:'disabled'});
 const image=await p.evaluate(async bytes=>{
   const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
   const cv=document.createElement('canvas');cv.width=bitmap.width;cv.height=bitmap.height;
   const g=cv.getContext('2d');g.drawImage(bitmap,0,0);
   return {data:[...g.getImageData(0,0,cv.width,cv.height).data],width:cv.width,height:cv.height};
 },[...shot]);
 return jsQR(new Uint8ClampedArray(image.data),image.width,image.height,{inversionAttempts:'dontInvert'})?.data;
}
async function checkDisconnect(p,kind){
 const connected=()=>p.evaluate(()=>[...qa.secretMap.values()].some(Boolean));
 const button=action(p,'Disconnect');
 // The second press lands at the original coordinates, even as the row changes.
 const original=await button.boundingBox();
 const x=original.x+original.width/2,y=original.y+original.height/2;
 if(await p.evaluate(()=>window.phone)){
  await p.touchscreen.tap(x,y);await p.touchscreen.tap(x,y);
 }else{
  // Independent clicks avoid relying on browser-specific click counts.
  await p.mouse.click(x,y);await p.mouse.click(x,y);
 }
 assert(await connected(),kind+' disconnected on an accidental double press');
 if(await action(p,'Cancel').count())await action(p,'Cancel').click();
 await button.click();
 assert(await connected());
 assert(await action(p,'Cancel').evaluate(el=>el===document.activeElement));
 assert(await button.evaluate(el=>el.classList.contains('mod-warning')));
 assert.equal(await p.getByRole('link',{name:'Google Account'}).getAttribute('href'),'https://myaccount.google.com/connections');
 await settingsShot(p,'disconnect-'+kind);
 await p.keyboard.press('Enter');
 assert(await connected());
 assert.equal(await action(p,'Cancel').count(),0);
 await button.click();
 await button.click();
 assert(!await connected());
}
async function checkQrLayout(p,short=false){
 const panel=p.locator('.div-auth-pair .div-auth-panel');
 const [outer,steps,qr,time]=await Promise.all([panel,panel.locator('.div-auth-steps'),
  p.getByLabel('Pairing QR code'),panel.locator('.div-auth-time')].map(el=>el.boundingBox()));
 assert(Math.abs(qr.width-qr.height)<1&&qr.width>=Math.min(280,outer.width),'QR must fill the available square');
 assert(time.y>=qr.y+qr.height-1&&time.y<=qr.y+qr.height+16,'Timer must be just below the QR code');
 if(outer.width>=520)assert(steps.x+steps.width<=qr.x,'Steps must be on the left');
 else assert(time.y+time.height<=steps.y,'QR and timer must be above the steps');
 assert(await noOverflow(p));
 if(short){
  const {width,height}=p.viewportSize();
  for(const rect of [qr,time]){
   assert(rect.x>=0&&rect.x+rect.width<=width&&rect.y>=0&&rect.y+rect.height<=height,
    'Opening the QR code clipped it or its timer: '+JSON.stringify(rect));
  }
 }
}
async function checkShortWindow(browser,theme,modern){
 const s=await shell(browser,540,false,true,modern),p=s.p;
 await p.setViewportSize({width:540,height:600});
 await p.clock.install();
 await p.evaluate(theme=>{
  document.documentElement.className='theme-'+theme;
  qa.showTab();
 },theme);
 const show=action(p,'Show QR code'),canvas=p.getByLabel('Pairing QR code');
 async function open(button,state){
  // Leave the button visible near the top while the rest of the panel is scrolled away.
  // Use a pointer coordinate so Playwright cannot centre the target on its own.
  if(state!=='open'){
   await button.evaluate(el=>scrollBy(0,el.getBoundingClientRect().top-12));
   assert(await p.evaluate(()=>scrollY>0));
  }
  const box=await button.boundingBox();
  assert(box.y>=0&&box.y+box.height<=600);
  await p.mouse.click(box.x+box.width/2,box.y+box.height/2);
  await canvas.waitFor();
  // Check the untouched viewport first. A locator screenshot scrolls its target into view.
  await checkQrLayout(p,true);
  if(state==='open'){
   const warning=btn(p,'Anyone who scans this code can view your Google Drive. Keep it private.');
   assert(await warning.isVisible());
   const notice=await warning.boundingBox();
   assert(notice.y>=0&&notice.y+notice.height<=(await canvas.boundingBox()).y,
    'The privacy warning must be visible above the QR code');
  }
  if(shots)await p.screenshot({path:shots+'/short-'+state+'-'+theme+'.png',animations:'disabled'});
 }
 await open(show,'open');
 await p.clock.fastForward(120000);
 await p.getByText('The code is hidden',{exact:true}).waitFor();
 assert(await show.evaluate(el=>el===document.activeElement),'Lost focus when the QR code timed out');
 await open(show,'renew');
 await action(p,manual).click();
 await open(action(p,scan),'return');
 await s.close();
}
async function checkScan(maker,scanner,width,modern,kind){
 const phone=kind==='mac'?'phone':kind==='narrow'?'small-phone':kind;
 const desktop=kind==='mac'?kind:'mac-'+width;
 const mac=await shell(maker,width,false,true,modern),device=await shell(scanner,kind==='mac'?375:width,true,false,modern);
 const a=mac.p,b=device.p;
 await a.clock.install();
 await a.evaluate(()=>qa.showTab());await b.evaluate(()=>qa.showTab());
 assert.equal(await a.locator('canvas').count(),0);
 await settingsShot(a,'connected-'+desktop);
 await measure(a,'connected-'+desktop);
 const show=action(a,'Show QR code');
 await show.click();
 const canvas=a.getByLabel('Pairing QR code'),steps=action(a,manual);
 await canvas.waitFor();
 await measure(a,'pair-'+desktop);
 const qr=await canvas.boundingBox();
 await checkQrLayout(a);
 if(kind==='mac'){
  const panel=a.locator('.div-auth-pair .div-auth-panel');
  const padding=(await a.locator('main').boundingBox()).width-(await panel.boundingBox()).width;
  for(const edge of [520,519]){
   await a.setViewportSize({width:edge+padding,height:880});
   assert.equal((await panel.boundingBox()).width,edge);
   await checkQrLayout(a);
  }
  await a.setViewportSize({width,height:880});
 }
 assert(qr.width>=(width>=352?280:240));
 await settingsShot(a,'pair-'+desktop);
 const link=await readQr(a,canvas);
 assert(link?.startsWith('obsidian://drive-image-viewer?v=1&p=DIV1.'),'The QR code on screen cannot be read');
 await a.evaluate(()=>document.documentElement.className='theme-dark');
 assert(await readQr(a,canvas)===link,'Dark theme QR code cannot be read');
 await a.evaluate(()=>document.documentElement.className='theme-light');
 // Cancel first, then connect.
 await b.evaluate(link=>qa.scan(link),link);
 const confirmation=await b.locator('.modal').innerText();
 assert.match(confirmation,/Only continue if you just scanned the QR code on your own Mac\./);
 assert.match(confirmation,/This device can view and download all files this account can access in Google Drive\./);
 await btn(b,'Cancel').click();
 assert.deepEqual(await b.evaluate(()=>[qa.traffic.length,qa.secretMap.size,qa.saved.length]),[0,0,0]);
 await b.evaluate(link=>qa.scan(link),link);
 await settingsShot(b,'confirm-'+phone,true);
 await action(b,'Connect').click();
 await btn(b,'Disconnect').waitFor();
 assert.equal(await b.locator('.modal').count(),0);
 assert.deepEqual(await b.evaluate(()=>[qa.traffic,qa.notices]),[['oauth'],['Connected to Google Drive.']]);
 await b.evaluate(link=>qa.scan(link),link);
 await a.evaluate(link=>qa.scan(link),link);
 assert.deepEqual(await b.evaluate(()=>qa.notices.slice(1)),['This device is already connected. Disconnect it in the plugin settings first.']);
 assert.deepEqual(await a.evaluate(()=>qa.notices),['Scan this code with your iPhone or iPad.']);
 await settingsShot(b,'paired-'+phone);
 await a.clock.fastForward(120000);
 await a.getByText('The code is hidden',{exact:true}).waitFor();
 assert.equal(await canvas.count(),0);
 const placeholder=await a.locator('.div-auth-hidden').boundingBox();
 assert(Math.abs(qr.width-placeholder.width)<1&&Math.abs(qr.height-placeholder.height)<1);
 await settingsShot(a,'hidden-'+desktop);
 await show.click();
 await canvas.waitFor();
 const fresh=await readQr(a,canvas);
 assert(fresh&&fresh!==link);
 await steps.click();
 assert.equal(await canvas.count(),0);
 const details=new URL(fresh).searchParams;
 await checkCode(a,details.get('c'));
 await settingsShot(a,'manual-'+desktop);
 const copy=action(a,'Copy encrypted data');
 assert.equal(await a.locator('textarea').count(),0);
 await copy.click();
 assert.equal(await a.evaluate(()=>window.lastCopy),details.get('p'));
 assert.match(await a.locator('.div-auth-panel .div-auth-status').innerText(),
  /Copied\..*iPhone or iPad.*plugin's settings.*Can't scan\? Use a code instead.*paste the encrypted data/);
 await settingsShot(a,'copy-success-'+desktop);
 await a.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('Offline clipboard')}});
 await copy.click();
 const fallback=a.locator('textarea');
 await fallback.waitFor();
 assert(await fallback.evaluate(el=>el.readOnly&&el.value.startsWith('DIV1.')&&el.selectionStart===0&&el.selectionEnd===el.value.length));
 await settingsShot(a,'copy-failed-'+desktop);
 await a.clock.fastForward(600000);
 await a.getByText('This code expired',{exact:true}).waitFor();
 assert.equal(await a.locator('textarea,.div-auth-key').count(),0);
 await settingsShot(a,'expired-'+desktop);
 await action(a,'Show new code').click();
 await copy.waitFor();
 await action(a,scan).click();
 await canvas.waitFor();
 await action(a,'Done').click();
 assert.equal(await canvas.count(),0);
 await checkDisconnect(a,desktop);
 await checkDisconnect(b,phone);
 // Reuse the synthetic link's details to check manual error recovery on a disconnected device.
 const params=new URL(link).searchParams;
 await action(b,manual).tap();
 const submit=async()=>{
  await b.getByLabel('Encrypted data',{exact:true}).fill(params.get('p'));
  await b.getByLabel('Pairing code',{exact:true}).fill(params.get('c'));
  await action(b,'Connect').tap();
 };
 await b.evaluate(()=>{qa.rejectAccess=true});
 await submit();
 await b.getByText(/Google access has expired or been revoked/).waitFor();
 await settingsShot(b,'revoked-'+phone);
 await b.evaluate(()=>{qa.rejectAccess=false});
 await b.clock.setFixedTime(new Date(Date.now()+660000));
 await submit();
 await b.getByText(/pairing details expired/).waitFor();
 const expiry=await b.locator('.div-auth-error').innerText();
 assert.match(expiry,/Show new code.*Copy the new encrypted data and enter the new code/);
 assert.doesNotMatch(expiry,/QR|scan/i);
 await settingsShot(b,'expired-'+phone);
 assert(!await b.evaluate(()=>[...qa.secretMap.values()].some(Boolean)));
 assert.deepEqual([...mac.said,...device.said],[]);
 await mac.close();await device.close();
}
async function checkFallback(browser){
 const s=await shell(browser,1050,false,'long',true),p=s.p;
 await p.evaluate(()=>qa.showTab());
 // A deferred platform failure lets us inspect the pending and retry states.
 await p.evaluate(()=>{
  const native=crypto.subtle.encrypt;
  crypto.subtle.encrypt=()=>new Promise((_,reject)=>{qa.fail=()=>{crypto.subtle.encrypt=native;reject(Error('Test failure'))}});
 });
 const show=action(p,'Show QR code');
 await show.click();
 await p.waitForFunction(()=>!!qa.fail);
 assert(await show.isDisabled());
 await settingsShot(p,'preparing-mac');
 await p.evaluate(()=>qa.fail());
 await p.locator('.div-auth-error').waitFor();
 await settingsShot(p,'failed-mac');
 await show.click();
 await action(p,'Copy encrypted data').waitFor();
 assert.equal(await p.locator('canvas').count(),0);
 assert.equal(await action(p,scan).count(),0);
 await settingsShot(p,'long-link-mac');
 await action(p,'Done').click();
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
 await checkShortWindow(chromium,'light',false);
 await checkShortWindow(chromium,'dark',true);
 for(const [kind,b,w,m] of [['mac',chromium,1050,false],['tablet',webkit,768,true],['phone',webkit,375,true]]){
   await checkSetup(b,w,m,'setup-'+kind,false);
   await checkSetup(b,w,m,'setup-modern-'+kind,true);
   await checkEditor(b,m,'demo-'+kind,w);
   await checkGallery(b,w,m,kind);
   await checkSizes(b,w,m,kind);
   await checkInspect(b,w,m);
   if(kind!=='tablet'){
     await checkDisclosure(b,m);
     results.push([kind,await checkMedia(b,m)]);
   }
   console.log(kind,'passed');
 }
 await checkInspect(chromium,390,true);
 await checkSetup(webkit,320,true,'setup-small-phone',true);
 await checkFallback(chromium);
 await checkScan(chromium,webkit,1050,true,'mac');
 await checkScan(chromium,webkit,768,true,'tablet');
 await checkScan(chromium,webkit,320,false,'narrow');
 console.log('Scanning, sizes and inspection passed');
 const desktop=await shell(chromium,1000,false,true),mobile=await shell(webkit,390,true);
 const a=desktop.p,b=mobile.p;
 await a.evaluate(()=>qa.showTab());await b.evaluate(()=>qa.showTab());
 await action(a,'Show QR code').click();await action(a,manual).click();await action(a,'Copy encrypted data').click();
 await action(b,manual).tap();
 assert(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 const packet=await a.evaluate(()=>window.lastCopy);
 const key=(await a.locator('.div-auth-key').textContent()).replace(/\s+/g,'');
 assert(packet.startsWith('DIV1.')&&!packet.includes(key)&&!packet.includes('mock-long-session'));
 await b.locator('input[type=password]').first().fill(packet);
 await b.locator('input[type=password]').nth(1).fill(key);
 await action(b,'Connect').tap();
 await btn(b,'Disconnect').waitFor();
 assert.deepEqual(await b.evaluate(()=>qa.traffic),['oauth']);
 await action(a,'Done').click();
 for(const p of [a,b]){
   await btn(p,'Disconnect').click();
   assert(await p.evaluate(()=>[...qa.secretMap.values()].some(Boolean)));
   await btn(p,'Disconnect').click();
   assert(!await p.evaluate(()=>[...qa.secretMap.values()].some(Boolean)));
 }
 await desktop.close();await mobile.close();
 console.log('Cross-engine pairing, disconnect and synthetic media OK',JSON.stringify(results));
}finally{await chromium.close();await webkit.close()}
