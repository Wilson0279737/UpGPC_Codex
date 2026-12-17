import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { newSettings } from './sync.mjs';

export const folder = join(process.env.LOCALAPPDATA, 'UpgradeGamingPCs', 'Inventory', 'data');
export const feedPath = join(folder, 'facebook.json');

export async function save(name, value) {
  const file = join(folder, name);
  await writeFile(file + '.tmp', value, { mode: 0o600 });
  await rename(file + '.tmp', file);
}

async function load(name, fallback) {
  try { return await readFile(join(folder, name), 'utf8'); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return fallback;
  }
}

// Windows DPAPI is scoped to the interactive account. Use stdin/stdout only.
// A damaged file must never silently regenerate the site's signing keys.
function dpapi(operation, base64) {
  const command = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Security',
    '$bytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())',
    '$result = [Security.Cryptography.ProtectedData]::' + operation + '($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::Out.Write([Convert]::ToBase64String($result))',
  ].join('; ');
  const ps = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const encoded = execFileSync(ps, ['-NoProfile', '-NonInteractive', '-Command', command], {
    input: base64, timeout: 15000, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], encoding: 'utf8',
  });
  if (!encoded) throw new Error('Windows credential storage unavailable');
  return encoded;
}

export function saveSettings(value) {
  return save('settings.dpapi', dpapi('Protect', Buffer.from(JSON.stringify(value)).toString('base64')));
}

export async function openData() {
  await mkdir(folder, { recursive: true });
  const encrypted = await load('settings.dpapi', null);
  const settings = encrypted === null ? newSettings() : JSON.parse(Buffer.from(dpapi('Unprotect', encrypted), 'base64').toString());
  if (encrypted === null) await saveSettings(settings);
  const cache = JSON.parse(await load('inventory.json', '{"sources":[],"managedFacebookIds":[]}'));
  return { cache, settings };
}
