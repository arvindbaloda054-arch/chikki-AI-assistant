import os from 'node:os';
import process from 'node:process';
import { spawn } from 'node:child_process';

const serverUrl = (process.env.CHIKKI_SERVER_URL || '').replace(/\/$/, '');
const token = (process.env.CHIKKI_PC_AGENT_TOKEN || '').trim();
const pollMs = Math.max(2000, Number(process.env.CHIKKI_PC_POLL_MS || 4000));

if (!serverUrl || !token) {
  console.error('Set CHIKKI_SERVER_URL and CHIKKI_PC_AGENT_TOKEN before starting the Chikki PC agent.');
  process.exit(1);
}

function run(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'ignore', windowsHide: true });
    child.once('close', (code) => resolve(code === 0));
    child.once('error', () => resolve(false));
  });
}

function safeHttpUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

async function execute(command) {
  if (command.action === 'open_url') {
    const url = safeHttpUrl(command.url);
    if (!url) return false;
    if (process.platform === 'win32') return run('cmd.exe', ['/c', 'start', '', url]);
    if (process.platform === 'darwin') return run('open', [url]);
    return run('xdg-open', [url]);
  }

  if (command.action === 'lock_screen') {
    if (process.platform === 'win32') return run('rundll32.exe', ['user32.dll,LockWorkStation']);
    if (process.platform === 'darwin') return run('/System/Library/CoreServices/Menu Extras/User.menu/Contents/Resources/CGSession', ['-suspend']);
    return run('loginctl', ['lock-session']);
  }

  return false;
}

async function poll() {
  try {
    const response = await fetch(`${serverUrl}/api/pc/commands`, {
      headers: { 'X-Chikki-PC-Token': token },
    });
    if (!response.ok) throw new Error(`poll failed: ${response.status}`);
    const payload = await response.json();
    for (const command of Array.isArray(payload.commands) ? payload.commands : []) {
      const ok = await execute(command);
      console.log(`[Chikki PC] ${command.action}: ${ok ? 'done' : 'rejected'}`);
    }
  } catch (error) {
    console.error(`[Chikki PC] ${error instanceof Error ? error.message : 'connection failed'}`);
  }
}

console.log(`[Chikki PC] Agent online on ${os.platform()} ${os.arch()}. Polling ${serverUrl}`);
await poll();
setInterval(() => void poll(), pollMs);
