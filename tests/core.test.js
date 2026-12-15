const test = require("node:test"),
  assert = require("node:assert/strict");
const T = require("../web/core");
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8);
test("Sequence and predecessor balance, recovery after every single lost duration", () => {
  for (const [n, num] of [
    [16, 2],
    [20, 3],
    [24, 68],
  ]) {
    const { candidate, count } = T.design(n);
    assert.equal(count, num);
    const s = candidate.order;
    assert.deepEqual(T.check(s), { linear: true, quadratic: true, carry: true, equal: true });
    let worst = 0;
    const rows = T.simulate(s);
    close(T.analyze(rows, 1).factor, 1.035);
    for (let miss = 0; miss < n; miss++) {
      const r = T.analyze(rows, 1, miss);
      assert.ok(r.balanced);
      assert.notEqual(s[miss], s[r.removed]);
      assert.equal(s.at(miss - 1), s.at(r.removed - 1));
      assert.ok(r.low < 1.035 && r.high > 1.035);
      worst = Math.max(worst, r.risk);
    }
    close(worst, candidate.peak);
  }
});
test("A blocked comparison reverses the built-in synthetic advantage", () => {
  const rows = T.simulate("A".repeat(12) + "B".repeat(12));
  const s = T.analyze(rows, 1);
  assert.equal(s.verdict, "uncertain");
  assert.ok(s.factor < 1);
  assert.equal(s.risk, 12);
  assert.equal(s.balanced, false);
});
test("Returned drift path realizes the sharp additive log bound", () => {
  let seed = 330;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const order = T.design(16).candidate.order;
  for (let run = 0; run < 240; run++) {
    const rows = T.simulate(order);
    let time = 0;
    for (const item of rows) {
      time += rnd() * 12 + 0.005;
      item.time = time;
    }
    const rate = rnd() * 4.8;
    const r = T.analyze(rows, rate, (run % 17) - 1);
    let sum = 0,
      n = 0;
    for (let i = 0; i < 16; i++) {
      if (i)
        assert.ok(
          Math.abs(r.curve[i] - r.curve[i - 1]) <=
            Math.log1p(rate / 100) * (rows[i].time - rows[i - 1].time) + 1e-12,
        );
      if ([r.miss, r.removed].includes(i)) continue;
      sum += (order[i] === "A" ? 1 : -1) * r.curve[i];
      n++;
    }
    close((sum * 2) / n, r.margin);
  }
});
test("Roundtrip, malformed data and forgotten times", () => {
  const rows = T.simulate(T.design(16).candidate.order);
  assert.deepEqual(T.parse(T.csv(rows)), rows);
  rows[1].ms = null;
  assert.equal(T.analyze(T.parse(T.csv(rows)), 2).miss, 1);
  rows[2].ms = null;
  assert.throws(() => T.parse(T.csv(rows)));
  rows[2].ms = 2;
  rows[3].time = 0;
  assert.throws(() => T.parse(T.csv(rows)));
  assert.throws(() => T.design(17));
  assert.throws(() => T.parse("header\n1,B,1,4"));
});
