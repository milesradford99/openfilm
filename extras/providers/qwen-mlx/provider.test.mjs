import { test } from 'node:test';
import assert from 'node:assert/strict';
import provider, { findPython, listVoices, resolveVoice } from './provider.mjs';

test('qwen-mlx provider satisfies OpenFilm Provider contract', () => {
  assert.equal(provider.id, 'qwen-mlx');
  assert.equal(provider.name, 'Qwen3-TTS (MLX Local)');
  assert.ok(provider.env);
  assert.deepEqual(provider.verbs, ['voice', 'tts']);
  assert.equal(provider.models.tts.length, 1);
  assert.equal(provider.models.tts[0].id, 'mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit');
  assert.equal(typeof provider.ready, 'function');
  assert.equal(provider.ready(), true);
  assert.ok(findPython());
});

test('voice listing and gender filtering return female and male voices', async () => {
  const all = await provider.run('voice', {}, {});
  assert.equal(all.receipt.provider, 'qwen-mlx');
  assert.deepEqual(all.receipt.voices.map((v) => v.voiceId), ['female', 'male']);

  const females = listVoices({ gender: 'f' });
  assert.deepEqual(females.map((v) => v.voiceId), ['female']);
  assert.equal(females[0].name, '播客女声');

  const males = listVoices({ gender: 'm' });
  assert.deepEqual(males.map((v) => v.voiceId), ['male']);
  assert.equal(males[0].name, '播客男声');
});

test('resolveVoice supports ids, names, and aliases', () => {
  assert.equal(resolveVoice('female').id, 'female');
  assert.equal(resolveVoice('B').id, 'female');
  assert.equal(resolveVoice('播客女声').id, 'female');
  assert.equal(resolveVoice('女声').id, 'female');

  assert.equal(resolveVoice('male').id, 'male');
  assert.equal(resolveVoice('A').id, 'male');
  assert.equal(resolveVoice('播客男声').id, 'male');
  assert.equal(resolveVoice('男声').id, 'male');

  assert.throws(() => resolveVoice('nonexistent'), /Unknown local voice/);
});
