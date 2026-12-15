"""Verify block selection by enumerating all A subsets and matching sorted times."""
import itertools
import json
from pathlib import Path
import subprocess
import tempfile
from bench import ORDERS,compare

ROOT = Path(__file__).resolve().parents[1]

def candidates(n):
    checked=0
    valid=[]
    target=n*(n-1)//4
    square=n*(n-1)*(2*n-1)//12
    for rest in itertools.combinations(range(1,n),n//2-1):
        checked+=1
        if sum(rest)!=target or sum(i*i for i in rest)!=square:
            continue
        group=set(rest)|{0}
        order="".join("A" if i in group else "B" for i in range(n))
        if sum(order[i]=="B" and order[i-1]=="A" for i in range(n))*4!=n:
            continue
        valid.append(order)
    return checked,valid

def objective(order):
    def dist(skip):
        a,b=([i for i,v in enumerate(order) if v==s and i not in skip] for s in "AB")
        return sum(abs(x-y) for x,y in zip(a,b,strict=True))
    loss=[min(dist({i,j}) for j,v in enumerate(order)
              if v!=order[i] and order[j-1]==order[i-1]) for i in range(len(order))]
    return max(loss),dist(set()),sum(loss),order

for n in ORDERS:
    count,options = candidates(n)
    worst,full,agg,expected = min(map(objective,options))
    js=json.loads(subprocess.check_output(["node","-e",
        f"console.log(JSON.stringify(require('./web/core').design({n})))"],cwd=ROOT))
    assert js["count"]==len(options)
    row=js["candidate"]
    assert row["order"]==expected==ORDERS[n]
    assert abs(row["peak"]-worst/(n//2-1))<1e-9
    assert abs(row["risk"]-full/(n//2))<1e-9
    assert abs(row["mean"]-agg/(n*(n//2-1)))<1e-9
    print(n,count,len(options),expected)
with tempfile.TemporaryDirectory() as tmp:
    file=Path(tmp)/"sample.csv"
    values=list(range(10000))
    out=compare(lambda:sum(values),lambda:sum(reversed(values)),file,reverse=True)
    assert len(out)==24 and out[0][1]=="B"
    subprocess.check_call(["node","-e",
        "const t=require('./web/core'); t.parse(require('fs').readFileSync(process.argv[1],'utf8'))",
        str(file)],cwd=ROOT)
    try:
        compare(lambda:0,lambda:0,file)
    except FileExistsError:
        pass
    else:
        raise AssertionError("Existing data accepted")
    try:
        compare(lambda:0,lambda:1,Path(tmp)/"mismatch.csv")
    except ValueError:
        pass
    else:
        raise AssertionError("Different outputs accepted")
