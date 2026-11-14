#!/usr/bin/env node
// Prints the readable text (and links) of a web page using headless Chrome.
// For pages that refuse plain HTTP clients (403 / bot walls), which many school sites do.
// usage: node scripts/fetch-page.mjs <url> [--links] [--html]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [url, ...flags] = process.argv.slice(2);
if (!/^https?:\/\//.test(url || '')) { console.error('usage: fetch-page.mjs <url> [--links] [--html]'); process.exit(2); }
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'fetch-page-'));
let html = '';
// At most 5 browsers at once across all processes, so parallel researchers do not overload the machine.
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
let slot = null;
for (const start = Date.now(); !slot && Date.now() - start < 240000;) {
  for (let i = 0; i < 5 && !slot; i++) {
    const dir = path.join(os.tmpdir(), `fetch-page-slot-${i}`);
    try { fs.mkdirSync(dir); slot = dir; }
    catch { try { if (Date.now() - fs.statSync(dir).mtimeMs > 90000) fs.rmdirSync(dir); } catch {} }
  }
  if (!slot) sleep(500);
}
try {
  html = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`,
    '--user-agent=Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    '--virtual-time-budget=12000', '--dump-dom', url], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] });
} catch (e) { console.error('fetch failed: ' + (e.message || e).toString().split('\n')[0]); process.exitCode = 1; }
finally { if (slot) fs.rmSync(slot, { recursive: true, force: true }); fs.rmSync(profile, { recursive: true, force: true }); }
if (flags.includes('--html')) { process.stdout.write(html); process.exit(); }
const links = [];
const text = html
  .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<a\b[^>]*href="([^"#][^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (m, h, t) => { const label = t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); if (label) links.push(`${label} -> ${h}`); return ` ${label} `; })
  .replace(/<\/(p|div|li|tr|h[1-6]|section|article|td|th|br)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
console.log(text);
if (flags.includes('--links')) console.log('\n--- LINKS ---\n' + [...new Set(links)].join('\n'));
