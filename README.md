<p align="center">
  <img src="public/icon-192.png" width="72" height="72" alt="">
</p>

<h1 align="center">Voxa</h1>

<p align="center">
  Record a lecture. Read it back, even when you’re out of data.
</p>

<p align="center">
  <a href="https://voxa-lectures.vercel.app"><strong>Open Voxa</strong></a>
  &nbsp; · &nbsp;
  <a href="docs/recording.md">Recording guide</a>
  &nbsp; · &nbsp;
  <a href="lecture-bench/LECTURER.md">Accuracy tests</a>
</p>

![Voxa ready to record offline, with lecture mode enabled and three sample recordings in the library](docs/recorder.png)

Voxa is an offline voice recorder built for university lectures. You can follow the transcript as the lecturer speaks or save the audio and transcribe it later. If Voxa gets a name or a formula wrong, play back the original, edit the text and export your notes as TXT, DOCX or PDF.

Speech recognition runs on your device. There’s no account to create, no API key and no charge per minute.

## Before your first class

1. **Set up on Wi-Fi.** Open [Voxa](https://voxa-lectures.vercel.app) in Chrome. Under **Offline setup**, choose **Whisper Base** and **Save for offline use**.
2. **Test it in airplane mode.** Wait for **Ready offline**, close the tab and open Voxa again. Try transcribing the *Invoice payment terms* sample before you record anything important.
3. **Get permission to record.** Put the microphone close to the lecturer. Add unfamiliar names and course terms in **Recording settings**. Keep the screen awake while recording.

If several people need the same model, download it once. Use **Save model file** to copy it over USB, then choose **Import .voxa** on each device after opening the app there.

| Model | Download | When to use it |
| --- | ---: | --- |
| Whisper Tiny | 43 MB | Live text falls behind on your phone |
| Whisper Base | 79 MB | A good starting point for most classes |
| Whisper Small | 251 MB | You have a laptop and can transcribe after class |

**Keep a copy of important recordings.** The web app stores your library in the current browser profile. Clearing site data can erase it. A different device or web address opens a separate library.

## When other people are talking

With the lecturer’s permission, take a five-second sample of their voice while the room is quiet. **Lecturer focus** uses that sample to reduce competing voices. The optional filter is about 21 MB. It can miss words, so Voxa keeps the original audio and lets you compare transcripts.

In our [Nigerian English test](lecture-bench/LECTURER.md), we mixed ten short recordings with three other voices. Switching from Base to Small reduced the word error rate from **57.6% to 39.5%**. Adding Lecturer focus brought Small to **35.6%**, but made Base slightly worse. These are simulated conditions. We still need recordings from real lecture halls.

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
