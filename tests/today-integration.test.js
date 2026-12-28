// 通过实际 manifest + content.js 启动入口，合成只读桥与扩展消息，不联网也不写游戏存档。
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./hud-selection-fixture.cjs');
const { freeze } = require('./helpers.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));
function dailyFixture() {
  let scope = '42:123|all', dayTime = Date.parse('2026-12-24T12:00:00Z'), runs = 1, lost = false, available = true, observedOffset = 0, sprite = 'red', clockSure = true, tradeData={on:false}, legendData=null;
  const messages = [], statuses = [], draws = [], clears = [], network = [], legendReads=[];
  let sourceImage = { currentSrc: 'https://pokecatch-online.app/assets/trainers/still/red.png', complete: true,
    naturalWidth: 32, naturalHeight: 48 };
  const h = boot({ clock: true, setup(ctx, elements, document) {
    ctx.URL = URL; ctx.location = { origin: 'https://pokecatch-online.app', href: 'https://pokecatch-online.app/' };
    ctx.fetch = () => { network.push('fetch'); throw new Error('今日不能请求游戏网络'); };
    ctx.XMLHttpRequest = function () { network.push('xhr'); throw new Error('今日不能请求游戏网络'); };
    document.querySelector = sel => sel === '#trainer-btn .side-av .tr-win img' ? sourceImage : null;
    const oldGet = document.getElementById;
    const drawing = { clearRect() { clears.push(true); }, drawImage(img) { draws.push(img); } };
    document.getElementById = id => {
      const found = oldGet(id);
      if (found && id === 'pc-today-avatar-canvas') found.getContext = () => drawing;
      return found;
    };
    ctx.PCG_NATIVE_NAVIGATION.dailyStatus = () => {
      const day = ctx.PCG_TODAY_TASKS.dayKey(dayTime);
      const value = available ? freeze({ scope, lost, observedAt: ctx.Date.now() + observedOffset, gameTime: lost ? null : dayTime,
        clockSure: !lost && clockSure, avatarSprite: lost ? null : sprite, stats: lost ? null : { shinyMet: 12, shinyGot: 8 },
        unlocked: { candy: true, bloc: true, raid: false, under: true },
        limits: { candy: 3, bloc: 2, underBase: 8, underGains: [] },
        candy: { played: day, runs, run: null, last: { day, at: dayTime - 5000 } },
        bloc: null, under: null, raids: null, dayfile: { v: 1, day, candy: { day, type: 'normal' }, bloc: { day } },
        trade: tradeData, privateFixture: 'never-send' }) : null;
      statuses.push(value);
      return value;
    };
    ctx.PCG_NATIVE_NAVIGATION.dailyCounters=()=>ctx.PCG_NATIVE_NAVIGATION.dailyStatus();
    ctx.PCG_NATIVE_NAVIGATION.legendSummary=()=>{legendReads.push(scope);return legendData?{scope,observedAt:ctx.Date.now(),...legendData}:null;};
    // 原本路闪测试夹具通过保存数据模拟即时读取，不受今日来源改变。
    ctx.PCG_NATIVE_NAVIGATION.read = () => ctx.PCG_SAVE.read();
    ctx.chrome = { runtime: { sendMessage: message => {
      if (message.type !== 'pcg-today-road-observe') return Promise.resolve(null);
      let resolve;
      const result = new Promise(r => { resolve = r; });
      messages.push({ message, resolve });
      return result;
    } } };
  } });
  const tab = name => h.elements.get('pc-tab-' + name);
  const node = id => h.elements.get('pc-' + id);
  const advance = () => { h.advance(1000); dayTime += 1000; h.tick(); };
  const road = (n, caught = n) => ({ dayKey: h.ctx.PCG_TODAY_ROAD_LEDGER.dateKey(dayTime),
    encounters: n, caught, coverageStart: dayTime - 500, coverageEnd: dayTime,
    confidence: 'observed', gaps: [], missedTargets: null });
  return { ...h, tab, node, advance, road, messages, statuses, draws, clears, network, legendReads,
    setLegends:v=>{legendData=v;},setTrade:v=>{tradeData=v;},setScope: v => { scope = v; }, setRuns: n => { runs = n; }, setAvailable: v => { available = v; },
    setLost: v => { lost = v; }, setDay: time => { dayTime = time; }, setObservedOffset: offset => { observedOffset = offset; }, setSprite: v => { sprite = v; },
    setImage: v => { sourceImage = v; }, setClockSure: v => { clockSure = v; } };
}
test('默认今日，五区导航独立记忆正文位置及展开；显示真实动态任务，隐藏页与面板仍每秒一次观察', async () => {
  const h = dailyFixture();
  const names = ['today', 'road', 'growth', 'offline', 'more'];
  assert.equal(h.statuses.length, 1); assert.equal(h.messages.length, 1);
  assert.equal(h.node('panel').hidden, true);
  for (const name of names) {
    assert.equal(h.tab(name).getAttribute('aria-selected'), String(name === 'today'));
    assert.equal(h.node(name + '-panel').hidden, name !== 'today');
  }
  h.node('launcher').onclick();
  h.tick();
  assert.equal(h.statuses.length, 2); assert.equal(h.messages.length, 1);
  assert.equal(h.node('today-candy-value').textContent, '剩余 2 次');
  assert.equal(h.node('today-reset-short').textContent, '重置 11时');
  assert.equal(h.node('today-road-met').textContent, '—');
  assert.equal(h.messages[0].message.status.privateFixture, undefined);
  assert.equal(h.messages[0].message.status.scope, h.statuses[0].scope);
  h.messages[0].resolve(h.road(0)); await flush();
  assert.equal(h.node('today-road-met').textContent, '0');
  h.node('today-sources').open = true;
  const panel = h.node('today-panel'), writes = panel.writes;
  h.node('body').scrollTop = 123;
  for (const name of names.slice(1,4)) {
    h.tab(name).onclick();
    if(name==='growth'){h.node('growth-candy').onclick();assert.equal(h.node('growth-candy-body').hidden,false);}
    assert.equal(h.node('today-panel').hidden, true);
    assert.equal(h.node(name + '-panel').hidden, false);
    assert.equal(h.tab(name).getAttribute('aria-selected'), 'true');
    h.node('body').scrollTop = 21;
    h.advance();
    const i = h.messages.length - 1;
    h.messages[i].resolve(h.road(i, i - 1)); await flush();
  }
  assert.equal(h.statuses.length, 5);
  h.setRuns(2);
  h.node('close').onclick();
  h.advance(); h.messages.at(-1).resolve(h.road(4, 2)); await flush();
  assert.equal(h.statuses.length, 6);
  h.node('launcher').onclick(); h.tab('today').onclick();
  assert.equal(h.node('body').scrollTop, 123);
  assert.equal(h.node('today-sources').open, true); assert.equal(panel.writes, writes);
  assert.equal(h.node('today-candy-value').textContent, '剩余 1 次');
  assert.equal(h.node('today-road-met').textContent, '4');
  assert.equal(h.node('today-road-caught').textContent, '2');
  h.tab('road').onclick(); assert.equal(h.node('body').scrollTop, 21);
  assert.ok(h.statuses.length>=h.messages.length&&h.statuses.length<=h.messages.length+2);
  assert.deepEqual(h.actions, []);
});
test('真实入口换号、断开、同账号日界与迟到或乱序回包不会显示旧统计；任务失联未知', async () => {
  const h = dailyFixture();
  h.node('launcher').onclick(); h.tick();
  h.setScope('55:456|all');h.advance();
  assert.equal(h.node('today-road-met').textContent,'—');assert.equal(h.messages.length,1);
  h.messages[0].resolve(h.road(999));await flush();assert.equal(h.node('today-road-met').textContent,'—');
  h.advance();assert.equal(h.messages[1].message.status,null);h.messages[1].resolve(h.road(999));await flush();
  assert.equal(h.node('today-road-met').textContent,'—');
  h.advance();h.messages[2].resolve(h.road(2,1));await flush();assert.equal(h.node('today-road-met').textContent,'2');
  h.advance();h.advance();assert.equal(h.messages.length,4);
  h.messages[3].resolve(h.road(4,2));await flush();assert.equal(h.node('today-road-met').textContent,'4');
  h.advance();h.setAvailable(false);h.advance();assert.equal(h.node('today-candy-value').textContent,'—');
  assert.equal(h.node('today-road-met').textContent,'—');h.messages[4].resolve(h.road(999));await flush();
  assert.equal(h.node('today-road-met').textContent,'—');h.advance();assert.equal(h.messages[5].message.status,null);
  h.messages[5].resolve(null);await flush();h.setAvailable(true);h.setLost(true);h.advance();
  assert.equal(h.messages[6].message.status.lost,true);h.messages[6].resolve(null);await flush();
  h.setLost(false);h.advance();h.messages[7].resolve(h.road(4,2));await flush();assert.equal(h.node('today-road-met').textContent,'4');
  h.advance();const previousDay=h.road(999);h.setDay(Date.parse('2026-12-24T16:00:00Z'));h.advance();
  assert.match(h.node('today-day').textContent,/2026-12-24/);assert.equal(h.node('today-road-met').textContent,'—');
  h.messages[8].resolve(previousDay);await flush();h.advance();h.messages[9].resolve(h.road(999));await flush();
  assert.equal(h.node('today-road-met').textContent,'—');h.advance();h.messages[10].resolve(h.road(0));await flush();
  assert.equal(h.node('today-road-met').textContent,'0');
  h.advance();h.messages.at(-1).resolve(h.road(3));await flush();
  h.setDay(Date.parse('2026-12-24T23:00:00Z'));h.advance();assert.match(h.node('today-day').textContent,/2026-12-25/);
  assert.equal(h.node('today-road-met').textContent,'3');h.messages.at(-1).resolve(h.road(4));await flush();assert.equal(h.node('today-road-met').textContent,'4');

});
test('默认今日和异步账本未返回时，原路闪精确追踪仍独立执行，75ms轮询不额外请求今日桥', async () => {
  const h = dailyFixture();
  h.node('road-auto-recommend').onclick(); // Explicitly authorize the tracking task tested below.
  assert.deepEqual(h.selected(), ['10']);
  const reads = h.statuses.length;
  h.pulse(); h.pulse();
  assert.equal(h.statuses.length, reads);
  h.setSave({ ...h.snapshot(), wildN: 198 });
  h.advance(); await flush(); h.tick();
  assert.deepEqual(h.actions, [0]);
  assert.equal(h.statuses.length, reads + 1);
  assert.equal(h.messages.length, reads);
});

test('陈旧原生投影在真实页面入口只报来源不可用，不把计数交给后台', async () => {
  const h = dailyFixture();
  h.node('launcher').onclick(); h.tick();
  h.messages[0].resolve(h.road(1)); await flush();
  assert.equal(h.node('today-road-met').textContent, '1');
  h.setObservedOffset(-6000); h.advance();
  assert.equal(h.node('today-road-met').textContent, '—');
  assert.equal(h.node('today-candy-value').textContent, '—');
  assert.equal(h.messages[1].message.status.stats, null);
  assert.equal(h.messages[1].message.status.clockSure, false);
  h.messages[1].resolve(null);await flush();
  h.setObservedOffset(0); h.advance();
  h.messages[2].resolve(h.road(2)); await flush();
  assert.equal(h.node('today-road-met').textContent, '2');
});

test('真实 content 入口头像用当前侧栏像素，时钟未知仍可显示；换号/失联及时清除，账本消息不含头像', () => {
  const h = dailyFixture(), canvas = h.node('today-avatar-canvas'), placeholder = h.node('today-avatar-placeholder');
  assert.equal(canvas.hidden, false); assert.equal(placeholder.hidden, true);
  assert.equal(h.draws.length, 1);
  assert.equal(h.messages[0].message.status.avatarSprite, undefined);
  h.node('launcher').onclick(); h.tab('road').onclick();
  h.setClockSure(false); h.advance();
  assert.equal(canvas.hidden, false); assert.equal(h.draws.length, 1);
  h.setScope('52:456|all'); h.setSprite('rocketgrunt-hgss'); h.advance();
  assert.equal(canvas.hidden, true); assert.equal(placeholder.hidden, false);
  h.setImage({ currentSrc: '/assets/trainers/still/rocketgrunt-hgss.png?v=1019', complete: true, naturalWidth: 32, naturalHeight: 48 });
  h.advance(); assert.equal(canvas.hidden, false); assert.equal(h.draws.length, 2);
  h.setLost(true); h.advance(); assert.equal(canvas.hidden, true);
  h.setLost(false); h.advance(); assert.equal(canvas.hidden, false);
  h.setObservedOffset(-6000); h.advance(); assert.equal(canvas.hidden, true);
  assert.ok(h.messages.every(r => !r.message.status || !Object.hasOwn(r.message.status, 'avatarSprite')));
  assert.deepEqual(h.network, []); assert.deepEqual(h.actions, []);
});

test('更多打开图鉴和交换，离线为独立主入口，保留各自滚动位置且不干扰其他主导航',()=>{
  const h=dailyFixture(),tab=h.tab('dex'),body=h.node('body'),panel=h.node('collection-panel'),dex=h.node('dex-panel'),trade=h.node('trade-panel'),d=h.node('subtab-dex'),t=h.node('subtab-trade');
  const more=h.tab('more'),exchange=h.tab('trade');
  assert.equal(panel.hidden,true);assert.equal(more.getAttribute('aria-selected'),'false');
  more.onclick();assert.equal(h.node('more-panel').hidden,false);
  h.tab('offline').onclick();assert.equal(h.node('offline-panel').hidden,false);
  assert.equal(h.tab('offline').getAttribute('aria-selected'),'true');
  assert.equal(more.getAttribute('aria-selected'),'false');
  more.onclick();assert.equal(h.node('offline-panel').hidden,true);
  tab.onclick();assert.equal(panel.hidden,false);assert.equal(dex.hidden,false);assert.equal(trade.hidden,true);assert.equal(d.getAttribute('aria-selected'),'true');
  assert.equal(more.getAttribute('aria-controls'),'pc-dex-panel');
  body.scrollTop=79;exchange.onclick();assert.equal(more.getAttribute('aria-controls'),'pc-trade-panel');assert.equal(more.getAttribute('aria-selected'),'true');assert.equal(dex.hidden,true);assert.equal(trade.hidden,false);assert.equal(t.getAttribute('aria-selected'),'true');assert.equal(d.getAttribute('aria-selected'),'false');
  body.scrollTop=41;d.onclick();assert.equal(more.getAttribute('aria-selected'),'true');assert.equal(body.scrollTop,79);t.onclick();assert.equal(t.getAttribute('aria-selected'),'true');assert.equal(body.scrollTop,41);
  h.tab('road').onclick();assert.equal(panel.hidden,true);assert.equal(t.getAttribute('aria-selected'),'false');assert.equal(more.getAttribute('aria-selected'),'false');
  tab.onclick();assert.equal(dex.hidden,false);assert.equal(trade.hidden,true);assert.equal(body.scrollTop,79);
  assert.deepEqual(h.actions,[]);
});

test('性格预测是养成基地独立子页，只在打开时读取自有库存，不占据其他主导航',()=>{
  const h=dailyFixture(),native=require('./native-navigation-harness.cjs').nurseryHarness({build:'cd5ebdd3b7'}),vm=require('node:vm'),fs=require('node:fs');
  for(const file of ['nature-forecast.js','nature-planner.js','nature-recommendation.js','nature-native.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),native.native);
  const P=native.native.PCG_NATURE_PLANNER,ns=native.namespace,s=native.get(),g=ns.Game;
  ns.CONFIG.UNDERGROUND={RANK_MAX:5};g.rankOf=m=>Math.min(5,Math.max(0,Math.floor(+m?.rank||0)));
  ns.CONFIG.TASTES={MAX:25,CAP:.2,LIN:.4,LIKE0:.1,DIS0:.2,RAISED:2};
  ns.TASTES={ORDER:P.ORDER,ITEM:P.ITEM,valid:t=>P.normalizeTaste(t)!==undefined,natureOf:P.natureOf,
    mult:(t,k)=>P.multipliers(t)[k],feed:P.feed,draw:(t,r)=>P.forecast({uid:'y',td:0,taste:t},()=>r(),1)[0].taste};
  const m=g.getMon('y');m.id=373;m.shiny=true;m.rank=5;s.items={};
  // First page contains an unverifiable taste; it must not hide the valid shiny Salamence.
  s.mons.unshift({uid:'unverified',id:1,level:10,rank:5,taste:{h:'invalid',n:2}},{uid:'lower',id:4,level:60,rank:2});
  ns.FORMS.baseOf=id=>id;g.DEX={373:{types:['dragon','flying'],stats:{atk:135,spa:110}}};g.bagOk=()=>null;g.tastesOpen=()=>true;g.itemCount=()=>0;g.fixedRoll=()=>.2;
  ns.CONFIG.MAX_LEVEL=100;ns.CONFIG.MOVE_BLACKLIST=[];ns.MOVES={'dragon-claw':{cat:'phys',type:'dragon'},outrage:{cat:'phys',type:'dragon'},beam:{cat:'spec',type:'dragon'},support:{cat:'status',type:'normal'}};
  g.statsOf=(mon,ignoreCaps)=>{assert.equal(mon.taste,null);assert.equal(mon.level,100);assert.equal(ignoreCaps,true);return {atk:300,spa:180,def:150,spd:170};};
  g.learnAllOf=()=>[[1,'dragon-claw'],[30,'beam'],[10,'support'],[90,'outrage']];g.movePower=k=>k==='outrage'?120:90;g.moveAcc=k=>k==='outrage'?85.4545454545:100;
  g.cardStats=()=>({hp:321,atk:300,def:150,spa:180,spd:170,spe:240});g.mainMove=()=>({key:'dragon-claw',cat:'phys',type:'dragon',power:80,acc:92.7});
  for(const method of ['liveScope','natureInventory','natureStatus','natureForecast'])h.ctx.PCG_NATIVE_NAVIGATION[method]=native.bridge[method];
  const reads=()=>native.requests.filter(r=>r.command==='natureInventory').length;
  const old=native.isolated.PCG_BERRIES.scope(s);
  assert.notEqual(old,native.bridge.liveScope());assert.equal(native.bridge.natureInventory({scope:old}).complete,false);
  const baseline=reads();
  h.node('launcher').onclick();h.tick();assert.equal(reads(),baseline);
  h.tab('growth').onclick();h.tick();assert.equal(reads(),baseline);
  h.node('growth-nature').onclick();h.advance();assert.equal(h.node('growth-nature-body').hidden,false);assert.equal(h.node('growth-nursery-body').hidden,true);assert.equal(h.node('growth-nature').getAttribute('aria-selected'),'true');assert.ok(reads()>baseline);
  const filter=h.node('nature-filter'),search=h.node('nature-search');h.node('nature-reserve-rainbow').value=h.node('nature-reserve-flavor').value='0';
  assert.equal(native.requests.filter(r=>r.command==='natureInventory').at(-1).filter,'topup');
  assert.match(h.node('nature-inventory-note').textContent,/已读取 0.*1 只数据待核实/);
  filter.value='ranked';filter.onchange();assert.match(h.node('nature-list').innerHTML,/暴飞龙/);assert.match(h.node('nature-list').innerHTML,/data-nature-uid="lower"/);
  filter.value='maxrank';filter.onchange();assert.doesNotMatch(h.node('nature-list').innerHTML,/data-nature-uid="lower"/);
  search.value='暴飞龙';search.oninput();
  assert.match(h.node('nature-list').innerHTML,/暴飞龙/);assert.match(h.node('nature-inventory-note').textContent,/符合筛选 1 只/);
  h.node('nature-list').onclick({target:{closest:()=>({dataset:{natureUid:'y'}})}});assert.match(h.node('nature-current').innerHTML,/暴飞龙/);
  assert.equal(native.requests.filter(r=>r.command==='natureStatus').at(-1).scope,native.bridge.liveScope());
  assert.equal(native.requests.filter(r=>r.command==='natureStatus').at(-1).recommendation,true);assert.match(h.node('nature-recommendation').innerHTML,/输出.*固执/);assert.doesNotMatch(h.node('nature-recommendation').innerHTML,/悠闲/);assert.equal(h.node('nature-flavor').value,'');
  assert.match(h.node('nature-recommendation').innerHTML,/HP.*321.*攻击.*300.*防御.*150.*特攻.*180.*特防.*170.*速度.*240/);
  assert.match(h.node('nature-recommendation').innerHTML,/满级主力招式.*逆鳞.*Lv\.90 学会.*物攻.*本系.*威力 120.*命中 85.5%/);
  const readsBeforeRole=native.requests.length;
  h.node('nature-recommendation').onclick({target:{closest:()=>({dataset:{natureRole:'support'}})}});
  assert.match(h.node('nature-recommendation').innerHTML,/辅助.*悠闲/);assert.doesNotMatch(h.node('nature-recommendation').innerHTML,/固执/);
  assert.equal(native.requests.length,readsBeforeRole);assert.equal(h.node('nature-flavor').value,'');
  ns.Clock.sure=false;h.advance();assert.equal(h.node('nature-start').disabled,true);assert.match(h.node('nature-current').textContent,/待核实|不可核实/);assert.match(h.node('nature-plan').textContent,/重新读取/);
  h.node('nature-refresh').onclick();assert.match(h.node('nature-inventory-note').textContent,/暂未读完/);assert.doesNotMatch(h.node('nature-list').innerHTML,/暂无符合条件/);
  ns.Clock.sure=true;h.advance();assert.match(h.node('nature-list').innerHTML,/暴飞龙/);
  // Move the user's shiny to actual nursery storage. Search finds it even with completed taste, but cannot authorize feeding.
  s.mons=s.mons.filter(x=>x.uid!=='y');m.taste={h:'atk',up:{spa:25},n:19,sw:{}};s.pension.mons.push({mon:m,candy:0});
  h.node('nature-back').onclick();filter.value='all';search.value='373';h.node('nature-shiny').checked=true;filter.onchange();
  assert.match(h.node('nature-list').innerHTML,/暴飞龙.*培育屋.*仅查看/);assert.match(h.node('nature-list').innerHTML,/仅查看精灵详情/);
  const prior=native.requests.filter(r=>r.command==='natureStatus').length;
  h.node('nature-list').onclick({target:{closest:()=>({dataset:{natureUid:'y'}})}});
  assert.equal(native.requests.filter(r=>r.command==='natureStatus').length,prior+1);assert.equal(h.node('nature-selected').hidden,false);assert.match(h.node('nature-plan').innerHTML,/仅可查看/);assert.equal(h.node('nature-start').disabled,true);assert.equal(h.node('nature-start').hidden,true);h.node('nature-recommendation').onclick({target:{closest:()=>({dataset:{natureRole:'support'}})}});h.node('nature-sequence').checked=true;h.node('nature-sequence').onchange();assert.equal(h.node('nature-forecast').innerHTML.match(/data-nature-td/g)?.length,11);
  assert.equal(native.requests.filter(r=>r.command==='natureInventory').at(-1).shinyOnly,true);
  assert.ok(native.requests.filter(r=>r.command==='natureInventory').at(-1).ids.includes(373));
  assert.match(h.node('nature-recommendation').innerHTML,/辅助.*悠闲/);assert.doesNotMatch(h.node('nature-recommendation').innerHTML,/固执/);
  // Same exact individual returns to PC. Read-only cached row cannot suppress a fresh actionable status.
  s.pension.mons=s.pension.mons.filter(x=>x.mon.uid!=='y');s.mons.push(m);h.advance();
  assert.doesNotMatch(h.node('nature-list').innerHTML,/培育屋.*仅查看/);assert.match(h.node('nature-list').innerHTML,/电脑/);
  assert.equal(h.node('nature-selected').dataset.readOnly,'false');assert.equal(h.node('nature-start').disabled,true);
  assert.match(h.node('nature-recommendation').innerHTML,/辅助.*悠闲/);assert.doesNotMatch(h.node('nature-recommendation').innerHTML,/固执/);
  // Moving the same own individual to the actual main team is no longer just a read-only view.
  s.team.push('y');h.advance();const teamStatus=native.bridge.natureStatus({uid:'y',scope:native.bridge.liveScope(),horizon:1});
  assert.equal(teamStatus.mon.location,'team');assert.equal(teamStatus.mon.eligible,true);
  assert.match(h.node('nature-list').innerHTML,/暴飞龙.*队伍/);assert.doesNotMatch(h.node('nature-list').innerHTML,/仅查看/);
  assert.equal(h.node('nature-selected').dataset.readOnly,'false');
  s.team=s.team.filter(uid=>uid!=='y');s.road=['y'];h.advance();
  const activity=native.bridge.natureStatus({uid:'y',scope:native.bridge.liveScope(),horizon:1});
  assert.equal(activity.mon.location,'reserved');assert.equal(activity.mon.eligible,true);assert.match(h.node('nature-list').innerHTML,/活动队伍/);assert.doesNotMatch(h.node('nature-list').innerHTML,/仅查看/);
  s.road=[];h.advance();assert.match(h.node('nature-list').innerHTML,/电脑/);
  native.lost(true);h.advance();assert.match(h.node('nature-inventory-note').textContent,/等待游戏账号/);assert.doesNotMatch(h.node('nature-list').innerHTML,/暴飞龙/);
  native.lost(false);s.trainer={...s.trainer,id:101};s.link={from:'kanto',to:'johto',side:'to'};s.mons=[];s.pension.mons=[];
  h.advance();assert.match(h.node('nature-inventory-note').textContent,/已读取 0/);assert.doesNotMatch(h.node('nature-list').innerHTML,/暴飞龙/);assert.deepEqual(native.calls,[]);
  s.mons.push(m);h.node('nature-refresh').onclick();
  h.node('nature-list').onclick({target:{closest:()=>({dataset:{natureUid:'y'}})}});
  assert.match(h.node('nature-recommendation').innerHTML,/输出.*固执/);assert.doesNotMatch(h.node('nature-recommendation').innerHTML,/悠闲/);

  h.node('growth-candy').onclick();h.advance();assert.equal(h.node('growth-candy-body').hidden,false);assert.equal(h.node('growth-nature-body').hidden,true);assert.equal(h.tab('growth').getAttribute('aria-selected'),'true');
  assert.deepEqual(h.actions,[]);
});

test('首页未用完交换点击进入现有交换方案，快捷只切实际插件页面而非自动动作',()=>{
 const h=dailyFixture();h.setDay(h.ctx.Date.now());h.setTrade({on:true,caps:[5,2,1],reset1912:true,day:{d:h.ctx.PCG_TODAY_TASKS.dayKey(h.ctx.Date.now()),ns:[2,1,0]},outs:[]});
 h.advance();
 h.node('launcher').onclick();h.tab('today').onclick();
 assert.equal(h.node('today-trade-jump').hidden,false);
 h.node('today-trade-jump').onclick();assert.equal(h.node('trade-panel').hidden,false);assert.equal(h.node('subtab-trade').getAttribute('aria-selected'),'true');
 h.tab('today').onclick();h.node('today-quick-road').onclick();assert.equal(h.node('road-panel').hidden,false);assert.equal(h.tab('road').getAttribute('aria-selected'),'true');
 h.tab('today').onclick();assert.equal(h.node('today-quick-offline'),undefined);h.node('today-legend-card').onclick();assert.equal(h.node('offline-panel').hidden,false);
 h.tab('today').onclick();h.node('today-quick-nursery').onclick();assert.equal(h.node('growth-nursery-body').hidden,false);
 h.tab('today').onclick();h.node('today-quick-berry').onclick();assert.equal(h.node('berry-panel').hidden,false);assert.equal(h.node('road-panel').hidden,true);assert.equal(h.node('growth-panel').hidden,false);assert.equal(h.tab('growth').getAttribute('aria-selected'),'true');assert.equal(h.node('growth-berry').getAttribute('aria-selected'),'true');
 h.node('body').scrollTop=12;h.tab('road').onclick();assert.equal(h.node('road-panel').hidden,false);assert.equal(h.node('growth-panel').hidden,true);h.node('body').scrollTop=171;
 h.tab('growth').onclick();assert.equal(h.node('berry-panel').hidden,false);assert.equal(h.node('body').scrollTop,12);h.tab('road').onclick();assert.equal(h.node('body').scrollTop,171);
 assert.deepEqual(h.actions,[]);assert.deepEqual(h.network,[]);
});

test('真实 content 首页神兽卡低频刷新，切号/失联/隐藏防旧数字，主离线入口仍独立',()=>{
 const h=dailyFixture();
 const summary={normal:4,chroma:2,normalUnknown:false,chromaUnknown:false};
 h.setLegends(summary);assert.equal(h.legendReads.length,0);
 h.node('launcher').onclick();h.tab('today').onclick();h.advance();
 assert.equal(h.legendReads.length,1);assert.equal(h.node('today-legend-normal').textContent,'4');
 assert.equal(h.node('today-legend-chroma').textContent,'2');assert.equal(typeof h.node('today-legend-card').onclick,'function');assert.equal(h.node('today-legend-status').hidden,true);
 h.setLegends({...summary,normal:3,chroma:0,chromaUnknown:true});
 h.advance();assert.equal(h.legendReads.length,1);assert.equal(h.node('today-legend-normal').textContent,'4');
 for(let i=0;i<14;i++)h.advance();assert.equal(h.legendReads.length,2);
 assert.equal(h.node('today-legend-normal').textContent,'3');assert.equal(h.node('today-legend-chroma').textContent,'—');assert.equal(h.node('today-legend-status').hidden,false);assert.equal(h.node('today-legend-status').textContent,'异色待同步');
 h.setScope('88:321|all');h.setLegends({...summary,scope:'42:123|all'});h.advance();
 assert.equal(h.legendReads.length,3);assert.equal(h.node('today-legend-normal').textContent,'—');
 h.setLost(true);h.advance();assert.equal(h.node('today-legend-chroma').textContent,'—');assert.equal(h.legendReads.length,3);
 h.setLost(false);h.setLegends({...summary,normal:0,chroma:0});h.advance();
 assert.equal(h.node('today-legend-normal').textContent,'0');assert.equal(h.node('today-legend-chroma').textContent,'0');
 assert.equal(h.node('today-legend-status').hidden,true);assert.equal(h.node('today-legend-card').disabled,false);h.node('today-legend-card').onclick();assert.equal(h.node('offline-panel').hidden,false);const reads=h.legendReads.length;
 for(let i=0;i<18;i++)h.advance();assert.equal(h.legendReads.length,reads);
 h.tab('today').onclick();h.advance();assert.equal(h.legendReads.length,reads+1);
 assert.deepEqual(h.network,[]);assert.deepEqual(h.actions,[]);
});

test('真实今日页展示当期限时活动，按北京时间标记截止；隐藏、跨期与切号清空，不自动参与',()=>{
 const h=dailyFixture(),t=Date.parse('2026-12-29T04:00:00Z');h.setDay(t);
 h.setLegends({normal:0,chroma:0,normalUnknown:false,chromaUnknown:false,events:[
   {kind:'arceus',boss:493,phase:'capture',until:t+3e3},{kind:'mega',boss:73821,phase:'chroma',until:t+864e5}]});
 h.node('launcher').onclick();h.advance();
 assert.ok(h.node('today-group-active'));assert.equal(h.node('today-event-mega').hidden,false);assert.equal(h.node('today-event-arceus-label').textContent,'阿尔宙斯');
 assert.equal(h.node('today-event-arceus-status').textContent,'可捕获阿尔宙斯');
 assert.match(h.node('today-event-arceus-detail').textContent,/捕获阶段/);
 assert.equal(h.node('today-event-mega-label').textContent,'传说超级团体战');assert.equal(h.node('today-event-mega-status').textContent,'可挑战异色');
 assert.match(h.node('today-event-mega-detail').textContent,/12:00 结束（北京时间）/);assert.equal(h.node('today-event-arceus').hidden,false);
 h.advance();h.advance();assert.equal(h.node('today-event-arceus').hidden,true);assert.equal(h.node('today-event-mega').hidden,false);
 h.setLegends(null);h.setScope('new|all');h.advance();assert.equal(h.node('today-event-arceus').hidden,true);assert.equal(h.node('today-event-mega').hidden,true);
 assert.equal(h.node('today-event-mega-label').textContent,'');assert.deepEqual(h.actions,[]);assert.deepEqual(h.network,[]);
});

test('真实今日入口：两项日常完成、护盾用完为3/7，捕获重新待办，进度条跟随分母、过期和切号',()=>{
  const h=dailyFixture(), t=h.ctx.Date.now();h.setDay(t);
  const read=h.ctx.PCG_NATIVE_NAVIGATION.dailyStatus;
  h.ctx.PCG_NATIVE_NAVIGATION.dailyStatus=()=>{
    const s=read();if(!s)return s;
    const day=h.ctx.PCG_TODAY_TASKS.dayKey(s.gameTime);
    return {...s,gifts:{state:'ready',incoming:2,sendable:1},unlocked:{candy:true,bloc:true,under:true,raid:true},raidEligible:['kanto'],
      candy:{played:day,runs:3,run:null},bloc:{played:day,runs:2},
      dayfile:{v:1,day,candy:{day,type:'normal'},bloc:{day,boss:25,taste:'sweet'},raids:{bossesToday:{kanto:1}}},
      trade:{on:true,caps:[5,2,1],outs:[]}};
  };
  const make=(...events)=>({normal:0,chroma:0,normalUnknown:false,chromaUnknown:false,events});
  const arceus=(phase,remaining,until=t+120000)=>({kind:'arceus',boss:493,phase,remaining,until});
  const mega=(phase,until=t+120000)=>({kind:'mega',boss:73821,phase,until});
  const headline=()=>h.node('today-headline').textContent, meter=h.node('today-total-progress');
  const assertProgress=(n,d,summary)=>{
    assert.equal(headline(),n+' / '+d);assert.equal(h.node('today-summary').textContent,summary);
    assert.equal(meter.hidden,false);assert.equal(meter.max,d);assert.equal(meter.value,n);
    assert.equal(h.node('today-total-fill').style.width,n/d*100+'%');
  };
  h.setLegends(make(arceus('spent',0)));
  h.node('launcher').onclick();h.advance();
  assertProgress(3,7,'待做 4');
  assert.equal(h.node('today-gifts-value').textContent,'待收 2');assert.equal(h.node('today-gifts-hint').textContent,'可送 1');
  assert.equal(h.node('today-event-arceus').dataset.state,'done');
  h.setLegends(make(arceus('capture')));
  for(let i=0;i<15;i++)h.advance();
  assertProgress(2,7,'待做 5');
  assert.equal(h.node('today-event-arceus').dataset.state,'todo');
  h.setLegends(make(arceus('caught'),mega('done',t+47000)));
  for(let i=0;i<15;i++)h.advance();
  assertProgress(4,8,'待做 4');
  h.setLegends(make(arceus('caught')));
  for(let i=0;i<16;i++)h.advance(); // 第二项活动到期，及时重读并清理分母
  assertProgress(3,7,'待做 4');
  assert.equal(h.node('today-event-mega').hidden,true);
  h.setLegends(make(arceus('held',0)));h.setScope('second-account');h.advance();
  assert.equal(headline(),'2 / 7');assert.equal(h.node('today-summary').textContent,'待做 4 · 待同步 1');
  assertProgress(2,7,'待做 4 · 待同步 1'); // 只画已证实的两项，不把未知活动记为完成
  assert.equal(h.node('today-summary-sync').textContent,'待同步 1');assert.equal(h.node('today-event-arceus').dataset.state,'unknown');
  h.setLegends(make(arceus('spent',0)));h.setScope('third-account');h.advance();
  assertProgress(3,7,'待做 4');
  h.setObservedOffset(-6000);h.advance();
  assert.equal(headline(),'— / 6');assert.equal(meter.hidden,true);assert.equal(h.node('today-event-arceus').hidden,true);assert.equal(h.node('today-event-mega').hidden,true);
  assert.deepEqual(h.network,[]);assert.deepEqual(h.actions,[]);
});

test('真实今日入口：跨日地下待领与派遣分别统计，交换挂单等待与成交分开，仅读取不领取或成交',()=>{
 const h=dailyFixture(), t=h.ctx.Date.now();h.setDay(t);
 const read=h.ctx.PCG_NATIVE_NAVIGATION.dailyStatus;let settled=false,claimed=false;
 h.ctx.PCG_NATIVE_NAVIGATION.dailyStatus=()=>{
   const s=read(), day=h.ctx.PCG_TODAY_TASKS.dayKey(s.gameTime);
   return {...s,under:{day,sent:8,extra:0,slots:claimed?[]:[{start:t-86400000,end:t-2000},{start:t-1000,end:t+60000}]},
     trade:{on:true,caps:[5,2,1],reset1912:true,day:{d:day,ns:settled?[5,2,1]:[4,2,1]},outs:settled?[]:[{day,tier:0}]}};
 };
 h.node('launcher').onclick();h.advance();
 const txt=id=>h.node('today-'+id).textContent,state=id=>h.node('today-'+id).dataset.state;
 assert.equal(txt('under-value'),'待领 1 份');assert.equal(state('under'),'in-progress');
 assert.equal(txt('under-hint'),'可派 0 次 · 探索中 1');assert.match(txt('under-detail'),/跨日待收奖励 1/);
 assert.equal(txt('trade-value'),'余 0 次额度');assert.equal(state('trade'),'in-progress');
 assert.equal(txt('trade-hint'),'等待结算 · 挂单占用 1');assert.match(txt('trade-detail'),/常见.*占用 1/);
 settled=true;claimed=true;h.advance();
 assert.equal(txt('trade-value'),'8 / 8');assert.equal(state('trade'),'done');assert.doesNotMatch(txt('trade-hint'),/等待/);
 assert.equal(state('under'),'done');assert.equal(txt('under-hint'),'今日已完成');
 assert.deepEqual(h.network,[]);assert.deepEqual(h.actions,[]);
});
