"""Score both local engines on all three versions of each clip, offline."""
import json, re, time, unicodedata, wave, hashlib
from pathlib import Path
import numpy as np
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent
MODELS = ROOT.parent/'benchmark'/'models'
WEIGHTS = {
    'tiny.en':'1a5afae06a4db91c975c9a9d78be5cc110ee4ea022ad57d55492e4550e936b2a',
    'base.en':'2a166925539a16005f14ff328359f9b9adb9dc4fb631bb3b227526862e93e2ef',
}
CONDITIONS = ['clean', 'noisy', 'crowd']


def words(s):
    s = unicodedata.normalize("NFC", s).casefold().replace("’", "'")
    return re.findall(r"[^\W_]+(?:'[^\W_]+)*", s)


def distance(ref, hyp):
    prev = list(range(len(hyp) + 1))
    for i, word in enumerate(ref, 1):
        row = [i]
        for j, guess in enumerate(hyp, 1):
            row.append(min(prev[j] + 1, row[-1] + 1, prev[j-1] + (word != guess)))
        prev = row
    return prev[-1]


def read_pcm(index, kind):
    folder = ROOT / ('browser' if index < 6 else 'additional')
    with wave.open(str(folder/f'{kind}{index}.wav'), 'rb') as f:
        assert (f.getnchannels(), f.getsampwidth(), f.getframerate()) == (1,2,16000)
        x = np.frombuffer(f.readframes(f.getnframes()), '<i2').astype('float32')/32768
    assert np.max(abs(x)) < 1
    return x


def run():
    records = json.loads((ROOT/'details.json').read_text())
    results = []
    for name, digest in WEIGHTS.items():
        folder = MODELS/name
        assert hashlib.sha256((folder/'model.bin').read_bytes()).hexdigest() == digest
        model = WhisperModel(str(folder), device='cpu', compute_type='int8',
                             cpu_threads=4, local_files_only=True)
        for kind in CONDITIONS:
            measurements = []
            for clip in records:
                i = clip['index']
                x = read_pcm(i,kind)
                clean = read_pcm(i,'clean')
                if kind != 'clean':
                    snr = float(10*np.log10(np.mean(clean**2) / np.mean((x-clean)**2)))
                    assert 4.999 < snr < 5.001
                start = time.perf_counter()
                segs,_ = model.transcribe(x, language='en', temperature=0.0, beam_size=1,
                                           vad_filter=False, condition_on_previous_text=False,
                                           without_timestamps=True)
                text = ' '.join(s.text.strip() for s in segs)
                wall = time.perf_counter() - start
                reference = words(clip['text'])
                measurements.append(dict(row=clip['row'], words=len(reference),
                    edits=distance(reference,words(text)), seconds=clip['seconds'],
                    hypothesis=text, inference_seconds=wall))
            n = sum(r['words'] for r in measurements)
            e = sum(r['edits'] for r in measurements)
            total = sum(r['inference_seconds'] for r in measurements)
            results.append(dict(model=name, condition=kind, words=n, edits=e, wer=e/n,
                                inference_seconds=total, clips=measurements))
            print(name,kind,e,n,round(e/n*100,2),round(total,2),flush=True)
            (ROOT/'measurements.json').write_text(json.dumps(results,indent=2)+'\n')


if __name__ == '__main__':
    run()
