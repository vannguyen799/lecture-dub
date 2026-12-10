"""VieNeu-TTS worker: loads the model once, then reads JSON lines {text, voice, out, temperature?} on stdin
and answers one JSON line {ok, out} / {ok: false, error} per request. Run with the venv python that has `vieneu`."""
import json, sys
import soundfile as sf
from vieneu import Vieneu

tts = Vieneu()
print(json.dumps({"ready": True}), flush=True)
for line in sys.stdin:
    if not line.strip():
        continue
    req = json.loads(line)
    try:
        wav = tts.infer(req["text"], voice=req["voice"], temperature=float(req.get("temperature", 0.8)))
        sf.write(req["out"], wav, getattr(tts, "sample_rate", 48000))
        print(json.dumps({"ok": True, "out": req["out"]}), flush=True)
    except Exception as e:  # report and keep serving
        print(json.dumps({"ok": False, "error": str(e)[:300]}), flush=True)
