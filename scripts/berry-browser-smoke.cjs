// 树果界面与原生按钮回归。用独立浏览器、合成库存验证，不访问真实玩家账号。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async function berrySmoke({call,evaluate,sourceSession,source,extension,origin,requests,delay,setReturningFromOffline}){
  // 在合成页面用真实布局核对普通浮窗、原生弹窗和浏览器模态框的区别。
  await call('Target.activateTarget', { targetId: source });
  await evaluate(sourceSession, fs.readFileSync(path.join(extension, 'map-actions.js'), 'utf8') + '\ntrue');
  const blocking = await evaluate(sourceSession, `(() => {
    const host = document.createElement('section');
    host.innerHTML = '<div id="modal-root">模拟确认框</div><aside class="modal">常驻浮窗</aside><dialog>对话框</dialog>';
    document.body.append(host);
    const panel = host.firstElementChild, dialog = host.lastElementChild;
    const states = [PCG_MAP_ACTIONS.isBlocked(), PCG_MAP_ACTIONS.hasModal()];
    panel.classList.add('open');
    states.push(PCG_MAP_ACTIONS.isBlocked());
    panel.classList.remove('open');
    states.push(PCG_MAP_ACTIONS.isBlocked());
    dialog.showModal();
    states.push(PCG_MAP_ACTIONS.isBlocked());
    dialog.close();
    states.push(PCG_MAP_ACTIONS.isBlocked());
    host.remove();
    return states;
  })()`);
  assert.deepEqual(blocking, [false, true, true, false, true, false]);
  const until = async expression => {
    for (let i = 0; i < 100; i++) { if (await evaluate(sourceSession, expression)) return; await delay(100); }
    throw new Error('树果浏览器验证超时：' + expression);
  };
  // 树果卡片只在实际可见时生成；打开入口后再等待控件，而不是依赖后台预渲染。
  const openBerry = async () => {
    await call('Target.activateTarget', { targetId: source });
    await until('!!document.getElementById("pc-growth-berry") && !document.hidden');
    await evaluate(sourceSession, 'if(document.getElementById("pc-panel").hidden)document.getElementById("pc-launcher").click();document.getElementById("pc-tab-growth").click();document.getElementById("pc-growth-berry").click();true');
    await until('!!document.querySelector("input[data-berry=starf-berry]:not(:disabled)")');
  };
  for (const scene of ['hidden-modal', 'hidden-bag', 'transparent-modal', 'visible-modal', 'background']) {
    if (scene !== 'hidden-modal') { await call('Page.navigate', { url: origin + '/' }, sourceSession); await delay(500); }
    await openBerry();
    await evaluate(sourceSession, 'const box=document.querySelector("input[data-berry=starf-berry]");if(!box.checked)box.click();true');
    assert.equal(await evaluate(sourceSession, '__berryClicks'), 0);
    if (scene === 'hidden-bag') await evaluate(sourceSession,
      'const adventure=document.getElementById("screen-adventure");adventure.classList.remove("active");adventure.hidden=true;true');
    if (scene === 'transparent-modal') await evaluate(sourceSession, 'const m=document.getElementById("native-modal");m.hidden=false;m.style.opacity="0";m.style.pointerEvents="none";true');
    if (scene === 'visible-modal') await evaluate(sourceSession, 'document.getElementById("native-modal").hidden=false;true');
    let other;
    if (scene === 'background') {
      other = (await call('Target.createTarget', { url: 'about:blank' })).targetId;
      await call('Target.activateTarget', { targetId: other }); await until('document.hidden');
    }
    await evaluate(sourceSession, 'const s=JSON.parse(localStorage.getItem("gachamon-save-v1"));s.buffs.shiny.until=Date.now()-1;localStorage.setItem("gachamon-save-v1",JSON.stringify(s));true');
    if (scene === 'visible-modal') {
      await delay(1500); assert.equal(await evaluate(sourceSession, '__berryClicks'), 0);
      assert.match(await evaluate(sourceSession, 'document.getElementById("pc-berry-message").textContent'), /弹窗/);
      await evaluate(sourceSession, 'document.getElementById("native-modal").hidden=true;true');
    }
    await until('__berryClicks===1'); await delay(1100);
    const after = await evaluate(sourceSession, 'JSON.parse(localStorage.getItem("gachamon-save-v1"))');
    assert.equal(after.items['starf-berry'], 1); assert.ok(after.buffs.shiny.until > Date.now());
    assert.equal(await evaluate(sourceSession, '__berryClicks'), 1);
    if (scene === 'hidden-bag') assert.equal(await evaluate(sourceSession,
      'document.getElementById("screen-adventure").hidden && !document.getElementById("screen-adventure").classList.contains("active")'), true,
    '隐藏背包续吃不应切换或展开页面');
    if (other) { await call('Target.closeTarget', { targetId: other }); await call('Target.activateTarget', { targetId: source }); }
    console.log('BERRY', scene, '只经模拟原按钮使用1颗');
  }
  assert.deepEqual(requests.filter(r => !['/', '/favicon.ico','/bundle/app.9cd34683c1.js'].includes(r)), []);
  const openPrediction = async () => {
    await evaluate(sourceSession, 'document.getElementById("pc-offline-open").click();true');
    await until('document.getElementById("pc-berry-message").textContent.includes("离线")');
    const popup = (await call('Target.getTargets')).targetInfos.find(t => t.type === 'page' && t.openerId === source);
    assert.ok(popup, '独立预测窗已打开');
    return popup.targetId;
  };
  const expire = 'const saved=JSON.parse(localStorage.getItem("gachamon-save-v1"));saved.buffs.shiny={key:"starf-berry",until:0};localStorage.setItem("gachamon-save-v1",JSON.stringify(saved));true';
  // 从全新页面开始，避免上一场景刚点击后的防重复冷却影响本场景。
  setReturningFromOffline();
  await call('Page.reload', { ignoreCache: true }, sourceSession);
  await delay(650);
  await openBerry();
  await until('window.__berryClicks===0 && !!document.querySelector("input[data-berry=starf-berry]:checked")');
  const first = await openPrediction();
  await evaluate(sourceSession, expire);
  await delay(1200);
  assert.equal(await evaluate(sourceSession, '__berryClicks'), 0);
  await call('Target.closeTarget', { targetId: first });
  await until('__berryClicks===1');
  const second = await openPrediction();
  await call('Page.reload', { ignoreCache: true }, sourceSession);
  await delay(650);
  await openBerry();
  await until('window.__berryClicks===0 && !!document.querySelector("input[data-berry=starf-berry]:checked")');
  await delay(1700);
  assert.equal(await evaluate(sourceSession, '__berryClicks'), 0);
  assert.match(await evaluate(sourceSession, 'document.getElementById("pc-berry-message").textContent'), /等待.*按钮/);
  await until('__berryClicks===1');
  await call('Target.closeTarget', { targetId: second }); await delay(1200);
  assert.equal(await evaluate(sourceSession, '__berryClicks'), 1);
  await call('Browser.close'); console.log('预测窗关闭、保留预测窗刷新游戏、树果续吃验证通过，未使用真实账号或库存。'); return;
};
