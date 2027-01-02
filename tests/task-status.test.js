const test=require('node:test'),assert=require('node:assert/strict');
const api=require('./helpers.cjs').load().PCG_TASK_STATUS,project=input=>JSON.parse(JSON.stringify(api.project(input))),bind=api.bind;
test('公共任务状态按当前账号展示，明确区分运行、等待、核验与玩家暂停',()=>{
 const rows=project({scope:'1:2|all',road:{enabled:true,waiting:true,reason:'离线占用'},nursery:{scope:'1:2|all',enabled:true},
  candy:{scope:'1:2|all',phase:'paused'},offline:{scope:'1:2|all',pending:true},nature:{scope:'1:3|all',phase:'running'}});
 assert.deepEqual(rows.map(r=>[r.id,r.state]),[['offline','verify'],['nursery','running'],['road','waiting'],['candy','paused']]);
 assert.deepEqual(project(null),[]);assert.deepEqual(project({scope:'1:2|all',candy:{scope:'1:3|all',phase:'running'}}),[]);
});
test('未知结果与设置未保存优先显示，已停止或完成不会伪装为后台执行',()=>{
 const rows=project({scope:'x',settings:'写入待核实',road:{enabled:false,target:true},berry:{enabled:false,needsReview:true},candy:{scope:'x',phase:'done'},nature:{scope:'x',phase:'off'}});
 assert.deepEqual(rows.map(r=>r.state),['verify','verify','paused']);
 assert.equal(rows[0].reason,'写入待核实');
});
test('任务栏只定位当前展示的业务，重复状态不写DOM，隐藏期间不读取摘要',()=>{
 let reads=0,writes=0,visible=true,opened=[];let input={scope:'x',road:{enabled:true,reason:'<script>坏标签</script>'}};
 const els=new Map(['pc-tasks','pc-tasks-summary','pc-tasks-list'].map(id=>[id,{hidden:true,contains:n=>!!n?.ours}]));
 Object.defineProperty(els.get('pc-tasks-list'),'innerHTML',{set(value){writes++;this.html=value;}});
 const ui=bind(id=>els.get(id),{visible:()=>visible,read:()=>{reads++;return input;},open:id=>opened.push(id)});
 ui.pulse();ui.pulse();assert.equal(reads,2);assert.equal(writes,1);assert.equal(els.get('pc-tasks').hidden,false);
 assert.doesNotMatch(els.get('pc-tasks-list').html,/<script>/);assert.match(els.get('pc-tasks-list').html,/&lt;script&gt;/);
 const click=id=>els.get('pc-tasks-list').onclick({target:{closest:()=>({ours:true,getAttribute:()=>id})}});
 click('road');click('arbitrary');assert.deepEqual(opened,['road']);
 visible=false;ui.pulse();assert.equal(reads,2);visible=true;input=null;ui.pulse();assert.equal(els.get('pc-tasks').hidden,false);assert.equal(els.get('pc-tasks-summary').textContent,'等待游戏同步');
 input={scope:'x'};ui.pulse();assert.equal(els.get('pc-tasks-summary').textContent,'暂无运行任务');assert.equal(els.get('pc-tasks').hidden,false);
 click('road');assert.deepEqual(opened,['road']);
});
