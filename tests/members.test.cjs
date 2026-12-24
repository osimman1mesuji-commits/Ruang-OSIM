const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const directory = require('../assets/js/member-directory.js');

test('jabatan dinamis dinormalisasi saat pilihan dan pencocokan filter', () => {
  const rows = [
    { full_name: 'A', position: 'Ketua Bidang' },
    { full_name: 'B', position: '  ketua   bidang  ' },
    { full_name: 'C', position: 'Wakil Sekretaris' },
    { full_name: '' , position: 'Jabatan kosong' }
  ];
  const options = directory.positionOptions(rows);
  assert.equal(options.length, 2);
  assert.equal(options[0].value, 'ketua bidang');
  assert.equal(directory.matchesPosition('  KETUA   BIDANG ', options[0].value), true);
  assert.equal(directory.matchesPosition('WAKIL   SEKRETARIS', 'wakil sekretaris'), true);
  assert.equal(directory.matchesPosition('Sekretaris', 'wakil sekretaris'), false);
});

test('urutan jabatan tetap dan bidang memakai sort_order lalu nama pada semua pilihan urut', () => {
  const rows = [
    { full_name: 'Z bidang', position: 'Kepala Bidang', sekbid_id: 'b' },
    { full_name: 'Wakil 2', position: 'Wakil Ketua II' },
    { full_name: 'Ekskul Z', position: 'Pembina Ekskul' },
    { full_name: 'Kepala', position: 'Kepala Madrasah' },
    { full_name: 'Anggota Z', position: 'Anggota Bidang', sekbid_id: 'b' },
    { full_name: 'Sekretaris', position: 'Sekretaris' },
    { full_name: 'Waka', position: 'Waka' },
    { full_name: 'Ketua', position: 'Ketua OSIM' },
    { full_name: 'Bendahara', position: 'Bendahara' },
    { full_name: 'Ekskul A', position: 'Pembina Ekskul' },
    { full_name: 'Anggota A', position: 'Anggota Bidang', sekbid_id: 'a' },
    { full_name: 'Wakil 1', position: 'Wakil Ketua 1' },
    { full_name: 'Wakil Sekretaris', position: 'Wakil Sekretaris' },
    { full_name: 'Pembina', position: 'Pembina OSIM' },
    { full_name: 'A bidang', position: 'Kepala Bidang', sekbid_id: 'a' }
  ];
  const lookups = { Sekbid: { a: { sort_order: 1 }, b: { sort_order: 2 } } };
  const expected = [
    'Kepala', 'Waka', 'Pembina', 'Ekskul A', 'Ekskul Z', 'Ketua',
    'Wakil 1', 'Wakil 2', 'Sekretaris', 'Wakil Sekretaris', 'Bendahara',
    'A bidang', 'Z bidang', 'Anggota A', 'Anggota Z'
  ];
  for (const sort of ['name', 'role', 'unit']) {
    assert.deepEqual(directory.sortRows([...rows], lookups, sort).map(row => row.full_name), expected);
  }
});

test('foto lama tanpa thumbnail dan deskripsi kosong memakai fallback', () => {
  assert.equal(directory.photoFileId({ photo_file_id: 'old-photo' }), 'old-photo');
  assert.equal(directory.photoFileId({ photo_file_id: 'original', photo_thumbnail_file_id: 'thumb' }), 'thumb');
  assert.equal(directory.description(''), 'Deskripsi belum tersedia.');
  assert.equal(directory.description(' Catatan pengurus '), 'Catatan pengurus');
});

function createApiHarness({ failThumbnail = false } = {}) {
  let payload;
  const context = {
    window: {
      OSIM_CONFIG: { API_URL: 'https://example.test/exec' },
      dispatchEvent() {}
    },
    localStorage: { getItem() { return ''; }, setItem() {} },
    URL: { createObjectURL() { return 'blob:photo'; }, revokeObjectURL() {} },
    Image: class {
      naturalWidth = 900;
      naturalHeight = 600;
      set src(value) { queueMicrotask(() => this.onload()); }
    },
    document: {
      createElement(name) {
        assert.equal(name, 'canvas');
        return {
          getContext() { return { fillRect() {}, drawImage() {} }; },
          toBlob(callback, mime) {
            queueMicrotask(() => callback(failThumbnail ? null : { type: mime, size: 12, base64: 'THUMB' }));
          }
        };
      }
    },
    FileReader: class {
      readAsDataURL(file) {
        queueMicrotask(() => {
          this.result = `data:${file.type};base64,${file.base64}`;
          this.onload();
        });
      }
    },
    fetch: async (_url, options) => {
      payload = JSON.parse(options.body);
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, data: { file_id: 'original-id', photo_thumbnail_file_id: 'thumbnail-id' } })
      };
    },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/api.js'), 'utf8'), context);
  return { api: context.window.OSIM_API, getPayload: () => payload };
}

test('unggahan foto biasa menyimpan base file dan thumbnail terkompresi', async () => {
  const harness = createApiHarness();
  const result = await harness.api.uploadFile('session', {
    name: 'portrait.png', type: 'image/png', size: 100, base64: 'ORIGINAL'
  }, { entity: 'Members', fieldKey: 'photo_file_id', recordId: 'member-1' });
  assert.equal(result.file_id, 'original-id');
  assert.equal(harness.getPayload().base64, 'ORIGINAL');
  assert.equal(harness.getPayload().mime_type, 'image/png');
  assert.equal(harness.getPayload().thumbnail_base64, 'THUMB');
  assert.equal(harness.getPayload().thumbnail_mime_type, 'image/jpeg');
  assert.equal(harness.getPayload().context_record_id, 'member-1');
});

test('GIF asli tetap dikirim sebagai GIF sementara thumbnail berupa JPEG diam', async () => {
  const harness = createApiHarness();
  await harness.api.uploadFile('session', {
    name: 'animated.gif', type: 'image/gif', size: 100, base64: 'GIFDATA'
  }, { entity: 'Members', fieldKey: 'photo_file_id' });
  assert.equal(harness.getPayload().mime_type, 'image/gif');
  assert.equal(harness.getPayload().base64, 'GIFDATA');
  assert.equal(harness.getPayload().thumbnail_mime_type, 'image/jpeg');
});

test('unggahan ditolak jika pembuatan thumbnail gagal', async () => {
  const harness = createApiHarness({ failThumbnail: true });
  await assert.rejects(
    harness.api.uploadFile('session', {
      name: 'portrait.png', type: 'image/png', size: 100, base64: 'ORIGINAL'
    }, { entity: 'Members', fieldKey: 'photo_file_id' }),
    /Thumbnail foto gagal dibuat/
  );
  assert.equal(harness.getPayload(), undefined);
});
