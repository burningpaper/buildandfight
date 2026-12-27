import { execFileSync } from 'node:child_process';
import os from 'node:os';

type Interfaces = ReturnType<typeof os.networkInterfaces>;

/**
 * Every IPv4 address another device on the Wi-Fi could reach, with Wi-Fi
 * (en0 on a Mac) first because that is almost always the one the iPad sees.
 */
export function lanAddresses(interfaces: Interfaces): string[] {
  const found: { name: string; address: string }[] = [];
  for (const [name, entries] of Object.entries(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) found.push({ name, address: entry.address });
    }
  }
  found.sort((a, b) => Number(b.name === 'en0') - Number(a.name === 'en0'));
  return found.map((f) => f.address);
}

/**
 * The Bonjour name Apple devices can open, like `kitchen-mac.local`.
 * macOS keeps it separately from the hostname, so ask `scutil` first.
 */
export function bonjourName(): string | null {
  try {
    if (process.platform === 'darwin') {
      const name = execFileSync('scutil', ['--get', 'LocalHostName'], { encoding: 'utf8' }).trim();
      if (name) return `${name}.local`;
    }
  } catch (error) {
    console.warn('[server] could not read the Bonjour name:', (error as Error).message);
  }
  const host = os.hostname();
  return host ? (host.endsWith('.local') ? host : `${host}.local`) : null;
}
