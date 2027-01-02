import pathlib,json,sys
from playwright.sync_api import sync_playwright
# 正式 UI 事件/形态截图 + 已逐颗核实的原包结果回放；不连接玩家账号。可传旧补丁目录保存改造前画面。
native_log,chrome,out=map(pathlib.Path,sys.argv[1:4]);before='--before' in sys.argv
base=pathlib.Path(sys.argv[4]).resolve() if before else pathlib.Path(__file__).resolve().parents[1]
out.mkdir(exist_ok=True,parents=True)
receipt=json.loads(native_log.read_text().splitlines()[0]);forecast=receipt['forecast'];forecast['scope']='synthetic42'
assert receipt['cases']==40 and len(forecast['rows'])==40
scripts=next(c['js'] for c in json.loads((base/'manifest.json').read_text())['content_scripts'] if 'nursery-monitor.js' in c.get('js',[]))
needed={'data.js','encounter-data.js','form-display.js','nursery-targets.js','nursery-feed.js','nursery-cycle.js','nursery-resume.js','nursery-executor.js','nursery-wishlist-ui.js','nursery-task-ui.js','nursery-strategy-session.js','nursery-strategy-plan.js','nursery-strategy-executor.js','nursery-support-ui.js','nursery-monitor.js'}
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=str(chrome),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']); results=[]
 for w in [320,390,560]:
  pg=b.new_page(viewport={'width':w,'height':820}); errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.route('**/*',lambda r:r.abort())
  pg.set_content('<meta charset=utf-8><div id="pc-hud"><div id="pc-panel"><div id="pc-growth-panel"><div id="pc-growth-nursery-body"></div></div></div></div>')
  for f in ['hud.css','nursery.css']:pg.add_style_tag(path=base/f)
  pg.add_style_tag(content='*{box-sizing:border-box}html,body{margin:0;background:#131820}#pc-hud{position:relative;inset:auto;width:100%;height:auto;background:#17202a;color:white;font:14px system-ui;padding:6px}#pc-panel{position:static;width:100%;height:auto}')
  for f in scripts:
   if f in needed:pg.add_script_tag(path=base/f)
  pg.evaluate("""(f)=>{window.fc=f;window.stats={queries:0,actions:0};const scope=f.scope, m=[1,4,7].map((id,i)=>({uid:'pen'+i,id,level:100,shiny:true,ditto:false,breedingEligible:true,location:'nursery',eligible:true}));const $=s=>document.getElementById(s);
  window.chrome={storage:{local:{get:async()=>({}),set:async()=>{},remove:async()=>{}}}};window.PCG_ROAD_SHINY={hash:()=>1};window.PCG_WISHLIST={scope:()=>scope,get:()=>({ready:true,items:[{mode:'mon',id:4}]}),priority:(items,id)=>id===4?0:Infinity};window.PCG_NATIVE_NAVIGATION={liveScope:()=>scope,nurseryCycle:()=>({scope,observedAt:Date.now(),sourceReady:true,snapshotComplete:true,online:true,foreground:true,activeTab:true,residents:m,candidates:[],eggs:[],cap:4,eggCap:4,hatched:0,breeding:{known:true,eggIndex:f.eggIndex,boostQueued:f.boostQueued,modernForecast:true,modernKey:f.layoutKey,eggs:[],opportunities:[]}}),nurseryInventory:()=>({scope,complete:true,unlocked:true,rows:m,total:m.length,offset:0,nextOffset:null}),nurseryFuture:(_,horizon)=>{stats.queries++;return {...f,horizon,rows:f.rows.slice(0,horizon)}},nurseryArm:()=>{stats.actions++;return {ok:false}},nurseryDisarm:()=>({ok:true})};
  $('pc-growth-nursery-body').innerHTML=PCG_NURSERY_TASK_UI.markup();window.ui=PCG_NURSERY_TASK_UI.bind($,{visible:()=>true,guard:()=>({operationIdle:false,trackingIdle:true,offlineIdle:true}),lock:()=>false,unlock(){}});ui.tick();window.t=setInterval(()=>ui.tick(),525);
  }""",forecast)
  pg.wait_for_timeout(1200);assert pg.evaluate('stats.queries')==0
  fg=pg.locator('#pc-nursery-task-future');fg.locator('summary').click();filt=pg.locator('#pc-nursery-task-future-filter');rows=fg.locator('.pc-nursery-future-row');pg.wait_for_function("(n)=>document.querySelectorAll('#pc-nursery-task-future-list .pc-nursery-future-row').length===n",arg=12 if before else 40,timeout=7000)
  if before:
   fg.screenshot(path=out/f'before-{w}.png');assert not errors,errors;pg.close();continue
  assert pg.evaluate('stats.queries')==1;filt.select_option('shiny');n=rows.count();assert 0<n<40;filt.select_option('wish');wish=rows.count();assert 0<wish<=n;assert '愿望' in rows.first.inner_text();assert any('闪百有效阶' in line for line in rows.all_inner_texts());assert pg.evaluate('stats.queries')==1
  fg.scroll_into_view_if_needed();fg.screenshot(path=out/f'wish-{w}.png');filt.select_option('all');
  fg.screenshot(path=out/f'all-{w}.png')
  geom=fg.evaluate('(e)=>({width:e.getBoundingClientRect().width,scroll:e.scrollWidth,client:e.clientWidth,rowsHeight:e.querySelector("#pc-nursery-task-future-list").clientHeight})');assert geom['scroll']<=geom['client']+1 and geom['rowsHeight']<=345
  fg.locator('summary').click();pg.wait_for_timeout(700);assert pg.evaluate('stats.queries')==1;assert not errors,(errors,w)
  pg.evaluate("""()=>{const e=document.createElement("div");e.id="wish-fixture";document.body.append(e);e.innerHTML=PCG_NURSERY_WISHLIST_UI.markup();const find=k=>e.querySelector("#pc-nursery-task-"+k);let auto=false;let chosen=[{mode:"mon",id:4,name:"小火龙"},{mode:"mon",id:7,name:"杰尼龟"}];window.PCG_WISHLIST={...window.PCG_WISHLIST,get:()=>({ready:true,items:chosen}),priority:(items,id)=>{const ix=items.findIndex(w=>w.id===id);return ix<0?Infinity:ix},move:(_,__,w,step)=>{let ix=chosen.findIndex(x=>x.id===w.id);[chosen[ix],chosen[ix+step]]=[chosen[ix+step],chosen[ix]];return {ok:true}}};window.checkWish=()=>({auto,order:chosen.map(x=>x.id)});const ui=PCG_NURSERY_WISHLIST_UI.bind(find,{scope:()=>fc.scope,targets:()=>[{id:4},{id:7}],parents:()=>[],editable:()=>true,automatic:()=>auto,setAutomatic:v=>(auto=v,true),invalidate:()=>{},browse:()=>{}});find("wishes").open=true;ui.render();}""")
  pg.locator('#wish-fixture #pc-nursery-task-wish-auto').check()
  pg.locator('#wish-fixture button[data-op="down"]').first.click();pg.wait_for_timeout(250);assert pg.evaluate('checkWish()')=={'auto':True,'order':[7,4]}
  pg.locator('#wish-fixture').screenshot(path=out/f'wish-controls-{w}.png')
  results.append({'viewport':w,'all':40,'hits':n,'wishes':wish,'queries':pg.evaluate('stats.queries'),'actions':pg.evaluate('stats.actions'),**geom});pg.close()
 b.close();print(json.dumps(results));
 if not before:(out/'chrome.json').write_text(json.dumps(results))
