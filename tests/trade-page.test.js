const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {root}=require('./helpers.cjs');
function context(doc){const c={Intl,Date,document:doc,PC_DATA:{10:{n:'绿毛虫'},1:{n:'妙蛙种子'}}};c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(root,'trade-page.js'),'utf8'),c);return c.PCG_TRADE_PAGE;}
test('行提示区分原生匹配、只读预测、真实结算，不猜未核实结果',()=>{
 const page=context(),now=Date.now();
 assert.match(page.notice({verdict:'waiting',forecast:{outcome:'match',at:now+60000}}).title,/预计匹配/);
 assert.match(page.notice({verdict:'waiting',forecast:{outcome:'return',at:now+60000}}).title,/预计到期退回/);
 assert.doesNotMatch(page.notice({verdict:'waiting',forecast:{outcome:'match',at:now+60000}}).title,/交换成功/);
 assert.match(page.notice({verdict:'waiting',ready:now}).title,/匹配中/);
 const pending={verdict:'waiting',forecastReason:'正在核实',expires:now+60000,marketNow:now};
 assert.match(page.notice(pending).detail,/剩余 1 分钟.*预测暂停.*正在核实/);
 assert.doesNotMatch(page.notice({...pending,mystery:true}).detail,/预测暂停/);
 assert.doesNotMatch(page.notice({...pending,verdict:'accepted',ready:now}).detail,/预测暂停/);
 assert.doesNotMatch(page.notice({verdict:'waiting',ready:now}).title,/预计成功/);
 assert.match(page.notice({verdict:'accepted',ready:now}).title,/已匹配，等待结算/);
 assert.match(page.notice({verdict:'returning'}).title,/未匹配，等待退回/);
 assert.match(page.outcomeNotice({outcome:'success',give:10,want:1}).title,/本次交换成功/);
 assert.match(page.outcomeNotice({outcome:'unknown',give:10,want:1}).title,/待确认/);
});
test('仅匹配本账号确切挂单 ID 和旧单槽，冲突卡片一律不贴',()=>{
 const page=context(),a={},b={},c={},d={};
 const buttons=[{dataset:{wd:'own'},closest:()=>a},{dataset:{wd:'wrong'},closest:()=>b},
  {id:'ot-withdraw',dataset:{},closest:()=>c},{dataset:{wd:'own'},closest:()=>d}];
 const screen={querySelectorAll:()=>buttons},rows=new Map([['own',{}],['legacy',{}]]);
 assert.equal(page.bindings(screen,rows,'legacy').length,1);assert.equal(page.bindings(screen,rows,'legacy')[0][0],c);
 buttons.pop();assert.equal(page.bindings(screen,rows,'legacy').length,2);
 buttons.push({dataset:{wd:'legacy'},closest:()=>a});assert.equal(page.bindings(screen,rows,'legacy').length,0);
});
function dom(){
 const all=[];
 class El{
  constructor(tag,classes=''){this.tag=tag;this.className=classes;this.dataset={};this.children=[];this.parent=null;this.textContent='';this.nodeType=1;all.push(this);}
  get classList(){return{contains:k=>this.className.split(' ').includes(k)};}
  get firstElementChild(){return this.children[0];}get lastElementChild(){return this.children.at(-1);}
  get nextElementSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1];}
  setAttribute(){}
  append(...nodes){for(const n of nodes){if(n.parent)n.remove();this.children.push(n);n.parent=this;}}
  insertBefore(n,b){if(n.parent)n.remove();const i=this.children.indexOf(b);this.children.splice(i<0?this.children.length:i,0,n);n.parent=this;}
  after(n){if(n.parent)n.remove();this.parent.children.splice(this.parent.children.indexOf(this)+1,0,n);n.parent=this.parent;}
  remove(){if(this.parent){const i=this.parent.children.indexOf(this);if(i>=0)this.parent.children.splice(i,1);this.parent=null;}}
  matches(sel){return sel.split(',').some(s=>s.trim().startsWith('.')&&this.classList.contains(s.trim().slice(1)));}
  closest(sel){for(let n=this;n;n=n.parent)if(n.matches(sel))return n;return null;}
  querySelectorAll(sel){const list=[];const visit=n=>{for(const child of n.children){if(sel==='.ot-link [data-wd], .ot-link #ot-withdraw'?(child.dataset.wd!=null||child.id==='ot-withdraw'):child.matches(sel))list.push(child);visit(child);}};visit(this);return list;}
  querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
 }
 const screen=new El('div','active'),box=new El('section','ot-linkbox'),card=new El('article','ot-link'),button=new El('button');button.dataset.wd='world-1';button.onclick=()=>{throw Error('不应点击');};screen.append(box);box.append(card);card.append(button);
 const doc={getElementById:id=>id==='screen-trade'?screen:null,createElement:tag=>new El(tag)};
 return {doc,screen,box,card,button};
}
test('原生 DOM 独立说明插入后幂等更新，离页换账号移除，不触碰真实按钮',()=>{
 const d=dom(),page=context(d.doc).create(),snapshot={active:true,scope:'x',legacyId:null,offers:[{id:'world-1',verdict:'waiting'}],recent:[]};
 page.update(snapshot);assert.equal(d.screen.querySelectorAll('.pcg-trade-notice').length,1);
 const note=d.card.nextElementSibling;assert.match(note.firstElementChild.textContent,/匹配中/);
 page.update({...snapshot,offers:[{id:'world-1',verdict:'accepted',ready:100}]});
 assert.equal(d.card.nextElementSibling,note);assert.match(note.firstElementChild.textContent,/已匹配/);assert.equal(d.screen.querySelectorAll('.pcg-trade-notice').length,1);
 page.update({...snapshot,offers:[],recent:[{id:'world-1',outcome:'success',give:10,want:1}]});
 assert.equal(d.screen.querySelectorAll('.pcg-trade-history').length,1);
 assert.match(d.screen.querySelector('.pcg-trade-notice').firstElementChild.textContent,/本次交换成功/);
 page.update(null);assert.equal(d.screen.querySelectorAll('.pcg-trade-notice').length,0);assert.equal(d.screen.querySelectorAll('.pcg-trade-history').length,0);
 assert.equal(d.button.parent,d.card);assert.equal(typeof d.button.onclick,'function');
});

test('倒计时只使用游戏快照时间；过时只是等待结算，不把预测当实际到账',()=>{
 const page=context(),wall=Date.now(),base={verdict:'waiting',forecast:{outcome:'match',at:wall+3*60000}};
 const future=page.notice({...base,marketNow:wall+60000});assert.match(future.detail,/剩余 2 分钟/);
 const past=page.notice({...base,marketNow:wall+4*60000});assert.match(past.title,/已到，待游戏结算/);assert.doesNotMatch(past.title,/交换成功|已成交/);
 const unknown=page.notice({...base,marketNow:null});assert.match(unknown.detail,/时钟待同步/);assert.doesNotMatch(unknown.detail,/剩余/);
 assert.match(page.notice({verdict:'waiting',mystery:true}).title,/神秘挂单/);
});
