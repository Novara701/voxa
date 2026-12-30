"""Build paired interference tests from the local Nigerian English test split."""
import hashlib
import json
import subprocess
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import duckdb
import numpy as np

ROOT = Path(__file__).resolve().parent
DATA = ROOT.parent / 'benchmark' / 'test.parquet'
DIGEST = '05a1b85ba72a1521fff4c2789d558ccf4170e7f2c75bdb79f2f6d9b3d1cddc59'
SAMPLE_RATE = 16000
INTERFERENCE_GAIN = 10 ** (-5 / 20)


def decode(data):
    pcm = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', 'pipe:0', '-ar', str(SAMPLE_RATE),
        '-ac', '1', '-f', 'f32le', 'pipe:1',
    ], input=data)
    return np.frombuffer(pcm, dtype='<f4').astype('float64')


def rms(x):
    return np.sqrt(np.mean(x*x))


def write(path, data):
    with wave.open(str(path), 'wb') as f:
        f.setparams((1, 2, SAMPLE_RATE, 0, 'NONE', 'NONE'))
        f.writeframes(np.rint(data).astype('<i2').tobytes())


def save(records, out):
    refs = [r['text'] for r in records]
    (out/'references.json').write_text(json.dumps(refs, indent=2))
    (out/'details.json').write_text(json.dumps(records, indent=2))


def run(outdir=ROOT):
    assert hashlib.sha256(DATA.read_bytes()).hexdigest() == DIGEST
    rows = duckdb.execute("""
        SELECT sentence, audio.bytes, client_id, path, accent, locale
        FROM read_parquet(?, file_row_number=true) ORDER BY file_row_number
    """, [str(DATA)]).fetchall()
    rng = np.random.default_rng(18176)
    bg_indices = [295, 303, 315]
    seen = {rows[i][2] for i in bg_indices}
    assert len(seen) == 3
    assert all(rows[i][4:] == ('nigerian', 'en') for i in bg_indices)
    bg = [decode(rows[i][1]) for i in bg_indices]
    bg = [v / rms(v) for v in bg]
    records = []
    for name in ['browser', 'additional']:
        (outdir/name).mkdir(parents=True, exist_ok=True)
    candidates = range(100, 165)
    with ThreadPoolExecutor(4) as pool:
        for i, x in zip(candidates, pool.map(decode, (rows[i][1] for i in candidates))):
            text, _, who, path, accent, locale = rows[i]
            if who in seen or not (3 <= len(x)/SAMPLE_RATE <= 12) or len(text.split()) < 5:
                continue
            assert (accent, locale) == ('nigerian', 'en')
            seen.add(who)
            j = len(records)
            out = outdir / ('browser' if j < 6 else 'additional')
            x = x / rms(x)
            t = np.arange(len(x)) / SAMPLE_RATE
            fan = (np.convolve(rng.normal(size=len(x)), np.ones(11)/11, 'same')
                   + .24*np.sin(2*np.pi*98*t) + .13*np.sin(2*np.pi*196*t))
            crowd = sum(np.resize(np.roll(v, int(rng.integers(len(v)))), len(x)) for v in bg)
            variants = {
                'clean': x,
                'noisy': x + fan / rms(fan) * INTERFERENCE_GAIN,
                'crowd': x + crowd / rms(crowd) * INTERFERENCE_GAIN,
            }
            # Keep the target at exactly the same level in all three variants.
            scale = 29000 / max(np.max(abs(v)) for v in variants.values())
            for condition, a in variants.items():
                write(out/f'{condition}{j}.wav', a*scale)
            records.append(dict(index=j, row=i, path=path, text=text, seconds=len(x)/SAMPLE_RATE))
            if len(records) == 6:
                save(records, outdir/'browser')
            if len(records) == 24:
                break
    assert len(records) == 24
    assert seen.isdisjoint({row[2] for row in rows[:85]})
    save(records, outdir)
    print('Prepared', len(records), sum(r['seconds'] for r in records), 'seconds')


if __name__ == '__main__':
    run()
