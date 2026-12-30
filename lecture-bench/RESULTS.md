# Nigerian English under simulated interference

This offline comparison uses 24 short utterances from 24 distinct speaker IDs, totalling 138.89 seconds and 295 reference words. Each speaker is a different target in this test. All models receive the same three versions of every utterance. The two interference conditions are simulated. None of these clips was recorded in a live lecture for this evaluation.

## Results

| Condition | Tiny.en WER | Base.en WER | Difference in points (95% paired interval) |
|---|---:|---:|---:|
| Original audio | 24.4% (72 edits) | 18.0% (53 edits) | 6.4 (1.5–12.2) |
| Simulated fan at +5 dB SNR | 43.4% (128 edits) | 30.2% (89 edits) | 13.2 (7.9–18.7) |
| Three competing voices at +5 dB SNR | 79.3% (234 edits) | 49.5% (146 edits) | 29.8 (18.0–43.7) |

Word error rate (WER) counts substitutions, deletions and insertions against the target reference, divided by 295. Lower is better. A competing speaker’s words count as errors when they differ from the intended speaker’s text. The WER difference is Tiny minus Base in percentage points. The 95% intervals resample whole target utterances in pairs 10,000 times with seed 83049. They reflect variation within these 24 targets, not general uncertainty across Nigerian accents, interference sources or environments.

Base made fewer errors on 12 of 24 originals, 19 of 24 fan mixtures and 18 of 24 competing-speech mixtures. For the remaining clips, it tied or did worse. Its biggest gain came with competing speech, yet that condition still produced 146 word edits across 295 reference words. These results support testing Base on capable devices. They do not establish reliable speaker isolation.

The three passes over the 138.89 seconds of audio took 14.9–17.0 seconds each for Tiny and 25.7–28.7 seconds each for Base on an Intel Core 5 210H. Concurrent workloads and native runtime optimisations limit how far this comparison transfers to browsers.

## Test design

- Audio came from the Apache-2.0 [Nigerian Accented English dataset by Benjamin Ogbonna](https://huggingface.co/datasets/benjaminogbonna/nigerian_accented_english_dataset/tree/23063ce074a2e7b930475d7e776e505c2027d69d/data). This test used previously unused rows and speaker IDs from the test split. Selection was fixed before inference. Starting at zero-based row 100, the script takes the first 24 unique target IDs with clips lasting 3–12 seconds and at least five whitespace-separated reference words, excluding the interference speakers. The IDs do not overlap the first 85 rows.
- The **original** condition decodes the supplied MP3s to mono 16 kHz, without added noise. It may contain existing background sound. **Fan** adds a synthetic hum at 98 Hz and 196 Hz plus moving-average-filtered white noise. **Other speech** adds the sum of three other real Nigerian English recordings from rows 295, 303 and 315, each normalised to unit RMS, cyclically shifted and repeated or trimmed. The two mixes are separate. Both use seed 18176 and a +5 dB ratio of target to aggregate interference power measured across the full clip, including pauses.
- All three versions of each utterance share one gain, chosen to prevent clipping. After writing mono 16-bit PCM WAV, the scoring script checks that the measured SNR is within 0.001 dB of +5 dB. The preparation script puts the first six triplets and their references in the browser directory for a separate app test. These native results do not measure the app’s browser runtime or filters.
- The models are the MIT-licensed SYSTRAN conversions of [Whisper Tiny English](https://huggingface.co/Systran/faster-whisper-tiny.en) and [Whisper Base English](https://huggingface.co/Systran/faster-whisper-base.en). Faster Whisper ran locally on CPU with four threads, int8, greedy decoding, English, zero temperature, no timestamps, no voice activity detection and no previous-text conditioning. Neither model received a target voice sample or audio enhancement.
- Each reference and hypothesis is case-folded with punctuation removed except internal apostrophes. Numbers are left in the supplied form. Formatting differences and reference mistakes can count as errors. Per-clip edit distances are summed before division.

## Limits and reproduction

This comparison does not test real room acoustics, microphone distance, speaker tracking, sustained lectures or actual noise suppression. The same three background voices recur across trials. The six optional exports from this script overlap this sample. The [Chrome study](BROWSER.md) uses a separate set of targets. A clip-level resample cannot capture how a different room or set of competing speakers would affect results. The source sentences were not manually revalidated.

Use Python 3.13 and FFmpeg 7.1.6. The scripts read the adjacent original benchmark’s test split and model directories from `../benchmark/test.parquet` and `../benchmark/models/{tiny.en,base.en}`. The original benchmark script can populate those files. SHA-256 checks reject changed data or model weights. The commands below use local data and inference after package installation.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install faster-whisper==1.2.1 ctranslate2==4.9.5 numpy==2.6.0 duckdb==2.0.1 tokenizers==0.23.3
.venv/bin/python prepare.py
.venv/bin/python evaluate.py
.venv/bin/python compare.py
```

The scripts generate WAVs, reference metadata, per-clip hypotheses and edit counts in `measurements.json`, and paired comparisons in `pairs.json`. Timing excludes model loading and audio file reads. It may change with CPU load.
