// The story clips that play between two exercises, by the exercise they follow. Times are seconds from the beginning.
// story-film.mjs plays them, and takes the captions and the scene in words from here.
import { phrases } from './cold-plates-clock.mjs';
import { clipEffects, mixedFor } from './foley.mjs';
import { deadAir, deadAirReel } from './dead-air-film.mjs';
import { recordings as english } from './film-recordings.mjs';
import { firstWord } from './first-word/first-word-film.mjs';
import { opening, openingLevel, openingReel, themeBegins } from './opening-film.mjs';
import { otherAstronomers } from './other-astronomers-film.mjs';
import { passageFilms } from './passage-films.mjs';
import { constrainedDevice } from './render-budget.mjs';
import { englishCaptions } from './story-reel.mjs';
import { astrophysicist, captain, engineer, pilot } from './voyage.mjs';

const file = name => new URL('../../assets/voidbound/film/' + name, import.meta.url).href;
const dialogue = name => file(name+'-voices.m4a?take='+english[name].slice(0,16));
// Relative to the recorded score and each scene's fades, before the listener's volume control.
const scoreGain = 1.2;

export const storyFilms = {
  opening: {
    ...opening,
    englishCaptions: englishCaptions(openingReel, opening.lines),
    title: 'Stargazer',
    after: 'A software architecture adventure',
    about: 'A star twelve light-years away is counting in prime numbers. You’re the software architect aboard the Stargazer, the ship built to find out who is counting.',
    called: 'intro',
    sound: dialogue('opening'),
    music: new URL('../../assets/voidbound/music/first-contact.mp3', import.meta.url).href,
    musicLevel(time) {
      const [level, seconds] = openingLevel(time);
      return [level * scoreGain, seconds];
    },
    themeBegins,
    effects: file('opening-effects.m4a?mix=' + mixedFor.openingEffects),
    gentle: true,
    async live(host, camera) {
      const { createClipPictures } = await import('./clip-pictures.mjs');
      return createClipPictures(host, camera, openingReel);
    },
  },
  'dead-air': {
    ...deadAir,
    englishCaptions: englishCaptions(deadAirReel, deadAir.lines),
    title: 'Eyes on the star',
    after: 'After the first repair',
    about: 'The fans run again. Now the crew of the Stargazer looks up at the star that counts, and sees what surrounds it.',
    sound: dialogue('dead-air'),
    music: new URL('../../assets/voidbound/music/clip-1.mp3?mix=' + mixedFor.music, import.meta.url).href,
    musicLevel: .42 * scoreGain,
    effects: new URL('../../assets/voidbound/' + clipEffects, import.meta.url).href,
    /** As loud beside the music as in the next clip, for they share some of their sounds. */
    effectsLevel: .77,
    gentle: true,
    async live(host, camera) {
      const { createClipPictures } = await import('./clip-pictures.mjs');
      return createClipPictures(host, camera, deadAirReel);
    },
  },
  'new-instrument': {
    title: 'Cold Plates',
    length: 269.4,
    /** The title page: what comes before the film, what it is about, and the second whose picture stands behind the words. */
    after: 'After the new instrument',
    about: 'The new instrument has watched a whole count. Now the crew of the Stargazer looks into the shell around the star, and wonders why anybody would build it.',
    cover: 73.6,
    sound: dialogue('cold-plates'),
    music: file('cold-plates-music.m4a'),
    musicLevel: scoreGain,
    /** The burning star, the plates and the ship. How loud they are beside the music can be set here: 1 is as they were recorded, 2 is 6 dB more. */
    effects: file('cold-plates-effects.m4a'),
    effectsLevel: .77,
    /** The star can also dim gently, see gentle-light.mjs. */
    gentle: true,
    /** Draws the clip live into HOST with the game's CAMERA, see vista.mjs. */
    async live(host, camera) {
      const { createColdPlates } = await import('./cold-plates.mjs');
      return createColdPlates(host, { view: camera, small: constrainedDevice() });
    },
    scenes: [
      { at: 0, title: 'Night watch', picture: 'The Stargazer, dark with rows of warm windows, glides by night over a green world where curtains of aurora slowly wind. The Milky Way leads from her to one small star, a little yellower than the others.', held: 6, still: file('cold-plates-01.webp') },
      { at: 9.17, title: 'The ship’s log', picture: 'Everything sinks into the dark except that yellow star, and around it appear a window and the Captain at his desk, a finger at his earpiece. The picture fades, and the bridge appears. The green world lies bright in its great window. Sophia sits at her console in front of it, her cheek in her hand.', held: 13.5, still: file('cold-plates-02.webp') },
      { at: 22.01, title: 'Dawn', picture: 'The whole bridge, with the bright green world, the ringed planet and the star in its window. A round shell of great dark arches stands around the star, and one sees it blaze between them. Sophia lifts her head and looks up. The star dims twice: the shell goes black, and the bridge goes dark with it.', held: 28.2, still: file('cold-plates-03.webp') },
      { at: 29.47, title: 'Two cameras', picture: 'Sophia looks up and beams. Then she turns to you.', held: 34.6, still: file('cold-plates-04.webp') },
      { at: 35.65, title: 'The other half', card: 'After the whole count', picture: 'The probe’s picture, from inside the shell, close above one of the plates. The star seems to stand there whole, and girders and rows of plates curve all around it. But a fine edge runs across the picture and through the star: the plate is a perfect mirror, and the lower half of the star is a reflection.', held: 48, still: file('cold-plates-05.webp') },
      { at: 52.76, title: 'On both sides', picture: 'The view goes around a plate. First the fire of the star stands in it. Then one sees it from the side, and nothing is left of it but a thin line. On its other face lies the night.', held: 61.1, still: file('cold-plates-06.webp') },
      { at: 62.2, title: 'Around the star', picture: 'The view rises into the dome of the shell. Ribs and girders curve up over the star and meet high above it, with rows of small mirrors between them.', held: 65.2, still: file('cold-plates-07.webp') },
      { at: 67.24, title: 'Into the dark', picture: 'The whole shell from the ship: a round building of great arches and rose windows, as large as a sun, with the star burning in the middle. Then all its plates close, and it goes black. The view dives between two arches into the dark, down to the closed plates, in which the stars are mirrored.', held: 67.5, still: file('cold-plates-08.webp') },
      { at: 73.5, title: 'Two skies', picture: 'A wide plain of closed mirrors, with fine glowing lines between them. The Milky Way stands over it, and a second one lies below in the mirrors. The probe flies between the two. Then all the plates open at once, and the star blazes up from below. They close again, and the view rises in the dark past a great arch.', held: 76.6, still: file('cold-plates-09.webp') },
      { at: 81, title: 'All at once', card: 'Recorded during the count', picture: 'The whole shell lies below. It opens and blazes, and five times all its plates close in the same moment. Then it stays dark, and the view flies to a tiny light before it: the probe, a small machine from Earth. Behind her the plates open, and the star breaks out between turning mirrors.', held: 83, still: file('cold-plates-10.webp') },
      { at: phrases.doubt, title: 'The Captain’s doubt', picture: 'The Captain and Sophia side by side at the window.', held: 98.6, still: file('cold-plates-11.webp') },
      { at: 109.95, title: 'Light in the hall', picture: 'The window darkens. Points of light rise on the bridge and gather into a model of the star in its shell. The model opens, so that one sees inside. Golden rays run from the star to the plates all around it, and straight back into the star.', held: 117.4, still: file('cold-plates-12.webp') },
      { at: 121, title: 'A few of them lean', picture: 'Twenty-eight plates of the model, in a wide arc, swing out of line and turn white. The light that falls on them leaves the shell to one side, out of the picture, and with every count it turns a little. Then the view draws back: all their beams meet at a small moon of the ringed planet, and they follow it on its way.', held: 132.1, still: file('cold-plates-13.webp') },
      { at: 133.56, title: 'The telescope', picture: 'On the hull of the Stargazer, before a sky of fine stars and colored gas, the big telescope turns to a point of light beside the ringed planet. The view follows its look past the glowing planet, and the point grows into a moon: small and gray, half of it lit, with a black crater at its pole.', held: 136.6, still: file('cold-plates-14.webp') },
      { at: phrases.rests, title: 'Waiting', picture: 'Two coffee mugs and a folded paper bird beside a console. The star shines through the window.', held: 153, still: file('cold-plates-15.webp') },
      { at: 156.2, title: 'The next count', card: 'Two hours later', picture: 'The black crater on the main screen. The view flies over the chair into it, until the crater fills the picture, and waits. Then the star goes dark, and a thin line of gold appears on the far wall of the crater. With every dim it creeps farther down, until it touches the first rows of something regular.', held: 164.9, still: file('cold-plates-16.webp') },
      { at: 166.5, title: 'Something is there', picture: 'Half of the crater lies in golden light, half in blue night. Something regular stands in it, too blurred to make out.', held: 174.3, still: file('cold-plates-17.webp') },
      { at: 175.9, title: 'The monoliths', picture: 'The telescope comes closer: rows and rows of tall monoliths at the foot of the crater’s wall, still blurred. Each has other dark patches.', held: 195.6, still: file('cold-plates-18.webp') },
      { at: phrases.sophia, title: 'Sophia’s idea', picture: 'Sophia, her face in the light of the monoliths. She begins to smile. The view moves on until the Captain stands beside her, in the same golden light. He asks, and she answers, full of hope.', held: 203.4, still: file('cold-plates-19.webp') },
      { at: phrases.toCaptain, title: 'The decision', picture: 'The Captain alone, his eyes on the monoliths. The light on his face dims with the star. Then the view moves back to Sophia, who stands in front of him and looks at the star. He looks down at her, and he smiles.', held: 220.8, still: file('cold-plates-20.webp') },
      { at: 221.98, title: 'The order', picture: 'The bridge with its great window. The golden star and the ringed planet stand above the green world. The Captain gives his order, and Malik answers. The view goes slowly towards the ringed planet.', held: 228, still: file('cold-plates-21.webp') },
      { at: 236.1, title: 'Across the rings', picture: 'Close beside the hull of the Stargazer, with her name on it in large letters. She flies faster than the view, and her arches and blue engines pass by. The view turns after her: she races low over the rings of the planet, over countless bright lanes of ice and stone. Then it rises. Before her lie the whole ring, the dark planet with its glowing cracks, and far ahead a small moon. The star begins to count again: two, three. With every dim, gold flashes in the crater of the moon.', held: 240.7, still: file('cold-plates-22.webp') },
      { at: 245.55, title: 'Your task', picture: 'The bridge in the shadow of the planet. The Captain comes out of the dark into the light of the ring and turns to you. With every dim of the star, a small light far ahead flashes. Then everything goes dark but this one light, and the ship turns to it. It comes closer: a small dark moon, and with every dim the crater at its pole fills with gold. At last the moon sinks into the dark, and only that light is left.', held: 251.9, still: file('cold-plates-23.webp') },
    ],
    lines: [
      { at: 1.6, until: 9.14, speaker: captain, words: 'Ship’s log. The antenna is still down, so nobody at home will hear this for a long time.' },
      { at: 10.4, until: 13.69, speaker: captain, words: 'From here the Sun is just another star.' },
      { at: 13.69, until: 16.19, speaker: captain, words: 'I keep looking for it anyway.' },
      { at: 16.7, until: 19.25, speaker: captain, words: 'Sophia is still at her console.' },
      { at: 19.25, until: 22.04, speaker: captain, words: 'I’ve stopped telling her to take a break.' },
      { at: 22.6, until: 24.52, speaker: pilot, words: 'Five seconds to dawn.' },
      { at: 29.4, until: 32.82, speaker: astrophysicist, words: 'There! Two! And both cameras have it!' },
      { at: 33.2, until: 35.33, speaker: astrophysicist, words: 'Nice work, Architect.' },
      { at: 36.9, until: 40.17, speaker: pilot, words: 'This is from our probe, just above one of the plates.' },
      { at: 40.17, until: 42.72, speaker: pilot, words: 'Each of them is larger than Earth.' },
      { at: 42.72, until: 45.7, speaker: pilot, words: 'All our continents would fit on this one.' },
      { at: 45.7, until: 49.58, speaker: astrophysicist, words: 'The plates never warmed up, not once in the whole count.' },
      { at: 49.58, until: 51.23, speaker: astrophysicist, words: 'Do you know what that means?' },
      { at: 51.23, until: 53, speaker: astrophysicist, words: 'They’re mirrors!' },
      { at: 53, until: 55.19, speaker: engineer, words: 'So I was wrong about the power plant.' },
      { at: 55.19, until: 57.08, speaker: engineer, words: 'But look at them from the side.' },
      { at: 57.08, until: 61.62, speaker: engineer, words: 'They’re as thin as a soap bubble, with a mirror on both sides.' },
      { at: 61.62, until: 65.02, speaker: pilot, words: 'You can’t wrap a star in soap bubbles.' },
      { at: 65.02, until: 66.99, speaker: engineer, words: 'Well, somebody did.' },
      { at: 66.99, until: 71.6, speaker: engineer, words: 'And all those plates together weigh less than a small asteroid.' },
      { at: 71.6, until: 74.3, speaker: astrophysicist, words: 'And they move at almost light speed!' },
      { at: 74.3, until: 80.85, speaker: astrophysicist, words: 'Light takes seven seconds to cross that shell, and they still all close at the same moment!' },
      { at: 80.85, until: 83.52, speaker: engineer, words: 'Then they can’t be waiting for a signal.' },
      { at: 83.52, until: 87, speaker: engineer, words: 'Every plate has to know the count by itself.' },
      { at: 87, until: 90.5, speaker: pilot, words: 'And they got that far without destroying themselves.' },
      { at: 90.5, until: 92.55, speaker: pilot, words: 'That gives me hope for us.' },
      { at: 92.55, until: 96.52, speaker: captain, words: 'It’s the finest piece of engineering I’ve ever seen.' },
      { at: 96.52, until: 103.65, speaker: captain, words: 'But if I could build that, I’d think twice before I told the whole galaxy where I live.' },
      { at: 103.65, until: 106.65, speaker: astrophysicist, words: 'Unless they wanted somebody to come.' },
      { at: 106.65, until: 109.55, speaker: captain, words: 'Then I’d like to know why.' },
      { at: 110.6, until: 114.25, speaker: captain, words: 'If they’re mirrors, where does all that light go?' },
      { at: 114.3, until: 119.02, speaker: engineer, words: 'Nearly all of them face the star, so the light goes straight back.' },
      { at: 119.02, until: 121.04, speaker: astrophysicist, words: 'Nearly all of them?' },
      { at: 121.04, until: 122.81, speaker: engineer, words: 'A few of them lean.' },
      { at: 122.81, until: 127.1, speaker: engineer, words: 'And they keep turning, a little more with every count.' },
      { at: 127.1, until: 129.32, speaker: pilot, words: 'Then they’re tracking something.' },
      { at: 129.32, until: 130.74, speaker: pilot, words: 'There, Captain.' },
      { at: 130.74, until: 133.1, speaker: pilot, words: 'It’s a moon of the ringed planet.' },
      { at: 133.1, until: 134.6, speaker: captain, words: 'On screen.' },
      { at: 134.6, until: 137.86, speaker: pilot, words: 'This should be close enough to see through our telescope.' },
      { at: 138.95, until: 142.02, speaker: pilot, words: 'The star never shines into that crater.' },
      { at: 142.02, until: 144.5, speaker: pilot, words: 'It’s always dark down there.' },
      { at: 144.5, until: 147.03, speaker: astrophysicist, words: 'Let’s see what happens when the star dims.' },
      { at: 147.03, until: 149.8, speaker: astrophysicist, words: 'This is where the reflections should land.' },
      { at: 149.8, until: 151.92, speaker: engineer, words: 'Two hours until the next count.' },
      { at: 151.92, until: 153.05, speaker: engineer, words: 'Who wants coffee?' },
      { at: 153.05, until: 156.66, speaker: astrophysicist, words: 'Me! Not that I could sleep now anyway.' },
      { at: 156.66, until: 158.2, speaker: pilot, words: 'Next count in three.' },
      { at: 158.2, until: 159.95, speaker: pilot, words: 'Two. One.' },
      { at: 175.6, until: 177.52, speaker: captain, words: 'What am I looking at?' },
      { at: 179.2, until: 184.6, speaker: engineer, words: 'Monoliths. Thousands of them, and each one is a kilometer tall.' },
      { at: 184.6, until: 187.19, speaker: astrophysicist, words: 'Wait, there are marks on them!' },
      { at: 187.19, until: 190.1, speaker: astrophysicist, words: 'And look, every one of them is different!' },
      { at: 190.1, until: 193.1, speaker: pilot, words: 'Why would you put that into a moon crater?' },
      { at: 193.1, until: 197.16, speaker: engineer, words: 'Because on the moon it’s cold, and there’s no air.' },
      { at: 197.16, until: 200.3, speaker: engineer, words: 'Nothing down there would ever wear out.' },
      { at: 200.3, until: 202.41, speaker: astrophysicist, words: 'So they wanted it to last.' },
      { at: 202.41, until: 205.6, speaker: astrophysicist, words: 'Oh, I think it’s a library!' },
      { at: 205.6, until: 206.7, speaker: captain, words: 'Can we read it?' },
      { at: 206.7, until: 209.65, speaker: astrophysicist, words: 'Not from here. But we could go there.' },
      { at: 209.65, until: 214.93, speaker: captain, words: 'They have a whole star to work with, and that’s what they keep the light on for.' },
      { at: 215.6, until: 218.22, speaker: astrophysicist, words: 'That doesn’t sound like a trap to me.' },
      { at: 218.5, until: 220.53, speaker: captain, words: 'No. It doesn’t.' },
      { at: 222.3, until: 225.19, speaker: captain, words: 'All right. Malik, take us over there.' },
      { at: 225.19, until: 228.68, speaker: captain, words: 'But have a way out ready before we go in.' },
      { at: 228.9, until: 231.28, speaker: pilot, words: 'Aye, Captain. It’ll be slow.' },
      { at: 231.28, until: 233.97, speaker: pilot, words: 'There’s a lot of rubble around that planet.' },
      { at: 234.2, until: 236.05, speaker: captain, words: 'Slow is fine.' },
      { at: 246.2, until: 250.07, speaker: captain, words: 'Architect, their light is all we’ll have down there.' },
      { at: 250.07, until: 254.85, speaker: captain, words: 'Malik needs it to fly, and Sophia needs it to read.' },
      { at: 254.85, until: 257.44, speaker: captain, words: 'Make it work for both of them.' },
    ],
  },
  'keep-watching': {
    ...firstWord,
    sound: dialogue('first-word'),
    music: file('first-word-music.m4a?mix=c81c2c15759c6ba0'),
    effects: file('first-word-effects.m4a?mix=99c0ddc59a2c3d52'),
  },
  'last-light': {
    ...otherAstronomers,
    sound: dialogue('other-astronomers'),
    music: file('other-astronomers-music.m4a?mix=556400179b90d728'),
    effects: file('other-astronomers-effects.m4a?mix=38c1f6f77de611ae'),
  },
};

// Match the picture by name so edits to the running order keep the same title page.
const covers = {
  opening: ['hill.webp', '-16%'],
  'dead-air': ['clip-rings.webp', '-7%'],
  'new-instrument': ['cold-plates-13.webp', '-21%'],
  'keep-watching': ['first-word-09b-no-two-alike.webp', '0%'],
};
for (const [id, film] of Object.entries(storyFilms)) {
  if (!covers[id]) continue;
  const [picture, shift] = covers[id];
  film.poster = film.scenes.find(scene => scene.still?.endsWith('/' + picture))?.still;
  film.coverShift = shift;
}

// Start each performance alongside its pictures and finish before the first frame.
// A different soundtrack keeps its own mouth timings. Silent shots need no download.
for (const name of ['opening', 'dead-air', 'cold-plates', 'first-word']) {
  if (!english[name]) continue;
  const sound = dialogue(name);
  const film = Object.values(storyFilms).find(entry => entry.sound === sound);
  if (!film) continue;
  const live = film.live;
  film.live = async (host, camera) => {
    const acting = import('./film-performance.mjs').then(module => module.prepareFilmActing(name));
    const [pictures] = await Promise.all([live(host, camera), acting]);
    return pictures;
  };
}

/** The scenes after the later missions. The theme of the bridge plays under them. */
export const passageFilm = name => ({
  ...passageFilms[name],
  sound: file(`passage-${name}.m4a?mix=` + mixedFor.passages),
  async live(host, camera) {
    const { createClipPictures } = await import('./clip-pictures.mjs');
    return createClipPictures(host, camera, passageFilms[name].reel);
  },
});
