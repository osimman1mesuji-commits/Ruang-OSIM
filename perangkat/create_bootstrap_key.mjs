#!/usr/bin/env node
import { randomBytes, createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';

const args = process.argv.slice(2);
const idx = args.indexOf('--database');
const database = idx >= 0 ? args[idx + 1] : 'osim-workspace';
if (!database || !/^[A-Za-z0-9_-]+$/.test(database)) {
  throw new Error('Nama database tidak valid. Gunakan huruf, angka, tanda hubung, atau garis bawah.');
}

const key = randomBytes(32).toString('base64url');
const hash = createHash('sha256').update(key).digest('hex');
const expires = Date.now() + 30 * 60 * 1000;
const sql = `INSERT INTO osim_system_state(state_key,state_value) VALUES('bootstrap_key_hash','${hash}') ON CONFLICT(state_key) DO UPDATE SET state_value=excluded.state_value;\nINSERT INTO osim_system_state(state_key,state_value) VALUES('bootstrap_key_expires','${expires}') ON CONFLICT(state_key) DO UPDATE SET state_value=excluded.state_value;`;

// Use --file instead of --command so multiline SQL and Windows shells behave consistently.
const tempDir = 'migration';
const tempSql = `${tempDir}/bootstrap-key.sql`;
mkdirSync(tempDir, { recursive: true });
writeFileSync(tempSql, sql, { mode: 0o600 });

let result;
if (process.platform === 'win32') {
  const command = `npx wrangler d1 execute ${database} --config cloudflare/wrangler.toml --remote --file ${tempSql}`;
  result = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command], { stdio: 'inherit' });
} else {
  result = spawnSync('npx', ['wrangler', 'd1', 'execute', database, '--config', 'cloudflare/wrangler.toml', '--remote', '--file', tempSql], { stdio: 'inherit' });
}

try { unlinkSync(tempSql); } catch {}
if (result.error) throw result.error;
if (result.status !== 0) throw new Error('Kunci tidak dipasang. Periksa login Wrangler dan nama database, lalu ulangi.');

console.log('\nKUNCI BOOTSTRAP (berlaku 30 menit, satu kali):');
console.log(key);
console.log('\nSimpan sementara secara pribadi. Jangan masukkan kunci ini ke GitHub atau chat grup.');
