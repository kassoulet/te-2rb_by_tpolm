// steady.js - which tick to show at a refresh of the screen, while playing.
//
// The ticks come 59.94 times a second, the refreshes of most screens 60 times.  About every 17 seconds the two meet, and
// for a moment the time read at each refresh falls just before or just after a tick by chance: pictures would be shown
// twice and left out in turn.  So a tick may come up to EARLY of its length too soon when the picture would stand still
// otherwise.  Then one refresh in a thousand repeats a picture, and no tick is left out.
const EARLY = 0.3;                 // of a tick: 5 ms

// time in ticks, and the tick on display
export function steadyTick(time, shown) {
  const tick = Math.floor(time);
  if (tick === shown && time - tick > 1 - EARLY) return tick + 1;
  return tick === shown - 1 && time - tick > 1 - EARLY - 0.2 ? shown : tick;     // shown early a moment ago: stays
}
