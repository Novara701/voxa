<p align="center">
  <img src="public/icon-192.png" width="72" height="72" alt="">
</p>

<h1 align="center">Voxa</h1>

<p align="center">
  Record a lecture. Read it back, even when you’re out of data.
</p>

<p align="center">
  <a href="https://voxavoice.vercel.app"><strong>Open Voxa</strong></a>
  &nbsp; · &nbsp;
  <a href="docs/recording.md">Recording guide</a>
  &nbsp; · &nbsp;
  <a href="lecture-bench/TURBO.md">Accuracy tests</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/recorder-dark.png">
  <img src="docs/recorder.png" alt="Voxa with lecture mode enabled and three sample recordings in the library">
</picture>

Voxa is an offline voice recorder built for university lectures. You can follow the transcript as the lecturer speaks or save the audio and transcribe it later. If Voxa gets a name or a formula wrong, play back the original, edit the text and export your notes as TXT, DOCX or PDF.

Speech recognition runs on your device. There’s no account to create, no API key and no charge per minute.

Use the menu beside **Voxa** to collapse the sidebar or open it again. Switch on **Dark mode** near the bottom. **Saved audio** breaks down your own recordings and the included samples separately from the browser’s total storage estimate.

## Before your first class

1. **Set up on Wi-Fi.** Open [Voxa](https://voxavoice.vercel.app) in Chrome. Under **Offline setup**, choose **Whisper Base** and **Save for offline use**.
2. **Test it in airplane mode.** Wait for **Ready offline**, close the tab and open Voxa again. Try transcribing the *Invoice payment terms* sample before you record anything important.
3. **Get permission to record.** Put the microphone close to the lecturer. Add unfamiliar names and course terms in **Recording settings**. Keep the screen awake while recording.

If several people need the same model, download it once. Use **Save model file** to copy it over USB, then choose **Import .voxa** on each device after opening the app there.

| Model | Download | When to use it |
| --- | ---: | --- |
| Whisper Tiny | 43 MB | Live text falls behind on your phone |
| Whisper Base | 79 MB | A good starting point for most classes |
| Whisper Small | 251 MB | You have a laptop and can transcribe after class |
| Whisper Turbo | 1.09 GB | Live sections with the Turbo desktop launcher, or saved recordings in the web app |

**Keep a copy of important recordings.** The web app stores your library in the current browser profile. Clearing site data can erase it. A different device or web address opens a separate library.

## Live Turbo on a laptop

Extract the [desktop build](docs/development.md#desktop-build), place Voxa-Turbo.voxa beside the launchers and open the Turbo launcher for your system. Choose **Live transcription** and keep the launcher running. It uses the computer’s CPU and the same offline model pack as the web app. Speech appears in sections with a delay. Try a short recording first. If the computer falls behind, keep recording and finish from the saved audio.

The hosted app still uses Turbo for saved audio. Use Base or Tiny for live text there. The hosted and desktop libraries are separate.

## When other people are talking

With the lecturer’s permission, take a five-second sample of their voice while the room is quiet. **Lecturer focus** uses that sample to reduce competing voices. The optional filter is about 21 MB. It can miss words, so Voxa keeps the original audio and lets you compare transcripts.

On ten Nigerian English clips mixed with three competing voices, switching from Small to Turbo with Lecturer focus reduced word error rate from **35.6% to 17.5%** in offline Chrome. A separate four-thread CPU run reached 15.3%. Adding a list of Nigerian places and languages brought the CPU result to 11.9%. We developed that list on the same examples, so real classes may give different results. [See the measurements](lecture-bench/TURBO.md), including two public lectures and the limits of simulated classroom noise.

## Languages and tools

| Language | Role |
| --- | --- |
| TypeScript | React interface, audio capture, speech recognition and lecturer filtering |
| JavaScript | Audio worklet, offline cache, test scripts and optional Node.js server |
| CSS | Responsive layout, light and dark themes |
| HTML | App shell, privacy policy, terms and license pages |
| Python | Speech benchmarks and optional background transcription |
| Go | Desktop launcher for Linux, Windows and macOS |
| SQL | PostgreSQL schema for the optional backup server |

## Run locally

Use Node.js 22.12 or later and npm.

```sh
git clone https://github.com/Novara701/voxa.git
cd voxa
npm ci
npm run build
npm run preview
```

Open the localhost URL printed by Vite. Use `npm run dev` while editing the app and the production build when testing offline access.

The browser app uses React, TypeScript and Vite. Whisper runs in a web worker through Transformers.js. A service worker caches the app, and IndexedDB holds recordings and transcripts. The [desktop build](docs/development.md#desktop-build) bundles the speech models for computers without internet access.

[Development notes](docs/development.md) · [Browser tests](tests/README.md) · [Self-hosted backups](docs/backups.md) · [Third-party notices](public/notices.txt)

## Privacy and usage

[Privacy policy](https://voxavoice.vercel.app/privacy.html) · [Terms of use](https://voxavoice.vercel.app/terms.html) · [License](LICENSE)

© 2026 Novara701. All rights reserved. The source is public for inspection. Third-party components retain their respective licenses.
