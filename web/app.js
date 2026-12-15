"use strict";
const $ = (id) => document.getElementById(id),
  { analyze, design, simulate, csv, parse } = Tandem;
const designs = new Map([16, 20, 24].map((n) => [n, design(n)]));
let rows,
  mode = "demo",
  orderKey = 0,
  omit = -1,
  stats,
  active = false,
  stop = false;
const n = () => +$("size").value,
  rate = () => +$("rate").value;
const colors = { A: "#31dfb4", B: "#ffa270" };
const round = (v, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : "∞");
const value = (v) => (v >= 10000 || (v > 0 && v < 0.001) ? v.toExponential(2) : round(v));
function orders(k = n()) {
  return [designs.get(k).candidate.order, "A".repeat(k / 2) + "B".repeat(k / 2), "AB".repeat(k / 2)];
}
function example() {
  if (active) return;
  mode = "demo";
  rows = simulate(orders()[orderKey]);
  omit = -1;
  $("status").textContent = "";
  render();
}
function graph(r) {
  const values = rows.map((v) => v.ms).filter((x) => x !== null);
  const low = Math.min(...values),
    high = Math.max(...values),
    span = Math.max(high - low, high * 0.001);
  const lower = Math.max(0, low - span * 0.2),
    upper = high + span * 0.2;
  const x = (i) => 88 + ((i + 0.5) * 710) / rows.length,
    y = (v) => 263 - (231 * (v - lower)) / (upper - lower);
  const paths = [];
  for (let j = 0; j <= 5; j++) {
    const v = lower + ((upper - lower) * j) / 5;
    paths.push(
      `<path d="M88 ${y(v)}H798" stroke="#344148" stroke-dasharray="3 5"/><text x="71" y="${y(v) + 4}" text-anchor="end">${Number(v.toPrecision(4))}</text>`,
    );
  }
  for (const side of ["A", "B"]) {
    const group = rows
      .map((v, i) => ({ ...v, i }))
      .filter((v) => v.side === side && v.i !== r.miss && v.i !== r.removed);
    const line = group.map((v) => x(v.i) + "," + y(v.ms)).join(" ");
    paths.push(`<defs><linearGradient id="fade${side}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${colors[side]}" stop-opacity=".20"/><stop offset="1" stop-color="${colors[side]}" stop-opacity="0"/></linearGradient></defs>
 <polygon points="${x(group[0].i)},263 ${line} ${x(group.at(-1).i)},263" fill="url(#fade${side})"/>
 <polyline fill="none" stroke="${colors[side]}" stroke-width="3" points="${line}"/>`);
  }
  rows.forEach(({ side, ms, time }, i) => {
    const xx = x(i),
      yy = ms ? y(ms) : 151;
    const out = i === r.miss || i === r.removed;
    paths.push(
      `<g><title>${i + 1} · ${side} · ${ms === null ? "漏记" : value(ms) + " ms"} · ${time} s</title>${
        out
          ? `<path stroke="#fcedd4" stroke-width="2.5" d="M${xx - 6} ${yy - 6}l12 12m-12 0l12 -12"/>`
          : `<circle fill="#182225" stroke="${colors[side]}" stroke-width="3" cx="${xx}" cy="${yy}" r="5"/>`
      }</g>`,
    );
  });
  $("graph").innerHTML =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 810 284"><text x="8" y="17">ms</text>${paths.join("")}</svg>`;
  $("slots").innerHTML = rows
    .map(
      (v, i) =>
        `<button title="第 ${i + 1} 次 · ${v.side}" class="${v.side} ${i === r.miss ? "missing" : i === r.removed ? "discard" : ""}" aria-pressed="${i === r.miss}" ${active || rows.some((x) => x.ms === null) ? "disabled" : ""}>${v.side}</button>`,
    )
    .join("");
  $("slots").style.setProperty("--n", rows.length);
  [...$("slots").children].forEach(
    (b, i) =>
      (b.onclick = () => {
        omit = omit === i ? -1 : i;
        render();
      }),
  );
  $("end").textContent = String(rows.length);
}
function compare() {
  const names = ["平衡编排", "先 A 后 B", "逐次交替"];
  $("orders").innerHTML = orders(rows.length)
    .map((order, i) => {
      const s = analyze(simulate(order), rate(), omit);

      return `<button class="case" aria-pressed="${mode === "demo" && orderKey === i}" ${active ? "disabled" : ""}>
 <span>${names[i]}</span><span class="stripes">${[...order].map((k) => `<i class="${k}"></i>`).join("")}</span>
 <span class="score">${value(s.factor)}×</span><small>${s.verdict === "uncertain" ? "漂移可逆转" : s.verdict + " 更快"}</small></button>`;
    })
    .join("");
  [...$("orders").children].forEach(
    (b, i) =>
      (b.onclick = () => {
        orderKey = i;
        mode = "demo";
        rows = simulate(orders()[i]);
        $("status").textContent = "";
        render();
      }),
  );
  $("footnote").textContent =
    `点击切换模拟顺序。平衡方案从 ${designs.get(rows.length).count} 个固定 A 开头的候选中选出，优先降低任一轮漏记时的最大漂移影响。`;
}
function render() {
  const r = (stats = analyze(rows, rate(), omit));
  $("mode").textContent =
    mode === "demo"
      ? "SIMULATED　/　模拟数据"
      : mode === "local"
        ? "ON DEVICE　/　本机实测"
        : "CUSTOM　/　本地记录";
  $("heading").textContent =
    mode === "demo"
      ? "测试顺序会改变结论吗？"
      : mode === "local"
        ? "逐行访问和逐列访问，谁更快？"
        : "导入记录的耗时比较";
  $("labelA").textContent = mode === "local" ? "逐行" : "方案 A";
  $("labelB").textContent = mode === "local" ? "逐列" : "方案 B";
  $("metric").textContent = value(r.factor) + "×";
  $("limits").textContent = "漂移范围　" + value(r.low) + " – " + value(r.high) + "×";
  $("verdict").textContent =
    r.verdict === "uncertain" ? "范围覆盖 1，快慢未定" : r.verdict + " 较快　·　漂移范围内";
  $("verdict").className = r.verdict;
  $("left").textContent = value(r.gmA) + " ms";
  $("right").textContent = value(r.gmB) + " ms";
  $("claim").textContent = "只计入共同漂移的影响。随机波动需要另外评估。";
  $("carry").textContent = r.balanced ? "平衡" : "未平衡";
  $("risk").textContent = round(r.risk) + " s";
  $("primer").textContent = "方案 " + r.order.at(-1);
  $("value").textContent = rate().toFixed(1) + "%";
  $("reset").disabled = active || omit === -1;
  $("size").disabled = active || mode !== "demo";
  $("desc").textContent =
    r.miss >= 0
      ? `第 ${r.miss + 1} 次耗时漏记，配对剔除第 ${r.removed + 1} 次。按时间与前次负载选择，不依据耗时。`
      : r.flags.linear && r.flags.quadratic
        ? "两组的序号之和、平方和相等。若对数耗时按序号二次漂移，差值中的这部分影响会抵消。"
        : "两组的采样序号不平衡，顺序相关的变化可能影响耗时比较。";
  graph(r);
  compare();
}
$("rate").oninput = render;
$("size").onchange = example;
$("demo").onclick = () => {
  orderKey = 0;
  example();
};
$("reset").onclick = () => {
  omit = -1;
  render();
};
$("help").onclick = () => $("manual").showModal();
$("close").onclick = () => $("manual").close();
function download(text, name, type) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$("blank").onclick = () =>
  download(
    csv(rows.map((r, i) => ({ side: r.side, time: i, ms: null }))),
    "BenchTandem-schedule.csv",
    "text/csv",
  );
$("export").onclick = () => {
  const body = { version: 1, mode, ratePercent: rate(), omit, primer: stats.order.at(-1), rows, stats };
  download(JSON.stringify(body, null, 2), "BenchTandem-" + mode + ".json", "application/json");
};
$("upload").onclick = () => $("file").click();
$("file").onchange = async () => {
  const f = $("file").files[0];
  $("file").value = "";
  if (!f) return;
  try {
    if (f.size > 30000) throw Error("文件过大");
    const records = parse(await f.text());
    if (active) return;
    rows = records;
    mode = "custom";
    omit = -1;
    $("size").value = rows.length;
    $("status").textContent = rows.some((r) => r.ms === null)
      ? "读入了带漏记的原始数据。"
      : "已读入全部数据。";
    render();
  } catch (e) {
    $("status").textContent = e.message;
  }
};
function rowScan(a) {
  let sum = 0;
  for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) sum += a[j * 1024 + i];
  return sum;
}
function columnScan(a) {
  let sum = 0;
  for (let i = 0; i < 1024; i++) for (let j = 0; j < 1024; j++) sum += a[j * 1024 + i];
  return sum;
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function run() {
  if (active) {
    stop = true;
    return;
  }
  active = true;
  stop = false;
  $("bench").textContent = "停止实测";
  for (const id of ["size", "demo", "upload", "export", "blank", "rate", "reset"]) $(id).disabled = true;
  render();
  try {
    const matrix = new Uint16Array(1024 * 1024);
    let target = 0;
    for (let i = 0; i < matrix.length; i++) target += matrix[i] = (i * 107 + 971) & 65535;
    const order = orders()[0],
      sequence = "ABABAB" + order.at(-1) + order;
    const records = [];
    let start = 0;
    $("status").textContent = "预热与校验中…";
    for (let i = 0; i < sequence.length; i++) {
      await wait(28);
      if (stop || document.hidden) {
        $("status").textContent = "实测中止，保留原数据。";
        return;
      }
      const side = sequence[i],
        fn = side === "A" ? rowScan : columnScan;
      let sum = 0;
      const before = performance.now();
      for (let j = 0; j < 4; j++) sum += fn(matrix);
      const after = performance.now();
      if (sum !== target * 4 || after <= before) throw Error("求和校验失败或计时精度不足");
      if (i < 7) continue;
      if (!records.length) start = before;
      records.push({ side, time: (before - start + (after - before) / 2) / 1000, ms: after - before });
      $("status").textContent = `实测 ${records.length} / ${order.length}　·　结果已校验`;
    }
    analyze(records, rate());
    rows = records;
    mode = "local";
    omit = -1;
    $("status").textContent = "本机测试完成。矩阵两种访问顺序的求和结果一致。";
  } catch (e) {
    $("status").textContent = e.message;
  } finally {
    active = false;
    $("bench").textContent = "▶　本机实测";
    for (const id of ["size", "demo", "upload", "export", "blank", "rate", "reset"]) $(id).disabled = false;
    render();
  }
}
$("bench").onclick = run;
example();
