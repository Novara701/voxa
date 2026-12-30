# Nigerian English in Chrome

Voxa now recommends Whisper Base with the Adaptive filter for lectures. In a small test it made fewer word errors than Tiny in all three conditions. The stronger model accounts for most of the improvement. **Overlapping speech remains a major source of errors.** A device near the lecturer is the best starting point in a busy room.

## Word error rate

Lower is better. Each column uses the same 177 reference words.

| On-device setup | Original | Simulated fan | Three competing voices |
| --- | ---: | ---: | ---: |
| Tiny, no filter | 27.7% | 60.5% | 85.9% |
| Base, no filter | 19.8% | 49.7% | 57.6% |
| Base, Strong | 20.9% | 48.6% | 68.9% |
| **Base, Adaptive** | **19.8%** | **48.6%** | **57.6%** |

With Base, filtering every clip increased errors in the competing speech test from 102 to 122. Adaptive uses a steady noise estimate from three frequency bands to decide when to process the signal. It selected all ten fan clips and none of the other twenty. For the fan clips, the average scale-invariant signal-to-distortion ratio rose from 4.97 to 10.22 dB. This measure compares audio with the original speech signal. The improvement in transcription was smaller, from 88 to 86 edits.

**Course vocabulary.** A separate trial on the original audio used a 24-item Nigerian geography list with both relevant and unrelated terms. Base produced 31 word edits (17.5%) compared with 35 without the list. It recovered “Akwa Ibom”, “Efik” and “Arochukwu”, still missed “Bayelsa”, and introduced errors on unrelated subjects. This list was written after inspecting examples. Use a short list specific to the current class and check the text against the recording. The app leaves this option blank initially.

## What was tested

Ten different target speakers, 86.36 seconds total, from Benjamin Ogbonna’s [Nigerian Accented English dataset](https://huggingface.co/datasets/benjaminogbonna/nigerian_accented_english_dataset/tree/23063ce074a2e7b930475d7e776e505c2027d69d/data), Apache 2.0. We selected test rows 7, 9, 15, 18, 24, 42, 44, 53, 54 and 74 for their subject matter. These are short read sentences about geography, history, science and other topics. There were no actual classroom recordings.

We decoded the source to 16 kHz mono and made separate +5 dB mixtures with a synthetic fan or the sum of three other voices from rows 5, 6 and 8. All clips were peak-normalised. The target was louder than the combined interference. Every clip ran through the compiled speech worker in Chrome with quantized English Whisper and greedy decoding. Strong uses the compiled GTCRN worker with 10% of the time-aligned original mixed in. Adaptive scores select the corresponding measured filtered or original output using the same decision function as the app. These are whole-clip tests. Microphone processing, live segmentation, compression, distance and echoes can change real results.

Word error rate sums per-clip substitutions, deletions and insertions, divided by all reference words. Case and most punctuation are ignored. Numbers are kept as written. Reference mistakes and number formatting can affect results. The noise threshold was tuned on these examples, so treat these results as exploratory. The speech models were not retrained. A [separate 24-speaker CPU test](RESULTS.md) supports the model choice but does not test the browser filter.

## Reproduce

The raw predictions, reference sentences and scoring scripts are in the chrome folder. For a quick score check, run the final command from that folder. To rerun inference, populate the original [benchmark](../benchmark/RESULTS.md) test split, build Voxa and prepare its model files using the desktop instructions. Use Chrome, FFmpeg, Python with DuckDB and NumPy, and Playwright Core. Set CHROME_PATH if Chrome is outside /bin/google-chrome. Run from the project root.

```sh
npm install --no-save --package-lock=false playwright-core@1.66.1
export VOXA_MODELS_DIR="$PWD/models"
cd lecture-bench/chrome
python3 make_class.py
node bench.mjs tiny
node bench.mjs base
node bench.mjs base wet
node bench.mjs base terms
../../node_modules/.bin/esbuild ../../src/enhance.ts --bundle --format=esm --outfile=route.mjs
../../node_modules/.bin/esbuild ../../src/noise.ts --bundle --format=esm --outfile=gtcrn.mjs
node check-filter.mjs
python3 score.py tiny-false.json base-false.json base-true.json adaptive.json prompt.json
```
