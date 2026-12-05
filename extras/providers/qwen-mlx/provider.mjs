// @ts-check
/**
 * Local MLX Qwen3-TTS provider for OpenFilm (no cloud API, no API key).
 * Uses Apple Silicon MLX (mlx-audio + Qwen3-TTS-12Hz-1.7B-Base-8bit) with the
 * female ("播客女声") and male ("播客男声") reference voices from personal-podcast.
 *
 * Keeps a single warm Python worker process (synth.py --worker) with a 5-minute
 * idle timeout so multi-clip voiceover runs load the model only once.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const SELF = realpathSync(fileURLToPath(import.meta.url));
const DIR = dirname(SELF);
const SYNTH = join(DIR, 'synth.py');
const CONFIG = JSON.parse(readFileSync(join(DIR, 'voices.json'), 'utf8'));
const DEFAULT_MODEL = CONFIG.model || 'mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit';
const IDLE_MS = 5 * 60_000;

export const MODELS = {
  tts: [
    { id: DEFAULT_MODEL, name: 'Qwen3-TTS 1.7B Base (MLX 8-bit)' },
  ],
};

/** Locate the Python binary with mlx-audio installed. */
export function findPython() {
  const candidates = [
    process.env.OPENFILM_QWEN_MLX_PYTHON,
    join(DIR, '.venv', 'bin', 'python'),
    join(homedir(), 'projects', 'personal-podcast', '.venv', 'bin', 'python'),
  ].filter(Boolean);
  for (const p of candidates) {
    if (p && existsSync(p)) return p;
  }
  return 'python3';
}

/** Resolve a voice id / name / alias to a configured voice entry. */
export function resolveVoice(input) {
  const voices = CONFIG.voices ?? [];
  if (!input) return voices[0];
  const raw = Array.isArray(input) ? String(input[0] ?? '') : String(input);
  const needle = raw.trim().toLowerCase();
  for (const v of voices) {
    if (v.id.toLowerCase() === needle || v.name.toLowerCase() === needle) return v;
    if (Array.isArray(v.aliases) && v.aliases.some((a) => a.toLowerCase() === needle)) return v;
  }
  const list = voices.map((v) => `${v.id} (${v.name})`).join(', ');
  throw new Error(`Unknown local voice "${raw}". Available voices: ${list}.`);
}

/** Build the project-relative landing path under assets/audio/vo/. */
function landingPath(out) {
  const clean = String(out ?? '').trim();
  if (!clean) throw new Error('Missing --out name for tts.');
  const base = basename(clean, extname(clean)).replace(/[^a-zA-Z0-9._\-\u4e00-\u9fff]/g, '_');
  if (!base || base === '.' || base === '..') throw new Error(`Invalid --out name: ${clean}`);
  return `assets/audio/vo/${base}.wav`;
}

/** Persistent Python worker manager (serialized queue + idle auto-shutdown). */
class WorkerPool {
  constructor() {
    /** @type {import('node:child_process').ChildProcess | null} */
    this.proc = null;
    /** @type {import('node:readline').Interface | null} */
    this.rl = null;
    /** @type {((line: string) => void) | null} */
    this.pendingResolve = null;
    /** @type {((err: Error) => void) | null} */
    this.pendingReject = null;
    /** @type {NodeJS.Timeout | null} */
    this.idleTimer = null;
    this.queue = Promise.resolve();
    this.stderrTail = '';
  }

  _clearIdle() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  _armIdle() {
    this._clearIdle();
    this.idleTimer = setTimeout(() => this.stop(), IDLE_MS);
    this.idleTimer.unref?.();
  }

  stop() {
    this._clearIdle();
    const proc = this.proc;
    this.proc = null;
    this.rl?.close();
    this.rl = null;
    if (proc && !proc.killed) {
      try { proc.kill('SIGTERM'); } catch { /* already gone */ }
    }
  }

  _ensure() {
    if (this.proc && this.proc.exitCode === null && !this.proc.killed) return;
    const python = findPython();
    this.stderrTail = '';
    const proc = spawn(python, [SYNTH, '--worker', '--model', DEFAULT_MODEL], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.proc = proc;
    proc.stderr?.on('data', (chunk) => {
      this.stderrTail = (this.stderrTail + String(chunk)).slice(-2000);
    });
    const rl = createInterface({ input: proc.stdout });
    this.rl = rl;
    rl.on('line', (line) => {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      this.pendingReject = null;
      if (resolve) resolve(line);
    });
    const fail = (err) => {
      const reject = this.pendingReject;
      this.pendingResolve = null;
      this.pendingReject = null;
      this.proc = null;
      this.rl?.close();
      this.rl = null;
      if (reject) reject(err);
    };
    proc.on('error', (e) => fail(new Error(`Failed to start local MLX Qwen worker (${python}): ${e.message}`)));
    proc.on('exit', (code, sig) => {
      const detail = this.stderrTail.trim();
      fail(new Error(`Local MLX Qwen worker exited (${sig ?? code})${detail ? `: ${detail.split('\n').at(-1)}` : ''}`));
    });
  }

  /** @param {Record<string, unknown>} payload @param {AbortSignal | undefined} signal */
  request(payload, signal) {
    const run = async () => {
      if (signal?.aborted) throw new Error('Synthesis aborted.');
      this._clearIdle();
      this._ensure();
      const proc = this.proc;
      if (!proc || !proc.stdin) throw new Error('Local MLX Qwen worker is not running.');

      const line = await new Promise((resolve, reject) => {
        const onAbort = () => {
          this.pendingResolve = null;
          this.pendingReject = null;
          this.stop();
          reject(new Error('Synthesis aborted.'));
        };
        if (signal) {
          if (signal.aborted) return onAbort();
          signal.addEventListener('abort', onAbort, { once: true });
        }
        this.pendingResolve = (out) => {
          signal?.removeEventListener('abort', onAbort);
          resolve(out);
        };
        this.pendingReject = (err) => {
          signal?.removeEventListener('abort', onAbort);
          reject(err);
        };
        proc.stdin.write(`${JSON.stringify(payload)}\n`);
      });

      this._armIdle();
      let parsed;
      try { parsed = JSON.parse(String(line)); } catch {
        throw new Error(`Invalid JSON from local MLX Qwen worker: ${String(line).slice(0, 200)}`);
      }
      if (!parsed.ok) throw new Error(parsed.error || 'Local MLX Qwen synthesis failed.');
      return parsed;
    };

    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }
}

const pool = new WorkerPool();

/** List available local voices, applying optional OpenFilm voice filters. */
export function listVoices(args = {}) {
  const gender = typeof args.gender === 'string' ? args.gender.trim().toLowerCase() : '';
  const lang = typeof args.language === 'string' ? args.language.trim().toLowerCase() : '';
  const prompt = typeof args.prompt === 'string' ? args.prompt.trim().toLowerCase() : '';
  const limit = Number.isInteger(args.limit) && args.limit > 0 ? args.limit : 20;

  return (CONFIG.voices ?? [])
    .filter((v) => (!gender || v.gender === gender))
    .filter((v) => (!lang || v.language.toLowerCase().startsWith(lang)))
    .filter((v) => (!prompt || `${v.id} ${v.name} ${v.description}`.toLowerCase().includes(prompt)))
    .slice(0, limit)
    .map((v) => ({
      voiceId: v.id,
      name: v.name,
      language: v.language,
      gender: v.gender,
      description: v.description,
    }));
}

export default {
  id: 'qwen-mlx',
  name: 'Qwen3-TTS (MLX Local)',
  env: 'QWEN_MLX_LOCAL',
  keysUrl: '',
  billingUrl: '',
  verbs: ['voice', 'tts'],
  models: MODELS,
  ready: () => existsSync(SYNTH) && Boolean(findPython()),
  async run(verb, args, ctx) {
    if (verb === 'voice') {
      return {
        files: [],
        index: [],
        receipt: {
          provider: 'qwen-mlx',
          voices: listVoices(args),
        },
      };
    }

    if (verb === 'tts') {
      const said = typeof args.text === 'string' ? args.text.trim() : '';
      if (!said) throw new Error('Missing --text for tts.');
      if (Array.isArray(args.voice) && args.voice.length > 1) {
        throw new Error('Qwen3-TTS (MLX Local) synthesizes one voice per clip; pass a single --voice (female or male).');
      }
      const voice = resolveVoice(args.voice);
      const model = ctx?.model || DEFAULT_MODEL;
      const path = landingPath(args.out);
      const tmp = await mkdtemp(join(tmpdir(), 'openfilm-qwen-mlx-'));
      try {
        ctx?.say?.(`Synthesizing locally with Qwen3-TTS MLX (${voice.name})…`);
        const outWav = join(tmp, 'out.wav');
        const res = await pool.request({
          text: said,
          voice: voice.id,
          out: outWav,
          model,
        }, ctx?.signal);
        const bytes = new Uint8Array(await readFile(outWav));
        const words = Array.isArray(res.words) ? res.words : [];
        const notes = [];
        if (Array.isArray(res.redo) && res.redo.length) {
          const bad = res.redo.filter((r) => !r.ok).length;
          notes.push(`Voice check retried ${res.redo.length} sentence(s)${bad ? ` (${bad} still below threshold)` : ''}.`);
        }
        return {
          files: [{ path, bytes }],
          index: [{
            src: path,
            kind: 'audio',
            dur: res.dur,
            text: said,
            voice: voice.id,
            ...(words.length ? { words } : {}),
            from: { mode: 'synth', provider: 'qwen-mlx', model, voice: voice.id, text: said },
          }],
          receipt: {
            provider: 'qwen-mlx',
            model,
            src: path,
            dur: res.dur,
            voice: voice.id,
            voiceId: voice.id,
            words: words.length,
            ...(notes.length ? { notes } : {}),
          },
        };
      } finally {
        await rm(tmp, { recursive: true, force: true }).catch(() => {});
      }
    }

    throw new Error(`Qwen3-TTS (MLX Local) does not do ${verb}.`);
  },
};
