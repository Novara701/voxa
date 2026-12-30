"""Pair bootstraps by target utterance. Positive gain means fewer edits."""
import json
from pathlib import Path
import numpy as np

root = Path(__file__).resolve().parent
runs = json.loads((root/'measurements.json').read_text())
data = {(r['model'], r['condition']): r for r in runs}
assert len(data) == 6
ids = [[c['row'] for c in r['clips']] for r in runs]
assert all(row == ids[0] for row in ids) and len(set(ids[0])) == 24
counts = np.array([c['words'] for c in runs[0]['clips']])
rng = np.random.default_rng(83049)
indices = rng.integers(0,len(counts),size=(10000,len(counts)))

def differences(a,b):
    x = np.array([c['edits'] for c in data[a]['clips']])
    y = np.array([c['edits'] for c in data[b]['clips']])
    delta = x-y
    dist = 100 * delta[indices].sum(axis=1)/counts[indices].sum(axis=1)
    return dict(first=a,second=b,change_pp=100*delta.sum()/counts.sum(),
                lower_pp=np.quantile(dist,.025), upper_pp=np.quantile(dist,.975),
                second_better=int((delta>0).sum()),same=int((delta==0).sum()),
                first_better=int((delta<0).sum()))

pairs = [differences(('tiny.en',condition),('base.en',condition))
         for condition in ['clean','noisy','crowd']]
pairs += [differences((name,condition),(name,'clean'))
          for name in ('tiny.en','base.en') for condition in ('noisy','crowd')]
(root/'pairs.json').write_text(json.dumps(pairs,indent=2)+'\n')
for p in pairs:
    print(p['first'],p['second'],*[round(p[k],1) for k in ('change_pp','lower_pp','upper_pp')])
