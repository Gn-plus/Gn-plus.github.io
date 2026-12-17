#!/usr/bin/env node
/* Put a lesson on the site, locked.
     node tools/lesson.mjs add <file.html> --id gn-a1-a2 --title "..." --level A1-A2 [--sub "..."]
     node tools/lesson.mjs remove <id>
     node tools/lesson.mjs list
   The file is compressed and encrypted; the teacher publishes it from the dashboard.
   Running "add" again with the same id makes a new version. */
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { seal } from '../src/crypto.js';

const at = p => new URL('../' + p, import.meta.url);
const box = JSON.parse(readFileSync(at('lessons/inbox.json'), 'utf8'));
const save = () => writeFileSync(at('lessons/inbox.json'), JSON.stringify(box, null, 1) + '\n');
const [cmd, arg, ...rest] = process.argv.slice(2);
const opt = k => { const i = rest.indexOf('--' + k); return i < 0 ? undefined : rest[i + 1]; };

if (cmd === 'list') {
  for (const it of box.items) console.log(`${it.id}  v${it.v}  ${it.level}  ${it.title}`);
} else if (cmd === 'add') {
  const id = opt('id'), old = box.items.find(i => i.id === id);
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(id || '')) throw new Error('--id: small letters, digits and dashes');
  const title = opt('title') ?? old?.title, level = opt('level') ?? old?.level;
  if (!title || !level) throw new Error('--title and --level are needed');
  const html = readFileSync(arg);
  if (!/<\/html>\s*$/i.test(html.toString('utf8'))) throw new Error('not a complete HTML page: ' + arg);
  const v = (old?.v || 0) + 1, file = `lessons/${id}.v${v}.bin`;
  const { bin, eph, wrap } = await seal(new Uint8Array(gzipSync(html, { level: 9 })), box.pub);
  writeFileSync(at(file), bin);
  const item = { id, v, title, sub: opt('sub') ?? old?.sub ?? '', level, file, size: bin.length, eph, wrap };
  box.items = [...box.items.filter(i => i.id !== id), item];
  save();
  /* the version before this one stays: students use it until the teacher publishes the update */
  if (old && old.v > 1 && existsSync(at(`lessons/${id}.v${old.v - 1}.bin`))) rmSync(at(`lessons/${id}.v${old.v - 1}.bin`));
  console.log(`${file}  ${bin.length} bytes`);
} else if (cmd === 'remove') {
  box.items = box.items.filter(i => {
    if (i.id !== arg) return true;
    for (let v = 1; v <= i.v; v++) if (existsSync(at(`lessons/${arg}.v${v}.bin`))) rmSync(at(`lessons/${arg}.v${v}.bin`));
    return false;
  });
  save();
} else {
  console.error('add | remove | list');
  process.exit(1);
}
