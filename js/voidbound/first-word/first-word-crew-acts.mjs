// How the crew plays every line of clip 3, by the words with which the line begins. What each line means stands in lines.md and voices/acting.mjs; this turns it into looks and feelings.
// An act is written in the words of film-score.mjs: whom it is for, the mood before the first word, where the eyes go from the beginning and on which word, and what somebody feels on a word:
// [word, feeling, how much, for how many seconds, how much earlier]. The first look of everybody is the great screen: that is what they talk about.
// Kite is only heard in this clip, so he has no acts.

const screen = 'windowView', act = (to, mood, looks, cues = [], more = {}) => ({ to, mood, looks:[].concat(looks[0]).length > 1 ? [screen, ...looks] : looks, cues, end:'hold', ...more });

/** For a line that has no act yet. */
export const plain = act('crew', ['interest', .4], [screen]);

export const acts = {
  // --- What might be in there?
  'We’re through the rubble': act('captain', ['interest', .45], ['to captain steady', ['library', 'down steady', -.1]], [['rubble', 'relief', .3, .8, -.1], ['library', 'interest', .6, 2.4, -.2]]),
  'Can we read it now?': act('hana', ['interest', .55], ['to hana question'], [['read', 'joy', .30, 1.6, -.15]]),
  // First she looks forward to it. Then she is honest, and the end of it is lonely.
  'At dawn we’ll see every mark.': act('captain', ['joy', .5], ['down steady', ['nobody', 'to father steady', -.15], ['left', 'lost steady', -.1]], [['every', 'joy', .7, 1.2, -.2], ['nobody', 'interest', .6, 1.0, -.2], ['ask', 'longing', .7, 2.6, -.3]]),
  'I hope it says how': act('crew', ['hope', .55], [screen, ['dyson', 'wonder', -.1]], [['build', 'interest', .6, 1.2, -.2], ['sphere', 'joy', .42, 2.2, -.2]]),
  'Or where they all went': act('self', ['longing', .6], ['skyward'], [['went', 'longing', .6, 1.0], ['why', 'longing', .8, 2.6, -.2]]),
  'Or all their scientific': act('crew', ['joy', .5], ['skyward', ['physics', 'wonder', -.1], ['engineering', 'skyward']], [['all', 'interest', .95, 1.0, -.25], ['physics', 'joy', .75, .9, -.1], ['chemistry', 'joy', .8, .9, -.1], ['engineering', 'joy', .95, 2.4, -.1]]),
  // He asks because he is curious. Then he decides, and looks at the one he would have to send.
  'Or why they wanted': act('hana', ['interest', .45], ['down steady', ['know', 'lost steady', -.1], ['send', 'to hana steady', -.2]], [['why', 'interest', .6, 1.6, -.1], ['know', 'resolve', .22, 1.2], ['anyone', 'concern', .30, 1.0, -.2], ['there', 'affection', .5, 2.4]]),
  // She takes his order as an invitation, and the archive opens around her.
  'Then let’s find out! They built': act('captain', ['joy', .7], ['skyward', ['they', 'study', -.1], ['read', 'skyward', -.1], ['place', 'wonder', -.1]], [['find', 'joy', .9, .9, -.2], ['read', 'interest', .8, 1.0, -.2], ['place', 'interest', .9, .8, -.2], ['start', 'hope', .9, 2.0, -.2]]),

  // She likes Sophia's idea, and she sees the difficulty.
  'But with every flash': act('crew', ['interest', .3], [screen, ['every', 'compare', -.1], ['different', 'to crew question', -.1]], [['another', 'interest', .4, 1.0, -.1], ['every', 'concern', .22, .8], ['different', 'joy', .30, 2.0, -.1]]),
  // This is no correction, she has found something. She follows it with her eyes from row to row.
  'Not quite.': act('self', ['joy', .4], ['study', ['this', 'skyward', -.15], ['time', 'wonder', -.1]], [['quite', 'joy', .45, .9], ['shape', 'interest', .9, 1.2, -.3], ['five', 'interest', .7, 1.0, -.1], ['farther', 'hope', .7, .9, -.2], ['along', 'joy', .55, 2.4]]),
  // Half to herself, slowly, and it is right.
  'Then it’s the same thing': act('crew', ['interest', .7], [screen, ['later', 'to crew discovery', -.05]], [['same', 'interest', .95, .9, -.35], ['moment', 'interest', .7, .9, -.1], ['time', 'joy', .8, 2.4, -.2]]),
  // First she thanks a colleague. Then she has the idea, and loves it. The last sentence is for Kite, and she is already looking at the row.
  'Architect, your software': act('viewer', ['joy', .5], ['skyward', ['architect', 'to lens curious', -.3], ['just', 'to lens curious', -.1], ['look', 'wonder', -.75]], [['architect', 'affection', .8, 2.4, -.25], ['let', 'interest', .9, .8, -.2], ['learned', 'joy', .7, 1.0, -.2], ['look', 'interest', .9, 1.2, -.3], ['understand', 'hope', .8, 2.4, -.1]]),
  'They’re swimming!': act('crew', ['interest', .8], ['wonder'], [["they're", 'interest', .9, .5, -.3], ['swimming', 'joy', .85, 2.2, -.1]]),
  'They’ve carved a whole story': act('crew', ['interest', .9], ['wonder', ['stone', 'to crew wonder']], [['carved', 'interest', 1, .8, -.3], ['story', 'joy', .95, 2.6, -.15]]),
  'Is that them?': act('self', ['hope', .8], ['wonder'], [['that', 'hope', .8, 3.0, -.2]]),
  'The big one’s waiting': act('self', ['affection', .5], ['skyward', ['little', 'lost steady', .1]], [['waiting', 'affection', .7, 2.6, -.2]]),

  'It’s teaching the little one': act('crew', ['affection', .5], ['wonder'], [['teaching', 'interest', .7, .8, -.2], ['little', 'affection', .9, 2.2, -.1]]),
  'And us! Numbers are something': act('crew', ['joy', .6], ['skyward', ['us', 'to crew discovery', -.05], ['numbers', 'skyward', -.1], ['both', 'to crew explain', -.1]], [['and', 'interest', .9, .5, -.3], ['us', 'joy', .9, .9], ['both', 'joy', .8, 2.4, -.15]]),
  // She counts, stops, and counts again.
  'Look at their hands.': act('crew', ['interest', .6], [screen, ['twelve', 'wonder', -.15], ["that's", 'to crew discovery', -.05], ['twelves', 'windowView']], [['hands', 'interest', .7, .8, -.2], ['twelve', 'interest', 1, .8, -.3], ['fingers', 'joy', .6, .8], ['why', 'joy', .8, 2.2, -.15]]),

  'Here! The big one has one sign.': act('crew', ['interest', .7], [screen, ['has', 'compare', -.05], ['with', 'windowView', -.1], ['two', 'to crew question']], [['here', 'interest', .95, .8, -.25], ['little', 'interest', .5, .9, -.2], ['two', 'joy', .5, 2.2, -.05]]),
  'It’s the same sign, only smaller.': act('hana', ['interest', .6], [screen, ['so', 'to hana question', -.1]], [['same', 'interest', .5, .8, -.1], ['smaller', 'interest', .9, .8, -.2], ['means', 'joy', .8, 2.0, -.1]]),
  'Then what’s this?': act('crew', ['interest', .5], [screen, ['something', 'windowView'], ['one', 'to crew question']], [["what's", 'interest', .7, .8, -.2], ['something', 'concern', .28, 1.2, -.2]]),
  'Easy! It’s turning around.': act('engineer', ['joy', .7], ['to engineer reassure'], [['easy', 'joy', .95, 1.6, -.25]]),
  'Or it’s waiting. That fits': act('pilot', ['affection', .35], ['to pilot steady', ['that', 'to pilot explain', -.05]], [['waiting', 'interest', .4, 1.2, -.1], ['fits', 'joy', .28, 1.8]]),
  'Then we need a second picture.': act('kite', ['joy', .5], ['to father discovery', ['need', 'study', -.1], ['kite', 'skyward', -.15]], [['second', 'interest', .8, 1.2, -.2], ['kite', 'interest', .9, 2.4, -.2]]),
  'A light can’t turn around.': act('self', ['interest', .4], [screen, ['and', 'compare', -.05], ['wait', 'windowView', .3]], [["can't", 'concern', .3, 1.4], ['wait', 'concern', .42, 2.4]]),
  'No. But it comes back!': act('crew', ['interest', .45], [screen, ['comes', 'to crew wonder', -.05]], [['but', 'interest', 1, .7, -.35], ['comes', 'joy', .95, 2.4, -.1]]),

  // --- The test
  'That’s a nice guess.': act('hana', ['affection', .5], ['to hana steady', ['how', 'to hana question', -.1]], [['nice', 'joy', .32, 1.0], ['how', 'interest', .5, 1.0, -.15], ['right', 'concern', .28, 2.4, -.2]]),
  // It is out before she has thought it to the end.
  'The sea goes on around the edge': act('crew', ['interest', .7], ['study', ['so', 'to crew discovery', -.1]], [['around', 'interest', .95, .8, -.3], ["there's", 'joy', .8, .9, -.2], ['behind', 'joy', .8, 2.2, -.1]]),
  'I only see one.': act('crew', ['concern', .35], [screen, ['one', 'windowView']], [['only', 'concern', .5, 1.6, -.1]]),
  'Give me a moment.': act('crew', ['interest', .4], ['panel', ["that's", 'windowView', -.05]], [["that's", 'joy', .32, 2.0]]),
  'There it is!': act('crew', ['joy', .8], ['wonder'], [['there', 'interest', 1, .5, -.35], ['is', 'joy', 1, 2.2, -.1]]),
  'Kite, you can read!': act('kite', ['joy', .8], ['to kite discovery'], [['kite', 'joy', .9, .7, -.25], ['read', 'affection', .9, 2.2, -.1]]),

  'It’ll come back.': act('self', ['hope', .8], ['skyward'], [['back', 'longing', .7, 4.0, .1]]),

  'Mara, your lamp is still on.': act('engineer', ['affection', .3], [screen, ['lamp', 'to engineer steady', -.1]], [['still', 'interest', .3, 1.2]]),
  // She looks at her switch, and then she understands what she sees.
  'No, it isn’t. The stone': act('crew', ['interest', .5], ['panel', ['the', 'windowView', -.25], ['giving', 'wonder', -.1]], [["isn't", 'concern', .3, .8, -.1], ['stone', 'interest', 1, .9, -.2], ['light', 'hope', 1, 3.0, -.2]]),
  'Then there has to be a list': act('self', ['interest', .75], ['study', ['list', 'skyward', -.2]], [['has', 'interest', .6, .8, -.1], ['list', 'interest', .95, 2.4, -.25]]),
  // First to herself, then to everybody, laughing.
  'It’s a dictionary. The whole': act('self', ['hope', .6], ['skyward', ['the', 'to crew wonder', -.1]], [['dictionary', 'interest', .8, .9, -.2], ['the', 'joy', 1, 3.0, -.15]]),

  '“Comes back.”': act('crew', ['joy', .6], [screen], [['comes', 'joy', .8, 1.8, -.2]]),
  'And the light!': act('crew', ['joy', .7], ['wonder'], [['light', 'joy', .9, 2.0, -.2]]),
  'The little one comes back': act('self', ['hope', .7], ['skyward', ['light', 'wonder', .1]], [['little', 'interest', .4, .8], ['comes', 'hope', .8, 1.4, -.1], ['light', 'hope', 1, 4.0, -.1]]),
  // He puts the story together, and it ends well.
  'Then the little one left, too.': act('self', ['interest', .45], [screen, ['home', 'windowView']], [['left', 'longing', .4, 1.2, -.1], ['home', 'relief', .8, 3.4, -.25]]),
  // The second sentence is neither sad nor whispered: so one calls a child in for supper.
  'Or it hasn’t, and somebody’s': act('self', ['longing', .3], ['skyward'], [["somebody's", 'longing', .4, 1.0, -.1], ['little', 'affection', .9, 1.8, -.25]]),
  // She still looks at him. Then she is awake again.
  // She still looks at him, and it comes to her while she says it.
  'Or the little one is us.': act('captain', ['hope', .5], ['beside steady'], [['little', 'hope', .6, .8, -.15], ['us', 'hope', .95, 4.0, -.2]]),
  // He looks at her and not at the stone.
  'That’s what worries me.': act('hana', ['concern', .32], ['beside steady'], [['worries', 'concern', .42, 2.0, -.15], ['me', 'affection', .5, 3.0]]),
  'It even says what kind': act('crew', ['interest', .6], [screen, ['deep', 'wonder', -.1]], [['even', 'joy', .5, 1.2, -.1], ['light', 'interest', .7, 1.0], ['deep', 'interest', .8, .9, -.1], ['layers', 'joy', .5, 2.0]]),
  // The only question that counts now.
  'And where are the plates?': act('crew', ['interest', .8], ['skyward'], [['where', 'interest', 1, 1.0, -.3], ['plates', 'joy', .6, 2.0, -.1]]),
  // First his answer to his own spider, with a very small smile. Then he lets her go.
  'Well, a spider doesn’t teach': act('hana', ['affection', .4], ['skyward', ['go', 'beside steady', -.25], ['next', 'skyward', -.1], ['half', 'beside steady', -.1]], [['teach', 'joy', .34, 1.8, -.1], ['go', 'resolve', .22, 1.2, -.1], ['sophia', 'affection', .85, 2.6, -.2], ['half', 'concern', .28, 1.6, -.1], ['hour', 'affection', .6, 4.0]]),

  // --- The pods
  'I’ll keep the channel open.': act('hana', ['affection', .55], ['to hana steady'], [['open', 'affection', .7, 2.6, -.2]]),
  'That was one fifty-seven': act('hana', ['affection', .45], ['calling'], [['come', 'affection', .7, 2.4, -.2]]),
  'Mara, give them all the light': act('engineer', ['concern', .3], ['to engineer steady', ['light', 'skyward']], [['all', 'resolve', .22, 1.2], ['have', 'hope', .5, 3.0]]),
  // The archive of glass. She feels her way along the edge, and is puzzled. In the lock she whispers, until it dawns on her. What she sees in the hall takes her breath away.
  'There’s a door here': act('captain', ['interest', .6], ['controls'], [['door', 'interest', .9, 1.0, -.2], ['handle', 'interest', .5, 1.6, -.1]]),
  'Look, the dust': act('captain', ['interest', .7], ['skyward'], [['dust', 'joy', .5, 1.0, -.2], ['floating', 'joy', .7, 1.2, -.2], ['gas', 'joy', .95, 1.6, -.25]]),
  // In the dark she has an idea, and asks him softly. And in the moonlight she says what she has understood, hardly louder than to herself.
  'Malik, turn off your lamp': act('pilot', ['interest', .5], ['controls'], [['malik', 'affection', .4, .8, -.2], ['lamp', 'interest', .5, 1.0, -.1], ['moment', 'hope', .6, 2.2, -.1]]),
  'They wanted somebody to see': act('pilot', ['longing', .6], ['skyward'], [['somebody', 'affection', .7, 1.4, -.2], ['see', 'hope', .9, 2.6, -.2]]),
  'It goes down for': act('captain', ['joy', .9], ['skyward'], [['kilometres', 'joy', 1, 1.6, -.2], ['every', 'interest', .9, 1.2], ['plates', 'joy', 1, 2.0, -.1]]),
  'There aren’t any stairs': act('captain', ['interest', .6], ['skyward'], [['stairs', 'interest', .5, 1.0], ['swam', 'joy', .9, 1.6, -.2], ['just', 'joy', .7, 2.0]]),
  // In the light of the star. Their word lies on her cheek, and she does not know it: that amuses him. She finds out where it comes from, and plays with it. Then he sees what it really is, and it takes his breath away.
  'Hold still. You’ve got': act('hana', ['joy', .4], ['skyward'], [['hold', 'affection', .5, .8, -.4], ['got', 'joy', .6, 1.0, -.2], ['comes', 'affection', .7, 1.2, -.1], ['cheek', 'joy', .9, 2.0, -.25]]),
  'It’s the light through': act('self', ['interest', .7], ['skyward'], [['light', 'interest', .9, 1.0, -.2], ['plate', 'joy', .5, .7, -.1], ['look', 'joy', .9, 1.0, -.25], ['you', 'joy', 1, 1.8, -.15]]),
  'Sophia, it’s all of them!': act('hana', ['interest', .9], ['skyward'], [['sophia', 'interest', 1, .8, -.3], ['all', 'interest', 1, 2.6, -.2]]),
  'Sophia, what do you see': act('hana', ['interest', .5], ['skyward'], [['see', 'hope', .6, 2.4, -.2]]),
  'Captain, we’ve found them!': act('captain', ['joy', .9], ['skyward'], [['found', 'joy', 1, 2.0, -.2], ['more', 'hope', 1, 3.0, -.2]]),
  'Stargazer, we’re coming up': act('captain', ['joy', .9], ['skyward'], [['twelve', 'joy', 1, 2.0, -.2], ['drawing', 'interest', 1, 2.0, -.2]]),
  // She has repaired that line herself.
  'The breaker tripped!': act('captain', ['alarm', .4], ['checkFault', ['line', 'to captain steady', -.1]], [['tripped', 'alarm', .5, 1.2, -.3], ['same', 'regret', .5, 2.4, -.2]]),
  'Sophia, say again?': act('self', ['concern', .5], ['calling'], [['say', 'concern', .6, 3.0, -.2]]),
  // He asks, and he is full of trust.
  'Architect, I promised her': act('viewer', ['hope', .35], ['to lens eyeContact'], [['architect', 'hope', .6, 1.4, -.3], ['promised', 'affection', .7, 1.4, -.2], ['channel', 'hope', .6, 3.0, -.1]]),
  'It jumps a little there.': act('crew', ['interest', .4], ['skyward', ['those', 'to crew uncertain', -.1]], [['jumps', 'interest', .5, .8], ['lost', 'regret', .35, 2.0, -.2]]),
};
