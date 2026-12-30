"""Optional local CPU worker for opt-in server copies only."""
import os
import sys
import numpy as np
import subprocess
from faster_whisper import WhisperModel

model = WhisperModel(os.getenv("VOXA_MODEL", "base.en"), device="cpu", compute_type="int8")
with open(sys.argv[1], "rb") as source:
    pcm = subprocess.check_output(["ffmpeg", "-v", "error", "-protocol_whitelist", "pipe",
        "-i", "pipe:0", "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"], stdin=source)
segments, _ = model.transcribe(np.frombuffer(pcm, dtype=np.float32).copy(), language="en", vad_filter=True,
    condition_on_previous_text=False, temperature=0.0, beam_size=3)
for segment in segments:
    if segment.no_speech_prob < 0.6:
        print(segment.text.strip() if segment.avg_logprob > -1 else "[unclear]", flush=True)
