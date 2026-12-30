import { mixed, soft } from './library-cameras.mjs';
import { lazily } from './library-swimming.mjs';
import { ends, line, said, shot } from './first-word-times.mjs';
import { middleOf, onWall } from './library-valley-places.mjs';
import { rowCamera } from './reading-path.mjs';

// The side of the reading wall that the light reaches. Everything the crew reads there has its own place on it, so nothing has to change while one looks: the lesson on the first four
// monoliths, the digits on the next four, the words on the three after them, over these the second picture, and on the last one the little one alone. What happens hangs on the words
// that somebody says, so a new recording moves the pictures with it. The camera is in reading-path.mjs, and what stands on the dark side in library-dark-side.mjs.

/** The light in which one can read: gold from the plates, falling flat over the faces, and behind the wall the cold shade begins. */
export const reading = { plates:[0, .78, 1], dawn:[0, -1, 60, 6], returned:.2, night:.35, golden:.8, rake:[.15, .50, -.85], deep:2.3, falls:.62, shines:.22, hidden:0, star:0 };
/** And the light on the other side, where only the stars shine. They are too weak to show what is carved. */
const night = { plates:[0, 0, 1], dawn:[0, -1, 60, 6], returned:0, night:.62, golden:.8, rake:reading.rake, deep:2.4, falls:.5, shines:.32, hidden:1, star:.4 };
/** From 0 to 1 when somebody says it: a third of a second is quick enough to belong to the word, and too slow for a flash. */
const at = (time, second, lasts = .45) => soft(time, second-.08, second-.08+lasts);

/**
 * The border of the light when it stands so far ALONG the wall, half a kilometre above the ground: gold on the left of it, night on the right. It runs slanting over the wall and the ground, and behind the
 * wall it is night already. The painter makes it a little uneven, see platesAt in library-valley-light.mjs. Here it has to be where the words are, so that is taken off again.
 */
function borderAt(along) {
  const across = [-.35, -.937], [x, , z] = onWall(along, 0), uneven = 1.3*Math.sin(.21*x+.13*z)+.7*Math.sin(.47*x-.38*z);
  return { dawn:[...across, x*across[0]+z*across[1]-uneven, .55], slant:1.2, far:.10 };
}

// --- The first great picture, in take 2 ---------------------------------------------------------------------------------------
/** A row of its own, on which two beings swim. Nothing moves but the camera. */
const theyWait = lazily(() => ({ moment:time => ({ ...reading, ...borderAt(7.3), camera:rowCamera(time), story:1 }) }));

// --- What stands where ------------------------------------------------------------------------------------------------------
/** The light counts along in the lesson: one after the other the dots of the big one get brighter, and then those that the little one has made after it. */
const lessonLight = lazily(() => {
  const { from, to } = shot('10-it-teaches-it-to-count'), step = (to-from)/8, turn = (time, n, many) => many*soft(time, from+n*step, from+(n+.9)*step), after = ends('Numbers are something');
  return time => {
    const stays = 1-soft(time, after, after+1.2);
    return { counting:[1, 2, 3].map((many, n) => stays*turn(time, 2*n+.3, many)), copied:[1, 2, 3].map((many, n) => stays*turn(time, 2*n+1.3, many)), read:[0, 1, 2, 3].map(on => ({ on, light:1-.70*soft(time, after, after+1.8) })) };
  };
});

/** What has been read goes back into weaker light, so that one looks where the crew looks. */
const fades = (time, second) => 1-.62*at(time, second, 1.4);
/** A sign of which somebody speaks is the brightest place in the picture. */
const bright = 1.7;

/** The two signs under the little one on the last monolith say more than its picture shows. */
const lastSigns = lazily(() => {
  const big = said('the big one comes back. So'), back = said('comes back. So');
  return time => ({ on:11, lit:[at(time, big)*(1-.5*at(time, back)), at(time, back)] });
});

const digits = lazily(() => {
  const mark = said('own mark'), eleven = said('up to eleven'), twelve = said('Then twelve'), two = said('gets two'), hands = said('Look at their hands'), fingers = said('Twelve fingers');
  // The dots are there from the beginning. While Kite counts them, one after the other gets brighter.
  const counted = (time, from, many, step) => Math.min(many, Math.max(0, (time-from)/step));
  return time => [
    { on:4, light:fades(time, twelve), lit:[at(time, mark)*(1-.6*at(time, eleven))] }, // two
    { on:5, light:fades(time, hands), counted:counted(time, eleven, 11, .10), lit:[at(time, eleven+1.2)*(1-.6*at(time, twelve))] }, // eleven
    { on:6, light:fades(time, hands), counted:counted(time, twelve-.1, 12, .07), lit:[at(time, two+.1), at(time, two+.45)].map(v => v*(1-.6*at(time, hands))) }, // twelve
    // The builder with open arms. Its fingers get brighter one after the other, and the stone around them steps back.
    { on:7, light:1-.35*at(time, fingers-.6, 1.2), counted:counted(time, fingers-.2, 12, .09) },
  ];
});

const words = lazily(() => {
  const one = said('has one sign'), withLittle = said('With the little one, there'), there = said('there are two'), same = said('the same sign, only smaller'), means = said('“little one”!'), third = said('Then what’s this?');
  const big = said('Big one, something'), unknown = said('something, little'), little = line('Big one, something').begins+line('Big one, something').at[6], where = said('where else is that sign'), fits = said('It fits the pictures'), leaves = said('We need one that');
  return time => {
    const over = 1-.55*at(time, third, 1), learned = .85*at(time, fits)*(1-.7*at(time, leaves, 1.5));
    return [
      { on:8, light:.40+.60*over, lit:[bright*(at(time, one)*(1-.5*at(time, there))+.5*at(time, same))*over] }, // big
      { on:9, light:.40+.60*over, lit:[bright*at(time, there)*(1-.6*at(time, means))*over, bright*(at(time, there+.2)+.25*at(time, same))*over] }, // big and little
      { on:10, lit:[bright*at(time, big)*(1-at(time, unknown)), bright*at(time, unknown)*(.8+.2*at(time, where))*(1-at(time, where+2.5, 1))+learned, bright*at(time, little)*(1-at(time, little+1.4))] }, // big turns to little
    ];
  };
});

const secondPicture = lazily(() => {
  const searches = said('Kite, where else'), under = said('Under a light'), out = said('goes out'), back = said('No. But it comes back'), word = said('comes back!'), fits = said('It fits the pictures'), leaves = said('We need one that');
  return time => {
    // Nobody has looked up there before he finds it.
    const light = mixed(.10, 1, soft(time, searches+1.6, under+.9)), night = soft(time, out-.1, out+2)*(1-soft(time, back+.3, word)), aside = light*(1-.55*at(time, fits, 1));
    return [
      { on:8, high:true, light:aside*(1-.93*night), lit:[.7*at(time, under)*(1-at(time, out))] }, // light
      // While it is dark, one finds the picture without a light, and only that one.
      { on:9, high:true, light:aside }, // only water
      { on:10, high:true, light:light*(1-.93*night), lit:[.4*at(time, word)*(1-at(time, word+2)), at(time, word)*(1-.35*at(time, word+2, 1))*(1-.7*at(time, leaves, 1.5))+.35*at(time, fits)*(1-at(time, leaves, 1.5))] }, // light again
    ];
  };
});

/**
 * The light reads along with us: its border goes on to the next monolith with the word that needs it. While Kite speaks of a light that goes out, it draws back to the left, and with Malik's word it falls
 * onto the stone again. While we go round the end of the wall, this flash of the star ends, and the night of the dark side begins.
 */
export const light = lazily(() => {
  const out = said('goes out'), back = said('No. But it comes back'), word = said('comes back!'), round = said('So the next picture');
  // So far along the wall the border stands at a second, half a kilometre above the ground. A monolith is all in the light when it lies .6 to the left of it.
  const reach = monolith => middleOf(monolith)+.68, steps = [
    [0, reach(3)-.30], [said('Every number has')-.6, reach(4)], [said('up to eleven')-.5, reach(5)], [said('Then twelve')-.4, reach(6)], [said('Look at their hands')-.3, reach(7)], [said('Here! The big one')-1.2, reach(8)],
    [said('With the little one, there')-.4, reach(9)], [said('Then what’s this?')-.3, reach(10)], [said('We need one that'), reach(11)+.35],
  ];
  const comes = time => steps.slice(1).reduce((so_far, [at, to], i) => so_far+(to-steps[i][1])*soft(time, at, at+1.5), steps[0][1]);
  return time => {
    const gone = soft(time, out-.1, out+2.0)*(1-soft(time, back+.35, word+.95)), over = soft(time, round+.3, round+2.9), left = 1-over;
    return { ...mixed(reading, night, over), plates:[.10*gone, reading.plates[1]*left, 1], ...borderAt(mixed(comes(time), 4.2, gone)), returned:reading.returned*(1-.9*gone)*left, night:mixed(mixed(.40, .62, gone), night.night, over) };
  };
});

/** How the light falls on the wall at a second of take 3. What is carved there never changes, see library-valley-wall.mjs. */
export function wallAt(time) {
  const { read, ...dots } = lessonLight()(time);
  return { ...light()(time), ...dots, framed:[...read, ...digits()(time), ...words()(time), ...secondPicture()(time), lastSigns()(time)] };
}

/** What the ship's screen writes under the sign that nobody knows yet, and later under both pictures that carry it. */
export const wallWords = lazily(() => {
  const turns = said('turning around'), waits = said('waiting. That fits'), left = said('Under a light'), round = said('can’t turn around'), wait = said('doesn’t wait'), nothingLeft = said('No. But it comes back')-.35, word = said('comes back!'), leaves = said('We need one that')+1.2;
  const underLow = onWall(middleOf(10), .030), underHigh = onWall(middleOf(10), .875);
  return [
    { at:underLow, list:[{ words:'turns around?', from:turns, until:left }, { words:'waits?', from:waits, until:left }] },
    { at:underHigh, list:[{ words:'turns around?', from:ends('Under a light')-.2, struck:round, until:nothingLeft }, { words:'waits?', from:ends('Under a light')+.1, struck:wait, until:nothingLeft }] },
    { at:underHigh, list:[{ words:'comes back', from:word, until:leaves }] },
    { at:underLow, list:[{ words:'comes back', from:said('It fits the pictures')-.6, until:leaves }] },
  ];
});

/** The shot of take 2 that shows such a wall. The hall of the crew worker opens into it. */
export const wallShots = { '04-it-moves':theyWait };
