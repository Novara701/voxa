# Whisper Turbo for live and saved lectures

The target is fewer than ten word errors per hundred reference words when students talk over the lecturer. **Voxa has not established that level of accuracy in a noisy classroom.** Turbo improved the results on the short Nigerian English test and on two recorded university lectures. The biggest improvement came when the lecturer was easier to hear.

## Ten Nigerian English speakers

We reused the [original recordings and interference](LECTURER.md) and the [same scoring rules](BROWSER.md). There are 177 reference words across 86.36 seconds. The level difference is between the target and three other voices combined. All rows in this table use Transformers.js 3.8.1 on a local CPU with quantized ONNX weights, four threads and greedy decoding. The recognizer received audio only, with no course terms, reference text or correction pass.

| Target above other voices | Model | Lecturer focus | Word edits | Word error rate |
| --- | --- | --- | ---: | ---: |
| +5 dB | Small | On | 63 | 35.6% |
| +5 dB | Turbo | On | 27 | 15.3% |
| +5 dB | Turbo | Off | 37 | 20.9% |
| +15 dB | Small | Off | 33 | 18.6% |
| +15 dB | Turbo | Off | 11 | 6.2% |

The +15 dB test used the same three background voices mixed at a lower level. We did not measure a specific microphone or distance. In the focus rows the browser separator used the other half of each clean utterance as the voice reference. That is easier than collecting a clear voice sample in a noisy room. These clips have been used for development.

### Chrome running offline

We passed the same ten filtered +5 dB clips to the compiled speech worker with the Turbo pack imported and Chrome offline. **Turbo made 31 edits in 177 words (17.5%)**. The [previous Chrome run with Small](LECTURER.md) made 63 (35.6%). The two runtimes produced different words on some clips. The Chrome run represents the web app and the standard desktop launcher. The optional live launcher uses native CPU inference.

The ten recognition calls took about 16 minutes 32 seconds combined on an Intel Core 5 210H while other jobs were running. This includes loading the model after restarts and excludes the time to filter the audio. The worker uses one WebAssembly thread. The four-thread native CPU test took about 104 seconds for the same audio. Longer chunks, hardware and system load all affect throughput. For live transcription in the hosted app, use a smaller model. The desktop Turbo launcher is tested below.

## Using course vocabulary

The earlier [geography list](BROWSER.md) is now an editable option under Recording settings. We used the same 24 Nigerian place and language names on all ten filtered +5 dB clips. Four-thread Turbo made 21 edits instead of 27 in 177 words, or **11.9% instead of 15.3%**. This is a CPU result on short recordings processed one at a time. The list was written with knowledge of the examples, so the gain needs independent validation. It is disabled by default. We left the original scoring rules in place, including differences in how numbers are written.

We also tried stronger voice suppression with the same terms and a native reproduction of the separator. Lowering the minimum gain to 0.12 with a square root mask gave 29 edits (16.4%). A linear mask with a floor of 0.22 gave 30 (16.9%). We kept the existing gentler filter. With the six public lecture excerpts below and three competing voices, a separate African politics vocabulary raised disagreement from 105 to 118 edits (20.9%). We did not include that preset.

From the chrome directory, use the filtered samples prepared below and Node 22.12 or newer to check the optional geography list.

```sh
VOXA_TERMS=geography node --experimental-strip-types native.mjs ../../Voxa-Turbo.voxa focused
python3 score.py native-turbo-places-focused.json native-turbo-places-focused-rerun.json
```

## University lectures

We used six excerpts from inaugural lectures at King’s College London, with 564 words in the published transcripts. Each lecturer contributed three excerpts.

| Recording and transcript | Excerpts (minutes and seconds) |
| --- | --- |
| [Abiodun Alao](https://alcafricanradio.com/index.php/audio/africa-a-voice-to-be-heard-not-a-problem-to-be-solved-abiodun-alao/) · [PDF](https://alcafricanradio.com/wp-content/uploads/2025/03/Inaugural-Lecture-Abiodun-Alao.pdf) | 17:00–17:41, 32:00–32:39, 48:01–48:44 |
| [Funmi Olonisakin](https://alcafricanradio.com/index.php/audio/leadership-and-conversation-in-dialogue-funmi-olonisakin/) · [PDF](https://alcafricanradio.com/wp-content/uploads/2025/03/Prof.-Funmi-Inaugural-Lecture.pdf) | 17:14–17:54, 32:01–32:44, 48:08–48:46 |

The publisher’s text appears to contain transcription mistakes and edits. We kept it unchanged for both models. The percentages below measure **disagreement with that text**. They cannot establish the true word error rate. No recordings or transcripts from these lectures are distributed here.

| Audio | Small | Turbo |
| --- | ---: | ---: |
| Original recording | 86 edits (15.2%) | 73 edits (12.9%) |
| Three added voices, +5 dB | 193 edits (34.2%) | 105 edits (18.6%) |
| Three added voices, +15 dB | Untested | 75 edits (13.3%) |

Results varied by speaker. With three voices added at +5 dB, Turbo needed 69 edits for the 269 reference words in Alao’s excerpts (25.7%) and 36 for the 295 in Olonisakin’s (12.2%). The different recordings and the quality of the two published transcripts can affect that comparison.

In an additional +5 dB run with Turbo, a native approximation of Lecturer focus produced **110 edits (19.5%)**. We used the same speaker encoder, separator and soft mask, with one five-second sample from just before each lecturer’s first excerpt. The filter helped the short read sentences and slightly worsened the lecture result. Save the original. Try unfiltered transcription first and compare the two versions against playback.

We decoded mono 16 kHz audio, adjusting each endpoint within half a second to a quiet 60 ms interval. For the competing voices we repeated the clean clips numbered 0, 3 and 6 from the ten-speaker test at equal RMS levels, with circular offsets drawn from NumPy’s default random generator seeded with 6314. Each excerpt was split at the quietest 50 ms interval between 21 and 24 seconds. We joined each pair of predictions before scoring. These are real lectures with simulated interruptions. Neither recording captures a student’s phone in a crowded Nigerian lecture hall.

### Live microphone simulation

We played the first two Olonisakin excerpts back to back through [Chrome’s simulated microphone](../tests/README.md#live-turbo) for 84 seconds. Both runs used the Linux x64 Turbo launcher on an Intel Core 5 210H, with internet access blocked in the browser. The lecturer was 5 dB above three competing voices combined. We cleared the course terms before starting. For focus we used a separate sample of the lecturer speaking.

| Lecturer focus | First words | Words visible at Stop | Time to finish after Stop | Disagreement with published text |
| --- | ---: | ---: | ---: | ---: |
| Off | 18.9 s | 142 | 11.6 s | 59 edits (28.4%) |
| On | 29.9 s | 64 | 65.1 s | 29 edits (13.9%) |

The last column counts edits against 208 reference words. The live word count uses spaces as displayed. Scoring also splits punctuation. The live recorder chooses its own section boundaries, so these results cover different inputs from the six-excerpt comparison above.

The launcher now starts with a shorter section and can filter the next section while transcribing the previous one. In an earlier build with focus, the first words took 38.7 seconds and the recording took another 95 seconds to finish after Stop. The revised build still fell behind on this laptop. Each timing comes from one run. The improvement with focus here did not hold across all six excerpts.

## A separate group of speakers

We also tested the [24 additional speakers](RESULTS.md) with three competing voices at +5 dB, without focus. Small made 101 edits in 295 words (34.2%). Turbo produced a long repetition on one clip. Its raw output made 122 edits (41.4%). Applying Voxa’s existing repetition check to that output gave 71 edits (24.1%). The check replaced the whole passage with `[unclear]` and all nine missing words counted as errors. The lower figure does not mean those words were recovered.

## Reproduce the ten-speaker comparison

Run the following in the chrome directory with Python 3. The results include all ten clips. Word error rate is the total number of insertions, deletions and substitutions divided by the number of reference words. Numbers remain as written.

```sh
python3 score.py native-*.json small-focused.json turbo-focused.json
```

For a new run, follow the [browser preparation steps](BROWSER.md) and [lecturer model setup](LECTURER.md). Put Voxa-Small.voxa and Voxa-Turbo.voxa in the repository root. Set VOXA_MODELS_DIR to an absolute path containing the lecturer weights. From the chrome directory, export the filtered samples once and use the same samples with both local models. The native test reads the raw predictions before the repetition check.

```sh
python3 make_class.py
node lecturer.mjs export focused
node native.mjs ../../Voxa-Small.voxa focused close
node native.mjs ../../Voxa-Turbo.voxa focused crowd close
python3 score.py native-*-rerun.json
```

To repeat the browser run, unpack the Turbo model using the [Small unpacking example](LECTURER.md), replacing the manifest key with `turbo`, the input path with the Turbo pack and the destination model directory with `onnx-community/whisper-large-v3-turbo`. Run `node lecturer.mjs turbo focused` and `python3 score.py turbo-focused-rerun.json`. Browser results can differ from native CPU results. See the [offline smoke test](../tests/README.md#whisper-turbo) and the [CPU tool](../docs/development.md#local-cpu-transcription) for saved recordings.
