import pathlib, subprocess, json, sys
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]; out=pathlib.Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
markup=json.loads(subprocess.check_output(["node","-e","const c=require('./tests/helpers.cjs').load();console.log(JSON.stringify(c.PCG_HUD_UI.markup));"],cwd=root))
style='\n'.join((root/x).read_text() for x in ['hud.css','dashboard.css','nursery.css','nature.css','candy.css'])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],headless=True,args=['--no-sandbox'])
 for w,h in [(320,640),(390,844),(560,790)]:
  p=b.new_page(viewport={'width':w,'height':h})
  p.route("**/*",lambda r:r.abort())
  p.set_content('<meta charset=utf-8><style>'+style+'</style><div id="pc-hud">'+markup+'</div>')
  p.evaluate("""([w,h])=>{const p=document.querySelector('#pc-panel');p.hidden=false;Object.assign(p.dataset,{panelNarrow:'true',panelTight:String(w<=400),layout:'narrow',customSize:'true'});Object.assign(p.style,{width:w-12+'px',height:h-12+'px',left:'6px',top:'6px'});document.querySelector('#pc-today-panel').hidden=true;document.querySelector('#pc-offline-panel').hidden=false;
  const raw=JSON.stringify({trainer:{since:17,id:42},bossN:38});const v={scope:'17:42|all',revision:1,K:38};
  window.armCalls=[];window.PCG_NATIVE_NAVIGATION={bossState:()=>v,bossPad:(command,fields)=>{if(command==='bossPadCheck')return{verified:true,rotom:true,raid:true};armCalls.push(command);return{phase:'armed',reason:'垫刀中',K:38}}};
  const keys=['daily','mega','world','elite','normal','roam'], names=['每日团闪','Mega团','阿尔宙斯','精英异色','普通神兽','游走神兽'];const opts=keys.map((key,i)=>({key,label:names[i],base:true,prob:i===5?.1:.01}));
  opts.push({key:'rotom',label:'洛托姆静态',base:true,prob:.1,eligible:true,chapter:49,id:479},{key:'raid:kanto:d:132',label:'每日团闪',prob:.01,pity:0,pityLimit:150,region:'kanto',id:132,date:'d'},{key:'raid:johto:d:201',label:'每日团闪',prob:.01,pity:0,pityLimit:150,region:'johto',id:201,date:'d'});
  window.PCG_SAVE={raw:()=>raw,parse:JSON.parse,read:()=>JSON.parse(raw)};
  window.PCG_RAID_POOL={identity:()=> 'fixture',openReader:()=>({ready:Promise.resolve([{task:async()=>({start:38,draws:Array.from({length:3000},(_,i)=>i===59?.1:i===1?.5:.9),options:opts})}]),close(){}})};window.PCG_MON_VISUALS={name:id=>({479:'洛托姆',132:'百变怪',201:'未知图腾'}[id])};}""",[w,h])
  p.add_script_tag(path=str(root/'boss-k-ui.js'))
  p.locator('#pc-boss-k-tab-pad').click()
  p.locator('#pc-boss-k-target').select_option('group')
  p.locator('#pc-boss-k-categories button').filter(has_text='游走神兽').click()
  assert p.locator('#pc-boss-k-plan-k').inner_text()=='K 40'
  assert p.locator('#pc-boss-k-categories button[aria-pressed=true]').count()==2
  assert p.locator('#pc-body').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
  assert p.evaluate('armCalls.length')==0
  p.screenshot(path=str(out/f'boss-multi-{w}.png'))
  p.locator('#pc-boss-k-auto-stop').click()
  assert p.locator('#pc-boss-k-categories').is_hidden()
  assert p.evaluate('armCalls.filter(x=>x==="bossPadArm").length')==1
  p.close()
 b.close()
print("Chromium: 320/390/560 px multi-selection, true button wiring, no read-only native action, active categories hidden, no horizontal overflow")
