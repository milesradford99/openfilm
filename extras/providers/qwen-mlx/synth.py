#!/usr/bin/env python3
"""Local MLX Qwen3-TTS synthesis engine for OpenFilm (reference: ~/projects/personal-podcast).

Supports two modes:
  1. Single-shot CLI:
     python synth.py --voice female --text "你好，欢迎回来。" --out /tmp/out.wav
  2. Persistent JSON-lines worker (keeps MLX model & speaker checker warm in memory):
     python synth.py --worker
     stdin:  {"text": "...", "voice": "female", "out": "/tmp/out.wav"}
     stdout: {"ok": true, "out": "/tmp/out.wav", "dur": 2.34, "voice": "female", "words": [...]}
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONFIG = json.loads((ROOT / "voices.json").read_text(encoding="utf-8"))
RATE = 24000

# Sentence splitting & silence trimming (matching personal-podcast/tools/render.py)
SENT_RE = re.compile(r".+?(?:[。？！；?!;]+[”’」』）)]*|$)", re.S)
LATIN_START = re.compile(r"^[\s\"“'‘（(]*[A-Za-z]")
TRIM = (
    "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04,areverse,"
    "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,"
    "afade=t=in:d=0.04,areverse"
)
PAUSES = {
    "sentence": 0.25,
    "question": 0.30,
    "clause": 0.15,
}

# 3D-Speaker ERes2Net speaker similarity check (matching personal-podcast/tools/voice_check.py)
SPEAKER_MODEL_URL = (
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/"
    "3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx"
)
THRESHOLD = 0.5
SHORT_THRESHOLD = 0.4
SHORT_SECONDS = 1.5
MIN_SECONDS = 0.6

TOKEN_RE = re.compile(
    r"[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*|[\u4e00-\u9fff\u3400-\u4dbf]|[^\s]"
)
PUNCT_WEIGHT = {
    "，": 1.6, ",": 1.6, "、": 1.2, "：": 1.6, ":": 1.6,
    "；": 2.0, ";": 2.0, "。": 2.2, "！": 2.2, "？": 2.2,
    ".": 1.6, "!": 2.0, "?": 2.0, "—": 1.4, "…": 1.8,
}


def log(msg: str) -> None:
    print(msg, file=sys.stderr, flush=True)


def pick_language(text: str) -> str:
    letters = len(re.findall(r"[A-Za-z]", text))
    if re.match(r"^[\s\"“'‘（(]*[A-Za-z]", text) or letters >= 0.3 * max(1, len(text)):
        return "Auto"
    return "Chinese"


def split_sentences(text: str) -> list[str]:
    out: list[str] = []
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        for m in SENT_RE.finditer(line):
            s = m.group(0).strip()
            if not s:
                continue
            if out and LATIN_START.match(s):
                out[-1] += " " + s
            else:
                out.append(s)
    return out or [text.strip()]


def sentence_pause(prev_text: str) -> float:
    t = prev_text.rstrip("”’」』）) ")
    end = t[-1:] if t else ""
    if end in "？?":
        return PAUSES["question"]
    if end in "；;，,、：:":
        return PAUSES["clause"]
    return PAUSES["sentence"]


def resolve_voice(voice_id: str | None) -> dict:
    voices = CONFIG["voices"]
    if not voice_id:
        return voices[0]
    needle = str(voice_id).strip()
    lower = needle.lower()
    for v in voices:
        if v["id"].lower() == lower or v["name"].lower() == lower:
            return v
        if any(a.lower() == lower for a in v.get("aliases", [])):
            return v
    available = ", ".join(f"{v['id']} ({v['name']})" for v in voices)
    raise ValueError(f"Unknown voice '{voice_id}'. Available local voices: {available}")


def wav_seconds(path: Path) -> float:
    with wave.open(str(path), "rb") as wf:
        return wf.getnframes() / wf.getframerate()


def write_pcm16_wav(path: Path, audio, sample_rate: int) -> None:
    import numpy as np

    pcm = np.clip(audio, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm16.tobytes())


def write_silence(path: Path, seconds: float) -> None:
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(RATE)
        wf.writeframes(b"\x00\x00" * int(round(RATE * seconds)))


def run_ffmpeg(args: list[str]) -> None:
    proc = subprocess.run(
        ["ffmpeg", "-nostdin", "-y", "-v", "error", *args],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {proc.stderr.strip()}")


def timed_words_for_sentence(sentence: str, start_sec: float, end_sec: float) -> list[dict]:
    """Spread word timings proportionally across a sentence's real audio span [start_sec, end_sec]."""
    dur = max(0.01, end_sec - start_sec)
    tokens = TOKEN_RE.findall(sentence)
    if not tokens:
        return []

    weights: list[float] = []
    is_word: list[bool] = []
    for tok in tokens:
        if tok in PUNCT_WEIGHT:
            weights.append(PUNCT_WEIGHT[tok])
            is_word.append(False)
        elif re.fullmatch(r"[\u4e00-\u9fff\u3400-\u4dbf]", tok):
            weights.append(1.0)
            is_word.append(True)
        elif re.fullmatch(r"[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*", tok):
            # English words speak slightly faster per letter than Chinese characters
            weights.append(max(1.0, len(tok) * 0.42))
            is_word.append(True)
        else:
            weights.append(0.35)
            is_word.append(False)

    total_w = sum(weights) or 1.0
    words: list[dict] = []
    acc = 0.0
    for tok, w, keep in zip(tokens, weights, is_word):
        t0 = start_sec + dur * (acc / total_w)
        acc += w
        t1 = start_sec + dur * (acc / total_w)
        if keep:
            words.append({
                "token": tok,
                "start": round(t0, 3),
                "end": round(max(t1, t0 + 0.01), 3),
            })
    return words


class VoiceChecker:
    def __init__(self, ref_paths: dict[str, Path], threads: int = 2):
        import sherpa_onnx

        model_path = Path.home() / ".cache" / "podcast" / Path(SPEAKER_MODEL_URL).name
        if not model_path.exists():
            model_path.parent.mkdir(parents=True, exist_ok=True)
            tmp = model_path.with_suffix(".part")
            urllib.request.urlretrieve(SPEAKER_MODEL_URL, tmp)
            tmp.rename(model_path)
        cfg = sherpa_onnx.SpeakerEmbeddingExtractorConfig(
            model=str(model_path), num_threads=threads
        )
        self.ext = sherpa_onnx.SpeakerEmbeddingExtractor(cfg)
        self.refs = {k: self.embed(*self._load(p)) for k, p in ref_paths.items()}

    @staticmethod
    def _load(path: Path):
        import soundfile as sf

        w, sr = sf.read(str(path), dtype="float32", always_2d=True)
        return w.mean(axis=1), sr

    def embed(self, wav, sr: int):
        import numpy as np

        if sr != 16000:
            n = int(len(wav) * 16000 / sr)
            wav = np.interp(
                np.linspace(0, len(wav) - 1, n), np.arange(len(wav)), wav
            ).astype(np.float32)
        s = self.ext.create_stream()
        s.accept_waveform(16000, np.ascontiguousarray(wav, dtype=np.float32))
        s.input_finished()
        v = np.array(self.ext.compute(s))
        return v / (np.linalg.norm(v) + 1e-9)

    def score(self, wav, sr: int, voice_id: str):
        seconds = len(wav) / sr
        if seconds < MIN_SECONDS:
            return None, True
        thr = SHORT_THRESHOLD if seconds < SHORT_SECONDS else THRESHOLD
        sim = float(self.embed(wav, sr) @ self.refs[voice_id])
        return sim, sim >= thr


class MlxQwenEngine:
    def __init__(self, model_id: str, check: bool = True):
        self.model_id = model_id
        self.check_enabled = check and CONFIG.get("voice_check", {}).get("enabled", True)
        self.retries = int(CONFIG.get("voice_check", {}).get("retries", 3))
        self.temperature = float(CONFIG.get("sampling", {}).get("temperature", 0.7))
        self.model = None
        self.sr = RATE
        self.refs: dict[str, tuple] = {}
        self.checker: VoiceChecker | None = None

    def ensure_loaded(self) -> None:
        if self.model is not None:
            return
        t0 = time.time()
        log(f"[qwen-mlx] Loading {self.model_id} ...")
        from mlx_audio.tts.utils import load_model
        from mlx_audio.utils import load_audio

        self.model = load_model(self.model_id)
        self.sr = int(getattr(self.model, "sample_rate", RATE))
        ref_paths: dict[str, Path] = {}
        for v in CONFIG["voices"]:
            p = ROOT / v["ref_audio"]
            if not p.exists():
                raise FileNotFoundError(f"Reference voice audio missing: {p}")
            ref_paths[v["id"]] = p
            self.refs[v["id"]] = (load_audio(str(p), sample_rate=self.sr), v["ref_text"])

        if self.check_enabled:
            try:
                self.checker = VoiceChecker(ref_paths)
            except Exception as exc:
                log(f"[qwen-mlx] Speaker check disabled ({exc})")
                self.checker = None

        log(f"[qwen-mlx] Ready in {time.time() - t0:.1f}s (sr={self.sr})")

    def _synth_sentence(self, text: str, voice_id: str, base_seed: int):
        import mlx.core as mx
        import numpy as np

        ref_audio, ref_text = self.refs[voice_id]
        cap = min(2048, len(text) * 6 + 60)
        lang_code = pick_language(text).lower()

        def gen(seed: int):
            mx.random.seed(seed)
            chunks = []
            for r in self.model.generate(
                text=text,
                lang_code=lang_code,
                ref_audio=ref_audio,
                ref_text=ref_text,
                max_tokens=cap,
                split_pattern="",
                temperature=self.temperature,
            ):
                chunks.append(np.array(r.audio, dtype=np.float32))
            return (np.concatenate(chunks) if chunks else np.zeros(1, dtype=np.float32)), self.sr

        best = None
        tries = []
        ok = True
        for k in range(self.retries + 1):
            wav, sr = gen(base_seed + 7919 * k)
            sim, ok = self.checker.score(wav, sr, voice_id) if self.checker else (None, True)
            tries.append(None if sim is None else round(sim, 3))
            if best is None or (sim is not None and sim > best[2]):
                best = (wav, sr, sim if sim is not None else -1.0)
            if ok:
                mx.clear_cache()
                return wav, sr, tries, True
        mx.clear_cache()
        return best[0], best[1], tries, False

    def synthesize(self, text: str, voice_id: str | None, out_path: Path) -> dict:
        self.ensure_loaded()
        voice = resolve_voice(voice_id)
        vid = voice["id"]
        sentences = split_sentences(text)
        # Deterministic seed per (voice, text) for reproducible outputs
        seed_base = int(hashlib.sha256(f"{vid}|{text}".encode("utf-8")).hexdigest()[:8], 16) % 100000

        tmp = Path(tempfile.mkdtemp(prefix="qwen-mlx-"))
        try:
            parts: list[Path] = []
            words: list[dict] = []
            redos: list[dict] = []
            cursor = 0.0

            for idx, sent in enumerate(sentences):
                if idx > 0:
                    gap_sec = sentence_pause(sentences[idx - 1])
                    gap_wav = tmp / f"gap_{idx:03d}.wav"
                    write_silence(gap_wav, gap_sec)
                    parts.append(gap_wav)
                    cursor += wav_seconds(gap_wav)

                audio, sr, tries, ok = self._synth_sentence(sent, vid, seed_base + idx * 31)
                if len(tries) > 1:
                    redos.append({"sentence": idx, "tries": tries, "ok": ok})

                raw_wav = tmp / f"raw_{idx:03d}.wav"
                trim_wav = tmp / f"trim_{idx:03d}.wav"
                write_pcm16_wav(raw_wav, audio, sr)
                run_ffmpeg(["-i", str(raw_wav), "-af", TRIM, "-ac", "1", "-ar", str(RATE), str(trim_wav)])

                # Fallback if silence trim removed everything on a very quiet clip
                if not trim_wav.exists() or wav_seconds(trim_wav) < 0.05:
                    run_ffmpeg(["-i", str(raw_wav), "-ac", "1", "-ar", str(RATE), str(trim_wav)])

                seg_dur = wav_seconds(trim_wav)
                parts.append(trim_wav)
                words.extend(timed_words_for_sentence(sent, cursor, cursor + seg_dur))
                cursor += seg_dur

            out_path.parent.mkdir(parents=True, exist_ok=True)
            if len(parts) == 1:
                shutil.copyfile(parts[0], out_path)
            else:
                listing = tmp / "list.txt"
                listing.write_text("".join(f"file '{p}'\n" for p in parts), encoding="utf-8")
                run_ffmpeg([
                    "-f", "concat", "-safe", "0", "-i", str(listing),
                    "-ac", "1", "-ar", str(RATE), "-c:a", "pcm_s16le", str(out_path),
                ])

            total_dur = round(wav_seconds(out_path), 3)
            return {
                "ok": True,
                "out": str(out_path),
                "dur": total_dur,
                "voice": vid,
                "voiceName": voice["name"],
                "model": self.model_id,
                "words": words,
                "redo": redos,
            }
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


def run_worker(model_id: str, check: bool, out_stream) -> None:
    engines: dict[str, MlxQwenEngine] = {}
    for raw in sys.stdin:
        line = raw.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            if req.get("cmd") == "ping":
                print(json.dumps({"ok": True, "pong": True}), file=out_stream, flush=True)
                continue
            if req.get("cmd") == "quit":
                print(json.dumps({"ok": True}), file=out_stream, flush=True)
                break
            req_model = req.get("model") or model_id
            req_check = bool(req.get("check", check))
            key = f"{req_model}|{req_check}"
            if key not in engines:
                engines[key] = MlxQwenEngine(req_model, check=req_check)
            res = engines[key].synthesize(
                text=str(req["text"]),
                voice_id=req.get("voice"),
                out_path=Path(req["out"]),
            )
            print(json.dumps(res, ensure_ascii=False), file=out_stream, flush=True)
        except Exception as exc:
            print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), file=out_stream, flush=True)


def main() -> None:
    ap = argparse.ArgumentParser(description="Local MLX Qwen3-TTS synthesis for OpenFilm")
    ap.add_argument("--worker", action="store_true", help="Run as a persistent JSON-lines stdin/stdout worker")
    ap.add_argument("--model", default=CONFIG.get("model", "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit"))
    ap.add_argument("--voice", default="female", help="Voice id or alias (female/male/播客女声/播客男声/A/B)")
    ap.add_argument("--text", help="Text to synthesize (single-shot mode)")
    ap.add_argument("--out", help="Output WAV path (single-shot mode)")
    ap.add_argument("--no-check", action="store_true", help="Disable 3D-Speaker voice similarity check")
    args = ap.parse_args()

    # Keep stdout exclusively for JSON protocol; redirect library print() noise (e.g. mlx_audio) to stderr.
    proto_out = sys.stdout
    sys.stdout = sys.stderr

    if args.worker:
        run_worker(args.model, check=not args.no_check, out_stream=proto_out)
        return

    if not args.text or not args.out:
        ap.error("--text and --out are required unless --worker is set")

    engine = MlxQwenEngine(args.model, check=not args.no_check)
    res = engine.synthesize(args.text, args.voice, Path(args.out))
    print(json.dumps(res, ensure_ascii=False), file=proto_out, flush=True)


if __name__ == "__main__":
    main()
