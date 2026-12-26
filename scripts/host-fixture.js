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
const secretMap = new Map(), traffic = [], tabs = [], commands = [], reading = [], ext = [], notices = [], links = new Map(), saved = [];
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
// Obsidian adds these to every node, including fragments.
Object.assign(Node.prototype,{
 createEl(t,p,f){return create(this,t,p,f)},createDiv(p,f){return create(this,'div',p,f)},
 createSpan(p,f){return create(this,'span',p,f)},
 createSvg(t,p){
  const x=document.createElementNS('http://www.w3.org/2000/svg',t);
  for(const [k,v] of Object.entries(p?.attr||{}))x.setAttribute(k,v);
  this.append(x);return x;
 },
 instanceOf(type){return this instanceof type}
});
window.createFragment=fn=>{const el=document.createDocumentFragment();fn?.(el);return el};
Object.assign(HTMLElement.prototype,{
 addClass(...n){this.classList.add(...n)},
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
  registerObsidianProtocolHandler(action,fn){links.set(action,fn)}
  async loadData(){return saved.at(-1)??null} async saveData(data){saved.push(data)}
}
class MarkdownRenderChild extends Component{constructor(el){super();this.containerEl=el}}
// window.modern selects how Obsidian 1.13 and later build the page. Rows with the same name are reused.
class PluginSettingTab{
  items=new Map();
  constructor(app,plugin){this.app=app;this.plugin=plugin;this.containerEl=document.querySelector('#settings')}
  open(){if(window.modern)this.renderTab();else this.display()}
  update(){if(this.items.size)this.renderTab()}
  renderTab(){
    const [group]=this.getSettingDefinitions(),kept=this.items;
    const panel=this.containerEl.querySelector('.setting-items')??this.containerEl.createDiv('setting-group '+group.cls).createDiv('setting-items');
    for(const {stop} of kept.values())stop();
    this.items=new Map();
    for(const {name,desc,render} of group.items){
      const row=kept.get(name)?.row??new Setting(panel);kept.delete(name);
      row.controlEl.replaceChildren();panel.append(row.setName(name).setDesc(desc).settingEl);
      this.items.set(name,{row,stop:render(row)});
    }
    for(const {row} of kept.values())row.settingEl.remove();
  }
}
class Setting{
  constructor(el){this.settingEl=el.createDiv('setting-item');this.infoEl=this.settingEl.createDiv('setting-item-info');this.nameEl=this.infoEl.createDiv('setting-item-name');this.descEl=this.infoEl.createDiv('setting-item-description');this.controlEl=this.settingEl.createDiv('setting-item-control')}
  setName(n){this.nameEl.replaceChildren(n);return this} setDesc(d){this.descEl.replaceChildren(d.cloneNode?.(true)??d);return this}
  setHeading(){this.settingEl.classList.add('setting-item-heading');return this}
  setClass(c){this.settingEl.classList.add(c);return this}
  addButton(fn){const buttonEl=this.controlEl.createEl('button');fn({buttonEl,setButtonText(t){buttonEl.textContent=t;return this},setCta(){buttonEl.classList.add('mod-cta');return this},onClick(cb){buttonEl.onclick=cb;return this},setWarning(){buttonEl.classList.add('mod-warning');return this},setDisabled(d){buttonEl.disabled=d;return this}});return this}
  addDropdown(fn){const selectEl=this.controlEl.createEl('select',{cls:'dropdown'});fn({selectEl,addOptions(o){for(const [value,text] of Object.entries(o))selectEl.createEl('option',{text,attr:{value}});return this},setValue(v){selectEl.value=v;return this},onChange(cb){selectEl.onchange=()=>cb(selectEl.value);return this}});return this}
  addText(fn){const inputEl=this.controlEl.createEl('input',{type:'text'});inputEl.spellcheck=false;fn({inputEl,setPlaceholder(t){inputEl.placeholder=t;return this},setValue(v){inputEl.value=v;return this},getValue(){return inputEl.value},onChange(cb){inputEl.oninput=()=>cb(inputEl.value);return this}});return this}
}
class Modal extends Component{constructor(a){super();this.app=a;this.modalEl=document.createElement('div');this.modalEl.className='modal';this.titleEl=this.modalEl.createEl('h3',{cls:'modal-title'});this.contentEl=this.modalEl.createDiv('modal-content')}open(){document.body.append(this.modalEl);this.onOpen?.()}close(){this.onClose?.();this.modalEl.remove()}setTitle(s){this.titleEl.textContent=s}}
const scope='https://www.googleapis.com/auth/drive.readonly';
async function requestUrl(req){
 const {url}=req;const dest=new URL(url);
 const respond=(status,data={})=>({status,json:data,text:JSON.stringify(data),arrayBuffer:new ArrayBuffer(0),headers:{}});
 if(url==='https://oauth2.googleapis.com/token'){
   traffic.push('oauth');
   if(window.qa.rejectAccess)return respond(400,{error:'invalid_grant'});
   return respond(200,{scope,access_token:'mock-session',expires_in:3600,token_type:'Bearer',refresh_token:'mock-long-session'});
 }
 // Only LargeDriveId photos have a thumbnail. It is as large as the address asks for.
 if(dest.hostname==='lh3.googleusercontent.com'&&req.headers?.Authorization==='Bearer mock-session'){
   const edge=Number(/=s(\d+)$/.exec(dest.pathname)[1]);
   traffic.push('thumbnail '+edge);
   return {...respond(200),headers:{'content-type':'image/jpeg'},arrayBuffer:await photo(edge)};
 }
 if(dest.hostname!=='www.googleapis.com'||req.headers?.Authorization!=='Bearer mock-session')throw new Error('Unexpected request');
 if(dest.searchParams.get('alt')!=='media'){
   traffic.push('metadata');if(url.includes('NotFound0000'))return respond(404);
   return respond(200,{mimeType:'image/jpeg',capabilities:{canDownload:true},trashed:false,size:'3000',thumbnailLink:url.includes('LargeDriveId')?'https://lh3.googleusercontent.com/sample=s220':undefined,imageMediaMetadata:{width:480,height:320}});
 }
 traffic.push('image');
 const cv=document.createElement('canvas');cv.width=480;cv.height=320;const g=cv.getContext('2d');
 g.fillStyle='#dcf4e8';g.fillRect(0,0,480,320);g.fillStyle='#125241';g.font='30px sans-serif';g.fillText('Private sample',55,165);
 const bytes=await new Promise(r=>cv.toBlob(async blob=>r(await blob.arrayBuffer()),'image/jpeg'));
 return {...respond(200),headers:{'content-type':'image/jpeg'},arrayBuffer:bytes};
}
// A receipt with fine print, so the difference between two sizes is visible.
async function photo(width){
 const cv=document.createElement('canvas'),g=cv.getContext('2d'),k=width/1280;cv.width=width;cv.height=width*.75;g.scale(k,k);
 g.fillStyle='#e9e2d6';g.fillRect(0,0,1280,960);g.fillStyle='#fffdf8';g.fillRect(330,60,620,840);
 g.fillStyle='#1f3b34';g.font='600 44px sans-serif';g.fillText('Sample receipt',390,150);g.font='15px sans-serif';
 for(let i=0;i<24;i++){g.fillText('Item '+(i+1)+', small print for checking detail',390,205+i*27);g.fillText((i*7%50+3)+'.00',850,205+i*27)}
 return (await new Promise(r=>cv.toBlob(r,'image/jpeg',.9))).arrayBuffer();
}
const Platform={isDesktop:!window.phone,isMobile:!!window.phone,isDesktopApp:!window.phone,isIosApp:!!window.phone};
// Minimal SVG stand-ins for Obsidian's eye icons.
function setIcon(button,name){
  button.replaceChildren();
  if(name!=='eye'&&name!=='eye-off')return;
  const icon=button.createSvg('svg',{attr:{class:'svg-icon',viewBox:'0 0 24 24',width:20,height:20,fill:'none',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','aria-hidden':'true'}});
  icon.createSvg('path',{attr:{d:'M2 12Q12 -3 22 12Q12 27 2 12Z'}});
  icon.createSvg('circle',{attr:{cx:12,cy:12,r:3}});
  if(name==='eye-off')icon.createSvg('path',{attr:{d:'M3 3L21 21'}});
}
const api={Plugin,MarkdownRenderChild,PluginSettingTab,Component,Platform,Modal,Setting,editorLivePreviewField:live,requestUrl,
 Notice:class{constructor(m){notices.push(m)}},setIcon,requireApiVersion:v=>window.modern||Number(v.split('.')[1])<=11,createEl:(t,p)=>create(document.createDocumentFragment(),t,p)};
window.module={exports:{}};window.exports=window.module.exports;
window.require=k=>{
 if(k==='obsidian')return api;
 if(k==='@codemirror/view')return view;
 if(k==='@codemirror/state')return state;
 throw new Error('Unexpected import on boot: '+k);
};
let vm,driver,children=[];
window.qa={traffic,notices,saved,commands,tabs,secretMap,
 async boot(login=false){
   if(login)store.setSecret('drive-image-viewer-google-grant',JSON.stringify({clientId:'demo-account.apps.googleusercontent.com',clientSecret:'mock-only',refresh:login==='long'?'test'.repeat(450):'mock-long-session'}));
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
 showTab(){tabs[0].open()},
 scan(link){const url=new URL(link);links.get(url.hostname)({action:url.hostname,...Object.fromEntries(url.searchParams)})},
 close(){for(const c of children)c.unload();children=[];vm?.destroy();tabs[0]?.hide?.();driver.unload()}
};
