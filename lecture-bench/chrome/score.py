import re,json,sys
from pathlib import Path
def tok(s):return re.findall(r"[^\W_]+(?:'[^\W_]+)*",s.casefold().replace('’',"'"))
def count(a,b):
 x=list(range(len(b)+1))
 for i,j in enumerate(a):
  y=[i+1]
  for k,l in enumerate(b):y.append(min(y[-1]+1,x[k+1]+1,x[k]+int(j!=l)))
  x=y
 return x[-1]
refs=json.load(open('classroom/references.json'))
for file in sys.argv[1:] or ['tiny-false.json','base-false.json','base-true.json']:
 records=json.load(open(file))
 for what in ['clean','noisy','crowd','focused','close']:
  rows=[r for r in records if r['kind']==what]
  if not rows:continue
  words=sum(len(tok(refs[r['i']])) for r in rows)
  errors=sum(count(tok(refs[r['i']]),tok(r['text'])) for r in rows)
  print(file,what,len(rows),words,errors,round(100*errors/words,1))
