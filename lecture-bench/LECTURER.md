# Can Voxa follow a lecturer when students talk?

In a small simulation, **Whisper Small with Lecturer focus reached 35.6% word error rate**, down from 57.6% with the previous Base setup. Most of the gain came from switching to Small. The filter helped Small on two clips, hurt it on one and left the error count unchanged on seven. With Base it increased the total error count. Keep the original recording and compare transcripts before relying on a filtered version.

See the [follow-up with Whisper Turbo](TURBO.md) for saved lectures.

## Three competing voices

Each row uses the same ten clips, 177 reference words and the same three interfering speakers. The target is 5 dB louder than the combined interference. Lower is better.

| Speech model | Lecturer focus | Word edits | Word error rate |
| --- | --- | ---: | ---: |
| Base | Off | 102 | 57.6% |
| Base | On | 106 | 59.9% |
| Small | Off | 70 | 39.5% |
| Small | On | 63 | 35.6% |

**Microphone placement matters.** A separate experiment raised the target advantage to 15 dB, keeping the three voices. Base without focus then made 52 edits (29.4%). This simulates a clearer signal. It does not measure the effect of moving a particular microphone or guarantee a result at any distance.

**Practical choice.** With permission, put the microphone close to the lecturer, measure the room and sample five seconds of the lecturer alone. Use Small and Transcribe later on a laptop if possible. Try focus when other people are speaking, then listen and compare. Start with focus off on Base. Expect mistakes in names and technical vocabulary. Keep the same tab open while using the voice profile.

## How we measured it

The [earlier Chrome test](BROWSER.md) describes the Nigerian Accented English source, selected rows, mixing code and scoring method. We used 86.36 seconds of read speech from ten different target speakers. No lecture hall, phone hardware, physical distance or room reverberation was tested. The test used a clean reference from the same recording, which is easier than getting one in a crowded room. For each half of a mixture we enrolled the speaker using up to five seconds from the opposite half of their clean recording. We joined the two processed halves before transcription. This avoids using the same speech segment as its own reference. A real session uses one profile for the whole lecture.

The [Doom v1](https://huggingface.co/saynaai/doom-v1) speaker encoder and separator run locally in a browser worker. Voxa uses the estimated voice to reduce competing frequencies and retains some original sound in each band. Mean scale-invariant signal-to-distortion ratio rose from 4.99 to 6.96 dB. That audio measure did not predict the effect on both recognisers. An exploratory run sending only the separated waveform to Base made 132 edits (74.6%). An earlier blend made 100 (56.5%). We tried filter settings on these same clips, so these results are exploratory. Independent classroom recordings with consent are needed to establish real accuracy.

In the Small run the focus stage took about 209 seconds for 86 seconds of audio, including repeated enrolment and some concurrent recognition. Speed varies by device. The test uses whole clips and quantized English Whisper in Chrome. Live segmentation and compression can change the text.

## Verify the results

Run from the chrome subfolder. Scoring uses the saved predictions and references and requires only Python 3.

```sh
python3 score.py base-false.json base-focused.json small-dry.json small-focused.json base-close.json base-unmixed.json base-blend.json
```

For inference, follow the [browser benchmark setup](BROWSER.md) through the build and dataset preparation. Use the same VOXA_MODELS_DIR with Xenova/whisper-base.en, Xenova/whisper-small.en and saynaai/doom-v1/onnx. The desktop builder prepares Base and the lecturer weights. To add Small from the supplied pack, run the following from the project root with VOXA_MODELS_DIR set and the pack one directory above the project.

```sh
python3 - <<'PY'
import hashlib, json, os, pathlib
dest = pathlib.Path(os.environ['VOXA_MODELS_DIR']) / 'Xenova/whisper-small.en'
with open('../Voxa-Small.voxa', 'rb') as f:
    for name, (size, digest) in json.load(open('src/modelFiles.json'))['small'].items():
        data = f.read(size)
        assert hashlib.sha256(data).hexdigest() == digest
        path = dest / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_bytes(data)
    assert not f.read(1)
PY
cd lecture-bench/chrome
python3 make_class.py
node lecturer.mjs base dry
node lecturer.mjs base focused
node lecturer.mjs small dry
node lecturer.mjs small focused
node lecturer.mjs base close
python3 score.py *-rerun.json
```

The rerun script labels every overlapping-speech test as crowd. Use the filename to distinguish the louder target in the close condition.
