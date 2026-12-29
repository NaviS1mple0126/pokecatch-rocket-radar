// 模拟实际扩展 Port 双向消息、断开以及独立页面；不接触实际账号。
const {create,recordDomain,nurseryDomain,PORT}=require('../operation-coordinator.js');
const {validRecord}=require('../trade-session.js');
function pair(service,tabId){
 const events=()=>{const list=[];return {addListener(fn){list.push(fn);},emit(x){for(const fn of list)fn(x);}};};
 const a={name:PORT,onMessage:events(),onDisconnect:events()},b={name:PORT,onMessage:events(),onDisconnect:events()};
 let closed=false;
 const disconnect=()=>{if(closed)return;closed=true;queueMicrotask(()=>{a.onDisconnect.emit();b.onDisconnect.emit();});};
 for(const [x,y] of [[a,b],[b,a]]){x.disconnect=disconnect;x.postMessage=m=>{if(closed)throw Error('disconnected');const clone=structuredClone(m);queueMicrotask(()=>{if(!closed)y.onMessage.emit(clone);});};}
 if(tabId!==undefined)b.sender={tab:{id:tabId}};
 service.connect(b);return a;
}
const records={candy:recordDomain('candy',require('../candy-session.js').validRecord),nature:recordDomain('nature',require('../nature-session.js').validRecord),nursery:nurseryDomain(require('../nursery-resume.js'),require('../road-shiny.js').hash),berry:recordDomain('berry',require('../berry-actions.js').validRecord),road:recordDomain('road',require('../map-actions.js').validRecord),title:recordDomain('title',require('../title-continue.js').validRecord)};
function runtime(storage,service=create({storage,validRecord,records})){return {connect:()=>pair(service)};}
module.exports={runtime,pair,records};
