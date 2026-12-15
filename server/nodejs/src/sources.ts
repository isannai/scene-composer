// 소스 폴더 목록. 처음에는 .env 의 ART_DIR (; 로 여러 개), 화면에서 추가·삭제하면 DATA_DIR/sources.json 에 저장
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.ts';
import { httpError } from './errors.ts';

export interface Source { id: string; path: string; alias?: string }

const FILE = path.join(DATA_DIR, 'sources.json');

export function getSources(): Source[] {
  if (fs.existsSync(FILE)) {
    try { const l = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (Array.isArray(l) && l.length) return l; } catch { /* 깨졌으면 .env 로 */ }
  }
  return fromEnv();
}
function fromEnv(): Source[] {
  const env = (process.env.ART_DIR || '../../../hardcore/docs/art').split(';').map(s => s.trim()).filter(Boolean);
  return env.map((p, i) => ({ id: i ? 's' + (i + 1) : 'main', path: path.resolve(p) }));
}
const save = (l: Source[]) => fs.writeFileSync(FILE, JSON.stringify(l, null, 2) + '\n', 'utf8');

export function addSource(p: string, alias?: string): Source[] {
  const raw = String(p || '').trim().replace(/^"|"$/g, '');
  if (!raw) throw httpError(400, 'PATH_REQUIRED', 'Folder path is required');
  const abs = path.resolve(raw);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) throw httpError(404, 'FOLDER_NOT_FOUND', 'Folder not found: ' + abs, { path: abs });
  const l = getSources();
  if (l.some(s => path.resolve(s.path).toLowerCase() === abs.toLowerCase())) throw httpError(409, 'SOURCE_EXISTS', 'Source folder already added: ' + abs, { path: abs });
  let n = 2; while (l.some(s => s.id === 's' + n)) n++;
  const a = String(alias || '').trim().slice(0, 40);
  l.push({ id: 's' + n, path: abs, ...(a && a !== path.basename(abs) ? { alias: a } : {}) }); save(l);
  return l;
}

export function removeSource(id: string): Source[] {
  const l = getSources();
  if (!l.some(s => s.id === id)) throw httpError(404, 'SOURCE_NOT_FOUND', 'Source folder not found: ' + id, { id });
  if (l.length <= 1) throw httpError(400, 'LAST_SOURCE', 'At least one source folder is required');
  const r = l.filter(s => s.id !== id);
  // .env 목록과 같아지면 저장 파일을 지워 .env(ART_DIR) 를 다시 따르게 함
  const env = fromEnv();
  if (!r.some(s => s.alias) && env.length === r.length && env.every((e, i) => e.id === r[i].id && e.path.toLowerCase() === path.resolve(r[i].path).toLowerCase())) fs.rmSync(FILE, { force: true });
  else save(r);
  return r;
}

/** 별칭(리소스 목록 맨 위에 보이는 이름) 바꾸기. 비우면 폴더 이름 */
export function setAlias(id: string, alias: string): Source[] {
  const l = getSources(), s = l.find(x => x.id === id);
  if (!s) throw httpError(404, 'SOURCE_NOT_FOUND', 'Source folder not found: ' + id, { id });
  const a = String(alias || '').trim().slice(0, 40);
  if (a) s.alias = a; else delete s.alias;
  save(l); return l;
}

/** 폴더 고르기용: 그 경로의 하위 폴더 이름만 (파일은 안 보냄). 경로가 비면 드라이브 목록(Windows) 또는 / */
export function listDirs(p: string): { path: string; parent: string | null; dirs: string[] } {
  const raw = String(p || '').trim();
  if (!raw) {
    if (process.platform === 'win32') {
      const drives = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => c + ':/').filter(d => { try { return fs.existsSync(d); } catch { return false; } });
      return { path: '', parent: null, dirs: drives };
    }
    p = '/';
  }
  const abs = path.resolve(raw || p);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) throw httpError(404, 'FOLDER_NOT_FOUND', 'Folder not found: ' + abs, { path: abs });
  let dirs: string[] = [];
  try { dirs = fs.readdirSync(abs, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('$')).map(d => d.name).sort((a, b) => a.localeCompare(b)); } catch { /* 권한 없음 */ }
  const up = path.dirname(abs);
  return { path: abs.replace(/\\/g, '/'), parent: up === abs ? (process.platform === 'win32' ? '' : null) : up.replace(/\\/g, '/'), dirs };
}

export const sourceRoot = (id: string) => { const s = getSources().find(x => x.id === id); if (!s) throw httpError(404, 'SOURCE_NOT_FOUND', 'Source folder not found: ' + id, { id }); return s.path; };

/** Windows 폴더 선택 창을 서버 컴퓨터에 띄우고 고른 경로를 돌려줌 (취소하면 null). 서버와 화면이 같은 컴퓨터일 때 씀.
 *  한 번에 하나만 띄우고, 브라우저 뒤에 숨지 않게 맨 앞으로 올림 */
let picking: import('node:child_process').ChildProcess | null = null;
export function cancelPick() { if (picking) { picking.kill(); picking = null; } }
export async function pickFolderNative(start: string, title = 'Select a source folder'): Promise<string | null> {
  if (process.platform !== 'win32') throw httpError(501, 'PICKER_UNSUPPORTED', 'Native folder dialog is only available on Windows');
  if (picking) throw httpError(409, 'PICKER_BUSY', 'A folder dialog is already open');
  const { execFile } = await import('node:child_process');
  const ps = `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System; using System.Runtime.InteropServices;
public class Fg {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
}
"@
# Show an invisible topmost window and put the dialog on it (one Alt tap lifts the Windows rule that blocks background apps from taking focus)
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true; $owner.ShowInTaskbar = $false; $owner.FormBorderStyle = 'None'; $owner.Opacity = 0
$owner.StartPosition = 'CenterScreen'; $owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.Show()
[Fg]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero); [Fg]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
[void][Fg]::SetForegroundWindow($owner.Handle); $owner.Activate()
$d = New-Object System.Windows.Forms.FolderBrowserDialog
$d.Description = $env:SC_TITLE
$d.ShowNewFolderButton = $false
if ($env:SC_START -and (Test-Path $env:SC_START)) { $d.SelectedPath = $env:SC_START }
if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.SelectedPath) }
$owner.Close(); $owner.Dispose()`;
  const enc = Buffer.from(ps, 'utf16le').toString('base64');
  return new Promise((ok, fail) => {
    picking = execFile('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc],
      { env: { ...process.env, SC_START: start ? path.resolve(start) : '', SC_TITLE: String(title).slice(0, 200) }, timeout: 10 * 60 * 1000, windowsHide: true, encoding: 'utf8' },
      (err, out) => {
        picking = null;
        const p = String(out || '').trim();
        if (err && !p) return err.killed || err.signal ? ok(null) : fail(httpError(500, 'PICKER_FAILED', 'Could not open the folder dialog: ' + err.message));
        ok(p ? p.replace(/\\/g, '/') : null);
      });
  });
}
