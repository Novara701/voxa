# Test notes

The test suite uses disposable data. Use a clean test database and never provide a production invitation to the API test.

- Run `npm run build` to type-check the React app and produce the PWA.
- Start `npm run preview -- --host 127.0.0.1` and open the printed URL in a current browser. For an automated smoke test install playwright-core in a separate folder, copy browser.mjs there, put a mono 48 kHz WAV called mic.wav there and run `node browser.mjs`. Set CHROME_PATH to your Chrome binary. Use a fresh scratch folder as the script writes screenshots, downloads and test media. Run it again with the argument `model` for online model preparation and offline live capture. Use `speaker` with a WAV conversion of the first sample for the reference check. The default preview port is 4173.
- With the optional server running locally on port 4174 and VOXA_INVITE set in the test shell, run `node tests/server.mjs`. It creates two accounts, checks access, runs a background job and deletes the audio object. Remove the entire test database afterwards.
- For the independent native speech benchmark, follow benchmark/RESULTS.md.

## Checks performed

Chrome on Linux with a simulated microphone fed from the Niger Delta clip passed import, compressed capture, pause/resume, stop, offline reload, recording while recognition failed, RNNoise activation, playback, rename, deletion, manual editing, original text access and three file exports. The WebM contained mono Opus at 48 kHz. The TXT, DOCX and PDF contained the reference text. Desktop and narrow layouts were inspected at 1280 and 390 CSS pixels.

The browser transcribed the invoice clip and showed provisional text during offline capture after caching Tiny. It misrecognized words including “Niger Delta” and “Oil Rivers”. The reference voice test found the matching passage in a re-encoded copy of the same utterance. This positive control does not measure rejection of other voices. The local Node and PostgreSQL test confirmed isolation between two accounts and returned the invoice sentence from the queued CPU transcription job.

Still to test with permission from participants are real mobile devices, sustained multi-hour sessions, low-storage interruption, a broader Nigerian English corpus, changing microphone distance, overlapping speakers, noise reduction quality and speaker-matching false positives. Validate performance before relying on these transcripts.

## Lecturer focus

In a scratch folder with Playwright Core, copy lecturer.mjs and integrity.mjs from this directory. Provide a 48 kHz mono mic.wav with clear speech and the local packs named base.voxa, small.voxa and lecturer.voxa. Start the built app on 127.0.0.1 port 4173. Run `node lecturer.mjs` for the simulated microphone and comparison flow, `node lecturer.mjs small` for Small import and saved transcription, and `node integrity.mjs` for damaged or missing model files. With the desktop launcher on port 43873, run `node lecturer.mjs desktop` to exercise the bundled weights. Each lecturer test uses a fresh Chrome profile, restarts with networking disabled, checks filtered WAV export and rejects external requests. Keep the test profiles and media outside the project. See the [separate accuracy comparison](../lecture-bench/LECTURER.md).

## Navigation and storage

Copy `navigation.mjs` to a scratch folder with Playwright Core and run `node navigation.mjs` against the production preview on port 4173. An optional URL argument selects another deployment. Set `VOXA_SCREENSHOTS=1` to capture the layouts. The test uses a clean profile, checks the sample byte count, switches themes, collapses the sidebar, reloads offline, opens each policy page and exercises the mobile drawer.

## Whisper Turbo

Copy `turbo.mjs` into the same scratch folder with Playwright Core and a short, clear `mic.wav`. Put the 1.09 GB `Voxa-Turbo.voxa` pack there or set `VOXA_TURBO_PACK` to its full path. Run `node turbo.mjs` against the production preview on port 4173. The test checks narrow-screen layout, imports the pack with networking disabled, restarts offline, transcribes the WAV, returns to a smaller live model and checks for external requests. Set `CHROME_PATH` if needed. This smoke test checks operation. Use the [separate benchmark](../lecture-bench/TURBO.md) to measure errors.

## Live Turbo

Start the Turbo launcher from a packaged folder and set VOXA_NO_OPEN=1 to skip opening a tab. Copy `live.mjs` into a scratch folder with Playwright Core, 84 seconds of permitted 48 kHz mono speech in `lecture.wav` and a different clear 2–5 second sample in `reference.wav`. Run `node live.mjs` and `node live.mjs plain` for focus on and off. Set VOXA_DURATION for different clip lengths. The script restricts browser traffic to loopback, checks the vocabulary controls, feeds Chrome a simulated microphone and requires confirmed words before Stop. It checks the final text preserves the live prefix. The test uses a disposable profile. VOXA_SAVE_TEST=1 optionally saves local transcript results in the scratch directory. Keep these out of the repository.
