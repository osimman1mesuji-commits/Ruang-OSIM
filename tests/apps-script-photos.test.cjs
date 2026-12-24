const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8');

function createBackend({ allowed = true, failThumbnail = false, failThumbnailFolder = false } = {}) {
  let nextId = 0;
  const driveFiles = [];
  const registryBatches = [];
  const makeDriveFile = blob => {
    const file = {
      blob,
      trashed: false,
      getId() { return `drive-${++nextId}`; },
      setTrashed(value) { this.trashed = value; }
    };
    driveFiles.push(file);
    return file;
  };
  const originalFolder = { createFile: makeDriveFile };
  const thumbnailFolder = {
    createFile(blob) {
      if (failThumbnail) throw new Error('Drive thumbnail error');
      return makeDriveFile(blob);
    }
  };
  const context = {
    Utilities: {
      base64Decode: value => Array.from(Buffer.from(String(value), 'base64')),
      newBlob: (bytes, mimeType, name) => ({ bytes, mimeType, name }),
      getUuid: () => `uuid-${++nextId}`
    }
  };
  vm.runInNewContext(source, context);
  context.auth_ = () => ({ user: { user_id: 'user-1', permissions: { can_add: allowed, can_edit: allowed } } });
  context.requirePermission_ = (user, module, permission) => {
    if (module !== 'Members' || !user.permissions[permission]) throw new Error('Members permission denied');
  };
  context.can_ = () => false;
  context.findById_ = (_entity, _key, id) => id === 'member-1' ? { member_id: id } : null;
  context.getOrCreateFolder_ = () => originalFolder;
  context.getOrCreateThumbnailFolder_ = () => {
    if (failThumbnailFolder) throw new Error('Thumbnail folder unavailable');
    return thumbnailFolder;
  };
  context.appendObjects_ = (_entity, rows) => registryBatches.push(rows);
  context.audit_ = () => {};
  return { context, driveFiles, registryBatches };
}

function uploadRequest(mime, options = {}) {
  return {
    purpose: 'member_photo',
    context_entity: 'Members',
    context_record_id: '',
    file_name: 'portrait',
    mime_type: mime,
    base64: Buffer.from('original').toString('base64'),
    thumbnail_file_name: 'portrait-thumbnail.jpg',
    thumbnail_mime_type: 'image/jpeg',
    thumbnail_base64: Buffer.from('thumbnail').toString('base64'),
    ...options
  };
}

test('backend menyimpan foto biasa dan GIF asli terpisah dari thumbnail JPEG', () => {
  for (const mime of ['image/png', 'image/gif']) {
    const backend = createBackend();
    const result = backend.context.uploadFile_(uploadRequest(mime));
    const [original, thumbnail] = backend.registryBatches[0];
    assert.equal(result.file_id, original.file_id);
    assert.equal(result.photo_thumbnail_file_id, thumbnail.file_id);
    assert.equal(original.mime_type, mime);
    assert.equal(thumbnail.mime_type, 'image/jpeg');
    assert.equal(backend.driveFiles.length, 2);
  }
});

test('backend membatalkan dan membersihkan foto asli jika Drive gagal menyimpan thumbnail', () => {
  const backend = createBackend({ failThumbnail: true });
  assert.throws(
    () => backend.context.uploadFile_(uploadRequest('image/png')),
    /Foto asli dan thumbnail tidak berhasil disimpan/
  );
  assert.equal(backend.driveFiles.length, 1);
  assert.equal(backend.driveFiles[0].trashed, true);
  assert.equal(backend.registryBatches.length, 0);
});

test('kegagalan folder thumbnail dilaporkan sebagai unggahan yang batal', () => {
  const backend = createBackend({ failThumbnailFolder: true });
  assert.throws(
    () => backend.context.uploadFile_(uploadRequest('image/png')),
    /Foto asli dan thumbnail tidak berhasil disimpan/
  );
  assert.equal(backend.driveFiles.length, 0);
});

test('unggahan foto memerlukan izin Members yang sesuai', () => {
  const backend = createBackend({ allowed: false });
  assert.throws(
    () => backend.context.uploadFile_(uploadRequest('image/png')),
    /Members permission denied/
  );
  assert.equal(backend.driveFiles.length, 0);
});

test('unduhan thumbnail diperiksa dengan izin melihat Members', () => {
  const backend = createBackend();
  const ctx = backend.context;
  ctx.findById_ = () => ({ file_id: 'thumbnail-id', drive_file_id: 'drive-thumbnail', access_level: 'member_photo' });
  ctx.readRows_ = () => [];
  ctx.requirePermission_ = () => { throw new Error('Members permission denied'); };
  assert.throws(() => ctx.downloadFile_({ file_id: 'thumbnail-id' }), /Members permission denied/);
});

test('migrasi menambahkan header thumbnail di ujung tanpa mengubah header atau isi lama', () => {
  let headers = ['member_id', 'full_name', 'photo_file_id', 'notes', 'is_archived'];
  const oldRows = [['m1', 'Anggota', 'original-id', 'catatan', 'FALSE']];
  const sheet = {
    getLastColumn: () => headers.length,
    getMaxColumns: () => 26,
    getRange(...args) {
      if (args.length === 4) return { getValues: () => [headers.slice(0, args[3])] };
      const column = args[1];
      const range = {
        setValue(value) { headers[column - 1] = value; return range; },
        setBackground() { return range; },
        setFontColor() { return range; },
        setFontWeight() { return range; },
        setWrap() { return range; }
      };
      return range;
    },
    autoResizeColumn() {}
  };
  const ctx = { Utilities: {} };
  vm.runInNewContext(source, ctx);
  ctx.getDb_ = () => ({ getSheetByName: name => name === 'Members' ? sheet : null });
  ctx.ensureMembersThumbnailColumn_();
  ctx.ensureMembersThumbnailColumn_();
  assert.deepEqual(headers, ['member_id', 'full_name', 'photo_file_id', 'notes', 'is_archived', 'photo_thumbnail_file_id']);
  assert.deepEqual(oldRows, [['m1', 'Anggota', 'original-id', 'catatan', 'FALSE']]);
});

test('folder thumbnail dibuat sebagai subfolder dari folder aplikasi', () => {
  let created;
  const root = {
    getFoldersByName(name) {
      assert.equal(name, 'Thumbnails');
      return { hasNext: () => false };
    },
    createFolder(name) {
      created = { name, parent: root };
      return { getId: () => 'thumb-folder-id', parent: root };
    }
  };
  const ctx = { Utilities: {} };
  vm.runInNewContext(source, ctx);
  ctx.getOrCreateFolder_ = () => root;
  const folder = ctx.getOrCreateThumbnailFolder_();
  assert.equal(created.name, 'Thumbnails');
  assert.equal(folder.parent, root);
});
