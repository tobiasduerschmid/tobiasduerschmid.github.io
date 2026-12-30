import { plan, length, spoken } from './first-word-times.mjs';
import { astrophysicist, captain, engineer, pilot } from '../voyage.mjs';

// The story clip after Keep Watching the Star, for the player of the story films. The other files of this folder draw it, and they load only when it is about to play.
const file = name => new URL('../../../assets/voidbound/film/first-word-'+name, import.meta.url).href;

// The scenes in the order of the plan: [shot, the second whose picture stands for it, title, what one sees]. A long shot has several: { the name of its still, how many seconds AFTER its beginning the scene begins }.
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
  ['17c-the-door', 354.4, 'A door without a handle', 'Sophia and Malik kneel at a thick pane of glass in a frame of bronze. A thread of light from her lamp goes into the glass, bends, and meets a small mark deep in it. Around the frame twelve digits light up.'],
  ['17d-the-lock', 361.5, 'Gas', 'The two stand in a small room of glass. Dust floats around them and glitters, and for the first time the beams of their lamps can be seen. Sophia lifts her glove into it.'],
  ['17e-into-the-dark', 376.4, 'Into the dark', 'They have sunk out of the little room into the dark. Their lamps are off. All around them, far away, thousands of fine silver lines glimmer like stars. Then Sophia’s helmet, close and nearly black.'],
  ['17f-the-light-comes', 380.6, 'The light', 'Golden light falls on Sophia’s face behind the glass of her helmet, and on ribs of bronze far behind her. Her eyes grow wide, and then she smiles.'],
  ['17f-the-light-comes', 396.4, 'Hand in hand', 'The gold has gone, and blue light like moonlight falls through the round window in the ceiling. Sophia and Malik float under it and hold each other by the hand.', { still:'17f-hand-in-hand', after:9.6 }],
  ['17f-the-whole-hall', 410.2, 'The hall of glass', 'The gold is back. A round hall, as high as a cathedral: a ceiling set with stars, pillars of bronze that open like fans, and glass plates on every wall, down to where no light arrives. In the beam of light float the two, very small.'],
  ['17f-the-whole-hall', 416.6, 'She tells him', 'Sophia, close, with the light of the star behind her helmet. She looks along the walls while she speaks to the Captain.', { still:'17f-she-tells-him', after:16.05 }],
  ['17f-the-whole-hall', 426, 'Into the deep', 'Sophia and Malik turn over and dive, straight into the deep, along shelves that burn gold in the light of the star. Below them it is dark blue, and no floor can be seen.', { still:'17f-into-the-deep', after:21.4 }],
  ['17g-a-plate', 440, 'A plate', 'Blue light again, between two walls full of glass plates. Sophia and Malik swim along the shelves in the light of a lamp. At one of them she stops and draws out a plate. The sign for “comes back” is cut into it.'],
  ['17h-half-an-hour', 443.4, 'Letters of light', 'Sophia holds the plate up into the golden light. It falls through the glass, and the sign for “comes back” lies on her cheek, bright. She cannot see it, but Malik can. She moves the plate, and the sign glides over to him.'],
  ['17h-half-an-hour', 459.5, 'The hall answers', 'All the shelves around the two burn gold, and fine rays rise from the plates. Then the whole hall: high on its dark ceiling, put together out of patches of light, stands one great sign, “comes back”.', { still:'17h-the-hall-answers', after:8.3 }],
  ['17h-half-an-hour', 465.6, 'Up in the moonlight', 'Blue light. The two swim up towards the window with glass plates strapped to their backs, like the beings on the monoliths.', { still:'17h-up-in-the-moonlight', after:20.42 }],
  ['17h-half-an-hour', 473.6, 'Twelve plates', 'Sophia and Malik kneel on the clear floor beside a padded case with twelve plates. Her glove lies flat on the glass, and she looks down once more.', { still:'17h-twelve-plates', after:29.2 }],
  ['18-the-last-burst', 488.2, 'All the light we have', 'Two small lamps rise in complete darkness. All the lamps of the Stargazer come on, and the crater lies in white light. A photograph begins to build up on the screen, line by line. Then the lamps go out and the picture stops. The library shines blue.'],
  ['19-architect', 501, 'Your task', 'The Captain, lit only by the library. He presses the key of the intercom, and nothing happens. He turns to you.'],
];
const scenes = told.map(([shot, held, title, picture, { still = shot, after = 0 } = {}]) => ({ at:plan.find(({ name }) => name === shot).from+after, title, picture, held, still:file(still+'.webp') }));

// Kite is the ship’s software, and is only heard.
const kite = { name:'Kite', role:'Coding agent' };
const people = { captain, hana:astrophysicist, engineer, pilot, kite };
// The recordings were written in British English. What one reads on the site is American.
const written = words => words.replaceAll('kilometre', 'kilometer');
// Where the lower edge of the picture is what one reads or counts, the words stand at the top.
const readBelow = [[52.4, 60.39], [126.2, 142.2], [161.7, 169.3], [199.8, 206.9], [261.4, 266.8]];
/** As many letters as fit into two rows. */
const twoRows = 78;
/** A line as captions that fit in two rows: whole sentences as long as they fit together, each with the second of its first word. */
function captionsOf({ who, words, begins, at, lasts }, n) {
  const pieces = [];
  let count = 0;
  for (const sentence of words.match(/[^.!?…]+[.!?…]+[”’]*\s*/g) ?? [words]) {
    const text = sentence.trim(), last = pieces.at(-1);
    if (last && (last.words+' '+text).length <= twoRows) last.words += ' '+text;
    else pieces.push({ at:count ? begins+at[count] : begins, words:text });
    count += text.split(/\s+/).length;
  }
  // The last words stay a moment longer, unless somebody else begins.
  const over = Math.min(begins+lasts+.25, spoken[n+1]?.begins ?? length);
  return pieces.map((piece, i) => ({ ...piece, words:written(piece.words), until:pieces[i+1]?.at ?? over, speaker:people[who], above:readBelow.some(([from, to]) => piece.at >= from-.5 && piece.at < to) }));
}

export const firstWord = {
  title:'The First Word',
  after:'After the long watch',
  about:'The Stargazer has reached the crater full of monoliths. Every mark can be seen, but nobody is left who could say what the marks mean. The crew begins to read.',
  length,
  scenes,
  cover:27,
  lines:spoken.flatMap(captionsOf),
  gentle:true,
  /** Draws the clip live into HOST with the game's CAMERA, see vista.mjs. */
  async live(host, camera) {
    const [{ createLiveFilm }, { film }, { calmed }, { withArchive }, { constrainedDevice }] = await Promise.all([import('./live-film.mjs'), import('./first-word-shots.mjs'), import('./first-word-calm.mjs'), import('./archive-in-film.mjs'), import('../render-budget.mjs')]);
    const small = constrainedDevice(), shotAt = time => (film.shots.findLast(({ from }) => time >= from) ?? film.shots[0]).name;
    return calmed(withArchive(createLiveFilm(host, film, { view:camera, small }), host, { shotAt, scenes, small }), host);
  },
};
