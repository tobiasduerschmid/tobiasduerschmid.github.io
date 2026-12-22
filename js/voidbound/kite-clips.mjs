/**
 * Kite's lines in an exercise's Guard step are composed from the student's
 * design, so each wording is its own recording, named by its words. A changed
 * wording names a new recording, which the recordings test then finds missing.
 */
// FNV-1a: a short, stable name for a wording, the same in the browser and in Node.
function digest(text) {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** The recording of a line whose words may change: `prefix` and a digest of `text`. */
export function wordsClip(prefix, text) {
  return prefix + '-' + digest(text);
}

/** The recording that speaks `text` in Kite's voice. */
export function kiteClip(text) {
  return wordsClip('kite', text);
}

// Kite's recordings on disk (assets/voidbound/speech/kite-*.mp3), by clip name. The recordings test keeps this list
// equal to the files, so the game knows without a request which of his wordings has a voice.
const recordedKiteClips = new Set([
  'kite-03077366', 'kite-034b9e82', 'kite-0d39b3c5', 'kite-28e11ab3', 'kite-322d8c07', 'kite-7a82d73f', 'kite-ad0c5ab5',
  'kite-cba64bae', 'kite-cf7c067e',
  // Kite's correction when a controller reaches the fans within 4 or 8 ticks, on either rail.
  'kite-0c0934f7', 'kite-20d238c8', 'kite-55f7b4fb', 'kite-579994a4',
  // Kite's guide beside Dead Air, his console lines there and his corrections at every heartbeat timeout.
  'kite-00799835', 'kite-c20a9a53', 'kite-00acabe9', 'kite-01d4fb29', 'kite-02bb7eb5', 'kite-0560f40c',
  'kite-05a0b6b4', 'kite-06b09f41', 'kite-0716ee03', 'kite-07f77012', 'kite-08130ab1', 'kite-0b95d6d9',
  'kite-0bb978e8', 'kite-0ce018c0', 'kite-0e47da9c', 'kite-12d757cb', 'kite-13bbafb7', 'kite-141a13fb',
  'kite-19685bf6', 'kite-1db0f39b', 'kite-1e021152', 'kite-20fd342e', 'kite-21591d44', 'kite-21cf89dc',
  'kite-24566d76', 'kite-26fc3f97', 'kite-2703135b', 'kite-27ca1c0c', 'kite-297fc8d0', 'kite-2a5ea3d5',
  'kite-2a66d3e3', 'kite-301abff6', 'kite-30c67f77', 'kite-319acf89', 'kite-32f311d4', 'kite-34c7539b',
  'kite-35eff4ad', 'kite-37c1311f', 'kite-39ea18d4', 'kite-3cb51a1e', 'kite-3cb598ae', 'kite-3e64f5cd',
  'kite-3f9d6663', 'kite-42aa31ac', 'kite-43bb355e', 'kite-44e5cde8', 'kite-4625c223', 'kite-4751e169',
  'kite-48a01665', 'kite-48d55538', 'kite-494ad6f9', 'kite-49724ad7', 'kite-4984143d', 'kite-4a7bdd34',
  'kite-4c22c407', 'kite-4ca568cb', 'kite-4fd3b88c', 'kite-51193c4b', 'kite-52848939', 'kite-52fafe57',
  'kite-53a465f2', 'kite-53ee8079', 'kite-54613ed0', 'kite-54f884db', 'kite-57ebb93b', 'kite-58726f60',
  'kite-59f2c6ad', 'kite-5a2618b0', 'kite-5b356e6d', 'kite-5bc8248b', 'kite-5e15d310', 'kite-5f2a71b2',
  'kite-60bcfb96', 'kite-618a2739', 'kite-63257ec5', 'kite-652b6c77', 'kite-665e1317', 'kite-67f6503a',
  'kite-68166a82', 'kite-69781152', 'kite-69b4be4e', 'kite-6aaa28fa', 'kite-6b41060c', 'kite-6b4151a3',
  'kite-6cb2aa28', 'kite-708b40c7', 'kite-711f9655', 'kite-71eb3c9c', 'kite-72423ba0', 'kite-731d5866',
  'kite-73ddec54', 'kite-03f9fe24', 'kite-76ab62fa', 'kite-77169650', 'kite-776fb59f', 'kite-778dcf05',
  'kite-787af384', 'kite-79e17b57', 'kite-7cf3fde4', 'kite-7d0a189d', 'kite-7d7051db', 'kite-7e42d4d9',
  'kite-7eb84ccf', 'kite-7f0d54a5', 'kite-816e6e47', 'kite-8292e3fc', 'kite-848d972a', 'kite-857e424b',
  'kite-85b71992', 'kite-85ba507a', 'kite-889a8303', 'kite-89f14e12', 'kite-8b7e0596', 'kite-8c68f287',
  'kite-8dfcbd5c', 'kite-8e9460a0', 'kite-90916c47', 'kite-91fff365', 'kite-933bd5c2', 'kite-9383a57a',
  'kite-94ceb363', 'kite-95b8d25b', 'kite-96734f31', 'kite-97b61d50', 'kite-9b73b1dd', 'kite-a04bac8d',
  'kite-a0e3b108', 'kite-a4e6f4e8', 'kite-a719d4d2', 'kite-a7b0b72e', 'kite-a838f86e', 'kite-a99c49fb',
  'kite-af84fe21', 'kite-b1fbb7c3', 'kite-b395cc7d', 'kite-b4fb6df9', 'kite-b658ebd4', 'kite-bcfb7fa4',
  'kite-bd0153a8', 'kite-bed2be5e', 'kite-c02c25c3', 'kite-c30a9858', 'kite-c6c8511c', 'kite-ca01572c',
  'kite-ca74c8cb', 'kite-cac89694', 'kite-cbf6908d', 'kite-ce709b2f', 'kite-cf38d9ad', 'kite-cf909c41',
  'kite-cfc8733e', 'kite-d0d51cf5', 'kite-d0e18095', 'kite-d2768d48', 'kite-d28a9252', 'kite-d30414cc',
  'kite-d51fec20', 'kite-d67be932', 'kite-d85afd57', 'kite-d895da25', 'kite-d8b6b002', 'kite-d8c387f9',
  'kite-d95b80fb', 'kite-da319f03', 'kite-dbbb7820', 'kite-deed6652', 'kite-df7b54ef', 'kite-e6361f88',
  'kite-e8ac7ca7', 'kite-e8d78fd2', 'kite-ea8a37a1', 'kite-eac67d55', 'kite-eba71e07', 'kite-eca7d1b9',
  'kite-ee91b5a2', 'kite-eed9668e', 'kite-efbb58c4', 'kite-f0abe14c', 'kite-f210d0d4', 'kite-f23be149',
  'kite-f291128d', 'kite-f438794f', 'kite-f6c0cbdb', 'kite-f7a36cec', 'kite-f825ceb6', 'kite-f92d814d',
  'kite-faa66e08', 'kite-fcb68833', 'kite-fd6d2250',
]);

/**
 * Whether the line at `path` of a guide (guide.mjs guideLines) is one Kite says: his overview, each beat, the
 * backgrounds with their closing questions and answers, his follow-up answers and the sentences of "Where are we?".
 * Names, book links, the student's own choices and questions are text.
 */
export const spokenGuidePath = path =>
  /^(overview\.|problem\.|screens\.|stops\.[^.]+\.(see|todo|showed|why|yours|retry|showMe)$|concepts\.[^.]+\.(text|check|check\.\d+\.feedback)$|followUps\.[^.]+\.answer$)/.test(path);

/** Kite's clip names that have a recording. */
export const kiteRecordings = () => [...recordedKiteClips];

/**
 * Whether Kite's line `text` can be played: a recording exists for these exact words. A line without one is shown as
 * text only, with no voice control. Every view that shows a line of Kite's asks this.
 */
export function kiteVoiced(text) {
  return recordedKiteClips.has(kiteClip(text));
}

/** The recording of a crew member's check-in framing. */
export function checkInClip(text) {
  return wordsClip('checkin', text);
}

/** The recording of an exercise's payoff line. */
export function payoffClip(text) {
  return wordsClip('payoff', text);
}

// Kite's check question as recorded for Dead Air; a later exercise that asks it in the same words shares the clip.
const recordedCheckQuestion = 'Which check should I run before we go live?';

/**
 * Whether Kite's Guard line of `kind` ('patch' | 'question' | 'correction') is meant to be recorded, as the cast
 * script reads it. An exercise whose Guard lines are new marks its guard `unrecorded`; they are on-screen text until
 * the story script is recorded. Whether a wording can be played now is `kiteVoiced`.
 */
export function kiteRecorded(guard, kind, words) {
  return !guard.unrecorded || (kind === 'question' && words === recordedCheckQuestion);
}

/**
 * Each distinct wording Kite can say in the Guard step of `entry`'s exercise: `{ kind: 'patch' | 'question' |
 * 'correction', words }`, over every design that can reach Guard (`entry.design.guardedDesigns()`).
 */
export function guardLines(entry) {
  const { guard } = entry.content;
  const lines = new Map([[guard.checkQuestion, { kind: 'question', words: guard.checkQuestion }]]);
  for (const { design, controls } of entry.design.guardedDesigns()) {
    const words = entry.guardWords(design, controls);
    const patchWords = guard.patchText(words);
    const correctionWords = guard.correction(words);
    lines.set(patchWords, { kind: 'patch', words: patchWords });
    lines.set(correctionWords, { kind: 'correction', words: correctionWords });
  }
  return [...lines.values()];
}
