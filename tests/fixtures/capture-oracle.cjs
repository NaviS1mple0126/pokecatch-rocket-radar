// app.34dfb8a4eb.js 标准路闪捕获的纯片段；只用于合成验证，不装载游戏或存档。
function roll(trainer, domain, n, sub = 0) {
  const h = `${trainer.since ?? ''}:${trainer.id ?? ''}|${domain}|${n}|${sub}`, Zs = [24348, 41597, 15337, 49222];
  let Me = 1779033703 ^ (Zs[0] << 16 | Zs[1]), ha = 3144134277 ^ (Zs[2] << 16 | Zs[3]);
  for (let i = 0; i < h.length; i++) {
    const c = h.charCodeAt(i); Me = Math.imul(Me ^ c, 2654435761); ha = Math.imul(ha ^ c, 1597334677);
  }
  Me = Math.imul(Me ^ Me >>> 16, 2246822507) ^ Math.imul(ha ^ ha >>> 13, 3266489909);
  ha = Math.imul(ha ^ ha >>> 16, 2246822507) ^ Math.imul(Me ^ Me >>> 13, 3266489909);
  return (4294967296 * (2097151 & ha) + (Me >>> 0)) / 9007199254740992;
}
function capture(trainer, K, rate, mult, legendary = false) {
  const probability = Math.min(0.6 * mult, (legendary ? 3 : rate * 0.6) / 255 * mult);
  const threshold = Math.pow(probability, 0.25);
  let shakes = 0;
  for (; shakes < 4 && roll(trainer, 'wildcatch', K, shakes) < threshold;) shakes++;
  return shakes === 4;
}
module.exports = { roll, capture };
