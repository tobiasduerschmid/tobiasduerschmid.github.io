import { archive, begins, cameraCuts, inHand, onDescent, onReturn } from './glass-scenes.mjs';
import { doorTimes } from './glass-door.mjs';
import { climb, cross, fingertips, gather, inFilm, reopen, riseTime } from './glass-edit.mjs';
import { plan, length, said, spoken } from './first-word-times.mjs';
import { astrophysicist, captain, engineer, pilot } from '../voyage.mjs';

// The story clip after Keep Watching the Star, for the player of the story films. The other files of this folder draw it, and they load only when it is about to play.
const file = name => new URL('../../../assets/voidbound/film/first-word-'+name, import.meta.url).href;

// The scenes in the order of the plan: [shot, the second whose picture stands for it, title, what one sees]. A long shot has several: { the name of its still, how many seconds AFTER its beginning the scene begins }.
const door = doorTimes();
const told = [
  ['01-rim', 12, 'Above the library', 'The Stargazer fills the black sky, golden in the light of the star, with hundreds of lit windows. The view draws back from her, over the crest of a crater, until she is small. In the dark below stand thousands of stone monoliths.'],
  ['09-library-at-dawn', 26.4, 'Dawn in the library', 'The view has come down to the ground, and the monoliths rise above it like towers. The star begins to count. Golden light touches their tops and sinks slowly down over the carved stone.'],
  ['09b-no-two-alike', 31.2, 'No two alike', 'The whole row stands in gold. An atom, a molecule, two cogwheels and a sun are carved into the monoliths, with signs under all of them. No two are alike.'],
  ['02-why-somebody', 36, 'The Captain’s question', 'The dark bridge. The Captain stands alone in blue light and looks down at the library.'],
  ['02b-all-the-rows', 43.8, 'A place to start', 'Sophia, in golden light. Around her hang rows of monoliths, one for every flash of the star.'],
  ['03-every-row-differs', 49.5, 'Five rows', 'Five rows of monoliths, one under the other, as five flashes have shown them. Every row carries other carvings.'],
  ['03b-one-shape', 59.4, 'One shape', 'The rows go dark, and in each of them one shape stays bright: a being with wide wings. In every row it is a little farther along than in the row above.'],
  ['03c-faster-and-faster', 68.5, 'Kite learns', 'The five bright shapes stand in one row. Sophia turns to you. Then more and more rows light up for a moment, faster and faster, as Kite looks through them.'],
  ['04-it-moves', 80, 'A story in stone', 'A row of monoliths in golden light. Two beings with wide wings swim through a carved sea. The small one is far behind, and the big one has turned round to it.'],
  ['05-he-looks-at-her', 88.9, 'Father and daughter', 'Sophia looks at the carvings and smiles. The Captain stands beside her.'],
  ['10-it-teaches-it-to-count', 94, 'It teaches it to count', 'Between the two beings are dots: one, then two, then three. The small one makes them after the big one.'],
  ['10b-twelve-digits', 107.8, 'Twelve fingers', 'Under every number of dots stands one mark, up to eleven. Under twelve dots stand two. On the next monolith a being raises both hands. Each has six fingers.'],
  ['07b-what-changes', 138.2, 'Three pictures', 'Three pictures with signs under them. The big one alone has one sign. The big one with the little one has the same sign and a smaller one. In the third picture a new sign stands between the two, a line that bends back. The ship’s screen writes what it could mean: “turns around?” and “waits?”.'],
  ['07c-where-else', 156.4, 'The same sign again', 'Three carvings on other monoliths: a sun, an empty sea, and the sun again, with the same new sign. On the screen “turns around?” and “waits?” are crossed out, and “comes back” takes their place.'],
  ['07-the-first-word', 171, 'How do you know?', 'The two pictures that share the sign, and beside them a third one: the little one, alone in the sea, over the signs for the big one and “comes back”. The carved waves go on around the edge of the stone, to its dark side.'],
  ['08-the-back-of-the-slab', 185.3, 'The dark side', 'Night. The small white circle of the ship’s lamp creeps over the back of the stone. It finds the little one. Then it finds the big one beside it.'],
  ['11-it-does-not-come-back', 210, 'It swims away', 'The lamp goes on to the next monolith. The big one swims up and out of the sea, over another sign. After it comes a stone with the little one alone, looking up.'],
  ['13-what-the-stone-keeps', 227, 'Light in the stone', 'The lamp goes out, but the stone goes on shining, blue, from within: it is glass inside. The view glides into it, over line after line of small marks of light, the twelve digits. High above hangs the carved being, dark and huge, and light falls through its wings.'],
  ['13b-the-list', 240.4, 'The corners', 'Small pictures on the shining stone. In the corner of every picture stand four digits.'],
  ['13d-the-whole-crater', 248.6, 'The whole crater', 'The view rises. Thousands of monoliths shine blue in the dark crater. In their middle one place stays black.'],
  ['13c-looked-up', 259.4, 'Looked up', 'The ship’s screen looks up three numbers. Each brings a picture and its word: the little one, comes back, the light. Arrows join them in this order.'],
  ['14-one-count', 275.6, 'What does it mean?', 'Malik at the window of the bridge, with the blue crater behind him. Then Sophia and the Captain side by side. She smiles, and he does not.'],
  ['14b-the-manual', 304.4, 'The manual', 'Pages of digits go by on the glass of the window. Then a drawing appears: a line for the ground, a plate of glass under it with seven layers, and a ray of light that bends in the glass and meets one mark in one layer. The drawing comes to lie on the one black place in the crater.'],
  ['14c-go-down', 320.9, 'The decision', 'Sophia and the Captain at the window. He pulls the intercom to him. The next count begins, and golden light falls on both of them.'],
  ['15-the-line', 323.6, 'The hangar', 'The shuttle bay, with golden mountains in its open gate. The Captain stays behind the line on the floor. Sophia has gone ahead to the landing pod.'],
  ['16-the-first-word-we-use', 327.7, 'A sign in chalk', 'Somebody has drawn a sign on the door of the pod in chalk, the line that bends back: “comes back”. Sophia sees it and turns round to him.'],
  ['17-down', 331, 'Down', 'Two small pods sink past a being that is carved into a tower of golden stone. Its hand is larger than both of them. Below, in the dark, lies the place where no monolith stands.'],
  ['17b-under-the-floor', 343, 'Under the floor', 'Seen from below, through clear glass: Sophia, in her space suit, has wiped the dust off the ground. Under her glove stand glass plates, one beside the other, full of fine white digits.'],
  ['17c-the-door', 349.4, 'A door without a handle', 'Sophia and Malik kneel at a thick pane of glass in a bronze frame. Sophia feels along the edge. She holds her lamp still as Kite speaks.'],
  ['17c-the-door', door.still-.05, 'The mark', 'Sophia tilts her lamp. A thread of light bends through the glass and meets a mark inside it. Twelve digits around the frame light up.', { still:'17c-the-mark', at:door.tilts }],
  ['17d-the-lock', 361.5, 'Gas', 'The two float in a small room of glass. Dust floats around them and glitters, and for the first time the beams of their lamps can be seen. Sophia lifts her glove into it.'],
  ['17e-into-the-dark', 370.8, 'Below the lock', 'The bronze leaves of the floor part. As the two sink below the lock, the light from their lamps dwindles in the darkness.'],
  ['17e-into-the-dark', 375.46, 'Into the dark', 'The lamps are off. Thousands of fine silver lines glimmer like stars all around them.', { still:'17e-silver', at:372.94 }],
  ['17f-the-light-comes', 380.6, 'The light', 'Golden light falls on Sophia’s face behind the glass of her helmet, and on ribs of bronze far behind her. Her eyes grow wide, and then she smiles.'],
  ['17f-the-light-comes', 389.38, 'Hand in hand', 'Sophia and Malik take each other by the hand. The gold fades to blue.', { still:'17f-hand-in-hand', after:9.6 }],
  ['17f-the-light-comes', 396.96, 'In the moonlight', 'Two small figures float hand in hand in a column of blue light. Shelves curve away on either side of them.', { still:'17f-in-the-moonlight', at:begins+onDescent.hall }],
  ['17f-the-whole-hall', 412.6, 'The hall of glass', 'Gold streams between two tiny white figures. Above them, a spiral of stars shines through the ribs of a bronze vault. Glass plates line every wall.'],
  ['17f-the-whole-hall', 415.76, 'No floor in sight', 'Through Sophia’s visor we follow her glove down the shaft. The shelves disappear into the dark. She sweeps her hand along the walls.', { still:'17f-down-the-well', at:begins+onDescent.depth }],
  ['17f-the-whole-hall', 421.15, 'She listens', 'Sophia smiles as she listens to the Captain. The round window shines behind her helmet.', { still:'17f-she-tells-him', at:begins+onDescent.reports }],
  ['17f-the-whole-hall', 424.25, 'Into the deep', 'Sophia and Malik turn over and dive, straight into the deep, along shelves that burn gold in the light of the star. Below them it is dark blue, and no floor can be seen.', { still:'17f-into-the-deep', at:423.2 }],
  ['17g-a-plate', 438.32, 'Between the shelves', 'Their lamps come on. Sophia and Malik swim down a narrow aisle. One glass edge catches the light.'],
  ['17g-a-plate', 440, 'A plate', 'Sophia draws out the plate. Cut into the glass is the same sign as the chalk mark on her pod.', { still:'17g-chalk', at:439.2 }],
  ['17h-half-an-hour', 443.4, 'Letters of light', 'Starlight shines through the plate. The sign for “comes back” appears on Sophia’s cheek, where only Malik can see it.'],
  ['17h-half-an-hour', said('It’s the light through')+.28, 'In her palm', 'Through Sophia’s visor we see Malik on the left and the engraving on the right. She tips the plate and catches the sign on her open palm.', { still:'17h-in-her-palm', at:begins+inHand.receives }],
  ['17h-half-an-hour', 448.97, 'On his helmet', 'Sophia tips the glass toward Malik. The sign slides from her glove onto his helmet.', { still:'17h-on-his-helmet', at:begins+inHand.shows }],
  ['17h-half-an-hour', 452.95, 'A wall of light', 'Malik points down the aisle. Light streams from the edges of the plates, row after row. The two turn to each other.', { still:'17h-a-wall-of-light', after:9.22 }],
  ['17h-half-an-hour', gather+.22, 'The first plate', 'Sophia slips the marked plate into the empty carrier on Malik’s back. She takes five more from the shelf, one at a time.', { still:'17h-the-first-plate', at:gather }],
  ['17h-half-an-hour', cross+.71, 'Six each', 'Sophia pulls two straps across the six plates on Malik’s back and presses the catch shut. Cut to six bright edges on her own pack. A puff of gas sends her gliding up the aisle.', { still:'17h-six-each', at:cross-.78 }],
  ['17h-half-an-hour', begins+onReturn.inside+5.98, 'Through her visor', 'We see through Sophia’s helmet. Her breath clouds the glass. Beyond the shelves, a sky of stars opens up.', { still:'17h-through-her-visor', at:begins+onReturn.inside }],
  ['17h-half-an-hour', riseTime(1.32), 'Above the well', 'Seen from high above, the two rise out of a blue well. Sophia is ahead. She turns and reaches back.', { still:'17h-above-the-well', at:begins+onReturn.free }],
  ['17h-half-an-hour', riseTime(6.02), 'She waits', 'Malik takes her hand. For a moment they rise together in gold.', { still:'17h-she-waits', at:begins+onReturn.hands }],
  ['17h-half-an-hour', begins+onReturn.opens-.33, 'A reflection', 'Sophia turns toward a gleam in the dark. A speck of gold moves across her visor.', { still:'17h-a-reflection', at:begins+onReturn.sees }],
  ['17h-half-an-hour', riseTime(14.08), 'The hall answers', 'Light gathers in the dust. Two swimmers with long tails take shape. The larger one turns back for the smaller one, just as in the carving.', { still:'17h-the-hall-answers', at:begins+onReturn.opens }],
  ['17h-half-an-hour', riseTime(fingertips), 'Fingertips', 'A spark shines between their outstretched fingers. They swim up together, trailing gold.', { still:'17h-fingertips', at:begins+onReturn.answers }],
  ['17h-half-an-hour', inFilm(463.59), 'Up in the moonlight', 'The swimmers dissolve into dust. Sophia and Malik follow their path up toward the round window.', { still:'17h-up-in-the-moonlight', at:inFilm(461.44) }],
  ['17h-half-an-hour', inFilm(468.48), 'Through the lock', 'The bronze leaves of the lock part above their heads. They swim through, one behind the other.', { still:'17h-through-the-lock', at:reopen+.43 }],
  ['17h-half-an-hour', inFilm(471.60), 'The last slot', 'On the surface, Malik holds open the lid of a padded case. Eleven glass plates stand inside. Sophia lowers the marked one into the last slot.', { still:'17h-the-last-slot', at:inFilm(469.45) }],
  ['17h-half-an-hour', inFilm(475.09), 'Twelve plates', 'The case is full. Sophia rests her glove on the glass as the last blue light fades. Malik rests his hand on her shoulder.', { still:'17h-twelve-plates', at:inFilm(473.99) }],
  ['17h-half-an-hour', inFilm(479.19), 'Above them', 'Sophia closes her hand and looks up. Two little pods shine in the dark.', { still:'17h-above-them', at:said('Come back') }],
  ['18-the-last-burst', inFilm(488.2), 'All the light we have', 'Two small lamps rise in complete darkness. All the lamps of the Stargazer come on, and the crater lies in white light. A photograph begins to build up on the screen, line by line. Then the lamps go out and the picture stops. The library shines blue.'],
  ['19-architect', inFilm(501), 'Your task', 'The Captain, lit only by the library. He presses the key of the intercom, and nothing happens. He turns to you.'],
];
const scenes = told.map(([shot, held, title, picture, { still = shot, after = 0, at } = {}]) => ({
  at:at ?? plan.find(({ name }) => name === shot).from+after, title, picture, held, still:file(still+'.webp'),
}));

// One description can span more than one camera angle. Exposures made
// for the full film must stop at the same cuts as the stand-alone clip.
for (const [i, scene] of scenes.entries()) {
  const until = scenes[i+1]?.at ?? length;
  const inside = [archive.from, ...cameraCuts].filter(t => t > scene.at+1e-8 && t < until-1e-8);
  if (inside.length) scene.innerCuts = inside;
}

// Kite is the ship’s software, and is only heard.
const kite = { name:'Kite', role:'Coding agent' };
const people = { captain, hana:astrophysicist, engineer, pilot, kite };
// The recordings were written in British English. What one reads on the site is American.
const written = words => words.replaceAll('kilometre', 'kilometer');
// Where the lower edge of the picture is what one reads or counts, the words stand at the top.
const readBelow = [[52.4, 60.39], [126.2, 142.2], [161.7, 169.3], [199.8, 206.9], [261.4, 266.8], [349.7, 355], [414.95, 419.7], [442.6, 449.25], [said('Come back'), inFilm(479.22)]];
// Keep the pause before the call, and let the light reach him before she names it.
const onTheirOwn = new Set([said('Come back'), said('Look, now')]);
/** As many letters as fit into two rows. */
const twoRows = 78;
/** A line as captions that fit in two rows: whole sentences as long as they fit together, each with the second of its first word. */
function captionsOf({ who, words, begins, at, lasts }, n) {
  const pieces = [];
  let count = 0;
  for (const sentence of words.match(/[^.!?…]+[.!?…]+[”’]*\s*/g) ?? [words]) {
    const text = sentence.trim(), last = pieces.at(-1);
    const start = count ? begins+at[count] : begins;
    if (last && !onTheirOwn.has(start) && (last.words+' '+text).length <= twoRows) last.words += ' '+text;
    else pieces.push({ at:start, words:text });
    count += text.split(/\s+/).length;
  }
  // The last words stay a moment longer, unless somebody else begins.
  const over = Math.min(begins+lasts+.25, spoken[n+1]?.begins ?? length);
  return pieces.map((piece, i) => ({ ...piece, words:written(piece.words), until:pieces[i+1]?.at ?? over, speaker:people[who], above:readBelow.some(([from, to]) => piece.at >= from-.5 && piece.at < to) }));
}

// Keep the spoken text separate for dubbing. These cues describe the
// English mix, leaving room to hear the pause before the Captain calls.
const lines = spoken.flatMap(captionsOf);
const sounds = [
  [door.glares+.18, door.to+.80, 'Gas hisses'],
  [372.45, 374, 'Two clicks'],
  [377.9, 380.45, 'Strings swell over a deep bass note'],
  [398.9, 401.1, 'The music swells again'],
  [begins+onDescent.depth, begins+onDescent.depth+1.57, 'A breath inside the helmet', true],
  [430.82, 432.32, 'Two clicks'],
  [439.94, 441.67, 'Glass rings softly', true],
  [gather+1.14, gather+3.94, 'Glass clicks, one plate at a time'],
  [climb+.48, begins+onReturn.inside, 'Two soft puffs of gas'],
  [begins+onReturn.inside+.31, begins+onReturn.inside+2.53, 'A breath inside the helmet'],
  [begins+onReturn.inside+4.8, begins+onReturn.inside+6.87, 'A softer breath'],
  [riseTime(5.3), riseTime(7.3), 'Gloves rustle'],
  [inFilm(457.1), inFilm(459.7), 'Glass rings as the music swells'],
  [reopen, reopen+2, 'Low rumbling'],
  [inFilm(472.55), inFilm(474.15), 'One last click', true],
].map(([at, until, sound, above = false]) => ({ at, until, words:'['+sound+']', above }));

export const firstWord = {
  title:'The First Word',
  after:'After the long watch',
  about:'The Stargazer has reached the crater full of monoliths. Every mark can be seen, but nobody is left who could say what the marks mean. The crew begins to read.',
  length,
  scenes,
  cover:27,
  lines,
  englishCaptions:[...lines, ...sounds].sort((a, b) => a.at-b.at),
  gentle:true,
  /** Draws the clip live into HOST with the game's CAMERA, see vista.mjs. */
  async live(host, camera) {
    const [{ createLiveFilm }, { film }, { calmed }, { withArchive }, { constrainedDevice }] = await Promise.all([import('./live-film.mjs'), import('./first-word-shots.mjs'), import('./first-word-calm.mjs'), import('./archive-in-film.mjs'), import('../render-budget.mjs')]);
    const small = constrainedDevice(), shotAt = time => (film.shots.findLast(({ from }) => time >= from) ?? film.shots[0]).name;
    return calmed(withArchive(createLiveFilm(host, film, { view:camera, small }), host, { shotAt, scenes, small }), host);
  },
};
