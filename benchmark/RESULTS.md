# Nigerian English smoke test

These five clips only check the pipeline. They cannot establish an accuracy target, validate lecturer isolation or predict performance in noisy classrooms. The CPU runtime differs from the app’s browser runtime.

## Measurements

The five clips totalled 67.09 seconds and 117 reference words across five distinct speaker IDs. On this small sample, 24 kbps gave the smallest Opus files and matched or beat the larger ones on word error rate. This is too little evidence to rank general speech quality. One 35-second clip accounted for 65 of the 117 words.

| Audio | Combined bytes | Projected MB/hour | Tiny.en WER | Base.en WER |
|---|---:|---:|---:|---:|
| Supplied MP3 | 203,841 | 10.94 | 33.3% | 25.6% |
| Opus 24 kbps | 214,240 | 11.50 | 24.8% | 24.8% |
| Opus 40 kbps | 337,433 | 18.11 | 24.8% | 25.6% |
| Opus 56 kbps | 465,374 | 24.97 | 28.2% | 28.2% |

The 40 kbps files occupied 84.3% less space than the same decoded audio as uncompressed 16 kHz, 16-bit mono PCM (2,146,734 bytes). All three Opus versions were larger than the already compressed source MP3s. Keep imported audio in its original format.

Both models confused the place name Uyo with “oil” on the original audio. The scoring also counts “35” and its two-word equivalent as different. Review names and numbers against the recording.

On an Intel Core 5 210H, processing all five clips took 2.7–3.2 seconds for Tiny and 4.3–4.5 seconds for Base per audio variant, including FFmpeg decoding and excluding model loading. This does not measure browser latency.

Word error rate (WER) is the sum of insertions, deletions and substitutions divided by the total number of reference words. Lower is better. Each comparison used the same five clips. Short recordings magnify file headers, and variable bitrate responds to the sound. Hourly figures extrapolate the measured file sizes, including WebM overhead. They are not measurements of hour-long recordings.

## Method

- Used the first five rows of the test split in Benjamin Ogbonna’s [Nigerian Accented English dataset](https://huggingface.co/datasets/benjaminogbonna/nigerian_accented_english_dataset/tree/23063ce074a2e7b930475d7e776e505c2027d69d/data), listed under Apache 2.0. No selection by model results. References are the supplied sentences. The script downloads its own test split. The app bundles three clips separately as examples.
- Used [Whisper tiny.en](https://huggingface.co/Systran/faster-whisper-tiny.en) and [Whisper base.en](https://huggingface.co/Systran/faster-whisper-base.en), both MIT-licensed SYSTRAN conversions. Faster Whisper ran on a local CPU with four threads, int8, greedy English decoding at temperature zero, no VAD and no previous-text context. No paid API was used.
- Decoded all variants with FFmpeg to 16 kHz mono float32 for inference. Compared each original MP3 with independent transcodes to mono 48 kHz WebM/Opus, variable bitrate in voice mode, at each target. This introduces a second lossy encoding step that direct microphone input avoids. Actual browser encoders may choose different bitrates.
- Counted word edits separately per clip after case folding, stripping punctuation while retaining internal apostrophes and leaving numbers as written. This measures differences from the dataset, including any reference errors. It does not assess punctuation.

## Reproduce

Use Python 3.13, curl and FFmpeg 7.1.6 with libopus. In a writable folder containing the script, run the following commands. The initial run downloads open model weights and a test split from Hugging Face. Revision IDs are pinned in the script. Further runs can use the cached files offline.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install faster-whisper==1.2.1 ctranslate2==4.9.5 pyarrow==27.0.0 av==19.1.0 numpy==2.2.4 tokenizers==0.22.2 huggingface-hub==0.36.0
.venv/bin/python benchmark.py
```

The script writes per-clip results to `measurements.json` and prints the dataset and model hashes. Runtime can vary with the device and competing workloads.
