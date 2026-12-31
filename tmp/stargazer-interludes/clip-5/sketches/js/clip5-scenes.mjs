// Who draws what: assets/clip5/script.json gives every shot the name of a scene, and here stands which module makes it.
//
// A scene is an async function ({ renderer, rest, fineness, capture }) and gives { scene, camera, update(frame) }, with dispose() if it keeps something, as every
// set of clip 4 does. Shots with the same scene share one set, so one camera can go through several of them. A frame has all that the script says about the shot, and
//   seconds, duration, progress   since the shot began; how long it is; which part of it is over, from 0 to 1
//   time                          seconds of the film. The moments in frame.cues count in the same way.
//   fineness                      2, 1 or 0: how much this computer can draw
// Everything has to be a function of these numbers, because any second can be opened directly.
import * as T from '/three/three.module.js';
import { onMarks } from './film-blocking.mjs';

/** These four are test pictures for the frame of the film. */
export const scenes = {
  async reflection() {
    const set = (await import('./reflection.mjs')).reflection();
    return { ...set, update:({ seconds }) => set.update({ time:seconds }) };
  },
  departure:async ({ renderer }) => (await import('./departure-2.mjs')).createDeparture({ renderer }),
  /** Its own page shows three views for ten seconds each. The third is the one that was chosen. */
  async outline({ renderer }) {
    const set = await (await import('./outline.mjs')).createOutline({ renderer });
    return { ...set, update:({ seconds }) => set.update({ time:20, seconds }) };
  },
  /** Clip 4's city. VIEW is one of its shots: reef, spots or child. */
  async reef(tools) {
    const set = await (await import('/js/reef.mjs')).createReef(tools), as = frame => ({ ...frame, name:frame.view });
    return { ...set, update:frame => set.update(as(frame)), share:frame => set.share(as(frame)) };
  },
};

/** Clip 5 as a rough film: blocking in place of models. */
Object.assign(scenes, {
  city:async tools => (await import('./draft-city.mjs')).createCity(tools),
  hall:async tools => (await import('./draft-hall.mjs')).createHall(tools),
  sails:async tools => (await import('./draft-sails.mjs')).createSails(tools),
  aboard:async tools => (await import('./draft-aboard.mjs')).createAboard(tools),
  drawing:async () => (await import('./draft-flat.mjs')).createFlat(),
  'last page':async tools => (await import('./draft-borrowed.mjs')).createLastPage(tools),
  night:async tools => (await import('./draft-borrowed.mjs')).createNight(tools),
  painted:async () => (await import('./draft-painted.mjs')).createPainted(),
  lab:async () => (await import('./draft-lab.mjs')).createLab(),
  lounge:async () => (await import('./draft-lounge.mjs')).createLounge(),
  enemy:async () => (await import('./draft-enemy.mjs')).createEnemy(),
  whirl:async tools => (await import('./draft-borrowed.mjs')).createGoldenWhirl(tools),
  'last picture':async tools => (await import('./draft-borrowed.mjs')).createLastPicture(tools),
});

// Static lighting studies. Only film-1.json selects these, so every draft is still available.
Object.assign(scenes, {
  'film-portrait':async tools => (await import('./film-portrait.mjs')).portrait(tools),
  'film-friends':async tools => (await import('./film-friends.mjs')).friends(tools),
  'film-burst':async tools => (await import('./film-lab.mjs')).burst(tools),
  'film-first':async tools => (await import('./film-hall.mjs')).first(tools),
  'film-trials':async tools => onMarks('16',(await import('./film-trials.mjs')).trials,tools),
  'film-paradise':async tools => (await import('./film-paradise.mjs')).paradise(tools),
  'film-farewell':async tools => (await import('./film-hall.mjs')).farewell(tools),
  'film-after':async tools => (await import('./film-hall.mjs')).after(tools),
  'film-crossing':async tools => (await import('./film-crossing.mjs')).crossing(tools),
  'film-seventh':async tools => (await import('./film-garden.mjs')).seventh(tools),
  'film-banquet':async tools => (await import('./film-garden.mjs')).banquet(tools),
  'film-garden':async tools => (await import('./film-garden.mjs')).wild(tools),
});

// The full production edit. Each set is loaded only when its sequence approaches.
Object.assign(scenes, {
  'film-opening':async tools => (await import('./film-lounge-story.mjs')).lounge(tools,true),
  'film-saloon':async tools => (await import('./film-lounge-story.mjs')).lounge(tools),
  'film-gaps':async tools => (await import('./film-window-story.mjs')).gaps(tools),
  'film-window':async tools => (await import('./film-window-story.mjs')).windowStory(tools),
  'film-invention':async tools => (await import('./film-architect-story.mjs')).invention(tools),
  'film-discovery':async tools => (await import('./film-architect-story.mjs')).discovery(tools),
  'film-choices':async tools => (await import('./film-architect-story.mjs')).choices(tools),
  'film-new-world':async tools => (await import('./film-paradise-story.mjs')).newWorld(tools),
  'film-visitor':async tools => (await import('./film-paradise-story.mjs')).visitor(tools),
  'film-departures':async tools => (await import('./film-paradise-story.mjs')).departures(tools),
  'film-listening':async tools => (await import('./film-window-story.mjs')).listening(tools),
  'film-fleet':async tools => (await import('./film-architect-story.mjs')).fleet(tools),
  'film-cabin':async tools => (await import('./film-architect-story.mjs')).cabin(tools),
  'film-orchard':async tools => (await import('./film-garden-story.mjs')).gardenStory(tools),
  'film-old-star':async tools => (await import('./film-window-story.mjs')).oldStar(tools),
  'film-archive':async tools => (await import('./film-archive.mjs')).archive(tools),
  'film-docks':async tools => (await import('./film-homecoming.mjs')).docks(tools),
  'film-exterior':async tools => (await import('./film-homecoming.mjs')).exterior(tools),
});

// Keep each maker stable for the set cache. The separate grading pass
// is loaded only when its own timeline requests a particular set.
for (const [name, build] of Object.entries(scenes)) {
  if (!name.startsWith('film-')) continue;
  scenes['ember-' + name] = async tools => {
    const { takes } = await import('./ember/cut.mjs');
    return takes[name] ? takes[name](build, tools) : build(tools);
  };
}

// The first long shot inside the ship leads straight into the reef, then
// the specimen row and the Earth insert. All three use different shaders.
// Leave enough time to build the garden during the one unbroken orbit.
for (const name of ['film-orchard', 'ember-film-orchard']) {
  scenes[name].lead = 60;
  scenes[name].reserveLead = 110;
  scenes[name].layout = shot => shot.view;
  scenes[name].reserve = async best => {
    // A jump into the flight can bypass every earlier visit to the reef.
    // The model cache is shared with those scenes. No WebGL work here.
    const { model } = await import('/js/assets.mjs');
    await Promise.all([import('./film-garden-story.mjs'), model('deep-works'),
      best === 2 && model('recording-swimmer'), model('film-garden-cicadas'), model('film-garden-bloom')]);
  };
}

for (const name of ['film-window', 'ember-film-window', 'film-archive', 'ember-film-archive', 'film-old-star', 'ember-film-old-star']) {
  scenes[name].layout = shot => shot.view;
}

// A deep link can bypass the opening. Decode the room while cueing
// the ocean or the garden, before the brief reaction or plate insert.
async function reserveRoom(plate) {
  const { model } = await import('/js/assets.mjs');
  await Promise.all([model('film-lounge'), model('film-annex'),
    plate ? model('glass-plate') : import('./film-lounge-story.mjs')]);
}
for (const name of ['film-archive', 'ember-film-archive']) {
  scenes[name].reserveLead = 165;
  scenes[name].reserve = () => reserveRoom(true);
}
for (const name of ['film-saloon', 'ember-film-saloon']) {
  scenes[name].reserveLead = 54;
  scenes[name].reserve = () => reserveRoom(false);
}

// The dive crosses three environments in a single shot. Start at the
// trial pools and keep the next build clear of both waterlines.
for (const name of ['film-new-world', 'ember-film-new-world']) {
  scenes[name].lead = 24;
  scenes[name].layout = shot => shot.view;
  scenes[name].protectUntil = 183.58;
}

// Only a short cutaway separates the ocean and the visit to the gallery.
for (const name of ['film-visitor', 'ember-film-visitor']) scenes[name].lead = 16;

// The plate is on screen for four seconds. Start building the view
// beyond it while our eye is still on the window.
for (const name of ['film-old-star', 'ember-film-old-star']) scenes[name].lead = 19;

// Two editorial cues share a camera move. Load the outer window and hull
// before playing the lamp cue, including when playback starts on a deep link.
for (const name of ['film-exterior','ember-film-exterior']) {
  scenes[name].continues = 'lamp';
}

// In the screening copy only, interleave the developing sets with the animatic.
for(const name of ['film-burst','film-first','film-trials','film-paradise','film-farewell','film-after','film-crossing']){
  scenes['review-'+name]=async tools=>(await import('./film-screening.mjs')).rehearse(name,tools,scenes);
}

/** Breaks a text into lines that are at most so WIDE. */
function wrapped(pen, text, wide) {
  const rows = [''];
  for (const word of text.split(/\s+/)) {
    const longer = (rows.at(-1) + ' ' + word).trim();
    if (rows.at(-1) && pen.measureText(longer).width > wide) rows.push(word); else rows[rows.length - 1] = longer;
  }
  return rows;
}
/** An empty shot: its title, what one will see, and a line that grows while it lasts. REASON says why a scene that exists cannot be seen. */
export async function createSlate(reason) {
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-8, 8, 4.5, -4.5, .1, 10), sheet = Object.assign(document.createElement('canvas'), { width:1920, height:1080 }), pen = sheet.getContext('2d');
  const map = new T.CanvasTexture(sheet), line = new T.Mesh(new T.PlaneGeometry(1, .03), new T.MeshBasicMaterial({ color:0xd9a64a }));
  map.colorSpace = T.SRGBColorSpace;
  scene.add(new T.Mesh(new T.PlaneGeometry(16, 9), new T.MeshBasicMaterial({ map })), line);
  camera.position.z = 5;
  line.position.set(0, -2.6, 1);
  scene.userData.look = { shade:0, bloom:0, vignette:0, grain:0, warmth:0 };
  function write({ title, picture = '', scene:wanted }) {
    pen.fillStyle = '#070c16';
    pen.fillRect(0, 0, 1920, 1080);
    let y = 210;
    const rows = (text, font, colour, high) => { Object.assign(pen, { font, fillStyle:colour }); for (const row of wrapped(pen, text, 1500)) pen.fillText(row, 210, y += high); };
    rows(reason ?? (wanted ? `Empty shot: there is no scene “${wanted}” yet` : 'Empty shot'), '34px system-ui, sans-serif', '#8fa6c4', 0);
    rows(title, '88px Georgia, serif', '#f6dfae', 120);
    y += 24;
    rows(picture, '42px system-ui, sans-serif', '#d5deea', 62);
    map.needsUpdate = true;
  }
  let written;
  return { scene, camera, update({ progress, ...shot }) {
    const key = JSON.stringify([shot.title, shot.picture, shot.scene]);
    if (key !== written) write(shot);
    written = key;
    line.scale.x = Math.max(.001, 12.5*Math.min(1, progress));
    line.position.x = -6.25 + line.scale.x/2;
  } };
}
