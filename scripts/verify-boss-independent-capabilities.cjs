'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs'),{attach}=require('./historical-bridge-harness.cjs');
for(const file of process.argv.slice(2)){
 const lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true});
 attach(lab,fs.readFileSync(file),{holdout:false,modules:['native-legend-depart.js','cloud-account-epoch.js','save-store.js'],probeExpression:"PCG_NATIVE_NAVIGATION.bossPad('bossPadCheck')",ready:r=>r?.target===true});
 // 仅在测试副本替换单一函数引用，确认已核实的独立能力不会被其它类别变化连坐。
 const result=lab.runJSON(`(()=>{const get=()=>PCG_NATIVE_NAVIGATION.bossPad('bossPadCheck'),before=get(),rows={};for(const [name,obj,key] of [['world',T.WorldBoss,'shinyId'],['raid',T.Raids,'formOf'],['mega',T.MegaRaid,'odds'],['shared',T.Game,'fixedRoll']]){const fn=obj[key];try{obj[key]=()=>null;rows[name]=get();}finally{obj[key]=fn;}}return {before,rows};})()`);
 console.log(JSON.stringify({build:lab.sha.slice(0,10),...result}));const {before,rows}=result;
 for(const name of ['targetNormal','targetElite','targetMega','targetWorld','targetRaid','rotom','raid'])assert.equal(before[name],true,name);
 for(const [key,flag] of [['world','targetWorld'],['raid','targetRaid'],['mega','targetMega']]){assert.equal(rows[key][flag],false,key);for(const x of ['targetNormal','targetElite','targetMega','targetWorld','targetRaid','rotom','raid'].filter(x=>x!==flag))assert.equal(rows[key][x],true,key+' '+x);}
 for(const x of ['targetNormal','targetElite','targetMega','targetWorld','targetRaid'])assert.equal(rows.shared[x],false,x);
}
