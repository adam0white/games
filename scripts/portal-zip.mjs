// Builds a copy of one experiment that runs on another site (itch.io, Newgrounds, a portal): a folder with index.html at
// its root, and a zip of it. The copy asks this site for nothing.
//
//   node scripts/portal-zip.mjs lantern                 dist/portal/lantern-itch/ and dist/portal/lantern-itch.zip
//   node scripts/portal-zip.mjs lantern --portal=strict  for a portal that allows no links out (the page then offers none)
//   node scripts/portal-zip.mjs lantern --no-zip          the folder only
//
// What it does: copies experiments/<slug>/ (code and pictures only) to the root and experiments/kit/*.js to kit/, rewrites
// the '../kit/' imports to match, drops the tester notes script, the canonical link, the web app manifest and this site's icons, and sets
// window.PORTAL before the page's first module script (inline or loaded by src; modules run in order).
// The page and kit/lab.js read window.PORTAL and switch off everything that needs this site (docs/publishing.md).
// It fails when a relative import in the copy points at a file that is not there, or when an address of this site's
// services (/lab-api/, /notes/, /lab/api/) is left in index.html outside the code PORTAL switches off. Files of a kind
// it does not copy (for example Unity's .unityweb) are listed as left out: such a copy will not run.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KEEP = new Set(['.html', '.js', '.css', '.json', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.mp3', '.ogg', '.wav', '.woff2', '.glb', '.ktx2', '.txt', '.gz']); // .gz: Sky Kitchen's .glb.gz models, which art.js asks for first
const SKIP = /(^|\/)(NOTES\.md|share\.jpg|manifest\.webmanifest|bots\.mjs|.*\.mjs|.*\.test\.js|check)(\/|$)/;
export const PORTALS = ['itch', 'strict'];

function files(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const at = join(dir, e.name);
    return e.isDirectory() ? files(at, base) : [relative(base, at)];
  });
}

// The imports of a module or page: static, dynamic and <script src>. Good enough for this repo's hand-written modules.
export function imports(text) {
  const out = []; text = text.replace(/^\s*\/\/.*$/gm, ''); // a comment line may show an import as an example
  for (const m of text.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)(['"])(\.{1,2}\/[^'"]+)\1/g)) out.push(m[2]);
  for (const m of text.matchAll(/<script[^>]*\ssrc=(['"])([^'"]+)\1/g)) out.push(m[2]);
  return out;
}

const gardenVendor = 'vendor/r187';

// The root tests run before dependency installation. Match Ant's quoted imports (including
// side effects, re-exports and dynamic imports), consuming comments and strings as whole tokens.
const commentOrString = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/;
const modulePath = /((?<![.\w$])(?:import(?:\s*\()?|(?:import|export)[\w$*,{}\s]+?\bfrom)\s*)(["'`])(\.{1,2}\/[^"'`\n]+)\2/;
const jsTokens = new RegExp(commentOrString.source + '|' + modulePath.source, 'g');

function antPaths(text, file, visit) {
  const js = code => code.replace(jsTokens, (all, prefix, quote, spec) =>
    prefix ? prefix + quote + visit(spec) + quote : all);
  if (file.endsWith('.js')) return js(text);

  // Consume comments, script/style bodies and complete tags so example markup stays intact.
  const tags = /<!--[\s\S]*?-->|(<(script|style)\b[^>]*>)([\s\S]*?)(<\/\2>)|<[a-z][\w:-]*(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
  return text.replace(tags, (all, opening, name, code, close) => {
    const script = name?.toLowerCase() === 'script';
    if (!script && !/^<link\s/i.test(all)) return all;
    const tag = opening || all;
    const attrs = new Map();
    for (const m of tag.matchAll(/\s([\w:-]+)\s*=\s*(["'])(.*?)\2/gisd)) {
      attrs.set(m[1].toLowerCase(), { value: m[3], range: m.indices[3] });
    }
    if (script) {
      if (attrs.get('type')?.value.toLowerCase() !== 'module') return all;
      if (!attrs.has('src')) return tag + js(code) + close;
    } else if (!/(^|\s)(?:module)?preload(\s|$)/i.test(attrs.get('rel')?.value || '')) return all;
    const attr = attrs.get(script ? 'src' : 'href');
    if (!attr) return all;
    const [start, end] = attr.range;
    return all.slice(0, start) + visit(attr.value) + all.slice(end);
  });
}

// The portal has neither the site's language request service nor its games menu.
function antKit(file, text) {
  if (file === 'home.js') return 'export function hubLink() { return null; }\n';
  if (file === 'lang.js') {
    // Keep the site's real EN/TR labels and globe. Drop the community import and the request form.
    const labels = text.match(/^export const NAMES\b.*?^export function langLabel\b.*?^}/ms);
    if (!labels) throw new Error('cannot isolate the language switch in kit/lang.js');
    return labels[0] + '\nexport function langAsk() { return { relabel() {} }; }\n';
  }
  // PORTAL already disables recording. Omit the endpoint from the code and its header comment.
  if (file === 'lab.js') return text.replaceAll('https://human.adamwhite.work/lab/api/linked', '');
  return text;
}

function checkStrictAnt(out) {
  for (const file of files(out)) {
    let text = readFileSync(join(out, file), 'latin1');
    // The sole exception identifies the XHTML namespace for DOM creation in Three.js.
    if (file === `${gardenVendor}/three.core.js`) {
      text = text.replace('document.createElementNS("http://www.w3.org/1999/xhtml",', '');
    }
    if (/:\/\/|[a-z]:\\\/\\\/|(?<!\\)\/\/[\w\[]/i.test(text)) throw new Error(`external URL in ${file}`);
  }
}

export function build({ slug, portal = 'itch', root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'dist', 'portal', `${slug}-${portal}`) }) {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) throw new Error(`not an experiment name: ${slug}`);
  if (!PORTALS.includes(portal)) throw new Error(`portal must be one of ${PORTALS.join(', ')}`);
  const from = join(root, 'experiments', slug), kit = join(root, 'experiments', 'kit');
  if (!existsSync(join(from, 'index.html'))) throw new Error(`no experiments/${slug}/index.html`);
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  const copied = [], dropped = [];
  // Ant Promotion shares Kitchen's Three.js on the site. Keep Garden's modules together in the copy.
  const ant = slug === 'ant-promotion';
  const paths = new Map();
  const sharedThree = ant || slug === 'exile';
  if (sharedThree) {
    mkdirSync(join(out, gardenVendor), { recursive: true });
    for (const name of ['three.module.js', 'three.core.js', 'BufferGeometryUtils.js', 'three-LICENSE.txt']) {
      const file = join(gardenVendor, name);
      cpSync(join(root, 'experiments', 'kitchen', file), join(out, file));
      copied.push(file);
    }
  }
  for (const f of files(from)) {
    if (SKIP.test(f)) continue;
    if (!KEEP.has(extname(f))) { if (!/\.(md|mjs)$/.test(f) && basename(f) !== '_headers') dropped.push(f); continue; }
    const depth = f.split('/').length - 1; // modes/race.js is one folder down: its '../../kit/' becomes '../kit/'
    let body = readFileSync(join(from, f));
    if (['.html', '.js'].includes(extname(f))) {
      let text = body.toString('utf8');
      const up = '../'.repeat(depth + 1), local = '../'.repeat(depth) || './';
      if (!ant) text = text.replaceAll(up + 'kit/', local + 'kit/');
      if (slug === 'exile') text = text.replaceAll(up + 'kitchen/' + gardenVendor + '/', local + gardenVendor + '/');
      if (f === 'index.html') {
        // The live URL and share.jpg are outside the archive.
        if (ant) text = text.replace(/^<meta property="og:(?:url|image\b)[^>]*>\n?/gm, '');
        text = text.replace(/^<script src="\/notes\/button\.js"[^>]*><\/script>\n?/m, '');
        // Before the first module script, inline (Lantern) or loaded by src (Sky Kitchen, Cinderhill): modules run in order.
        const first = text.search(/<script type="module"[\s>]/);
        if (first < 0) throw new Error('index.html has no module script to set PORTAL before');
        text = `${text.slice(0, first)}<script>window.PORTAL = ${JSON.stringify(portal)};</script>\n${text.slice(first)}`;
        text = text.replace(/^<link rel="canonical"[^>]*>\n?/m, '');
        text = text.replace(/^<link rel="manifest"[^>]*>\n?/m, ''); // the web app manifest names this site's addresses (/lantern/?src=home); a copy is no app
        // This site's icons are not in the copy and go; a game's own icon (/<slug>/...) is in it and becomes relative.
        text = text.replace(/^(<link rel="(?:icon|apple-touch-icon)" href=")\/([^"]*)("[^>]*>)\n?/gm, (line, a, path, b) =>
          path.startsWith(`${slug}/`) && existsSync(join(from, path.slice(slug.length + 1))) ? `${a}./${path.slice(slug.length + 1)}${b}\n` : '');
      }
      // A game's other pages (Cinderhill's painter and colony) load the recorder too, so each one says where it runs.
      if (f !== 'index.html' && extname(f) === '.html') {
        text = text.replace(/^<script src="\/notes\/button\.js"[^>]*><\/script>\n?/m, '');
        const first = text.search(/<script[\s>]/);
        if (first >= 0) text = `${text.slice(0, first)}<script>window.PORTAL = ${JSON.stringify(portal)};</script>\n${text.slice(first)}`;
      }
      if (ant) {
        const specs = [];
        text = antPaths(text, f, spec => {
          if (spec.startsWith(up + 'kit/') || spec.startsWith(up + 'kitchen/' + gardenVendor + '/')) {
            spec = local + spec.slice(up.length).replace(/^kitchen\//, '');
          }
          specs.push(spec);
          return spec;
        });
        paths.set(f, specs);
      }
      body = Buffer.from(text);
    }
    mkdirSync(dirname(join(out, f)), { recursive: true }); writeFileSync(join(out, f), body); copied.push(f);
  }
  // kit/move-page.js is this site's host-move page: no game imports it, and it reads the site's catalog and account page.
  if (!ant) {
    for (const f of readdirSync(kit)) {
      if (extname(f) !== '.js' || f === 'move-page.js') continue;
      mkdirSync(join(out, 'kit'), { recursive: true });
      cpSync(join(kit, f), join(out, 'kit', f));
      copied.push(`kit/${f}`);
    }
  }
  // Every relative import must land on a file in the copy, and none may climb out of it.
  const missing = [];
  for (const f of copied) {
    if (!['.html', '.js'].includes(extname(f))) continue;
    for (const spec of paths.get(f) ?? imports(readFileSync(join(out, f), 'utf8'))) {
      if (/^(https?:)?\/\//.test(spec)) { missing.push(`${f}: ${spec} (another site)`); continue; }
      if (spec.startsWith('/')) { missing.push(`${f}: ${spec} (this site's root)`); continue; }
      const to = resolve(dirname(join(out, f)), spec.split(/[?#]/)[0]);
      const path = relative(out, to);
      // Ant takes only the kit modules it imports. The loop also visits each newly copied dependency.
      if (ant && /^kit\/[\w-]+\.js$/.test(path) && !existsSync(to) && existsSync(join(kit, basename(path)))) {
        mkdirSync(dirname(to), { recursive: true });
        writeFileSync(to, antKit(basename(path), readFileSync(join(kit, basename(path)), 'utf8')));
        copied.push(path);
      }
      if (path.startsWith('..') || !existsSync(to)) missing.push(`${f}: ${spec}`);
    }
  }
  if (ant && portal === 'strict') checkStrictAnt(out);
  if (missing.length) throw new Error(`the copy would not load:\n  ${missing.join('\n  ')}`);
  const size = copied.reduce((n, f) => n + statSync(join(out, f)).size, 0);
  return { out, files: copied.length, size, dropped };
}

export function zip(out) {
  const file = `${out}.zip`; rmSync(file, { force: true });
  execFileSync('zip', ['-q', '-r', '-X', file, '.'], { cwd: out });
  return { file, size: statSync(file).size };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), slug = args.find(a => !a.startsWith('--'));
  const portal = (args.find(a => a.startsWith('--portal=')) ?? '--portal=itch').slice(9);
  if (!slug) { console.error('usage: node scripts/portal-zip.mjs <experiment> [--portal=itch|strict] [--no-zip]'); process.exit(2); }
  const made = build({ slug, portal });
  console.log(`${relative(process.cwd(), made.out)}: ${made.files} files, ${(made.size / 1024).toFixed(0)} KB`);
  if (made.dropped.length) console.warn(`left out (a kind this script does not copy; the copy may not run):\n  ${made.dropped.join('\n  ')}`);
  if (!args.includes('--no-zip')) { const z = zip(made.out); console.log(`${relative(process.cwd(), z.file)}: ${(z.size / 1024).toFixed(0)} KB`); }
}
