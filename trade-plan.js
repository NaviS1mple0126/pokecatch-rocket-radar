// 只读方案：真实库存的进化覆盖、原生交易预览与市场比较值分开处理，不执行/预测交易。
(function(root){
  'use strict';
  const integer=n=>Number.isSafeInteger(n)&&n>0, finite=n=>typeof n==='number'&&Number.isFinite(n);
  function account(save){
    if(!save?.trainer||save.trainer.since==null||save.trainer.id==null)return null;
    const link=save.link;
    return save.trainer.since+':'+save.trainer.id+'|'+(link?link.from+'>'+link.to+':'+link.side:'all');
  }
  function project(snapshot,stock){
    if(!snapshot||!snapshot.complete||snapshot.mode!=='world'||!Array.isArray(snapshot.targets)||
      !snapshot.stock||!Array.isArray(snapshot.stock.mons)||!snapshot.stock.dex)return {ready:false,rows:[]};
    const source=stock?.live||stock;
    if(source?.trainer&&account(source)!==snapshot.scope)return {ready:false,rows:[]};
    const inv=root.PCG_SHINY_INVENTORY;
    if(!inv)return {ready:false,rows:[]};
    const nativeStock=snapshot.stock,current=inv.create(nativeStock),held=new Map(nativeStock.mons.map(m=>[m.uid,m])),loss=new Map(),rows=[];
    if(held.size!==nativeStock.mons.length||nativeStock.mons.some(m=>!m||typeof m.uid!=='string'||m.shiny!==true||!integer(m.id)))return {ready:false,rows:[]};
    const counts=new Map();for(const m of held.values())counts.set(m.id,(counts.get(m.id)||0)+1);
    function lossOf(option){
      if(loss.has(option.uid))return loss.get(option.uid);
      let risk=true;
      if(held.get(option.uid)?.id===option.give){
        const other=inv.create({...nativeStock,mons:nativeStock.mons.filter(m=>m.uid!==option.uid)});
        const ordinary=other.gain(option.give),bonus=other.bonusGain(option.give);
        // 换出个体如果仍能补图鉴或属性进度，不视为富余，哪怕玩家有多只相同精灵。
        risk=!Number.isInteger(ordinary)||ordinary!==0||bonus!==0;
      }
      loss.set(option.uid,risk);return risk;
    }
    for(const target of snapshot.targets){
      if(!integer(target?.want)||!Number.isInteger(target.tier)||target.tier<0||target.tier>2||!Array.isArray(target.options))continue;
      const quota=snapshot.quotas?.find(q=>q.tier===target.tier);
      if(!Number.isInteger(quota?.available)||quota.available<=0||!Number.isInteger(snapshot.slots)||snapshot.slots<=0)continue;
      for(const option of target.options){
        if(!integer(option?.give)||!integer(option.receive)||option.give===target.want||typeof option.uid!=='string'||
          option.tier!==target.tier||!integer(option.copyCount)||option.copyCount!==counts.get(option.give)||!integer(option.fee)||!integer(option.level)||option.level>100||
          !finite(option.demandMinutes)||option.demandMinutes<=0||lossOf(option))continue;
        const gain=current.gain(option.receive),bonusGain=current.bonusGain(option.receive);
        if(!Number.isInteger(gain)||gain<=0)continue;
        const canPost=finite(snapshot.wallet)&&snapshot.wallet>=option.fee;
        rows.push({...option,want:target.want,gain,bonusGain,evolutionOnly:!!nativeStock.dex[option.receive]?.shiny,unique:option.copyCount===1,canPost,
          demand:option.demandMinutes<=5?3:option.demandMinutes<=20?2:1});
      }
    }
    return {ready:true,rows};
  }
  function filter(projected,{tier='all',unique=false,allDex=false,query=''}={}){
    const q=String(query).trim().toLowerCase(),name=id=>String(root.PC_DATA?.[id]?.n||'').toLowerCase();
    const rows=(projected?.rows||[]).filter(r=>(tier==='all'||String(r.tier)===String(tier))&&(unique||!r.unique)&&
      (allDex||Number.isInteger(r.bonusGain)&&r.bonusGain>0)&&(!q||[r.give,r.want,r.receive].some(id=>String(id).includes(q)||name(id).includes(q))));
    // 同一实际换出 UID 只能用于一条建议；同一目标/接收种也不重复占位。
    // 不同目标可使用原生已核实的备选个体，搜索具体目标时仍能查看其他替代方案。
    const ordered=rows.sort((a,b)=>Number(b.canPost)-Number(a.canPost)||Number(a.unique)-Number(b.unique)||
      (b.bonusGain??-1)-(a.bonusGain??-1)||b.gain-a.gain||b.demand-a.demand||a.level-b.level||a.demandMinutes-b.demandMinutes||a.want-b.want||String(a.uid||'').localeCompare(String(b.uid||'')));
    const seenWant=new Set(),seenReceive=new Set(),seenGive=new Set(),alternatives=new Map();
    const key=r=>r.uid||'species:'+r.give;
    for(const row of ordered){const k=key(row);if(!alternatives.has(k))alternatives.set(k,new Set());alternatives.get(k).add(row.want);}
    const result=[];
    for(const row of ordered){
      const k=key(row);
      if(seenWant.has(row.want)||seenReceive.has(row.receive)||seenGive.has(k))continue;
      seenWant.add(row.want);seenReceive.add(row.receive);seenGive.add(k);
      result.push({...row,alternativeCount:Math.max(0,(alternatives.get(k)?.size||1)-1)});
    }
    return result;
  }
  root.PCG_TRADE_PLAN={account,project,filter};
})(typeof window==='undefined'?globalThis:window);
