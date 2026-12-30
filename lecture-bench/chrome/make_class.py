import duckdb,subprocess,json,numpy as np,wave
from pathlib import Path
out=Path('classroom');out.mkdir(exist_ok=True)
db=duckdb.sql("SELECT sentence,audio.bytes,client_id FROM '../../benchmark/test.parquet' LIMIT 85").fetchall()
def audio(i):
 a=np.frombuffer(subprocess.check_output(['ffmpeg','-loglevel','error','-i','pipe:0','-ar','16000','-ac','1','-f','f32le','pipe:1'],input=db[i][1]),dtype='<f4').astype(float)
 return a/rms(a)
def rms(a):return np.sqrt(np.mean(a*a))
rng=np.random.default_rng(134)
ids=[7,9,15,18,24,42,44,53,54,74]
print(len(set(db[i][2] for i in ids)),sum(len(db[i][0].split()) for i in ids))
voices=[audio(i) for i in (5,6,8)]
for j,i in enumerate(ids):
 a=audio(i);t=np.arange(a.size)/16000
 print(i,round(a.size/16000,2))
 noise=np.convolve(rng.normal(size=a.size),np.ones(11)/11,'same')+.24*np.sin(2*np.pi*98*t)+.13*np.sin(2*np.pi*196*t)
 speech=sum(np.resize(np.roll(v,int(rng.integers(len(v)))),len(a)) for v in voices)
 for name,n,snr in [('clean',np.zeros_like(a),0),('noisy',noise,5),('crowd',speech,5),('close',speech,15)]:
  data=a+n/max(rms(n),1e-6)*10**(-snr/20)
  with wave.open(str(out/f'{name}{j}.wav'),'wb') as w:
   w.setparams((1,2,16000,0,'NONE','NONE'));w.writeframes((data*29000/abs(data).max()).astype('<i2').tobytes())
(out/'references.json').write_text(json.dumps([db[i][0] for i in ids]))
