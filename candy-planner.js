// 经验糖只读预算。两个运行世界复用；不写游戏状态。
(function(root){
  'use strict';
  const EXP=['exp-candy-big','exp-candy-xl','exp-candy-m','exp-candy-s'],RARE='rare-candy',ITEMS=[...EXP,RARE];
  const nat=n=>Number.isSafeInteger(n)&&n>=0,uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const eq=(a,b)=>JSON.stringify(a,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===JSON.stringify(b,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const counts=x=>x&&ITEMS.every(k=>nat(x[k]))?Object.fromEntries(ITEMS.map(k=>[k,x[k]])):null;
  function valid(s){
    const m=s?.mon;if(!uid(s?.scope)||!uid(m?.uid)||!nat(m.id)||m.id<1||typeof m.shiny!=='boolean'||!['pc','team'].includes(m.location)||!nat(m.rank)||m.rank>5||
      !nat(m.level)||m.level<1||!nat(m.cap)||m.cap>100||m.level>m.cap||!nat(m.xp)||!counts(s.stock)||
      !EXP.every(k=>nat(s.values?.[k])&&s.values[k]>0)||!Array.isArray(s.costs)||s.costs.length!==m.cap+1)return false;
    return nat(s.costs.slice(m.level,m.cap).reduce((n,x)=>n+x,0))&&s.costs.slice(m.level,m.cap).every(n=>nat(n)&&n>0)&&(m.level===m.cap?m.xp===0:m.xp<s.costs[m.level]);
  }
  function simulate(s,amount,rare=0){
    let level=s.mon.level,xp=s.mon.xp+amount;
    while(level<s.mon.cap&&xp>=s.costs[level]){xp-=s.costs[level];level++;}
    if(rare>0){level=Math.min(s.mon.cap,level+rare);xp=0;}
    if(level===s.mon.cap)xp=0;
    return {level,xp};
  }
  function need(s,to){if(to<=s.mon.level)return 0;let n=-s.mon.xp;for(let l=s.mon.level;l<to;l++)n+=s.costs[l];return n;}
  // Four denominations; bounded branch and bound with an exact final-denomination solve.
  // Always returns a feasible recipe or null; never presents a bounded-search result as proved optimal.
  function cover(required,maximum,limits,values,budget=40000){
    if(required<=0)return {use:Object.fromEntries(EXP.map(k=>[k,0])),amount:0,exact:true};
    const keys=[...EXP].sort((a,b)=>values[b]-values[a]),vs=keys.map(k=>values[k]),ns=keys.map((k,i)=>Math.min(limits[k],Math.ceil(maximum/vs[i])));
    const tails=Array(5).fill(0);for(let i=3;i>=0;i--)tails[i]=Math.min(maximum*2,tails[i+1]+ns[i]*vs[i]);
    if(tails[0]<required)return null;
    let best=null,visited=0,bounded=false;
    function accept(use,amount,n){if(amount>=required&&amount<=maximum&&(!best||amount<best.amount||amount===best.amount&&n<best.n))best={use:[...use],amount,n};}
    for(const order of [[0,1,2,3],[3,2,1,0]]){
      let amount=0,n=0;const use=Array(4).fill(0);
      for(const j of order){const q=Math.min(ns[j],Math.max(0,Math.ceil((required-amount)/vs[j])));use[j]=q;amount+=vs[j]*q;n+=q;}
      accept(use,amount,n);
    }
    const use=Array(4).fill(0);
    function visit(i,amount,n){
      if(++visited>budget){bounded=true;return;}
      const top=Math.min(maximum,best?.amount??maximum);
      if(amount>top||amount+tails[i]<required)return;
      if(i===3){const q=Math.max(0,Math.ceil((required-amount)/vs[i]));if(q<=ns[i]){use[i]=q;accept(use,amount+vs[i]*q,n+q);}return;}
      if(amount>=required){for(let j=i;j<4;j++)use[j]=0;accept(use,amount,n);return;}
      let hi=Math.min(ns[i],Math.ceil((required-amount)/vs[i]),Math.floor((top-amount)/vs[i])),lo=Math.max(0,Math.ceil((required-amount-tails[i+1])/vs[i]));
      for(let q=hi;q>=lo&&!bounded;q--){use[i]=q;visit(i+1,amount+q*vs[i],n+q);}
    }
    visit(0,0,0);
    return best?{use:Object.fromEntries(keys.map((k,i)=>[k,best.use[i]])),amount:best.amount,exact:!bounded}:null;
  }
  function plan(s,{target,reserve,policy='saveRare',rareValue=4000000}={}){
    if(!valid(s)||!nat(target)||target<=s.mon.level||target>s.mon.cap||!['saveRare','expOnly','balanced','saveExp'].includes(policy)||
      !nat(rareValue)||rareValue<1||!counts(reserve))return null;
    const limits=Object.fromEntries(ITEMS.map(k=>[k,Math.max(0,s.stock[k]-reserve[k])])),rareStock=policy==='expOnly'?0:limits[RARE],m=s.mon;
    let best=null,attempts=0;const possibleXp=Math.min(Number.MAX_SAFE_INTEGER,EXP.reduce((n,k)=>n+limits[k]*s.values[k],0)),maxExp=simulate(s,possibleXp).level;
    // Evaluate possible final levels from the requested level down. EXP precedes rare
    // candies, and a custom target must not be crossed by an unavoidable big candy.
    for(let end=Math.min(target,maxExp+rareStock);end>m.level&&!best;end--){
      const possibleRare=Math.min(rareStock,end-m.level),candidates=[];
      for(let r=Math.max(0,end-maxExp);r<=possibleRare;r++){
        const afterExp=end-r,required=need(s,afterExp),max=afterExp===m.cap?required+Math.max(...Object.values(s.values))-1:need(s,afterExp+1)-1;
        if(max<required)continue;
        const combo=cover(required,max,limits,s.values,attempts++<30?1500:0);
        if(!combo)continue;
        const after=simulate(s,combo.amount,r);if(after.level!==end)continue;
        const use={...Object.fromEntries(EXP.map(k=>[k,combo.use[k]||0])),[RARE]:r},waste=r||after.level===m.cap?combo.amount-required:0,count=Object.values(use).reduce((a,b)=>a+b,0);
        const score=policy==='saveRare'||policy==='expOnly'?[r,waste,combo.amount,count]:policy==='saveExp'?[combo.amount,r,waste,count]:[combo.amount+r*rareValue,waste,r,count];
        candidates.push({use,amount:combo.amount,exact:combo.exact&&attempts<=30,end,score,afterExp,waste,remainingXp:after.xp});
        if(policy==='saveRare'||policy==='expOnly')break;
      }
      best=candidates.sort((a,b)=>{for(let i=0;i<a.score.length;i++)if(a.score[i]!==b.score[i])return a.score[i]-b.score[i];return 0;})[0]||null;
    }
    if(!best)best={use:Object.fromEntries(ITEMS.map(k=>[k,0])),amount:0,exact:false,end:m.level,afterExp:m.level,waste:0,remainingXp:m.xp};
    const gapXp=best.end<target?s.costs.slice(best.end,target).reduce((n,x)=>n+x,0)-best.remainingXp:0;
    return {...best,exact:best.exact&&attempts===1&&best.end===target,gapXp:Math.max(0,gapXp),remaining:Object.fromEntries(ITEMS.map(k=>[k,s.stock[k]-best.use[k]])),gap:target-best.end,requested:target};
  }
  function next(s,key){
    if(!valid(s)||!ITEMS.includes(key)||s.stock[key]<1||s.mon.level===s.mon.cap)return null;
    return key===RARE?simulate(s,0,1):simulate(s,s.values[key]);
  }
  const proof=s=>({scope:s.scope,mon:{...s.mon},stock:{...s.stock},values:{...s.values},costs:[...s.costs],region:s.region,build:s.build??null});
  const same=(a,b)=>valid(a)&&valid(b)&&eq(proof(a),proof(b));
  function verified(before,after,key){
    if(!valid(before)||!valid(after)||before.scope!==after.scope||before.region!==after.region||(before.build??null)!==(after.build??null)||!eq(before.values,after.values)||!eq(before.costs.slice(after.mon.level),after.costs.slice(after.mon.level)))return false;
    const n=next(before,key);if(!n)return false;
    return eq({...before.mon,...n},after.mon)&&ITEMS.every(k=>after.stock[k]===before.stock[k]-Number(k===key));
  }
  const BATCH_LIMIT=16;
  function verifiedBatch(before,after,key,count){
    if(!nat(count)||count>BATCH_LIMIT||!valid(before)||!valid(after))return false;
    let s=before;
    for(let i=0;i<count;i++){
      const n=next(s,key);if(!n)return false;
      s={...s,mon:{...s.mon,...n},stock:{...s.stock,[key]:s.stock[key]-1},costs:s.costs.map((cost,j)=>j<n.level?0:cost)};
    }
    return same(s,after);
  }
  const RECIPE_LIMIT=512;
  const totalUse=use=>ITEMS.reduce((sum,k)=>sum+use[k],0);
  function recipePrefix(use,limit){if(!counts(use)||!nat(limit))return null;const out={};let left=limit;for(const key of ITEMS){out[key]=Math.min(use[key],left);left-=out[key];}return out;}
  function verifiedRecipe(before,after,requested,used){
    if(!valid(before)||!valid(after)||!counts(requested)||!counts(used)||totalUse(requested)>RECIPE_LIMIT||!eq(recipePrefix(requested,totalUse(used)),used))return false;
    let s=before;
    for(const key of ITEMS)for(let i=0;i<used[key];i++){
      const n=next(s,key);if(!n)return false;
      s={...s,mon:{...s.mon,...n},stock:{...s.stock,[key]:s.stock[key]-1},costs:s.costs.map((cost,j)=>j<n.level?0:cost)};
    }
    return same(s,after);
  }
  const api={EXP,RARE,ITEMS,nat,counts,eq,valid,simulate,need,cover,plan,next,proof,same,verified,verifiedBatch,BATCH_LIMIT,RECIPE_LIMIT,totalUse,recipePrefix,verifiedRecipe};
  root.PCG_CANDY_PLANNER=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
