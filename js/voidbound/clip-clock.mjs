import { cueSheet, timing } from './edit.mjs';
import { interludes } from './narrative.mjs';
import { openingAudio } from './opening-cues.mjs';

// The clock of the clip after the first exercise, in seconds from its first picture.
const clip = interludes['dead-air'];
export const clipCues = cueSheet(clip);
/** The whole length of the clip. */
export const clipEnd = (id => clipCues[id].lines[0] + openingAudio[id].duration + timing(id).tail/1000)(clip.at(-1).id);

// Its music is one piece, see scripts/cut_voidbound_clip_music.py. It runs in phrases of four
// bars. Its beginning is quiet, and three of its bars are heard twice, so that the first shots
// have time. The deep strike at the head of the third phrase comes with the star. Two bars later on, under
// the flight over the ship and before the launch, are heard twice as well. Pictures and sounds that belong together with the music ask here for the
// time, and edit.mjs sets the cuts on the same grid.
const bar = 2.4, phraseLasts = 4*bar, firstPhrase = 4.89;
/** Where the piece goes back by one bar: from the first moment to the second. */
export const joins = [[10.70, 8.30], [11.40, 9], [19.40, 17], [60.60, 58.20], [100.05, 97.65]];
const again = at => bar*joins.filter(([source]) => source <= at).length;
/** The moment of the piece with the deep strike. */
export const strike = firstPhrase + 2*phraseLasts;
/** When the piece begins: right after the captain has said “cabins”. */
export const pieceBegins = clipCues.plates.start - again(strike) - strike;
/** When a moment of the piece sounds in the clip. */
export const heard = at => pieceBegins + at + again(at);
/** The accent at the head of a phrase, counted from 0. The one of 8 is the strongest. With 10 the hush begins. */
export const phrase = n => heard(firstPhrase + phraseLasts*n);
/** The big entry after the hush. */
export const entry = heard(110.48);
/** The three blows, one right after the other, that follow it. */
export const blows = [115.29, 115.74, 116.18].map(heard);
/** The last chord. */
export const lastChord = heard(144.38);
/** A time of the clip, by the clock of the picture of a shot. */
export const inShot = (id, time) => time - clipCues[id].start;
