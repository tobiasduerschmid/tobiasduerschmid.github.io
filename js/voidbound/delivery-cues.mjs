// Times are seconds relative to the word in this recording. Cues change
// the feeling of a line without changing where the speaker is looking.
// Keep small, personal beats here. Where the speaker of a reply looks is
// written in acting.mjs, and everything about a film line in film-score.mjs.
import { filmScore } from './film-score.mjs';

// The feelings of a film line are in its notes.
const film = Object.fromEntries(Object.entries(filmScore).map(([clip,{ cues, speech }]) => [clip,{ cues, speech }]));

export const deliveries = {
  ...film,
  'bridge-0': { cues:[
    { at:'people', emotion:'concern', intensity:.61, offset:-.28, attack:.54, until:'reserve' },
  ] },
  'bridge-3': { cues:[
    { at:'blew', emotion:'alarm', intensity:.42, offset:-.16, attack:.36, hold:.12 },
    { at:'keep', emotion:'resolve', intensity:.55, offset:-.09, until:'teams' },
  ] },
  'intro-0-captain': { cues:[
    { at:'people', emotion:'concern', intensity:.53, offset:-.21, attack:.48, until:'reserve' },
  ] },
  'intro-1-captain': { cues:[
    { at:'camera', emotion:'interest', intensity:.51, offset:-.14, attack:.52, until:'tonight' },
  ] },
  'intro-2-pilot': { cues:[
    { at:'see', emotion:'concern', intensity:.53, offset:-.26, hold:.57, release:.47 },
  ] },
  'intro-3-engineer': { cues:[
    { at:'one', emotion:'resolve', intensity:.46, offset:-.12, hold:.58 },
    { at:'everyone', emotion:'concern', intensity:.73, offset:-.27, attack:.52, hold:.94 },
  ] },
  harbor: { cues:[
    { at:'liquid', emotion:'relief', intensity:.48, offset:-.23, attack:.61, until:'surface' },
  ] },
  drill: { speech:{ jaw:1.14, lips:1.04 }, cues:[
    { at:'never', emotion:'regret', intensity:.74, offset:-.12, attack:.39, hold:.7 },
    { at:'fails', emotion:'resolve', intensity:.45, offset:-.28 },
  ] },
  coast: { cues:[
    { at:'stops', emotion:'alarm', intensity:.66, offset:-.16, attack:.4, hold:.32 },
    { at:'controller', emotion:'resolve', intensity:.67, hold:1.6 },
  ] },
  voice: { speech:{ jaw:1.16, lips:1.03 }, cues:[
    { at:'here', emotion:'affection', intensity:.38, offset:-.18, hold:.23 },
    { at:'costs', emotion:'regret', intensity:.45, offset:-.15, hold:.61 },
  ] },
  orders: { cues:[
    { at:'third', emotion:'resolve', intensity:.6, offset:-.13 },
    { at:'own', emotion:'concern', intensity:.7, offset:-.13, hold:.79 },
  ] },
};
