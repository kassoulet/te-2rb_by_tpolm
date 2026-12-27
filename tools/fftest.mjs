// node tools/fftest.mjs [URL]: the player in headless, muted snap Firefox (WebDriver BiDi). Without URL it serves web/ itself.
// 1. while playing, at one time per scene (or more): different pictures per second against screen refreshes per second, ms per refresh; 2. paused seeks: the canvas must equal the
// node picture byte for byte (the seek times jump back and forth), with the time each took; 3. pause holds the picture and the time. Exit 1 if anything fails.
import {spawn} from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import http from 'http'; import {fileURLToPath} from 'url';
import {frame, NATIVE, TICK_HZ} from '../web/js/scenes_2d.js';
const PORT = +(process.env.PORT || 9401), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../web');
let url = process.argv[2], server;
if (!url) {
  const T = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.css': 'text/css'};
  server = http.createServer((q, a) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) { a.writeHead(404); return a.end(); } a.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(a); });
  await new Promise((r) => server.listen(PORT + 1, '127.0.0.1', r)); url = `http://127.0.0.1:${PORT + 1}/`;
}
const prof = path.join(os.homedir(), 'snap/firefox/common/te2rb-test'); fs.rmSync(prof, {recursive: true, force: true}); fs.mkdirSync(prof, {recursive: true});
fs.writeFileSync(prof + '/user.js', ['media.volume_scale", "0.0"', 'media.autoplay.default", 0', 'media.autoplay.blocking_policy", 0', 'browser.shell.checkDefaultBrowser", false', 'datareporting.policy.dataSubmissionEnabled", false'].map((l) => `user_pref("${l});\n`).join(''));
const ff = spawn('firefox', ['--headless', '--no-remote', '--profile', prof, '--remote-debugging-port=' + PORT, '--width=1100', '--height=900'], {stdio: 'ignore', detached: true});
const stop = async (c) => { try { process.kill(-ff.pid, 'SIGTERM'); } catch {} await sleep(1500); try { process.kill(-ff.pid, 'SIGKILL'); } catch {} fs.rmSync(prof, {recursive: true, force: true, maxRetries: 5}); server?.close(); process.exit(c); };
let ws; for (let i = 0; i < 100 && !ws; i++) { await sleep(300); try { const s = new WebSocket(`ws://127.0.0.1:${PORT}/session`); await new Promise((a, b) => { s.onopen = a; s.onerror = b; }); ws = s; } catch {} }
if (!ws) { console.log('no firefox'); await stop(1); }
let id = 0, bad = 0; const P = new Map(), logs = [];
ws.onmessage = ({data}) => { const m = JSON.parse(data); if (P.has(m.id)) { P.get(m.id)(m); P.delete(m.id); } else if (m.method === 'log.entryAdded' && m.params.level === 'error') logs.push(m.params.text); };
const send = (method, params = {}) => new Promise((r) => { P.set(++id, r); ws.send(JSON.stringify({id, method, params})); });
const check = (ok, text) => { console.log(ok ? 'ok  ' : 'FAIL', text); if (!ok) bad++; };
const HASH = 'const hash = (d, s) => { let h = 0; for (let i = 0; i < d.length; i += s) h = Math.imul(h ^ d[i], 16777619) + 1 | 0; return h; };';
const hash = new Function(HASH + 'return hash')();
try {
  await send('session.new', {capabilities: {}}); await send('session.subscribe', {events: ['log.entryAdded']});
  const context = (await send('browsingContext.getTree')).result.contexts[0].context;
  const run = async (c) => { const m = await send('script.evaluate', {expression: `(async()=>JSON.stringify(await (${c})))()`, target: {context}, awaitPromise: true, userActivation: true}); if (m.type === 'error' || m.result.type === 'exception') throw Error(m.message || m.result.exceptionDetails.text); const v = m.result.result.value; return v === undefined ? v : JSON.parse(v); };
  await send('browsingContext.navigate', {context, url, wait: 'complete'});
  for (let i = 0; i < 200 && !(await run('window.demoReady===true')); i++) await sleep(200);
  await run(`(()=>{${HASH} window.hash=hash; window.puts=0; const o=CanvasRenderingContext2D.prototype.putImageData; CanvasRenderingContext2D.prototype.putImageData=function(...a){ if(this.canvas.id==='c'){window.puts++;window.last=hash(new Uint32Array(a[0].data.buffer),1);} return o.apply(this,a); };})()`);
  const setT = (t) => `(()=>{const s=document.getElementById('seek');s.value=${Math.round(t * 10)};s.oninput();s.onchange();})()`, time = () => run("document.getElementById('tm').textContent");
  await run("document.getElementById('pp').click()"); await sleep(3000);
  console.log('load average', os.loadavg().map((x) => x.toFixed(1)).join(' '));
  // (not 177 s: ticks 10767..10776 are the same picture ten times, in the node pictures too)
  for (const t of [3, 20, 48, 60, 90, 120, 145, 170, 174, 210, 230, 250, 258, 270, 285]) {
    await run(setT(t)); await sleep(1500);
    const r = await run(`(async()=>{let p,n=0,f=0,w=0,b;const a=performance.now();b=a;while(performance.now()-a<2500){await new Promise(requestAnimationFrame);const c=performance.now();w=Math.max(w,c-b);b=c;f++;if(window.last!==p)n++;p=window.last}const s=(performance.now()-a)/1000;return{refresh:+(f/s).toFixed(1),pictures:+(n/s).toFixed(1),worst:Math.round(w)}})()`);
    check(r.pictures > 0.93 * Math.min(r.refresh, TICK_HZ) && r.refresh > 55, `playing at ${t} s: ${r.pictures} different pictures/s, ${r.refresh} refreshes/s, longest gap ${r.worst} ms`);
  }
  // 59.94 ticks on a 60 Hz screen: one refresh in 1001 has to repeat a picture. More repeats, or ticks left out, mean that the clock is unsteady where the two rates meet
  await run(setT(62)); await sleep(1500);
  { const {n, seconds, pictures} = await run(`(async()=>{let n=0,p,k=0;const a=performance.now();while(performance.now()-a<35000){await new Promise(requestAnimationFrame);n++;if(window.last!==p){k++;p=window.last}}return{n,seconds:(performance.now()-a)/1000,pictures:k}})()`), due = seconds * TICK_HZ;
    check(pictures > due - 10, `35 s without a jump (from 1:03): ${n} refreshes, ${pictures} different pictures of ${due.toFixed(0)}`); }
  await run("document.getElementById('pp').click()"); await sleep(400);
  const p0 = await run('window.puts'), t0 = await time(); await sleep(1200); check(p0 === await run('window.puts') && t0 === await time(), `pause holds the picture and the time (${t0})`);
  for (const t of [2, 20, 42.2, 45, 57.5, 100, 85.3, 110, 160, 140.7, 175, 210.4, 240, 226.5, 258.3, 268, 300.2, 280, 305, 0.5, 150]) {
    const ms = await run(`(async()=>{const n=window.puts,a=performance.now();${setT(t)};while(window.puts===n&&performance.now()-a<15000)await new Promise(r=>setTimeout(r,4));return Math.round(performance.now()-a)})()`);
    await sleep(100);
    const h = await run("hash(document.getElementById('c').getContext('2d').getImageData(0,0,640,480).data,4)"), n = NATIVE.at(Math.round(t * 10) / 10);
    check(h === hash(await frame(NATIVE, n), 1), `paused seek to ${t} s (picture ${n}) = node picture, ${ms} ms`);
  }
  await run(setT(305.5)); await run("document.getElementById('pp').click()"); const label = () => run("document.getElementById('pp').textContent");
  let stopped = false; for (let i = 0; i < 80 && !stopped; i++) { await sleep(100); stopped = await label() === 'Play'; }
  check(stopped && await time() === '5:07 / 5:07', `stops at the end (${await time()})`);
  await run("document.getElementById('pp').click()"); await sleep(2500); const again = await time(); check(await label() === 'Pause' && /^0:0[1-3] /.test(again), `Play at the end starts again (${again})`);
  check(!logs.length, `console errors: ${logs.length} ${logs.slice(0, 3).join(' | ').slice(0, 300)}`);
} catch (e) { console.log('FAILED', e.message); bad++; }
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); await stop(bad ? 1 : 0);
