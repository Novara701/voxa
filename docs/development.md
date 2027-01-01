# Working on Voxa

## Browser build

Run `npm ci` and `npm run build` from the repository root with Node.js 22.12 or newer. The build type-checks the app, bundles the workers and generates the service worker from the files in `dist/`. Use `npm run preview` to test installation. Vite's development server skips the offline installation step.

Vercel builds the static app from `main`. It serves the files in `dist/` over HTTPS. The app needs no API key or database. The service worker script is revalidated on each update, while files with content hashes can stay cached. The optional [backup server](backups.md) runs separately.

After changing a worker or a model manifest, check a clean install and an upgrade with an existing recording. Make sure the recording plays after a restart in airplane mode and the browser can still transcribe the invoice sample. See [browser tests](../tests/README.md) for the automated checks.

## Desktop build

Once you have built or received a desktop bundle, follow [START-HERE](../desktop/START-HERE.txt). The standard recorder uses a loopback-only Go server and bundled local Whisper models. It opens the app on the same computer without a hosted login. The web and desktop editions have separate libraries. The desktop archive omits optional Whisper Small, Whisper Turbo and WavLM.

To reproduce the folder, build the web app first, install Go and run `node desktop/build.mjs`. Use an empty destination path that does not yet exist. The script fetches and verifies the free weights once. For a disconnected build with dependencies and weights already available, set VOXA_MODELS_DIR to the directory containing Xenova/whisper-{base,tiny}.en and saynaai/doom-v1/onnx. The default model cache is the project’s models folder. The four launchers are unsigned. Only Linux x64 has been run here.

### Add the live launcher

Run `npm run desktop:turbo -- portable` after the regular desktop build. Substitute your build directory if you used another name. The live packaging step copies the native CPU bindings for Linux x64, Windows x64 and macOS x64/arm64. On Linux x64, a Node distribution with the license file one level above its bin directory is bundled automatically. For a different layout set VOXA_NODE_LICENSE to the matching license file. A machine without a bundled runtime needs Node.js 22.12 or newer on its path.

The packager verifies the ONNX Runtime 1.21.0 notices from Microsoft. To build disconnected, set VOXA_NOTICES_DIR to a prior bundle’s runtime directory containing ORT-LICENSE.txt and ORT-NOTICES.txt. The separate 1.09 GB Voxa-Turbo.voxa file can be exported under Offline setup. Place it beside the launchers. Nothing is downloaded by the live launcher.

The Node launcher binds to 127.0.0.1 on port 43873. Its uncached /live page gets a fresh session token. Audio requests require that token, the same origin and bounded mono 16 kHz float samples. No external service is involved. The browser holds the short reference in memory and sends it with each focus request. The launcher clears the embedding after processing. A separate decoder process keeps Turbo loaded while the next section passes through the filter. The capture queue stops accepting speech if over a minute of audio is waiting. Audio recording continues. A failed or cancelled transcript may be incomplete.

## Local CPU transcription

For a long recording, the source checkout includes a command-line transcription tool. Install the project dependencies once with `npm ci` and put FFmpeg on the system path. Transfer a speech pack by USB or use **Save model file** in the app. Run from the project root, using a fresh output filename.

```sh
node desktop/transcribe.mjs Voxa-Turbo.voxa lecture.webm > lecture.txt
```

The tool verifies the pack and unpacks it to temporary storage, so allow an extra 1.09 GB for Turbo. It uses four CPU threads and prints each passage as it finishes. FFmpeg reads local files only. Recognition runs without a server or internet access. The tool does not use course terms or separate speakers. For a focused recording, pass the filtered WAV exported by Voxa. Check for a successful exit before relying on the output. An interrupted run may leave a partial transcript or temporary files.

## Audio pipeline

- MediaRecorder prefers mono Opus at 24, 40 or 56 kbps. The browser may substitute another codec or bitrate. A two-second timeslice requests incremental IndexedDB writes. A recovered container may have a missing final segment or incomplete seek metadata after an abrupt interruption.
- A separate AudioWorklet feeds a dedicated Transformers.js worker. Recognition uses quantized [Whisper Tiny English](https://huggingface.co/Xenova/whisper-tiny.en), [Base English](https://huggingface.co/Xenova/whisper-base.en), [Small English](https://huggingface.co/Xenova/whisper-small.en) or [Large v3 Turbo](https://huggingface.co/onnx-community/whisper-large-v3-turbo). Turbo uses the multilingual tokenizer with English transcription selected explicitly. Its optional pack is pinned to the revision in `src/speechModels.ts`. Only Offline setup downloads speech weights. The transcription worker reads the local cache. Voice activity is approximated by frame energy. Whisper re-evaluates provisional text at pauses or segment boundaries. The model may insert or miss words, especially names, numbers and accented speech. Segment completion is not an accuracy score. There is no summarization, rewriting or autocomplete.
- Lecture mode keeps the original compressed signal and uses a separate 16 kHz recognition path. Adaptive evaluates persistent energy across three frequency bands. Strong always runs [GTCRN](https://github.com/Xiaobin-Rong/gtcrn), with 10% aligned original signal mixed back in. Off bypasses enhancement. A separate cleaned copy can be auditioned or exported. The filters can attenuate useful speech. Course terms use a local Whisper context prompt, capped at 32 terms and 160 tokens. They can also introduce errors.
- Outside Lecture mode, browser suppression and optional [RNNoise](https://github.com/sapphi-red/web-noise-suppressor) run on capture. Saved audio is filtered on a working copy during local recognition. Speaker matching uses [WavLM](https://huggingface.co/Xenova/wavlm-base-plus-sv). No voiceprints are kept by the matching worker.
- Live capture stores compressed chunks. Import and deferred browser transcription decode the full file before processing shorter windows. Multi-hour files can exceed mobile memory. Keep the original download. Long sessions, actual iOS/Android hardware, background operation, noise improvement and overlapping speakers need field tests. Browser microphone access requires a secure context and permission from the enclosing page. Open the full URL in a browser if an embedded preview blocks it.
- The app is free of per-minute API fees. Internet data, power, hardware, storage, and any external hosting remain real costs. The offline cache is device-specific. Private hosting may also require signing in while online before returning to the app.

## Test data and attribution

See the [Turbo tests](../lecture-bench/TURBO.md) for overlapping voices and two public university lectures. See [Chrome speech and noise results](../lecture-bench/BROWSER.md) for 10 Nigerian English speakers and [native model comparison](../lecture-bench/RESULTS.md) for 24 additional speakers. The browser tests include simulated fan noise and overlapping speech. The native comparison uses a different runtime. Neither represents a live class.

The Chrome test in `tests/offline.mjs` closes Chrome, stops the server, then reopens the profile offline. It checks local cleanup, transcription, simulated microphone capture, PDF export and absence of external requests. Install playwright-core as described in the Chrome report. From a scratch directory containing mic.wav and the models directory, run `node /path/to/voxa/tests/offline.mjs`. Add `file` to import base.voxa or `desktop` to test an extracted Linux bundle in the scratch directory’s desktop folder. The web setup test serves the real model bytes locally for reproducibility. Browser screenshots and isolated test profiles stay in the scratch folder.

See [benchmark results](../benchmark/RESULTS.md) for the five-clip Nigerian English study, including compression settings, word error rates and reproduction commands. The native CPU study is separate from the browser engine. The three deletable examples are unmodified samples 1003, 1011 and 1013 from Benjamin Ogbonna’s [Nigerian Accented English dataset](https://huggingface.co/datasets/benjaminogbonna/nigerian_accented_english_dataset), with [Apache 2.0 license](../public/apache-2.0.txt). Two examples show supplied references. The invoice sample starts audio-only so the engine can be tried directly. The bundled PDF font is DejaVu Sans, with its license in public/font-license.txt.
