"use strict";
const Tandem = (() => {
  function ensure(ok, message) {
    if (!ok) throw Error(message);
  }
  const pattern = (s) => s.at(-1) + s;
  function check(order) {
    const change = pattern(order);
    let a = 0,
      b = 0,
      c = 0,
      switches = 0;
    for (let i = 0; i < order.length; i++) {
      const k = order[i] === "A" ? 1 : -1;
      a += k;
      b += k * i;
      c += k * i * i;
      switches += Number(change[i] !== order[i]);
    }
    return { equal: a === 0, linear: b === 0, quadratic: c === 0, carry: 2 * switches === order.length };
  }
  function exposure(order, times, miss = -1, extra = -1) {
    let sum = 0,
      walk = 0;
    const pairs = (order.length - (miss >= 0 ? 2 : 0)) / 2;
    for (let i = 0; i < order.length - 1; i++) {
      if (i !== miss && i !== extra) walk += order[i] === "A" ? 1 : -1;
      sum += Math.abs(walk) * (times[i + 1] - times[i]);
    }
    return sum / pairs;
  }
  function repair(order, times, miss) {
    if (miss < 0) return { removed: -1, risk: exposure(order, times), balanced: check(order).carry };
    const prior = pattern(order);
    let removed = -1,
      best = Infinity;
    for (let j = 0; j < order.length; j++)
      if (order[j] !== order[miss] && prior[j] === prior[miss]) {
        const v = exposure(order, times, miss, j);
        if (v < best) {
          best = v;
          removed = j;
        }
      }
    if (removed < 0) {
      for (let j = 0; j < order.length; j++)
        if (order[j] !== order[miss]) {
          const v = exposure(order, times, miss, j);
          if (v < best) {
            best = v;
            removed = j;
          }
        }
    }
    return { removed, risk: best, balanced: check(order).carry && prior[removed] === prior[miss] };
  }
  function simulate(order) {
    const prior = pattern(order),
      n = order.length;
    return [...order].map((side, i) => {
      const drift = 0.005 * i + 0.00008 * i * i;
      const carry = prior[i] === "B" ? 0.009 : 0;
      return { side, time: i, ms: (side === "A" ? 10.35 : 10) * Math.exp(drift + carry) };
    });
  }
  function design(n) {
    ensure([16, 20, 24].includes(n), "只支持 16、20、24 次测试");
    const slots = Array.from({ length: n }, (_, i) => i);
    const candidates = [];
    // Fix A in slot zero. Swapping the two names gives the other half.
    function visit(i, k, s, q, switches, bits) {
      if (k > n / 2 || k + n - i < n / 2 || 2 * switches > n || switches + n - i + 1 < n / 2) return;
      if (4 * s > n * (n - 1) || 12 * q > n * (n - 1) * (2 * n - 1)) return;
      if (i === n) {
        if (4 * s !== n * (n - 1) || 12 * q !== n * (n - 1) * (2 * n - 1)) return;
        const order = slots.map((u) => (bits & (1 << u) ? "A" : "B")).join("");
        if (!check(order).carry) return;
        const risks = slots.map((u) => repair(order, slots, u).risk);
        candidates.push({
          order,
          risk: exposure(order, slots),
          peak: Math.max(...risks),
          mean: risks.reduce((x, y) => x + y, 0) / n,
        });
        return;
      }
      const prev = (bits >> (i - 1)) & 1;
      visit(i + 1, k + 1, s + i, q + i * i, switches + 1 - prev, bits | (1 << i));
      visit(i + 1, k, s, q, switches + prev, bits);
    }
    visit(1, 1, 0, 0, 0, 1);
    candidates.sort(
      (a, b) =>
        a.peak - b.peak ||
        a.risk - b.risk ||
        Math.round((a.mean - b.mean) * 1e10) ||
        a.order.localeCompare(b.order),
    );
    return { candidate: candidates[0], count: candidates.length };
  }
  function analyze(rows, rate, omit = -1) {
    ensure(Array.isArray(rows) && [16, 20, 24].includes(rows.length), "记录需要有 16、20 或 24 行");
    ensure(Number.isFinite(rate) && rate >= 0 && rate <= 100, "漂移范围有误");
    let miss = -1;
    rows.forEach(({ side, time, ms }, i) => {
      ensure(side === "A" || side === "B", "组别只能为 A 或 B");
      ensure(
        Number.isFinite(time) && time >= 0 && time <= 3600 && (!i || time > rows[i - 1].time),
        "时间戳须从零或正值开始、严格递增且不超过 3600 秒",
      );
      if (ms === null || i === omit) {
        ensure(miss === -1, "最多允许缺失一个耗时值");
        miss = i;
      } else ensure(Number.isFinite(ms) && ms >= 1e-9 && ms <= 1e9, "耗时应在 0.000000001 和 10⁹ 毫秒之间");
    });
    const order = rows.map((r) => r.side).join(""),
      times = rows.map((r) => r.time),
      flags = check(order);
    ensure(flags.equal, "A、B 的原始次数应相等");
    const { removed, risk, balanced } = repair(order, times, miss);
    const kept = rows.filter((r, i) => i !== miss && i !== removed);
    const avg = (k) =>
      (kept.filter((r) => r.side === k).reduce((s, r) => s + Math.log(r.ms), 0) * 2) / kept.length;
    const a = avg("A"),
      b = avg("B"),
      log = a - b;
    const margin = risk * Math.log1p(rate / 100);
    let walk = 0,
      level = 0;
    const curve = rows.map((v, i) => {
      const out = level;
      if (i !== miss && i !== removed) walk += v.side === "A" ? 1 : -1;
      if (i < rows.length - 1)
        level -= Math.sign(walk) * Math.log1p(rate / 100) * (times[i + 1] - times[i]);
      return out;
    });
    const verdict = Math.abs(log) <= margin + 1e-12 ? "uncertain" : log > 0 ? "B" : "A";
    return {
      order,
      miss,
      removed,
      risk,
      balanced,
      flags,
      gmA: Math.exp(a),
      gmB: Math.exp(b),
      factor: Math.exp(log),
      log,
      margin,
      low: Math.exp(log - margin),
      high: Math.exp(log + margin),
      curve,
      verdict,
    };
  }
  function csv(rows) {
    return [
      "slot,variant,elapsed_s,duration_ms",
      ...rows.map((r, i) => [i + 1, r.side, r.time, r.ms ?? ""].join(",")),
    ].join("\n");
  }
  function parse(s) {
    ensure(s.length < 30000, "文件过大");
    const lines = s.trim().split(/\r?\n/);
    ensure(lines.shift().trim() === "slot,variant,elapsed_s,duration_ms", "请使用下载的模板表头");
    const numeric = (x) => (/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(x) ? Number(x) : NaN);
    const rows = lines.map((line, i) => {
      const a = line.split(",").map((v) => v.trim());
      ensure(a.length === 4 && a[0] === String(i + 1), "原始序号必须从 1 开始连续递增");
      return { side: a[1], time: numeric(a[2]), ms: a[3] === "" ? null : numeric(a[3]) };
    });
    analyze(rows, 0);
    return rows;
  }
  return { check, exposure, repair, simulate, design, analyze, csv, parse };
})();
if (typeof module !== "undefined") module.exports = Tandem;
