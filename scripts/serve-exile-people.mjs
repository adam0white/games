// A loopback-only, in-memory override of Exile's actual client and host.
// Build once so an active session cannot straddle changes to the checkout.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sheet } from '../experiments/exile/hf/people-screen-check.mjs';
import { build, swap } from '../experiments/exile/hf/people-build-check.mjs';

const root = resolve(import.meta.dirname, '../experiments/exile');
const read = file => readFile(join(root, file), 'utf8');

function main(text) {
  let code = swap(text, "import { lab } from '../../kit/lab.js';",
    "import { trial } from '../hf/people-ui-check.mjs'; const lab=()=>({event(){},notice(){},toggle(){},start(){},end(){}});");
  code = swap(code, 'const w=createWorld({seed:87201});', 'const w=createWorld({seed:TRIAL_CREW?11:87201});');
  code = swap(code, "const invited=window.PORTAL?'':inviteCode(location.href);", "const invited='';");
  code = swap(code, "    homePlay('exile');", '');
  code = swap(code, 'const enabled=()=>playing&&', 'const enabled=()=>playing&&!trial.hold&&');
  code = swap(code, 'function menu(){', 'function menu(){if(trial.hold)return;');
  code = swap(code, "case 'exit':leave();break;", "case 'exit':trial.quit();break;");
  code = swap(code, '  if(playing)step(now,dt);', '  if(playing&&!trial.hold)step(now,dt);');
  code = swap(code, "  el('loading').hidden=true;", `  el('loading').hidden=true;
  el('opening').hidden=true;el('opening').inert=true;
  trial.connect({
    notify,
    silence:()=>{control.clear();control.align(app.p.yaw);},
    show(w){
      if(!playing){
        app.solo={act:trial.act,save:trial.save,close(){},step(packet,dt){
          elapsed+=dt;
          const ticks=Math.floor(elapsed*HZ);
          if(ticks){trial.move(Math.min(5,ticks),packet);elapsed-=ticks/HZ;}
        }};
        audio.unlock();play(w,'p1',null);
      }
      else {app.w=w;app.p=w.players.p1;}
    }
  });`);
  return code;
}

function folio(text) {
  let code = swap(text, 'Household files', 'Local trial save');
  code = swap(code, 'This household saves on this device. Export a copy to keep a separate backup.',
    'This trial and its previous checkpoint stay in this browser.');
  code = swap(code, "+btn('export','Export file',{icon:'book'})", '');
  return code;
}

export async function serve(port = 4624, workshops = false) {
  const [page, client, worker, tape] = await Promise.all([
    read('index.html'),
    build("import '../frontier/main.js';", { main, folio }, workshops),
    build("import './people-worker-check.mjs';", null, workshops),
    build(workshops ? "export { workshopRecording as recording } from './people-case-check.mjs';" :
      "export { recording } from './people-events-check.mjs';"),
  ]);
  let html = swap(page, '<script type="module" src="../kit/took.js"></script>',
    '<link rel="stylesheet" href="/people/screen.css">');
  html = swap(html, '<title>Exile · The Medieval Hunt</title>', workshops ? '<title>One crown · Exile</title>' : '<title>Eight lives · Exile</title>');
  const files = new Map();
  const put = (name, type, body) => files.set(name, { body, type: type + '; charset=utf-8' });
  put('/exile/', 'text/html', html);
  put('/exile/frontier/loading.js', 'text/javascript', await read('frontier/loading.js'));
  put('/exile/frontier/main.js', 'text/javascript', client);
  put('/people/session.js', 'text/javascript', worker);
  put('/people/recording.js', 'text/javascript', tape);
  put('/people/screen.css', 'text/css', sheet);
  put('/exile/frontier/mark.svg', 'image/svg+xml', await read('frontier/mark.svg'));
  put('/all/mark.svg', 'image/svg+xml', await read('../all/mark.svg'));
  for (const file of ['style', 'learning', 'folio', 'hud', 'survival-warning']) {
    put('/exile/frontier/' + file + '.css', 'text/css', await read('frontier/' + file + '.css'));
  }
  const server = createServer((req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    const file = files.get(req.url.split('?')[0]);
    if (req.headers.host !== host || !['GET', 'HEAD'].includes(req.method) || !file) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': file.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; connect-src 'none'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    }).end(file.body);
  });
  await new Promise((ready, fail) => server.on('error', fail).listen(port, '127.0.0.1', ready));
  return { server, url: 'http://127.0.0.1:' + server.address().port + '/exile/', workerBytes: Buffer.byteLength(worker) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values } = parseArgs({ options: { port: { type: 'string' }, workshops: { type: 'boolean' } } });
  const { url, workerBytes } = await serve(Number(values.port ?? (values.workshops ? 4626 : 4624)), !!values.workshops);
  console.log(url + ' · worker ' + workerBytes + ' bytes · PID ' + process.pid);
}
