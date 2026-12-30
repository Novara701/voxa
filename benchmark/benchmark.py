"""Small offline ASR smoke test. See RESULTS.md for usage and scope."""
import hashlib, json, re, subprocess, time, unicodedata
from pathlib import Path
from tempfile import TemporaryDirectory
import pyarrow.parquet as pq
import numpy as np

ROOT = Path(__file__).resolve().parent
DATASET = "https://huggingface.co/datasets/benjaminogbonna/nigerian_accented_english_dataset/resolve/23063ce074a2e7b930475d7e776e505c2027d69d/data/test-00000-of-00001.parquet"
MODELS = {"tiny.en":"0d3d19a32d3338f10357c0889762bd8d64bbdeba", "base.en":"3d3d5dee26484f91867d81cb899cfcf72b96be6c"}
BITRATES = [24, 40, 56]

def fetch(url, dst):
    if not dst.is_file():
        dst.parent.mkdir(parents=True, exist_ok=True)
        temp = dst.with_suffix(".partial")
        subprocess.run(["curl", "-fsSL", "--retry", "3", url, "-o", str(temp)], check=True)
        temp.rename(dst)
    return dst

def ff(*args):
    subprocess.run(["ffmpeg", "-y", "-nostdin", "-loglevel", "error", *map(str, args)], check=True)

def normalized(s):
    s = unicodedata.normalize("NFC", s).casefold().replace("’", "'")
    return re.findall(r"[^\W_]+(?:'[^\W_]+)*", s)

def edits(a,b):
    prev = list(range(len(b)+1))
    for i,word in enumerate(a,1):
        row=[i]
        for j,guess in enumerate(b,1):
            row.append(min(prev[j]+1,row[-1]+1,prev[j-1]+int(word!=guess)))
        prev = row
    return prev[-1]

def samples(scratch):
    data=fetch(DATASET,ROOT/"test.parquet")
    print("test.parquet SHA256",hashlib.sha256(data.read_bytes()).hexdigest())
    rows=pq.read_table(data).slice(0,5).to_pylist()
    for i,row in enumerate(rows):
        assert row["accent"]=="nigerian" and row["locale"]=="en"
        print(i,row["path"],row["sentence"])
        source=scratch/f"clip-{i}.mp3"
        source.write_bytes(row["audio"]["bytes"])
        files={"source":source}
        for rate in BITRATES:
            path=scratch/f"clip-{i}-{rate}.webm"
            ff("-i",source,"-map","0:a","-ac",1,"-ar",48000,"-c:a","libopus","-application","voip","-b:a",f"{rate}k","-vbr","on",path)
            files[str(rate)]=path
        decoded=subprocess.check_output(["ffmpeg","-nostdin","-loglevel","error","-i",str(source),"-ac","1","-ar","16000","-f","s16le","-"])
        yield row["path"],row["sentence"],files,len(decoded)/32000

def main():
    from faster_whisper import WhisperModel
    scratch=TemporaryDirectory(dir=ROOT)
    clips=list(samples(Path(scratch.name)))
    results={}
    word_count=sum(len(normalized(t)) for _,t,_,_ in clips)
    duration=sum(d for *_,d in clips)
    print(f"{word_count} reference words, {duration:.3f} seconds")
    for model in MODELS:
        folder=ROOT/"models"/model
        for file in ("model.bin","config.json","tokenizer.json","vocabulary.txt"):
            fetch(f"https://huggingface.co/Systran/faster-whisper-{model}/resolve/{MODELS[model]}/{file}",folder/file)
        print(model,"weights SHA256",hashlib.sha256((folder/"model.bin").read_bytes()).hexdigest())
        engine=WhisperModel(str(folder),device="cpu",compute_type="int8",cpu_threads=4,local_files_only=True)
        results[model]={}
        for key in clips[0][2]:
            errors=total_size=0
            records=[]
            start=time.monotonic()
            for path,text,files,seconds in clips:
                total_size+=files[key].stat().st_size
                pcm=subprocess.check_output(["ffmpeg","-nostdin","-loglevel","error","-i",str(files[key]),"-ac","1","-ar","16000","-f","f32le","-"])
                segments,_=engine.transcribe(np.frombuffer(pcm,dtype="<f4").copy(),language="en",beam_size=1,temperature=0.0,condition_on_previous_text=False,vad_filter=False,without_timestamps=True)
                words=" ".join(s.text.strip() for s in segments)
                count=edits(normalized(text),normalized(words))
                records.append(dict(path=path,seconds=seconds,hypothesis=words,edit_distance=count,reference_words=len(normalized(text))))
                errors+=count
            elapsed=time.monotonic()-start
            print(model,key,total_size,round(total_size*3600/duration/1e6,2),"MB/h",errors,"edits",round(100*errors/word_count,1),"% WER",round(elapsed,2),"s")
            results[model][key]=dict(bytes=total_size,seconds=duration,edits=errors,words=word_count,wall_seconds=elapsed,clips=records)
            (ROOT/"measurements.json").write_text(json.dumps(results,indent=2)+"\n")

if __name__=="__main__":
    main()
