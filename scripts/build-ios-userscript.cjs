// Produce a self-contained, manual-install Safari Userscripts bundle from an explicit read-only allowlist.
const fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n');
function build() {
  const manifest = JSON.parse(read('manifest.json'));
  const nav = read('navigation-main.js');
  function between(from, to) {
    const a = nav.indexOf(from), b = nav.indexOf(to, a + from.length);
    if (a < 0 || b < 0 || nav.indexOf(from, a + from.length) >= 0) throw Error('Review mobile native snapshot adapter: ' + from);
    return nav.slice(a, b);
  }
  // Only capture and read-only projection; no native navigation handlers, events or mutation APIs.
  const bridge = between('  const origins =', '  const blocked =') +
    between('  function dailyStatus(c,counters=false)', '  function enter(request, c)');
  if (/\.goChapter\s*\(|\.restartChapter\s*\(|\.dispatchEvent\s*\(|\.click\s*\(/.test(bridge)) throw Error('Unexpected action in read-only bridge');
  const modules = ['data','catch-data','prevoLevel','habitats','encounter-data','form-display','save-store','road-shiny','encounters','routing','berries','actual-odds','shiny-bonus','shiny-inventory','capture-outcome','hud-ui','today-tasks','today-road-ledger'];
  // The archived read-only iOS bundle has no isolated-world rarity bridge.
  // Keep its previous neutral icon rendering and never include the desktop event channel.
  const desktopForm = read('form-display.js'), catalogStart=desktopForm.indexOf('  let namedSource, named = new Map(), nativeCatalog='), catalogEnd=desktopForm.indexOf('  function name(id)',catalogStart);
  if(catalogStart<0||catalogEnd<0)throw Error('Review mobile catalogue adapter');
  const form=desktopForm.slice(0,catalogStart)+"  let namedSource, named = new Map(); const catalog=()=>null, evolutionCondition=()=>null, zhNameFallback={};\n"+desktopForm.slice(catalogEnd);
  const start=form.indexOf('  const tierVisuals='), end=form.indexOf('  function thumb(',start);
  if(start<0||end<0)throw Error('Review mobile visual adapter');
  const mobileForm=form.slice(0,start)+"  const glow=()=>'';\n"+form.slice(end);
  const hosts = manifest.content_scripts[0].matches;
  return ['// ==UserScript==','// @name 火箭队 · 移动前台雷达','// @namespace pokecatch-rocket-radar/ios',
    '// @version '+manifest.version,'// @description 游戏内只读前台面板，手动更新',
    ...hosts.map(x=>'// @match '+x),'// @run-at document-start','// @inject-into page','// @grant none',
    '// @noframes','// ==/UserScript==','(function(root){','"use strict";',
    'if(root.top!==root || !'+JSON.stringify(hosts.map(x=>new URL(x).origin))+'.includes(root.location.origin) || document.getElementById("rocket-ios-host")) return;',
    bridge,'function daily(){const c=context(); return c ? dailyStatus(c).daily : null;}',
    '(function(window){',...modules.map(f=>f==='form-display'?mobileForm:read(f+'.js')),read('ios/panel.js'),
    '})({get localStorage(){return root.localStorage;}});','})(window);',''].join('\n');
}
module.exports = { build };
if (require.main === module) {
  const out=path.resolve(process.argv[2] || 'dist/rocket-team-'+JSON.parse(read('manifest.json')).version+'.user.js');
  fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,build());console.log(out);
}
