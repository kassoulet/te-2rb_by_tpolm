# TE-2RB (TPOLM, The Gathering 1998 party version) - JavaScript port + reverse engineering

<!-- screenshots -->
<p align="center">
<a href="https://kassoulet.github.io/te-2rb_by_tpolm/"><img src="figures/screenshots/1.webp" width="24%" alt="Screenshot 1"></a>
<a href="https://kassoulet.github.io/te-2rb_by_tpolm/"><img src="figures/screenshots/2.webp" width="24%" alt="Screenshot 2"></a>
<a href="https://kassoulet.github.io/te-2rb_by_tpolm/"><img src="figures/screenshots/3.webp" width="24%" alt="Screenshot 3"></a>
<a href="https://kassoulet.github.io/te-2rb_by_tpolm/"><img src="figures/screenshots/4.webp" width="24%" alt="Screenshot 4"></a>
</p>

Pictures of the web port. [Play it in the browser](https://kassoulet.github.io/te-2rb_by_tpolm/).
<!-- /screenshots -->

**STATUS: visual part complete, drawn at the original's clock rate.** The player draws one picture per tick of the demo's clock, which ticks once per screen refresh: 59.94 pictures a second, the only rate. Until 2026-12-27 it used 70, which was an assumption. See "Picture rate".
At 1 tick per picture the port equals the original in the emulator on every recorded window (601/601 pictures, every scene, 59.94 ticks a second), and on all 3005 pictures of the older recordings (7 ticks per picture at 70 ticks a second, 0 differing pixels). In the player, three effects that the original advances once per picture are held at a fixed speed (trails, S2's flash, S6's pulse).
Frames 3005..3071 (the music tail up to 307.2 s) have no picture in the original; the player keeps showing the last frame (fade arg 62, near black).

## Run
```
cd web && python3 -m http.server 8000      # http://localhost:8000/  (click / Space to start: sound needs a user gesture)
```
Player: the 640x480 8-bit picture is shown in a **4:3** box (the original mode is VESA 640x480x8, the display box is 4:3; keep that aspect), music `TE-2RX.XM` through libopenmpt (chiptune3, `web/vendor`),
play/pause, a **seek bar that works anywhere**, -10 s / +10 s, fullscreen. Keys: Space, Left/Right (5 s, Shift 10 s), Home/End, F.
Seeking works because the picture is a function of the music position (see `WRITEUP-effects.md`, "Why seeking works"): at music time t the player shows picture n = floor(59.94 t), the clock tick, up to picture 18010 (300.5 s), which is then held.

**Display.** The 640x480 render is shown with a sharp-bilinear upscale (`present()` in `web/js/player.js`): integer nearest-neighbour scale first, then bilinear to the window size at device resolution, so pixels stay crisp without uneven widths or blur. The golden comparisons still read the exact 640x480 source canvas. An optional **CRT** checkbox (key `C`, remembered, default off) adds a loose CSS overlay on the display canvas: one soft dark scanline band per source row plus a faint vignette (no curvature, no shader). To avoid moire the band period is an integer number k of device pixels per source row: with CRT on the canvas is sized to k*480 device px high (k = floor(available height / 480), 4:3, centred); if k < 2 the window is too small, the checkbox is greyed and the normal picture is shown. Display only.

## Picture rate

**What the original does** (read from `re/code.dis`). Each scene is a free loop: compute, copy 640x480 bytes to the screen, set the palette, poll the music position, test the scene's exit gate. No loop waits for the retrace or for a clock tick (the only reads of port 0x3da that wait for bit 3 are in the MIDAS timer code, 0x2b753..0x2bf12). So the picture rate is whatever the PC manages. Everything that is placed by time uses the clock `[0x10efa0]`, so more than one picture per tick shows no new position: one picture per clock tick is the ceiling of the motion.
* The clock is a MIDAS timer callback, asked for at 70.000 Hz (0x1d1cb) but **with MIDAS's "sync to display" flag on** (`push 1` at 0x1d1d0): the interrupt (0x2b6c4) waits for the screen's retrace, so there is one tick per refresh and the 70 has no effect. `python3 re/timer_run.py` runs that code out of DEMO.EXE against a correct timer chip: 59.940 ticks a second on a 59.94 Hz screen, 70.086 on a 70.086 Hz one.
* The mode is 640x480 with 256 colours (0x1d0a7), set through the VESA BIOS (function 4F02h, 0x1da33); the program never writes the card's clock registers. 640x480 is 25.175 MHz / (800 x 525) = **59.94 Hz** on a standard VGA. A card's BIOS could use another refresh, and under Windows, or when MIDAS measures a refresh outside 35..250 Hz, the timer is a plain 70 Hz one (`[0x1060c4]`). No PC and no DOSBox was tried.
* **Until 2026-12-27 the port ran at 70 ticks a second**, taken from the requested value. What follows the clock (cameras, slide changes of the credits, pull-back of S10, S1's digits, palette pulse and flicker, grain) now runs at 0.856 of that speed. Scene changes and fades follow the music row and stay where they were. The music is not affected.
* What a 1998 PC reached is unknown. Measured in the emulator, one picture costs these many instructions: S0 2.4, S1 5.1, S2 7.1, S3 6.0, S4 9.3, S5 7.6, S6 9.9, S7 6.1, S8 6.6, S9 10.1, S10 12.4, S11 6.7, S12 6.8, S10 (start of the pull-back) 12.8, S10 (flash row) 13.7 million (the last picture of each window below). One picture per tick would need up to 818 million instructions/s, so real machines probably drew fewer pictures.

**What the player does**: one picture per tick of the clock, 59.94 a second, in every scene.

| Scene | By clock or music row | Once per picture in the original | In the player |
|---|---|---|---|
| S0 | slides, fade steps, palette pulse | grain | as the original |
| S1 | TV camera (it uses the clock of the picture before), digits (every 4th tick), pulse | grain | as the original |
| S2 | lattice, camera | grain; flash decay (square root of the brightness per picture) | grain as the original; **flash held** |
| S3, S5, S7 | cameras, slides, fades, S7's flicker | nothing | as the original |
| S4, S9, S10, S11, S12 | cameras, S10's pull-back, fades | trail (buffer halved per picture) | **trail held** |
| S6 | camera, fade | trail; pulse of the sphere (0.36 per picture) | **trail held, pulse held** |
| S8 | camera, fades | grain | as the original |

Choices, and what the original would do at one picture per tick:
* **Trails**: halved per picture they would be half gone after 1/60 s and practically vanish. The echoes are on a grid of 6 ticks counted from the scene's start: one echo per 0.1 s, halved every 0.1 s, blended linearly in between, and the 3D object is drawn on top at its own tick. On the grid the picture is the original's rule at 6 ticks per picture, byte for byte (1313/1313, `tools/seektest.mjs`). The length in seconds is the one the player had before (7 ticks at 70 a second).
* **Flash of S2**: square root of the brightness per 6 ticks instead of per picture, so a flash still dies in about 0.6 s; the original at this rate would need about 0.1 s.
* **Pulse of S6**: one step every second tick (`heldPhase` in `scenes_2d.js`), a guess as before: 30 pictures/s worth of steps, 35 when the clock was taken for 70. At one picture per tick the original would pulse twice as fast.
* **Grain** (S0, S1, S2, S8) follows the original: a new random window for every picture. S1's digits show every value of the clock (15 per second).

**Checks**
* `re/tools/cap_step.py` records short windows of the original at 1 tick per picture and 59.94 ticks a second (60 ticks per picture between the windows), `tools/ratecheck.py` compares buffer and DAC with the port in the same schedule and with the original's per-picture rules (nothing held): 601/601 pictures equal. Windows, in clock ticks: 0..19, 5500..5519 (S4), 9000..9019 (S6), 11900..11919 (S7), 14200..14219 (S9), 17400..17419 and the last pictures 17990..18010 (S12); 2630..2659 (S2, with flash rows); 15374..15413 (start of S10's pull-back); 15515..15544 (S10's flash row); and the change to every scene: 708..737 (S1), 2520..2549 (S2), 3278..3307 (S3), 4899..4928 (S4), 6462..6491 (S5), 8160..8189 (S6), 9991..10020 (S7), 12264..12293 (S8), 13530..13559 (S9), 14777..14806 (S10), 15995..16024 (S11), 16599..16628 (S12).
* The same comparison with the 15 windows recorded earlier at 70 ticks a second: 450/450.
* All 3005 pictures of the long recordings (7 ticks per picture, 70 ticks a second): 3005/3005 with `cmp2d.py`, whole pictures.
* `node tools/seektest.mjs`: 18011 pictures played in order, 200 random jumps give the same pictures (200/200), trails 1313/1313 on the grid.
* `node tools/perf.mjs`: mean ms per picture in node by scene: 0.7 (S0) to 4.1 (S10), worst single picture 7.5.
* `node tools/fftest.mjs` (snap Firefox, headless, muted, 60 Hz): 60 different pictures/s in 15 places over all scenes, longest gap between refreshes 27 ms (in S7 ticks 10511 to 10520 and 10767 to 10776 are ten equal pictures each, also in the node pictures, so there the count drops); 35 s without a jump: 2099 different pictures of 2099 due; paused seeks back and forth (at most 304 ms) = the node pictures byte for byte; pause holds; it stops at the end and Play starts again.
* `node tools/musictest.mjs`: music minus picture -3.4 to +0.9 ms. The rows of the song against libopenmpt: 1920 of 1920, less than 0.4 ms apart at 48 and 44.1 kHz (a one-off script, not in the repo).
* 59.94 ticks do not fit evenly on a 60 Hz screen: about every 17 seconds the two meet, and there a picture could be shown twice and the next one left out, in turn. So a tick may come up to 5 ms early when the picture would stand still otherwise (`web/js/steady.js`).

What is not checked: the held effects have no counterpart to compare with (they are choices); whole scenes at 1 tick per picture (only the windows above); a real PC or DOSBox; screens other than 60 Hz; Chrome.

## Tests
```
WRAP=1 python3 tools/cmp2d.py FIRST LAST [GOLDEN_DIR]   # port at 7 ticks per picture, 70 ticks a second, nothing held (node tools/dump2d.mjs) vs emulator PNGs: whole-frame pixel diff per frame + per-scene summary
WRAP=1 python3 tools/cmp2d.py 0 1199                    # re/golden     (default dir)
WRAP=1 python3 tools/cmp2d.py 1200 1699 re/golden_b
WRAP=1 python3 tools/cmp2d.py 1700 2149 re/golden_c
WRAP=1 python3 tools/cmp2d.py 2150 2499 re/golden_d
WRAP=1 python3 tools/cmp2d.py 2500 2799 re/golden_e
WRAP=1 python3 tools/cmp2d.py 2800 3004 re/golden_f
python3 tools/ratecheck.py REC.npz...            # port vs recordings at 1 tick per picture (re/tools/cap_step.py)
node tools/seektest.mjs                          # the player's run in node: play everything, random jumps, trails on the 6-tick grid
node tools/perf.mjs                              # ms per picture in node
node tools/fftest.mjs [URL]                      # the player in headless muted Firefox: pictures/s in every scene, paused seeks = node pictures, pause
```
`cmp2d.py` needs numpy + Pillow + node. `WRAP=1` = the emulator's 6-bit DAC wrap (without it 14 flash pictures of S10 differ by design, see "Palette saturation"). Golden PNGs are read-only reference data; do not regenerate them casually (the capture takes hours, see below).
`tools/cmp.py` / `dump3d.mjs` are the first, TV-scene-only comparison (superseded by `cmp2d.py`).

## What is here
* `DEMO.EXE TE-2RX.XM *.3DS DATA/ FILE_ID.DIZ INFOFILE` - originals (untouched).
* `re/` reverse engineering: `unpack_pmodew.py` (PMODE/W 1.33 stub run under Unicorn -> `mem0.bin`, image at the entry 0x2819c), `emucore.py` (DOS file backend, DPMI, VBE 640x480x8, VGA DAC capture),
  `boot.py` (boots the original, `state.bin`), `timer_run.py` (the tick rate, see "Picture rate"), `golden.py` (virtual clock of 70 ticks a second, as assumed before 2026-12-27, K=7 ticks per present, music row/order fed at 0x280c0 from `xm_times.json`, checkpoints), `re/tools/cap_raw.py` (raw index buffers + DAC from a checkpoint, the oracle *before* the palette),
  `probe.py`/`dbg*.py` scratch probes, `code.bin`/`code.dis`/`data.bin` (unpacked image, linear disassembly), `NOTES.md` (long-form log), `notes_3d.md` (static analysis of the renderer), `notes_asm_candidates.md`.
  `re/golden` (0..1199), `golden_b` (1200..1699), `golden_c` (1700..2149), `golden_d` (2150..2499), `golden_e` (2500..2799), `golden_f` (2800..3004) = frames of the original, `golden_ff` = fast-forward checkpoints; `re/tools/start_workers.sh`, `merge_golden.sh`.
* `tools/` `tga2png.py` (TGA -> PNG), `parse3ds.py`, `export3ds.py` (assets to `web/data`), `cmp2d.py`, `dump2d.mjs`, `cmp.py`, `dump3d.mjs`, `dumprun.mjs`, `ratecheck.py`, `seektest.mjs`, `perf.mjs`, `fftest.mjs`. The old Chrome test `uitest.mjs` compared the canvas with the 10 pictures/s recordings and was removed.
* `web/` the player (ES modules, no build): `js/scenes_2d.js` (compositor, palette lag, scene table), `layers.js` (textures, sprite blit, digits, palette chain), `noise.js` (grain), `engine.js` (3D renderer),
  `scenes_3d.js` (TEEVEE, PALLO wire), `scenes_3d_b.js` (keyframer, S3/S4/S5), `scenes_3d_c.js` (PALLO solid, EXE005), `scenes_3d_d.js` (BOM, S8), `scenes_3d_e.js` (BOM again: S9 mode 4, S10 mode 8), `scenes_3d_f.js` (TPOLM1 wire: S11, S12), `scene_do.js` (S2 lattice), `player.js`; `data/tex` (slides/fonts as PNG), `data/mesh`, `data/3ds`, `data/xmrows.json` (order,row -> seconds), `about.html`.
* `WRITEUP-asm.md` (asm snippets: edge-delta fill, line drawer, clipper, acos shade, truncating cast, scene gate, TGA loader), `WRITEUP-effects.md` (scenes S0..S12).

## Faithful vs approximated (honest)
Method of the check: the port renders the 640x480 byte buffer and the 6-bit palette; the display grey (4 x DAC value) is compared pixel by pixel with the PNGs dumped from the original running in Unicorn (`cmp2d.py`),
and for some scenes also the raw index buffer before the palette (`re/tools/cap_raw.py`).

**Bit-exact (0 differing pixels over the whole 640x480 frame), frames 0..3004 = 3005/3005, scenes S0..S12:**

| scene | frames | what | oracle |
|---|---|---|---|
| S0 | 0..119 | grain + apup slides + fade | `re/golden` |
| S1 | 121..422 | grain + alku slide + TEEVEE 3D + random digits | `re/golden` |
| S2 | 424..548 | grain + donot slide + "do" wire lattice (second 3D engine) | `re/golden` |
| S3 | 550..819 | IHAVITU | `re/golden` |
| S4 | 821..1079 | LAS + trail | `re/golden` |
| S5 | 1081..1363 | TPOLM3 | `re/golden`, `golden_b` |
| S6 | 1364..1668 | PALLO solid + wire + trail | `golden_b` |
| S7 | 1669..2047 | EXE005 + credits slides + palette flicker | `golden_b` (to 1699), `golden_c` |
| S8 | 2048..2259 | BOM + grain A | `golden_c`, `golden_d` |
| S9 | 2260..2467 | nowhere trail + BOM (mode 4, light on the eye) | `golden_d` |
| S10 | 2468..2670 | nowh2 trail + BOM mode 8 (fill + outline), eye scale a8, negative fade arg, flash | `golden_d`, `golden_e` |
| S11 | 2671..2771 | creds trail + TPOLM1 wire | `golden_e` |
| S12 | 2772..3004 | copyrigh trail + TPOLM1 wire, final fade | `golden_e`, `golden_f` |

The scene opening frames 120, 423, 549, 820, 1080, 1364, 1669, 2048, 2260, 2468, 2671, 2772 are black in the demo and in the port (for the trail scenes the buffer still advances on that frame).
Exact counts recorded in `re/NOTES.md`: S0..S5 1200/1200, S5 end 164/164, S6 305/305, S7 31/31 then 348/348, S8 102/102 then 110/110, S9 208/208, S10 32/32 then 203/203, S11 101/101, S12 233/233;
re-run on 2026-12-27 after the change of the tick rate (these recordings have 70 ticks a second): 3005/3005.

**What is not exact / not tested (honest list)**
* `sin`/`cos`/`sqrt`/`atan` are the JS double functions, not the x87 instructions, and the renderer keeps x87 intermediates in JS doubles, rounding to float32 (`Math.fround`) where the original stores. No difference was ever seen on the 3005 checked frames, but a 1-ulp difference elsewhere (other clock values, i.e. a different run of the original) cannot be excluded.
* The camera, the paths and every clock-derived constant are verified **only on the golden run** (virtual clock 7 ticks per frame at 70 ticks a second, music position from `xm_times.json`). The windows at 1 tick per picture and 59.94 ticks a second ("Picture rate") add positions between them. A real run draws at irregular ticks.
* Frames 3005..3071: no picture in the original (the demo shuts down after S12); the player holds frame 3004 (fade arg 62 = 3/64 of the white ramp, near black, not exact black).
* Not ported: three functions that the main call list never reaches (0x20acc LANDCRUI mode 4, 0x20c8c BOM mode 8, 0x20e7c; leftover test scenes, hence LANDCRUI.3DS and TPOLM2.3DS are unused) and the pre-demo slide 0x20de8 (slide [0x10f17c] shown for 0x259 frames before the music starts; no music position, so not in the web timeline).
* Audio: the music is `TE-2RX.XM` played by libopenmpt, not the original MIDAS mixer. It was only checked as "the original's music-position context runs" (the gate order/row feed), never compared sample by sample.
* Seek cost: a picture of a trail scene depends on the ones before. A seek replays the echoes (one per 6 ticks) from the scene start or from the last copy kept (every 32 echoes), and the first averaging starts from the previous scene's last buffer (S10..S12 chain back to S9). Times in "Picture rate".
* PALLO (S6): the pulse phase grows per picture in the original, so its speed depends on the PC. The player moves it one step every second tick (`heldPhase` in `scenes_2d.js`, a guess), so the sphere's shape at a given time is not the one of the recordings (the camera, palette and layers are). With the original's rule the node tools match the recordings (305/305).
* Pacing: a free loop has no fixed rate; one picture per clock tick is the fastest that still changes the motion ("Picture rate").
* `web/js/scenes.js` still contains a `teevee` scene (old approximate TV-only version, shadowed by the 2D compositor).

**Data taken from the emulator instead of derived**
* `SEED_PRE0 = 0x6e229d77` in `noise.js`: the `rand()` state before frame 0's grain call (state after both noise generators plus 4546 calls of other start-up code). The generators and the per-frame use of `rand()` are ported; only this start state is a measured constant.
* Anchors fitted on emulator probes: the PALLO vertex-pulse phase `g = 2521.349365234375` at frame 1364 of the recordings; the player starts S6 with it.  The entry clocks of the scenes are no longer fitted: they follow from the exit gates and the picture rate (`Run` in `scenes_2d.js`).
* The "0 differing bytes" statements of the 3D layers rest on probes of the original at 0x2936c (edge buffer) for S3/S4/S5, plus whole-frame comparisons everywhere.

**Facts that were wrong at first (kept because they are the traps)**
* The shade constant at 0x10326d is 0.3183099524062959, not 1/pi (PALLO frame 1625).
* Mode 8 = mode 4 fill plus the mode-2 outline, the outline being added straight into the 640-pitch screen and not prefix-summed.
* S10 eye scale starts when `order*64+row > 1604.0f` (order 25 row 5), not at order 25 row 0; a8 = float32((clk - clk_first) * 0.002), the first frame that sees it has a8 = 0.
* S10 fade arg is negative for most of the scene: `1+(row-0x1c)*0.9846153846153847` gives -22 at order 25 row 4; the DAC keeps 6 bits so the palette is stored `& 63` in the emulator golden but the port saturates at 63 (see Palette note below); row 0x13 gives arg -7 (flash, scale 2) and row 0x14 arg -6 (flicker).

## Regenerating the golden frames (only if you really need to)
Needs Python + Unicorn + numpy + Pillow; run in `re/`. `python3 golden.py OUTDIR [K=7] [CKPT_SECS=10]` boots the unpacked original, steps the virtual clock by K ticks per present and writes `OUTDIR/fNNNNN.png`, `ticks.json` (order/row per frame; segment-local in the `golden_b..f` runs, use `scenes_2d.pos(k)`) and a checkpoint in `OUTDIR/ckpt/ckpt.bin` every CKPT_SECS of music; running the same command again resumes.
Env options: `FF=1` fast-forward (no PNG, no stall hook), `CKKEEP=1` keep `ckpt_<sec>.bin` copies, `SKIPFIRST=1` do not dump the frame at the resume point (it would be a duplicate), `MAXT` stop at music second, `T0` music offset, `STALL` blocks before the stall breaker.
Speed: about 1.6 s/frame alone, about 3.5 s/frame in the long run, so the whole demo is 3-4 hours on one core. The way it was done: one `FF=1 CKKEEP=1` run drops checkpoints at 120/170/215/250/280 s, `re/tools/start_workers.sh` starts one worker per segment (`golden_b..f`, `SKIPFIRST=1 MAXT=<next start>`) in parallel, `re/tools/merge_golden.sh` symlinks everything into `golden_all/`.
Caveat: the stall breaker depends on a block counter that checkpoints do not save, so the first frame after a long no-present stretch can differ between a continuous run and a resumed one; check the first frame of every segment against its neighbours.

## Later: WebGL rework
Idea (not started): the engine is flat-shaded, additive, without textures or z-buffer, so it maps well to a WebGL pass (additive blending, resolution independent). The faithful 640x480 JS port stays as the reference.

## Palette saturation (deliberate deviation from the golden)

DAC saturation (SATURATE_DAC in layers.js, default true): the original byte-stores trunc(base*scale) and OUTs it to 0x3c9 unclamped (0x1eb70: fistp, mov al,[esp+4], out via 0x28706), so values >63 are sent as-is (up to 74 here); a real VGA DAC and DOSBox keep 6 bits (wrap, flashes black) and our golden harness (re/golden.py `_out`, `val&63`) masks too, so the emulator golden has the wrap baked in. User report (4:18) says the original shows white, so the port saturates at 63 instead (set SATURATE_DAC=false for the bit-exact emulator wrap). Affected: only arg<0 frames other than -6/-7 whose pre-mask value exceeds 63, 14 frames: k=2567..2569, 2582..2590 (258.2..259.0 s, args -13..-8, max 69..74), 2670, 2671. Those frames now differ from the emulator golden BY DESIGN (the dark-wrapped grey levels become 63 = white); all other frames, including the -6 flicker (already clamped by 0x1ebec) and the -7 flash (clamped by 0x1ecc8), are unchanged and exact. Which behaviour real hardware had is not settled by the evidence: hardware wraps, the user's memory says white.

## Music and picture

libopenmpt goes to the next row when it is sent to a time, so after a jump the music was ahead of the picture by up to a row, and the player only corrected more than 250 ms. Now the picture's time comes from the audio clock without its steps (`web/js/playclock.js`), and the module starts at the picture's time to the sample (`setPosAt`, added to `web/vendor/chiptune3.worklet.js`).

| music minus picture, ms (Firefox, 48 kHz, 2026-12-27) | before | now |
|---|---|---|
| played from the start | +100.2 | -2.8 |
| after 9 jumps | -0.9 to +203.5 | -4.1 to +0.7 |
| after a pause | +4.3 | -0.3 |
| after 20 s of playing | +26.5 | -3.0 |

Measured with `node tools/musictest.mjs` (headless, muted): the samples the player really puts out are recorded in the page, found again in an uninterrupted rendering of the module, and compared with the picture's time at every refresh; one run each. It fails on the old player (`WEB=DIR` serves another copy). The pictures at the 9 jump times are the same as before (`--pictures`). Not checked: the delay of the sound card and the screen, 44.1 kHz, Chrome, the sound by ear.

The jump times of the check are ones where the comparison is sound: after a jump, notes begun before it are missing, and at 170.6 and 285.3 s an exact jump made in node was taken for 13 and 49 ms off. An older copy of `web/` needs `cur` and `seek` in `window.demoDbg` for the check.

The table was measured with the picture at 70 ticks a second; this version: see "Picture rate".

## Write-ups on the site

The write-ups are published as HTML next to the player (`web/writeups/`, generated from `WRITEUP-*.md` and the referenced `figures/`; needs pandoc). After editing a write-up, regenerate with:

```
../../tools/mkwriteups.sh . web    # shared script: demoports/tools/mkwriteups.sh REPO_DIR PUBLISH_SUBDIR
```
