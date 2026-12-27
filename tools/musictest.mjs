// node tools/musictest.mjs [URL] [--short] [--pictures] : music against picture (musiclib.mjs says how).
//   URL: a live page instead of web/; WEB=DIR: serve another copy of web/ (e.g. an older version)
//   the jump times are ones where the comparison is sound: at 170.6 s, for one, notes held since before the jump are missing and an exact jump is taken for 13 ms off
//   --short: start, jumps and pause only; --pictures: only print a fingerprint of the paused picture at each jump time
import { fileURLToPath } from 'url';
import { chiptuneRender, musicTest } from './musiclib.mjs';
const web = fileURLToPath(new URL('../web', import.meta.url)), press = "document.querySelector('#pp').click()", playing = "(document.querySelector('#pp').textContent === 'Pause')";
await musicTest({
  web, root: process.env.WEB, canvas: '#c', ready: 'window.demoReady === true',
  render: await chiptuneRender(web, 'vendor/chiptune3.worklet.js', { interpolationFilter: 8 }),
  modules: [{ file: 'assets/te-2rx.xm', from: 0, secs: 309 }],
  play: `${playing} || ${press}`, pause: `${playing} && ${press}`, jump: t => `demoDbg.seek(${t})`, time: 'demoDbg.cur()', playing,
  jumps: [5.33, 45.1, 60.7, 90.05, 121.3, 155.4, 211.7, 250.2, 270.2], long: 215,
  end: { near: 304, is: 'demoDbg.cur() === 307.2' },
});
