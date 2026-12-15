"""Generate BenchTandem measurements from two synchronous zero-argument callables."""
import csv
from pathlib import Path
import time

ORDERS = {
    16: "ABABBABBAAAABBBA",
    20: "ABBBAAABAABBABBBAAAB",
    24: "ABBAABBAABBBAAABAABBBABA",
}

def compare(a, b, output, *, samples=24, reverse=False, warmups=3,
            check=lambda x,y: x==y, clock=time.perf_counter_ns):
    """Run one block. Each callable must finish its work before returning.

    Output is created exclusively so existing measurements stay intact.
    Reverse swaps variant positions without renaming the functions.
    Return the raw (slot, variant, elapsed seconds, duration ms) rows.
    """
    if samples not in ORDERS or not isinstance(warmups,int) or warmups<0:
        raise ValueError("Invalid block size or warmup count")
    if Path(output).exists():
        raise FileExistsError(output)
    order = ORDERS[samples]
    if reverse:
        order=order.translate(str.maketrans("AB","BA"))
    call = {"A":a,"B":b}
    expected=a()
    if not check(expected,b()):
        raise ValueError("Outputs differ during validation")
    for _ in range(warmups):
        a()
        b()
    call[order[-1]]()
    rows=[]
    start=clock()
    for i,side in enumerate(order):
        before=clock()
        result=call[side]()
        after=clock()
        if not check(expected,result):
            raise ValueError(f"Output mismatch at slot {i+1}")
        if after<=before:
            raise ValueError("Operation too short for timer. Batch more work per call.")
        duration=(after-before)/1e6
        middle=(before-start+(after-before)/2)/1e9
        if middle>3600:
            raise ValueError("Block exceeds the one-hour limit")
        rows.append((i+1,side,middle,duration))
    with Path(output).open("x",encoding="utf-8",newline="") as stream:
        out=csv.writer(stream)
        out.writerow(("slot","variant","elapsed_s","duration_ms"))
        out.writerows(rows)
    return rows

if __name__=="__main__":
    from argparse import ArgumentParser
    parser=ArgumentParser()
    parser.add_argument("output",type=Path)
    parser.add_argument("--samples",type=int,choices=tuple(ORDERS),default=24)
    parser.add_argument("--reverse",action="store_true")
    args=parser.parse_args()
    values=list(range(100000))
    compare(lambda:sum(values),lambda:sum(x for x in values),
            args.output,samples=args.samples,reverse=args.reverse)
    print("Wrote",args.output)
