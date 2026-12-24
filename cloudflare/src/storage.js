// Logical R2 folders are object-key prefixes. The bucket itself remains private.
export const STORAGE_LAYOUT = Object.freeze({
  profile_photo: 'profiles/original',
  profile_thumbnail: 'profiles/thumbnails',
  letter: 'letters',
  document: 'documents',
  report: 'reports',
  finance_proof: 'finance/proofs',
  task_attachment: 'tasks/attachments',
  misc_upload: 'uploads/misc'
});

function safeObjectName(value) {
  const cleaned = String(value || 'file')
    .normalize('NFKC')
    .replace(/[\\/\\\0]/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 120);
  return cleaned || 'file';
}

export function buildStorageKey(category, fileId, fileName) {
  const prefix = STORAGE_LAYOUT[String(category || '')];
  if (!prefix) throw new Error('Kategori file storage tidak dikenal.');
  const id = String(fileId || '');
  if (!/^[a-f0-9-]{16,64}$/i.test(id)) throw new Error('ID file tidak valid untuk storage key.');
  return `${prefix}/${id}/${safeObjectName(fileName)}`;
}

export function buildDatabaseBackupKey(date, backupId) {
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const id = String(backupId || '');
  if (!/^[a-f0-9-]{16,64}$/i.test(id)) throw new Error('ID backup tidak valid.');
  return `backups/database/${year}/${month}/${id}.json`;
}
