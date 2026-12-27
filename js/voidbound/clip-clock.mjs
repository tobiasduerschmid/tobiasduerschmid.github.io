import { cueSheet, timing } from './edit.mjs';
import { interludes } from './narrative.mjs';
import { openingAudio } from './opening-cues.mjs';

// The clock of the clip after the first exercise, in seconds from its first picture.
const clip = interludes['dead-air'];
export const clipCues = cueSheet(clip);
/** The whole length of the clip. */
export const clipEnd = (id => clipCues[id].lines[0] + openingAudio[id].duration + timing(id).tail/1000)(clip.at(-1).id);

// Its music is one piece, see scripts/cut_voidbound_clip_music.py. It runs in phrases of four
// bars. Its beginning is quiet, and there it goes back by one bar four times, so that the first
// shots have time. The deep strike at the head of the third phrase comes with the star. One bar
// and the two before its strongest accent are heard twice as well, while the crew argues. Pictures and sounds
// that belong together with the music ask here for the time, and edit.mjs sets the cuts on the
// same grid.
const bar = 2.4, phraseLasts = 4*bar, firstPhrase = 4.89;
/** Where the piece goes back by whole bars: from the first moment to the second. */
export const joins = [[10.70, 8.30], [11.40, 9], [12.10, 9.70], [19.40, 17], [61.00, 58.60], [80.20, 75.40]];
const again = at => joins.reduce((sum, [source, back]) => source <= at ? sum+source-back : sum, 0);
/** The moment of the piece with the deep strike. */
export const strike = firstPhrase + 2*phraseLasts;
/** When the piece begins: right after the captain has said “cabins”. */
export const pieceBegins = clipCues.plates.start - again(strike) - strike;
/** When a moment of the piece sounds in the clip. */
export const heard = at => pieceBegins + at + again(at);
/** The accent at the head of a phrase, counted from 0. Count beats from
 * that accent in the finished edit, including any repeated bars. */
export const phrase = (n, beats = 0) => heard(firstPhrase + phraseLasts*n) + beats*bar/4;
/** The big hit right after Malik’s “Somebody wanted us to find this.” */
export const found = phrase(6);
/** The big entry after the hush. */
export const entry = heard(110.48);
/** The three blows, one right after the other, that follow it. */
export const blows = [115.29, 115.74, 116.18].map(heard);
/** The last chord. */
export const lastChord = heard(144.38);
/** A time of the clip, by the clock of the picture of a shot. */
export const inShot = (id, time) => time - clipCues[id].start;
