import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStorageKey, buildDatabaseBackupKey } from '../src/storage.js';

const id = 'a9fd0fbc-dfd8-43d7-95b3-8e5508e439ee';

test('file kategori dipetakan ke prefix R2 terpisah', () => {
  assert.equal(buildStorageKey('profile_photo', id, 'foto asli.jpg'), `profiles/original/${id}/foto_asli.jpg`);
  assert.equal(buildStorageKey('profile_thumbnail', id, 'thumb.jpg'), `profiles/thumbnails/${id}/thumb.jpg`);
  assert.equal(buildStorageKey('letter', id, 'surat.pdf'), `letters/${id}/surat.pdf`);
  assert.equal(buildStorageKey('document', id, 'arsip.pdf'), `documents/${id}/arsip.pdf`);
  assert.equal(buildStorageKey('report', id, 'laporan.pdf'), `reports/${id}/laporan.pdf`);
  assert.equal(buildStorageKey('finance_proof', id, 'bukti.jpg'), `finance/proofs/${id}/bukti.jpg`);
  assert.equal(buildStorageKey('task_attachment', id, 'tugas.docx'), `tasks/attachments/${id}/tugas.docx`);
});

test('nama file tidak dapat menyuntikkan segmen path', () => {
  const key = buildStorageKey('document', id, '../../private\\secret.pdf');
  assert.equal(key.startsWith(`documents/${id}/`), true);
  assert.equal(key.split('/').includes('..'), false);
  assert.equal(key.includes('\\'), false);
});

test('backup database dikelompokkan menurut tahun dan bulan UTC', () => {
  assert.equal(buildDatabaseBackupKey(new Date('2026-12-24T20:00:00.000Z'), id), `backups/database/2026/12/${id}.json`);
});

test('kategori storage yang tidak dikenal ditolak', () => {
  assert.throws(() => buildStorageKey('unknown', id, 'x.txt'), /Kategori file storage tidak dikenal/);
});
