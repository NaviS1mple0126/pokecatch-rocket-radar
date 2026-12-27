// 闪光属性加成进度（非路闪概率）；区域编号与形态映射来自仓库内 sandbox/elite-data.js 原生导出。
// 0.6.251 导出与公开 0.6.313 app.d2ae51c7ab.js 对比完全一致。
// 使用时只读快照，不修改游戏、库存/追踪。若游戏数据改版请同步导出。
(function (root) {
  'use strict';
  const data = {"version":"0.6.251","regions":{"kanto":[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,147,148,149],"johto":[152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,197,198,199,200,201,202,203,204,205,206,207,208,209,210,211,212,213,214,215,216,217,218,219,220,221,222,223,224,225,226,227,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242,246,247,248],"hoenn":[252,253,254,255,256,257,258,259,260,261,262,263,264,265,266,267,268,269,270,271,272,273,274,275,276,277,278,279,280,281,282,283,284,285,286,287,288,289,290,291,292,293,294,295,296,297,298,299,300,301,302,303,304,305,306,307,308,309,310,311,312,313,314,315,316,317,318,319,320,321,322,323,324,325,326,327,328,329,330,331,332,333,334,335,336,337,338,339,340,341,342,343,344,345,346,347,348,349,350,351,352,353,354,355,356,357,358,359,360,361,362,363,364,365,366,367,368,369,370,371,372,373,374,375,376],"sinnoh":[387,388,389,390,391,392,393,394,395,396,397,398,399,400,401,402,403,404,405,406,407,408,409,410,411,412,413,414,415,416,417,418,419,420,421,422,423,424,425,426,427,428,429,430,431,432,433,434,435,436,437,438,439,440,441,443,444,445,446,447,448,449,450,451,452,453,454,455,456,457,458,459,460,461,462,463,464,465,466,467,468,469,470,471,472,473,474,475,476,477,478],"unova":[495,496,497,498,499,500,501,502,503,504,505,506,507,508,509,510,511,512,513,514,515,516,517,518,519,520,521,522,523,524,525,526,527,528,529,530,531,532,533,534,535,536,537,538,539,540,541,542,543,544,545,546,547,548,549,550,551,552,553,554,555,556,557,558,559,560,561,562,563,564,565,566,567,568,569,570,571,572,573,574,575,576,577,578,579,580,581,582,583,584,585,586,587,588,589,590,591,592,593,594,595,596,597,598,599,600,601,602,603,604,605,606,607,608,609,613,614,615,616,617,618,619,620,621,622,623,624,625,626,627,628,629,630,631,632,633,634,635],"kalos":[650,651,652,653,654,655,656,657,658,659,660,661,662,663,664,665,666,667,668,669,670,671,672,673,674,675,676,677,678,679,680,681,682,683,684,685,686,687,688,689,690,691,692,693,694,695,696,697,698,699,700,701,702,703,704,705,706,707,708,709,710,711,712,713,714,715]},"forms":{"201":201,"17201":172,"20101":201,"20102":201,"20103":201,"20104":201,"20105":201,"20106":201,"20107":201,"20108":201,"20109":201,"20110":201,"20111":201,"20112":201,"20113":201,"20114":201,"20115":201,"20116":201,"20117":201,"20118":201,"20119":201,"20120":201,"20121":201,"20122":201,"20123":201,"20124":201,"20125":201,"20126":201,"20127":201,"35101":351,"35102":351,"35103":351,"38601":386,"38602":386,"38603":386,"41201":412,"41202":412,"41301":413,"41302":413,"42101":421,"42201":422,"42301":423,"47901":479,"47902":479,"47903":479,"47904":479,"47905":479,"48701":487,"49201":492,"49301":493,"49302":493,"49303":493,"49304":493,"49305":493,"49306":493,"49307":493,"49308":493,"49309":493,"49310":493,"49311":493,"49312":493,"49313":493,"49314":493,"49315":493,"49316":493,"49317":493,"52101":521,"55001":550,"55501":555,"58501":585,"58502":585,"58503":585,"58601":586,"58602":586,"58603":586,"59201":592,"59301":593,"64101":641,"64201":642,"64501":645,"64601":646,"64602":646,"64801":648,"64901":649,"64902":649,"64903":649,"64904":649,"66601":666,"66602":666,"66603":666,"66604":666,"66605":666,"66606":666,"66607":666,"66608":666,"66609":666,"66610":666,"66611":666,"66612":666,"66613":666,"66614":666,"66615":666,"66616":666,"66617":666,"66618":666,"66619":666,"66801":668,"66901":669,"66902":669,"66903":669,"66904":669,"67001":670,"67002":670,"67003":670,"67004":670,"67101":671,"67102":671,"67103":671,"67104":671,"67601":676,"67602":676,"67603":676,"67604":676,"67605":676,"67606":676,"67607":676,"67608":676,"67609":676,"67801":678,"68101":681,"70031":3,"70061":6,"70062":6,"70091":9,"70151":15,"70181":18,"70651":65,"70801":80,"70941":94,"71001":710,"71002":710,"71003":710,"71101":711,"71102":711,"71103":711,"71151":115,"71271":127,"71301":130,"71421":142,"71501":150,"71502":150,"71811":181,"72001":720,"72081":208,"72121":212,"72141":214,"72291":229,"72481":248,"72541":254,"72571":257,"72601":260,"72821":282,"73021":302,"73031":303,"73061":306,"73081":308,"73101":310,"73191":319,"73231":323,"73341":334,"73541":354,"73591":359,"73621":362,"73731":373,"73761":376,"73801":380,"73811":381,"73821":382,"73831":383,"73841":384,"74281":428,"74451":445,"74481":448,"74601":460,"74751":475,"75311":531,"77191":719},"steps":10,"per":0.02};
  const otherKnown = new Set([90025,90225]);
  const known = id => keys.has(Number(id)) || (Number.isInteger(Number(id)) && Number(id) >= 1 && Number(id) <= 721) || Object.hasOwn(data.forms, id) || otherKnown.has(Number(id));
  const keys = new Map();
  for (const [region, ids] of Object.entries(data.regions)) {
    for (const id of ids) keys.set(id, region);
  }
  function baseOf(id) { return data.forms[id] ?? Number(id); }
  function contribution(id) {
    const base = baseOf(id);
    return keys.has(base) ? base : null;
  }
  function counted(ids) {
    const result = new Set();
    for (const id of ids || []) {
      const base = contribution(id);
      if (base !== null) result.add(base);
    }
    return result;
  }
  function fromSave(save) {
    return Object.keys(save?.dex || {}).filter(id => save.dex[id]?.shiny).map(Number);
  }
  function create(save) {
    const registered = new Set(fromSave(save));
    const existing = counted(registered);
    function summarize(covered) {
      return Object.fromEntries(Object.entries(data.regions).map(([region, ids]) => {
        const n = ids.filter(id => covered.has(id)).length;
        const all = ids.length, steps = data.steps;
        const step = Math.min(steps, Math.floor(n * steps / all));
        return [region, { n, all, step, steps, bonus: step * data.per,
          need: step < steps ? Math.ceil((step + 1) * all / steps) - n : 0 }];
      }));
    }
    // pathIds 为实际预期补齐的图鉴 ID（可含已登记祖形与演化路径）
    // coveredByInventoryIds 为已有闪光库存所能补齐的 ID；它们只在边际收益计算中扣除，
    // 不参与当前实际图鉴进度，不能把尚未进化的库存当成已登记。
    function evaluate(pathIds, coveredByInventoryIds = []) {
      const before = new Set([...existing, ...counted(coveredByInventoryIds)]);
      const added = [...counted(pathIds)].filter(id => !before.has(id));
      const regions = {};
      for (const id of added) regions[keys.get(id)] = (regions[keys.get(id)] || 0) + 1;
      const unknown = [...new Set([...registered, ...(pathIds || []), ...(coveredByInventoryIds || [])].map(Number).filter(id => !known(id)))];
      return { gain: unknown.length ? null : added.length, knownGain: added.length, ids: added, regions, unknown };
    }
    // 属性目标单独最大化：每只库存仅选择一条实际可达进化路径。
    // 先优化已有库存，再加一只新捕获个体求两次最大可补基础图鉴数之差。
    // 仅计算与候选的可补编号直接/间接重叠的库存组。
    // 状态过多或出现未知编号则返回 null，不给出猜测的零收益。
    function stockPlan(stockGroups = []) {
      const stockUnknown = new Set([...registered].filter(id => !known(id)));
      function toOptions(paths, unknown) {
        const normalized = (paths || []).map(path => {
          for (const id of path || []) if (!known(id)) unknown.add(Number(id));
          return [...counted(path)].filter(id => !existing.has(id)).sort((a, b) => a - b);
        });
        return [...new Map(normalized.map(path => [path.join(','), path])).values()];
      }
      // 同一库存形态多只重复：不会需要超过该形态可补编号数量的个体参与最优覆盖。
      const grouped = new Map();
      for (const paths of stockGroups) {
        const options = toOptions(paths, stockUnknown);
        const all = new Set(options.flat());
        if (!all.size) continue;
        const key = options.map(path => path.join(',')).sort().join('|');
        const row = grouped.get(key) || { key, options, all, count: 0, rawCount: 0 };
        row.rawCount++; row.count = Math.min(row.rawCount, all.size);
        grouped.set(key, row);
      }
      const groups = [...grouped.values()];
      const byId = new Map(), memo = new Map();
      for (const [index, { all }] of groups.entries()) for (const id of all) {
        if (!byId.has(id)) byId.set(id, []);
        byId.get(id).push(index);
      }
      function marginal(candidatePaths = [], subtractOne = false) {
        const unknown = new Set(stockUnknown);
        const candidates = toOptions(candidatePaths, unknown);
        if (unknown.size) return { gain: null, reason: 'unknown-ids', unknown: [...unknown] };
        const groupKey = candidates.map(path => path.join(',')).sort().join('|'), key = (subtractOne ? '-' : '+') + groupKey;
        if (memo.has(key)) return memo.get(key);
        const removed = subtractOne ? groups.findIndex(g => g.key === groupKey && g.rawCount <= g.all.size) : -1;
        const result = compute(candidates, removed);
        if (memo.size >= 256) memo.delete(memo.keys().next().value);
        memo.set(key, result);
        return result;
      }
      function compute(candidates, removed) {
        const relevant = new Set(candidates.flat()), connected = new Set(), queue = [...relevant];
        for (let pos = 0; pos < queue.length; pos++) {
          for (const index of byId.get(queue[pos]) || []) {
            if (connected.has(index) || index === removed && groups[index].count === 1) continue;
            connected.add(index);
            for (const id of groups[index].all) if (!relevant.has(id)) { relevant.add(id); queue.push(id); }
          }
        }
        if (!relevant.size) return { gain: 0, before: 0, after: 0 };
        const bits = new Map([...relevant].map((id, k) => [id, 1n << BigInt(k)]));
        const encoded = paths => [...new Set(paths.map(path => path.reduce((mask, id) => mask | (bits.get(id) || 0n), 0n)))];
        const limit = 8192;
        function step(states, choices) {
          if (!choices.length) return states;
          const next = new Set();
          for (const mask of states) for (const choice of choices) {
            next.add(mask | choice);
            if (next.size > limit) return null;
          }
          return next;
        }
        function max(states) {
          let largest = 0;
          for (let mask of states) {
            let count = 0;
            while (mask) { mask &= mask - 1n; count++; }
            largest = Math.max(largest, count);
          }
          return largest;
        }
        let states = new Set([0n]);
        for (const index of connected) {
          const { options, count } = groups[index], choices = encoded(options);
          for (let i = 0; i < count - Number(index === removed); i++) {
            states = step(states, choices);
            if (!states) return { gain: null, reason: 'state-limit' };
          }
        }
        const before = max(states);
        const afterStates = step(states, encoded(candidates));
        if (!afterStates) return { gain: null, reason: 'state-limit' };
        const after = max(afterStates);
        return { gain: after - before, before, after };
      }
      return { marginal };
    }
    return { registered: id => registered.has(Number(id)), progress: () => summarize(existing), stockPlan,
      evaluate, gain: (pathIds, coveredByInventoryIds) => evaluate(pathIds, coveredByInventoryIds).gain };
  }
  const exported = { create, contribution, baseOf };
  root.PCG_SHINY_BONUS = exported;
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
})(typeof window !== 'undefined' ? window : globalThis);
