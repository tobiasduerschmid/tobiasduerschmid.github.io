// Times are seconds relative to the word in this recording. Cues change
// the feeling of a line without changing where the speaker is looking.
// Keep small, personal beats here. Camera blocking belongs in acting.mjs.
export const deliveries = {
  'lost-0': { cues:[
    { at:'changed', emotion:{ smile:-.15, inner:.35, press:.4 }, offset:-.24, attack:.74, hold:1.8 },
  ] },
  'lost-2': { cues:[
    { at:'interesting', emotion:'interest', intensity:.56, offset:-.12, hold:.56 },
  ] },
  'shipyard-3': { cues:[
    { at:'scared', emotion:{ inner:.81, squint:-.25, incline:-.44, press:.42 }, offset:-.24, attack:.47, until:'we', release:.72 },
  ] },
  'preface-0': { cues:[
    { at:'father', emotion:'affection', intensity:.72, offset:-.16, hold:.7 },
    { at:'danger', emotion:'concern', intensity:.82, offset:-.24, attack:.49, hold:1.1 },
  ] },
  'preface-1': { cues:[{ at:'paradise', emotion:'relief', intensity:.5, offset:-.23 }] },
  'preface-2': { cues:[{ at:'curious', emotion:'interest', intensity:.76, offset:-.13 }] },
  'preface-5': { cues:[{ at:'beautiful', emotion:'joy', intensity:.44, offset:-.23 }] },
  'distress-1': { cues:[
    { at:'half', emotion:'affection', intensity:.57, offset:-.08, attack:.42, hold:.8 },
    { at:'what', emotion:'concern', intensity:.44, offset:-.11, hold:1 },
  ] },
  'crossing-0': { speech:{ jaw:.95, lips:.97 }, cues:[
    { at:"let's", emotion:'affection', intensity:.62, attack:.41, hold:.52 },
    { at:'out', emotion:{ lean:.42 }, offset:-.11, attack:.52 },
  ] },
  'arrival-dark-0': { cues:[{ at:'antenna', emotion:'alarm', intensity:.41, attack:.19 }] },
  'arrival-dark-5': { cues:[
    { at:'finally', emotion:'relief', offset:-.11, attack:.54, hold:.64, release:.51 },
    { at:'but', emotion:'concern', intensity:.64, offset:-.16, attack:.29 },
  ] },
  'air-loss-0': { cues:[
    { at:'lost', emotion:'alarm', intensity:.45, offset:-.14, attack:.19, hold:.13 },
    { at:'oxygen', emotion:'resolve', intensity:.5, attack:.42, hold:.46 },
  ] },
  'air-loss-2': { cues:[
    { at:'yesterday', emotion:'concern', intensity:.71, offset:-.21, attack:.45, hold:.52 },
    { at:'myself', emotion:'regret', intensity:.69, offset:-.24, hold:.52 },
  ] },
  // Let the sound of the fans register before Mara gives the student
  // credit. Her attention shifts back to the radio on the next line.
  'restored-0': { cues:[
    { at:'turning', emotion:'relief', intensity:.55, offset:-.33, attack:.54 },
    { at:'fix', emotion:'joy', intensity:.68, offset:-.18, attack:.49, hold:.68 },
  ] },
  'restored-1': { cues:[
    { at:'pulse', emotion:'interest', intensity:.58, offset:-.17, attack:.34 },
  ] },
  'safe-dock-0': { cues:[
    { at:'green', emotion:'relief', intensity:.71, offset:-.22, attack:.49, hold:.87 },
  ] },
  'voice-dock-0': { cues:[
    { at:'kept', emotion:'affection', intensity:.52, offset:-.17, until:'open' },
    { at:'sophia', emotion:'joy', intensity:.57, offset:-.23, hold:.77 },
  ] },
  'chart-dock-0': { cues:[
    { at:'alone', emotion:'relief', intensity:.58, offset:-.24 },
    { at:'buoy', emotion:'interest', intensity:.72, offset:-.28, until:'charts' },
  ] },
  'bridge-0': { cues:[
    { at:'people', emotion:'concern', intensity:.61, offset:-.28, attack:.54, until:'air' },
  ] },
  'bridge-3': { cues:[
    { at:'blew', emotion:'alarm', intensity:.42, offset:-.16, attack:.23, hold:.12 },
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
    { at:'stops', emotion:'alarm', intensity:.66, offset:-.16, attack:.22, hold:.32 },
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
