# BenchTandem · 跑分顺序实验室

**Would the winner change if the runs were reordered?** Design an A/B sequence that balances linear trend, quadratic trend and the preceding workload. Recalculate the tight effect of bounded shared drift using actual timestamps, including a contingency for one lost duration.

[Download BenchTandem.html](https://github.com/wangjiajie265-svg/BenchTandem/releases/download/v0.1.0/BenchTandem.html) · [Phone layout](docs/mobile.png)

![Interactive benchmark timeline and order comparison](docs/preview.png)

## 用法

- 打开离线 HTML，比较三种模拟顺序。模拟设定为 A 耗时除以 B 耗时等于 1.035。先 A 后 B 会测出约 0.946，平衡顺序能恢复预设比值。
- 点击「本机实测」比较同一张整数矩阵的两种访问顺序。先预热，再预跑一次，然后检查每次求和结果。计时用浏览器的高精度计时器，测试结束后可下载报告。
- 选好模拟顺序后下载 CSV 模板，用真实时间中点替换示意时间，填入各次耗时后导入。第一行前请按最后一行的组别预跑一次。没有观测到的耗时可以留空一处，前提是这次工作已执行，且仍保留它的时间点。
- 图上的叉号标出未计入的样本。蓝绿色表示 A，橙色表示 B。漂移范围只量化共同乘性漂移的影响。随机噪声、前次负载未平衡等其他因素需要另行检查。

## Run your own Python functions

The included runner calls synchronous functions in-process, verifies equivalent results and writes a new CSV without overwriting an existing measurement. From the repository root, try the following example.

```python
from tools.bench import compare

numbers = list(range(100_000))
compare(lambda: sum(numbers), lambda: sum(reversed(numbers)), "trial.csv", samples=24)
```

For a second block use another filename and reverse=True to swap the positions of A and B. The CLI demo compares a direct sum and a generator.

```sh
python tools/bench.py sample.csv
python tools/bench.py swapped.csv --reverse
```

Use deterministic inputs, warm up first, wait for asynchronous work to finish inside each callable, and use an appropriate equality checker. Result checking happens outside the timed region. Do not use this interface for destructive or state-dependent operations. File columns are slot, variant, elapsed_s and duration_ms. Keep slot order, use strictly increasing midpoint seconds within one hour, and include 16, 20 or 24 runs with equal group sizes.

## What is optimized

[Google Benchmark's randomized interleaving](https://github.com/google/benchmark/blob/main/docs/random_interleaving.md) is a useful related technique. BenchTandem optimizes a deterministic design for a specific drift and missing-data model.

1. Enumerate equal-size orders with the first label fixed to A by symmetry. Require equal sums of indices and squared indices in each arm. The untimed primer has the last label. Require half the circular transitions to change label. Each current arm then sees the same counts of each prior label. Under an additive model in log time, shared linear and quadratic trends **in run index** and a fixed preceding-label effect cancel.
2. For each possible missing duration, remove an opposite-arm observation with the same preceding label. Among such candidates choose the one minimizing drift exposure. Only timestamps and labels are used. Repair preserves predecessor balance in a planned sequence. Polynomial balance generally changes.
3. On unit-spaced samples minimize worst repaired exposure, then complete exposure, then average repaired exposure. Break ties alphabetically. Real sampling intervals may differ, so the app recomputes exposure from the actual timestamps. Imported orders lacking a matched predecessor fall back to an unmatched partner, flagged in the UI.

### Sharp drift bound

Let the observed contrast be mean log duration of A minus that of B. Let w be +1 for kept A, −1 for kept B and zero otherwise. Suppose the absolute rate of the shared additive log drift is at most L = log(1 + p/100) per second. For each interval multiply its duration by the absolute sum of weights through its left endpoint. Sum these products and divide by the number of retained observations per arm. The result E is measured in seconds.

Summation by parts bounds the contrast bias by L times E. Choosing each drift increment opposite to the sign of that prefix sum attains the bound. The JSON report includes this witness curve, the selected omissions and the ratio interval. There is no probability or confidence level attached. Other nuisance terms are outside this sensitivity calculation. Repeat experiments under comparable conditions.

## Reproduce and verify

```sh
node --test tests/core.test.js
python tools/audit.py
python build.py
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

Python independently enumerates 1,450,891 balanced orders with A first across all sizes and computes exposure by matching sorted A and B timestamps. It finds 2, 3 and 68 feasible designs for 16, 20 and 24 runs. The shipped 24-slot design has unit-spaced exposure 1.333 s, worst one-loss exposure 1.455 s, and the blocked A-then-B design has full exposure 12 s. Tests check all single omissions and 240 irregular time grids.

Five local Edge replays of the built-in 24-slot trial returned A/B ratios from 0.693 to 0.765 with identical checksums. A reads rows and B reads columns of a 1024 × 1024 Uint16Array four times per observation. This is a browser microbenchmark, with no inference about overall machine performance. Source checks use Python 3.12 and Node 22. The HTML app has no runtime dependencies.

MIT license.
