"""tts.py: one phrase in one voice, as a 16 kHz mono WAV: the lab's speakers (lab/voice/README.md).

    python tts.py VOICE TEXT OUT.wav [--rate 1.0] [--phone]

VOICE is BACKEND:NAME:
  kokoro:af_heart     Kokoro v1.0 (kokoro-onnx): 54 voices, af_/am_/bf_/bm_... (NINA_VOICE_MODELS: kokoro-v1.0.onnx,
                      voices-v1.0.bin)
  espeak:en-us+m3     espeak-ng: a language (en-us, en-gb, en-sc, fr, de...) and a variant (+m1..m7, +f1..f5, +klatt)
  rhvoice:clb         RHVoice: alan, bdl, clb, slt...
  paradee:bm_fable    Paradee's TTS service (its socket $XDG_RUNTIME_DIR/paradee-tts.sock)
  piper:any           Piper's LibriTTS-R generator (NINA_VOICE_MODELS: en_US-libritts_r-medium.pt; NINA_VOICE_PSG: a
                      piper-sample-generator v2.0.0 checkout, torch): a blended speaker, a different one each call
Each backend needs only its own packages: say.py runs this file with the interpreter NINA_VOICE_PY_<BACKEND> names
(else NINA_VOICE_PY, else python3). --phone: through a phone's band (300-3400 Hz) as the training clips' third.
"""
import os, socket, subprocess, sys, tempfile, argparse
import numpy as np
import scipy.io.wavfile as wf
from scipy.signal import butter, resample_poly, sosfilt

R = 16000
MODELS = os.environ.get("NINA_VOICE_MODELS", "")


def kokoro(name, text, rate):
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(MODELS, "kokoro-v1.0.onnx"), os.path.join(MODELS, "voices-v1.0.bin"))
    lang = {"a": "en-us", "b": "en-gb", "e": "es", "f": "fr-fr", "h": "hi", "i": "it", "j": "ja", "p": "pt-br", "z": "cmn"}.get(name[0], "en-us")
    x, sr = k.create(text, voice=name, speed=rate, lang=lang)
    return np.asarray(x, np.float32), sr


def espeak(name, text, rate):
    with tempfile.NamedTemporaryFile(suffix=".wav") as t:
        subprocess.run(["espeak-ng", "-v", name, "-s", str(int(160 * rate)), "-w", t.name, text], check=True, capture_output=True)
        sr, x = wf.read(t.name)
    return x.astype(np.float32) / 32768, sr


def rhvoice(name, text, rate):
    with tempfile.NamedTemporaryFile(suffix=".wav") as t:
        subprocess.run(["RHVoice-test", "-p", name, "-r", str(int(100 * rate)), "-o", t.name], input=text.encode(), check=True, capture_output=True)
        sr, x = wf.read(t.name)
    return x.astype(np.float32) / 32768, sr


def paradee(name, text, rate):
    c = socket.socket(socket.AF_UNIX)
    c.settimeout(30)
    c.connect(os.path.join(os.environ["XDG_RUNTIME_DIR"], "paradee-tts.sock"))
    c.sendall(f"{rate:.2f} {name}\n{text}".encode())
    c.shutdown(socket.SHUT_WR)
    b = b""
    while d := c.recv(65536):
        b += d
    i = b.find(b"data") + 8
    return np.frombuffer(b[i:len(b) - (len(b) - i) % 2], "<i2").astype(np.float32) / 32768, 24000


def piper(name, text, rate):
    sys.path.insert(0, os.environ["NINA_VOICE_PSG"])
    import torch
    load = torch.load
    torch.load = lambda *a, **k: load(*a, **{**k, "weights_only": False})  # the generator is a pickled model
    from generate_samples import generate_samples
    with tempfile.TemporaryDirectory() as t:
        generate_samples(text=[text], output_dir=t, model=os.path.join(MODELS, "en_US-libritts_r-medium.pt"), max_samples=1,
                         batch_size=1, length_scales=(1 / rate,))
        f = [os.path.join(t, x) for x in os.listdir(t) if x.endswith(".wav")][0]
        sr, x = wf.read(f)
    return x.astype(np.float32) / 32768, sr


BACKENDS = {"kokoro": kokoro, "espeak": espeak, "rhvoice": rhvoice, "paradee": paradee, "piper": piper}


def finish(x, sr, phone):
    """16 kHz, trimmed to the voice with 0.2 s around it, peak at -3 dBFS; optionally a phone's band."""
    y = resample_poly(x, R, sr) if sr != R else x
    env = np.flatnonzero(np.abs(y) > 10 ** (-40 / 20) * max(np.abs(y).max(), 1e-6))
    if len(env):
        y = y[max(0, env[0] - R // 5):env[-1] + R // 5]
    if phone:
        y = sosfilt(butter(4, [300, 3400], btype="bandpass", fs=R, output="sos"), y)
    y = y / max(np.abs(y).max(), 1e-6) * 10 ** (-3 / 20)
    return (y * 32767).astype(np.int16)


def main():
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("voice"); p.add_argument("text"); p.add_argument("out")
    p.add_argument("--rate", type=float, default=1.0); p.add_argument("--phone", action="store_true")
    a = p.parse_args()
    backend, _, name = a.voice.partition(":")
    if backend not in BACKENDS:
        sys.exit(f"tts.py: no backend {backend!r} ({', '.join(BACKENDS)})")
    x, sr = BACKENDS[backend](name, a.text, a.rate)
    wf.write(a.out, R, finish(x, sr, a.phone))


if __name__ == "__main__":
    main()
