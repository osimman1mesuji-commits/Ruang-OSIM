import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

test('health endpoint merespons tanpa memerlukan database', async () => {
  const request = new Request('https://api.example.workers.dev/?action=health', {
    headers: { Origin: 'https://osim.example.github.io' }
  });
  const response = await worker.fetch(request, { ALLOWED_ORIGINS: 'https://osim.example.github.io' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://osim.example.github.io');
  const body = await response.json();
  assert.equal(body.status, 'online');
  assert.equal(body.app, 'Ruang OSIM API');
});

test('origin di luar daftar ditolak', async () => {
  const request = new Request('https://api.example.workers.dev/?action=health', {
    headers: { Origin: 'https://unknown.example' }
  });
  const response = await worker.fetch(request, { ALLOWED_ORIGINS: 'https://osim.example.github.io' });
  assert.equal(response.status, 403);
  const body = await response.json();
  assert.match(body.error, /Origin tidak diizinkan/);
});

test('preflight OPTIONS mengembalikan kebijakan CORS yang dibatasi', async () => {
  const request = new Request('https://api.example.workers.dev/', {
    method: 'OPTIONS', headers: { Origin: 'https://osim.example.github.io' }
  });
  const response = await worker.fetch(request, { ALLOWED_ORIGINS: 'https://osim.example.github.io' });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-methods'), 'GET, POST, OPTIONS');
});
