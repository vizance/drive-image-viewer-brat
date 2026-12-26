// Offline stand-ins for Obsidian's UI and network only. Actual CodeMirror and packaged plugin are injected.
import * as state from '@codemirror/state';
import * as view from '@codemirror/view';
import pluginManifest from '../manifest.json';
const {EditorView} = view, {StateField} = state;
const switchLive = state.StateEffect.define();
const live = StateField.define({create: () => true, update(value,tr) {
  for(const effect of tr.effects) if(effect.is(switchLive)) value=effect.value;
  return value;
}});
const secretMap = new Map(), traffic = [], tabs = [], commands = [], reading = [], ext = [], notices = [];
const store = {setSecret(k,v){secretMap.set(k,v)},getSecret(k){return secretMap.get(k)??null}};
const events=new Map(), baseLeaves=[];
const app = {secretStorage:store, workspace:{
  onLayoutReady(callback){callback()},
  on(type,fn){const f=events.get(type)??new Set();events.set(type,f);f.add(fn);return {type,fn}},
  trigger(type){for(const fn of events.get(type)??[])fn()},
  getLeavesOfType(type){return type==='bases'?baseLeaves:[]}
}};
const create=(el,t,p,cb)=>{
  const x=el.ownerDocument.createElement(t); el.append(x);
  if(typeof p==='string') x.className=p;
  else if(p){
    if(p.cls)x.className=[p.cls].flat().join(' ');
    if(p.text)x.textContent=p.text;
    for(const [k,v] of Object.entries(p.attr||{}))x.setAttribute(k,v);
    for(const key of ['href','type','placeholder','value','title'])if(p[key])x[key]=p[key];
  }
  cb?.(x);return x;
};
Object.assign(HTMLElement.prototype,{
 createEl(t,p,f){return create(this,t,p,f)},createDiv(p,f){return create(this,'div',p,f)},
 createSpan(p,f){return create(this,'span',p,f)},addClass(...n){this.classList.add(...n)},
 addClasses(n){this.classList.add(...n)},removeClass(...n){this.classList.remove(...n)},
 toggleClass(c,v){this.classList.toggle(c,v)},empty(){this.replaceChildren()},setText(v){this.textContent=v},
 setCssProps(p){for(const [k,v] of Object.entries(p))this.style.setProperty(k,v)},
 hide(){this.hidden=true},show(){this.hidden=false},setAttr(k,v){this.setAttribute(k,v)}, setAttrs(p){for(const k in p)this.setAttr(k,p[k])},
 getAttr(k){return this.getAttribute(k)}
});
class Component{
  stops=[];register(fn){this.stops.push(fn)}
  registerEvent(){} registerDomEvent(el,t,fn){el.addEventListener(t,fn);this.register(()=>el.removeEventListener(t,fn))}
  unload(){this.onunload?.();for(const fn of this.stops.splice(0))fn()}
}
class Plugin extends Component{
  app=app;manifest={...pluginManifest};
  registerEditorExtension(e){ext.push(e)} registerMarkdownPostProcessor(fn){reading.push(fn)}
  addCommand(cmd){commands.push(cmd)} addSettingTab(tab){tabs.push(tab)}
}
class MarkdownRenderChild extends Component{constructor(el){super();this.containerEl=el}}
class PluginSettingTab{constructor(app,plugin){this.app=app;this.plugin=plugin;this.containerEl=document.querySelector('#settings')}}
class Setting{
  constructor(el){this.settingEl=el.createDiv('setting-item');this.infoEl=this.settingEl.createDiv('setting-item-info');this.nameEl=this.infoEl.createDiv('setting-item-name');this.descEl=this.infoEl.createDiv('setting-item-description');this.controlEl=this.settingEl.createDiv('setting-item-control')}
  setName(n){this.nameEl.replaceChildren(n);return this} setDesc(d){this.descEl.replaceChildren(d);return this}
  setHeading(){this.settingEl.classList.add('setting-item-heading');return this}
  setClass(c){this.settingEl.classList.add(c);return this}
  addButton(fn){const buttonEl=this.controlEl.createEl('button');fn({buttonEl,setButtonText(t){buttonEl.textContent=t;return this},setCta(){buttonEl.classList.add('mod-cta');return this},onClick(cb){buttonEl.onclick=cb;return this},setWarning(){buttonEl.classList.add('mod-warning');return this},setDisabled(d){buttonEl.disabled=d;return this}});return this}
  addText(fn){const inputEl=this.controlEl.createEl('input',{type:'text'});inputEl.spellcheck=false;fn({inputEl,setPlaceholder(t){inputEl.placeholder=t;return this},setValue(v){inputEl.value=v;return this},getValue(){return inputEl.value},onChange(cb){inputEl.oninput=()=>cb(inputEl.value);return this}});return this}
}
class Modal extends Component{constructor(a){super();this.app=a;this.modalEl=document.createElement('div');this.titleEl=this.modalEl.createEl('h3');this.contentEl=this.modalEl.createDiv()}open(){document.body.append(this.modalEl);this.onOpen?.()}close(){this.onClose?.();this.modalEl.remove()}setTitle(s){this.titleEl.textContent=s}}
const scope='https://www.googleapis.com/auth/drive.readonly';
async function requestUrl(req){
 const {url}=req;const dest=new URL(url);
 const respond=(status,data={})=>({status,json:data,text:JSON.stringify(data),arrayBuffer:new ArrayBuffer(0),headers:{}});
 if(url==='https://oauth2.googleapis.com/token'){
   traffic.push('oauth');
   return respond(200,{scope,access_token:'mock-session',expires_in:3600,token_type:'Bearer',refresh_token:'mock-long-session'});
 }
 if(dest.hostname!=='www.googleapis.com'||req.headers?.Authorization!=='Bearer mock-session')throw new Error('Unexpected request');
 if(dest.searchParams.get('alt')!=='media'){
   traffic.push('metadata');if(url.includes('NotFound0000'))return respond(404);
   return respond(200,{mimeType:'image/jpeg',capabilities:{canDownload:true},trashed:false,size:'3000',imageMediaMetadata:{width:480,height:320}});
 }
 traffic.push('image');
 const cv=document.createElement('canvas');cv.width=480;cv.height=320;const g=cv.getContext('2d');
 g.fillStyle='#dcf4e8';g.fillRect(0,0,480,320);g.fillStyle='#125241';g.font='30px sans-serif';g.fillText('Private sample',55,165);
 const bytes=await new Promise(r=>cv.toBlob(async blob=>r(await blob.arrayBuffer()),'image/jpeg'));
 return {...respond(200),headers:{'content-type':'image/jpeg'},arrayBuffer:bytes};
}
const Platform={isDesktop:!window.phone,isMobile:!!window.phone,isDesktopApp:!window.phone,isIosApp:!!window.phone};
const api={Plugin,MarkdownRenderChild,PluginSettingTab,Component,Platform,Modal,Setting,editorLivePreviewField:live,requestUrl,
 Notice:class{constructor(m){notices.push(m)}},setIcon(){},createEl:(t,p)=>create(document.createDocumentFragment(),t,p)};
window.module={exports:{}};window.exports=window.module.exports;
window.require=k=>{
 if(k==='obsidian')return api;
 if(k==='@codemirror/view')return view;
 if(k==='@codemirror/state')return state;
 throw new Error('Unexpected import on boot: '+k);
};
let vm,driver,children=[];
window.qa={traffic,notices,commands,tabs,secretMap,
 async boot(login=false){
   if(login)store.setSecret('drive-image-viewer-google-grant',JSON.stringify({clientId:'demo-account.apps.googleusercontent.com',clientSecret:'mock-only',refresh:'mock-long-session'}));
   const Impl=window.module.exports.default??window.module.exports;
   driver=new Impl();await driver.onload();
   if(!ext.length||!reading.length||!tabs.length)throw Error('missing integration');
 },
 edit(text,anchor=0){
   if(!vm)vm=new EditorView({parent:document.querySelector('#editor'),state:state.EditorState.create({doc:'',extensions:[EditorView.lineWrapping,live,...ext]})});
   vm.dispatch({changes:{from:0,to:vm.state.doc.length,insert:text},selection:{anchor},scrollIntoView:true,userEvent:'input.paste'});
 },
 doc(){return vm.state.doc.toString()},
 mode(value){vm.dispatch({effects:switchLive.of(value)})},
 cursor(anchor){vm.dispatch({selection:{anchor},scrollIntoView:true})},
 selection(){return vm.state.selection.main.head},
 focus(){vm.focus()},
 gallery(urls){
   const leaf=document.querySelector('main').createDiv('workspace-leaf-content');
   leaf.dataset.type='bases';
   const cards=leaf.createDiv('view-content').createDiv('bases-view').createDiv('bases-cards-container').createDiv('bases-cards-group');
   this.opened=[];
   for(const [index,url] of urls.entries()){
     const item=cards.createDiv('bases-cards-item'),cover=item.createDiv('bases-cards-cover');
     item.onclick=()=>this.opened.push(index);
     if(url)cover.style.backgroundImage='url("'+url+'")';
     cover.style.backgroundSize=index%2===0?'contain':'cover';
     item.createDiv({text:['Daily note','Test photo','Other image','No image'][index]||'Photo'});
   }
   baseLeaves.push({view:{containerEl:leaf,getViewType:()=>'bases'}});
   app.workspace.trigger('layout-change');
 },
 leaveGallery(){baseLeaves.length=0;app.workspace.trigger('layout-change')},
 async read(url){
   const el=document.querySelector('#reading');el.empty();
   const p=el.createEl('p');p.createEl('a',{cls:'external-link',text:url,href:url});
   for(const fn of reading)await fn(el,{addChild(c){children.push(c);c.onload?.()},sourcePath:'sample.md',getSectionInfo(){return {text:url,lineStart:0,lineEnd:0}}});
 },
 showTab(){tabs[0].display()},
 close(){for(const c of children)c.unload();children=[];vm?.destroy();tabs[0]?.hide?.();driver.unload()}
};
