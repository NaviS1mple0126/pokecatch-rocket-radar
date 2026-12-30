// 普通续果在原页核对原生执行与持久库存；手动和目标树果保留既有入口。
(function (root) {
  'use strict';
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const journalKey=s=>'pcg.berry.pending.v1:'+encodeURIComponent(s);
  const keys=['razz-berry','golden-razz-berry','cheri-berry','bluk-berry','nanab-berry','enigma-berry','pinap-berry','lansat-berry','starf-berry','rowap-berry','pomeg-berry'];
  const sameProof=(a,b)=>!!a&&!!b&&a.scope===b.scope&&a.key===b.key&&a.amount===b.amount&&a.until===b.until;
  // 实时库存变化不等于原生落盘；同一账号的果效/扣量还必须有本地保存回执。
  const persisted=()=>root.PCG_SAVE?.read(true);
  const savedMatch=(rules,proof,live,now=Date.now(),readSaved=persisted)=>{
    if(!rules.verified(proof,live,now))return false;
    try{const disk=readSaved();return rules.verified(proof,disk,now)&&sameProof(rules.proof(live,proof.key,now),rules.proof(disk,proof.key,now));}catch{return false;}
  };
  function validRecord(r,scope,hash=root.PCG_ROAD_SHINY?.hash){
    if(!r||r.v!==1||r.scope!==scope||typeof r.id!=='string'||!r.id||r.id.length>128||!Number.isSafeInteger(r.at)||r.at<0||typeof hash!=='function')return false;
    const p=r.proof,split=scope.indexOf('|');
    return split>0&&p?.scope===String(hash(scope.slice(0,split)))+scope.slice(split)&&keys.includes(p.key)&&Number.isSafeInteger(p.amount)&&p.amount>0&&Number.isFinite(p.until)&&p.until>=0;
  }
  function createCoordinator({coordinate,storage=root.chrome?.storage?.local,read=()=>root.PCG_BERRIES.read(),readSaved=persisted,nativeScope=()=>root.PCG_NATIVE_NAVIGATION?.liveScope?.(),clock=Date.now,id=()=>root.crypto?.randomUUID?.()||'berry-'+Date.now()+'-'+Math.random().toString(36).slice(2)}={}){
    const rules=()=>root.PCG_BERRIES;
    const scopeOf=save=>root.PCG_OPERATION_CLIENT?.verifiedScope(save,nativeScope(),root.PCG_ROAD_SHINY?.hash,rules().scope(save));
    const waiting=(reason,pending)=>({ok:false,clicked:false,reason,...(pending?{pending}:{})});
    async function peek(save=read()){
      if(coordinate?.busy)return undefined;
      if(!storage?.get)return null;const scope=scopeOf(save);if(!scope)return null;
      try{
        const rec=(await storage.get(journalKey(scope)))?.[journalKey(scope)]??null;
        if(coordinate?.busy)return undefined;
        if(rec===null)return null;
        if(!validRecord(rec,scope))return {invalid:true};
        if(savedMatch(rules(),rec.proof,save,clock(),readSaved)&&coordinate){
          const r=await coordinate.run(scope,async()=>{
            const live=await coordinate.load(scope);
            if(live===null)return null;
            const fresh=read();
            if(validRecord(live,scope)&&live.id===rec.id&&sameProof(live.proof,rec.proof)&&scopeOf(fresh)===scope&&savedMatch(rules(),live.proof,fresh,clock(),readSaved)){await coordinate.save(scope,null);return null;}
            return validRecord(live,scope)?live:{invalid:true};
          });
          if(r.acquired)return r.value;
        }
        return rec;
      }catch{return {invalid:true};}
    }
    async function reset(expected){
      if(!expected||!coordinate)return false;
      const scope=scopeOf(read());if(scope!==expected.scope||!validRecord(expected,scope))return false;
      const r=await coordinate.run(scope,async()=>{
        const record=await coordinate.load(scope);
        if(!validRecord(record,scope)||record.id!==expected.id||!sameProof(record.proof,expected.proof)||scopeOf(read())!==scope)return false;
        await coordinate.save(scope,null);return true;
      });return r.acquired===true&&r.value===true;
    }
    async function execute(key,valid,act){
      const scope=scopeOf(read());
      if(!scope||!coordinate)return waiting('实时账号或后台果子协调暂不可用');
      let prepared=null,result=null;
      const r=await coordinate.run(scope,async()=>{
        const previous=await coordinate.load(scope),fresh=read();
        if(scopeOf(fresh)!==scope||!valid())return waiting('账号或用果授权已变化');
        if(previous!==null){
          if(!validRecord(previous,scope))return waiting('果子操作记录损坏，禁止重复消费',{invalid:true});
          if(savedMatch(rules(),previous.proof,fresh,clock(),readSaved)){await coordinate.save(scope,null);return waiting('已核实上次果效，下一轮再判断');}
          return waiting('上次用果结果待核实，请核对库存后解除保护',previous);
        }
        const beforeClick=async proof=>{
          const live=read();
          if(prepared||!coordinate.alive(scope)||scopeOf(live)!==scope||!valid()||!sameProof(proof,rules().proof(live,key,clock()))||!sameProof(proof,rules().proof(readSaved(),key,clock())))return false;
          prepared={v:1,id:id(),scope,at:clock(),proof:{...proof}};
          if(!validRecord(prepared,scope))return false;
          await coordinate.save(scope,prepared);
          return coordinate.alive(scope)&&scopeOf(read())===scope;
        };
        result=await act({beforeClick,readSaved,alive:()=>coordinate.alive(scope)&&scopeOf(read())===scope});
        if(prepared){
          if(result?.clicked===false||result?.ok===true&&savedMatch(rules(),prepared.proof,read(),clock(),readSaved)){
            await coordinate.save(scope,null);prepared=null;
          }else return {...result,ok:false,pending:prepared};
        }
        return result;
      });
      // 已写入的操作即使失去连接也不可被自动重放；若已点击保留准确的消费前证据。
      return r.acquired?r.value:{ok:false,clicked:result?.clicked===true,reason:r.reason||'果子操作记录待核实',...(prepared?{pending:prepared,proof:prepared.proof}:{})};
    }
    return {execute,peek,reset};
  }
  async function eat(key, stillValid = () => true, action = {}) {
    if(action.coordination)return action.coordination.execute(key,stillValid,lease=>eatNative(key,stillValid,{...action,...lease}));
    return eatNative(key,stillValid,action);
  }
  async function eatNative(key, stillValid = () => true, action = {}) {
    const rules = root.PCG_BERRIES, doc = root.document;
    const read = rules.read;
    const hasModal = () => root.PCG_MAP_ACTIONS?.hasModal?.() ?? !!doc.querySelector('#modal-root.open');
    const first = read(), firstScope = rules.scope(first),revision=first?.accountRevision,readSaved=action.readSaved||persisted;
    if (!rules.catalog[key]?.automatic || !firstScope) return { ok: false, reason: '不支持自动使用该果子' };
    const config={duration:action.stack===true?action.duration:60,reserve:action.reserve};
    const valid = () => {
      const save = read();
      const candidate=rules.plan(save,key,config);
      return (action.alive?.()??true) && stillValid() && rules.scope(save) === firstScope && save?.accountRevision===revision && !!candidate && (action.stack === true ? candidate.stack : !candidate.stack) && !hasModal();
    };
    const waiting = reason => ({ ok: false, clicked: false, reason });
    const click = element => {
      if (!valid() || !element || element.disabled || element.hidden || element.isConnected === false || !element.getClientRects().length) return false;
      element.click(); return true;
    };
    let clicked = false, before = null;
    async function clickBerry(requireVisible) {
      const cell = doc.querySelector(`#bag-panel .bag-cell.berry[data-k="${key}"]`);
      if (!valid() || !cell || cell.disabled || cell.isConnected === false ||
        cell.getAttribute?.('aria-disabled') === 'true' || cell.classList?.contains('empty') ||
        typeof cell.click !== 'function' || requireVisible && (cell.hidden || !cell.getClientRects().length)) return null;
      before = rules.proof(read(), key);
      if(!sameProof(before,rules.proof(readSaved(),key)))return false;
      if(action.beforeClick){
        if(!await action.beforeClick(before))return false;
        if(!valid()||!sameProof(before,rules.proof(read(),key))||!sameProof(before,rules.proof(readSaved(),key))||doc.querySelector(`#bag-panel .bag-cell.berry[data-k="${key}"]`)!==cell||cell.disabled||cell.isConnected===false||cell.getAttribute?.('aria-disabled')==='true'||cell.classList?.contains('empty')||requireVisible&&(cell.hidden||!cell.getClientRects().length))return false;
      }
      // 背包被页面隐藏或折叠并不代表原按钮失效；最终由原生处理器消费。
      clicked = true;
      cell.click();
      return before;
    }
    async function confirm(proof) {
      for (let n = 0; n < 6; n++) {
        const after = read();
        if (after && (rules.scope(after) !== firstScope||after.accountRevision!==revision)) return { ok: false, clicked: true, proof, reason: '背包或账号已切换，停止本次操作' };
        if (savedMatch(rules,proof,after,Date.now(),readSaved)) return { ok: true, clicked: true, proof };
        await wait(200);
      }
      return { ok: false, clicked: true, proof, reason: '已点击但尚未确认库存和果效；暂停重复使用' };
    }
    try {
      if (!valid()) return waiting('等待当前效果结束、弹窗关闭或账号稳定后重试');
      // 普通续果不借用页面；目标捕获前的树果与显式操作保留各自原路径。
      if(action.renewal===true&&action.beforeClick&&root.PCG_NATIVE_NAVIGATION?.berryCommand){
        const nav=root.PCG_NATIVE_NAVIGATION,scope=nav.liveScope(),proof=rules.proof(read(),key);
        const args={scope,revision,key,amount:proof.amount,until:proof.until,stack:action.stack===true,...rules.preference(config)};
        const pre=nav.berryCommand(false,args);
        if(pre?.ready&&Number.isSafeInteger(pre.grant)){
          if(!valid()||!await action.beforeClick(proof)||!valid()||!sameProof(proof,rules.proof(read(),key))||!sameProof(proof,rules.proof(readSaved(),key)))return waiting('续果授权、账号或库存已变化，本次未使用');
          before=proof;clicked=true;
          const reply=nav.berryCommand(true,{...args,grant:pre.grant});
          if(reply?.called===false)return waiting(reply.reason||'原生续果未执行');
          if(!reply?.ok||!Number.isSafeInteger(reply.until))return {clicked:true,ok:false,proof,reason:reply?.reason||'等待核对上次用果'};
          const final=await confirm(proof);
          if(final.ok&&rules.proof(readSaved(),key).until!==reply.until)return {clicked:true,ok:false,proof,reason:'实际保存的果效与原生回执不同'};
          return final;
        }
        if(pre&&pre.unavailable!==true)return waiting(pre.reason||'等待原生续果条件');
      }
      const mounted = await clickBerry(false);
      if(mounted===false)return waiting('用果条件已变化，本次未点击');
      if (mounted !== null) return await confirm(mounted);
      if(action.renewal===true)return {...waiting('原地续果入口未就绪，请先打开游戏背包；原续果设置已保留'),needsBag:true};
      if (!doc.querySelector('#screen-adventure.active')) {
        const side = doc.querySelector('#side [data-screen="adventure"]');
        const entry = side?.getClientRects().length ? side : doc.querySelector('#tabs [data-screen="adventure"]');
        if (!click(entry)) return waiting('等待冒险入口就绪，随后自动续吃');
        await wait(300);
      }
      if (!doc.querySelector('#screen-adventure.active')) return waiting('等待冒险页面加载');
      const fold = doc.querySelector('#bag-panel.folded .zone-head');
      if (fold) { if (!click(fold)) return waiting('等待游戏背包展开'); await wait(100); }
      const amount = doc.querySelector('#screen-adventure.active') ? await clickBerry(true) : null;
      if(amount===false)return waiting('用果条件已变化，本次未点击');
      if (amount === null) {
        return waiting('等待' + rules.catalog[key].name + '按钮就绪，随后自动续吃');
      }
      return await confirm(amount);
    } catch {
      return { ok: false, clicked, proof:before, reason: clicked?'原生操作结果待核实，暂停重复使用':'游戏页面暂时不可操作，稍后重试' };
    }
  }
  function bindUse(coordination,{canRun,cancel,acquire,release,allowed}){
    return async(key,valid,action)=>{
      if(!canRun())return {ok:false,clicked:false,reason:'等待风险确认或当前操作完成'};
      cancel();
      const lease=acquire();if(!lease)return {ok:false,clicked:false,reason:'等待当前操作完成'};
      try{return await root.PCG_BERRY_ACTIONS.eat(key,()=>allowed()&&valid(),{...action,renewal:true,coordination});}
      finally{release(lease);}
    };
  }
  root.PCG_BERRY_ACTIONS = { eat,createCoordinator,validRecord,journalKey,bindUse };
  if(typeof module==="object"&&module.exports)module.exports=root.PCG_BERRY_ACTIONS;
})(typeof window !== 'undefined' ? window : globalThis);
