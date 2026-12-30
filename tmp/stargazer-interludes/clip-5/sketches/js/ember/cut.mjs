// The same edit drives the real-time camera and the projection master.
// Import the additional sets only when an Ember shot is actually requested.
const lounge = async (build, tools) => (await import('./lounge.mjs')).lounge(await build(tools));
export const takes = {
  'film-opening': lounge,
  'film-saloon': lounge,
  'film-window': async (build, tools) => (await import('./window.mjs')).windows(await build(tools)),
  'film-invention': async (build, tools) => (await import('./lab.mjs')).invention(await build(tools)),
  'film-discovery': async (build, tools) => (await import('./hall.mjs')).discovery(await build(tools)),
  'film-choices': async (build, tools) => (await import('./trials.mjs')).trials(await build(tools)),
  'film-new-world': async (_, tools) => (await import('./twilight.mjs')).paradise(tools),
  'film-visitor': async (build, tools) => (await import('./hall.mjs')).visitor(await build(tools)),
  'film-departures': async (_, tools) => (await import('./farewell.mjs')).departures(tools),
  'film-listening': async (build, tools) => (await import('./aurora.mjs')).listening(await build(tools)),
  'film-fleet': async (build, tools) => (await import('./flight.mjs')).flight(await build(tools)),
  'film-cabin': async (_, tools) => (await import('./cabin.mjs')).cabin(tools),
  'film-orchard': async (_, tools) => (await import('./garden.mjs')).garden(tools),
  'film-archive': async (_, tools) => (await import('./plate.mjs')).plate(tools),
  'film-old-star': async (build, tools) => (await import('./evening.mjs')).evening(await build(tools)),
  'film-exterior': async (_, tools) => (await import('./exterior.mjs')).exterior(tools),
};
