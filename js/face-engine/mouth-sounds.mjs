// What each sound asks of the mouth, for spoken-mouth.mjs.
//
// Learned from 45 lines in four voices that MetaHuman Animator had solved from their sound: for every sound the places
// and the urgency with which a path of least jerk comes closest to what the solver, trained on real people, does with
// jaw and lips (tools/learn-mouths.py; it explains about 70 % of the movement). Then evened out by hand where only a
// few examples stood behind a number, and where the crew's faces need another mix than a MetaHuman.
//
// Each pair is a place, 0 to 1 in the units of a pose, and its urgency for every hundredth of a second. S needs its
// teeth together at any price, so its jaw has 13. A K does not care about the lips at all.
//   gap      the opening between the lips
//   mandible the jaw
//   wide     the corners drawn apart
//   purse    the corners drawn together, "oo"
//   funnel   the lips pushed forward, "sh"
//   raise    the upper lip lifted off its teeth
//   depress  the lower lip drawn down
// RV is an R before a vowel. One makes it with the lips, and TR and SR are a T, a D or an S that already belong to
// it, as in "trap" and "straight". IN is a breath that is drawn, OUT the air after a word, HA a beat of laughter, WAIT
// the moment before the voice, SIL rest.
const table = `
        gap      mandible   wide     purse    funnel   raise    depress
AA    .58 1.5   .52 1.4   .10 1.5  .03 .7   .22 1.0  .08 1.0  .12 .9
AE    .80 1.0   .58 1.0   .66 .7   0 2.4    .04 2.0  .20 .7   .48 .8
AH    .56 .6    .50 .4    .32 .4   0 .7     .12 .8   .12 .8   .26 .7
AO    .48 1.0   .47 1.6   .06 2.0  .32 .8   .42 .5   .03 1.2  .05 2.0
AW1   .82 .8    .60 .8    .55 .7   0 2.0    .05 1.4  .16 1.0  .45 .6
AW2   .27 1.6   .33 1.0   .05 2.0  .42 1.1  .12 1.6  0 1.4    .02 2.0
AY1   .82 .7    .66 .7    .45 .3   0 2.2    .10 .7   .14 1.0  .40 .4
AY2   .46 1.2   .32 1.4   .55 1.4  0 2.4    .06 2.0  .12 1.0  .36 .6
EH    .74 .9    .58 .7    .56 .7   0 2.0    .03 1.2  .22 .6   .46 .6
ER    .27 2.0   .28 1.1   .08 2.0  .12 .8   .30 .9   .05 1.3  .05 2.0
EY1   .66 1.1   .47 1.2   .66 .4   0 2.0    .08 1.4  .22 .4   .46 .4
EY2   .48 1.7   .34 1.1   .62 1.0  0 2.4    .04 2.4  .12 .7   .42 1.2
IH    .46 1.4   .30 1.7   .48 .6   0 2.0    .09 1.8  .16 .6   .40 .5
IY    .45 1.6   .27 1.6   .68 1.3  0 2.4    .05 2.4  .15 1.0  .42 1.0
OW1   .48 1.2   .50 1.1   .06 3.0  .24 .7   .44 .9   .02 1.4  .05 3.0
OW2   .27 1.9   .38 .8    .04 2.2  .66 1.6  .24 .8   0 1.4    .01 2.2
OY1   .46 1.0   .46 1.4   .06 2.0  .36 .9   .42 .6   .02 1.2  .04 2.0
OY2   .44 1.1   .31 1.3   .48 1.2  .02 1.6  .07 1.6  .10 1.0  .32 .6
UH    .30 1.3   .32 .8    .08 2.0  .22 1.2  .44 .6   0 1.1    .04 1.5
UW    .22 2.6   .25 1.0   .04 1.8  .72 1.6  .28 1.0  0 1.4    .05 1.4
M     0 0       .18 2.4   .14 1.2  .08 .5   .03 1.2  0 3.0    0 5.0
P.    0 0       .16 1.4   .13 1.2  .08 .5   .02 1.2  0 3.0    0 4.0
P     .24 .8    .34 .9    .18 .4   .06 .4   .04 .6   .02 1.0  .08 .8
B.    0 0       .18 1.2   .13 1.2  .08 .5   .02 1.2  0 3.0    0 4.0
B     .20 .6    .26 .7    .12 .4   .08 .4   .04 .6   .02 1.0  .06 .8
F     .16 10    .14 4.5   .10 3.0  .06 1.0  .06 2.0  .13 2.0  0 6.0
V     .15 9.0   .15 3.5   .10 3.0  .06 1.0  .06 2.0  .11 1.6  0 5.0
TH    .30 2.4   .19 1.8   .26 1.1  .03 .6   .10 .9   .12 .7   .14 1.4
DH    .28 3.4   .22 5.0   .24 1.0  .03 1.2  .12 1.0  .10 .6   .14 2.4
S     .27 4.2   .09 13    .34 .5   .03 1.6  .16 .3   .20 .5   .32 .7
Z     .25 3.4   .09 10    .33 .9   .03 1.4  .18 .3   .18 .8   .29 1.2
SH    .23 3.6   .08 8.0   .05 1.2  .12 1.0  .78 2.2  .10 .9   .14 .9
ZH    .23 3.0   .09 6.0   .05 1.2  .12 1.0  .72 1.8  .10 .9   .14 .9
CH    .23 2.4   .09 5.0   .05 1.0  .14 .9   .72 1.6  .10 .9   .16 .8
JH    .23 2.4   .09 5.0   .05 1.0  .13 .9   .70 1.6  .10 .9   .16 .8
T.    .24 1.6   .11 4.0   .28 .2   .04 .4   .12 .15  .10 .6   .26 .2
T     .25 1.2   .13 3.5   .28 .25  .03 .4   .12 .1   .09 .8   .26 .2
D.    .27 1.8   .15 3.8   .30 .4   .03 .6   .14 .2   .10 .7   .26 .4
D     .30 .5    .20 .8    .30 .15  .03 .3   .12 .1   .10 .5   .26 .3
N     .26 1.4   .18 3.0   .28 .2   .03 .6   .12 .15  .08 .5   .18 .2
L     .38 1.0   .27 1.4   .26 .2   .05 .1   .12 .15  .05 .4   .22 .2
R     .26 .7    .23 .7    .14 .6   .08 .6   .19 .6   .04 .4   .10 .7
RV    .17 4.5   .18 1.6   .03 4.0  .37 2.0  .30 .9   .04 .8   .05 2.0
TR    .26 1.6   .10 3.4   .08 1.2  .32 1.2  .78 2.2  .08 .8   .12 .8
SR    .23 3.2   .09 9.0   .06 1.2  .22 1.0  .60 1.4  .12 .6   .20 .8
W     .11 5.5   .28 1.1   .02 4.0  .84 2.8  .10 1.4  0 5.0    0 6.0
Y     .32 1.0   .21 1.0   .46 .8   .06 .8   .12 .6   .06 .8   .24 .7
K.    .38 .6    .26 1.5   .32 .2   .04 .3   .12 .15  .09 .7   .28 .15
K     .42 .3    .32 .5    .28 .1   .03 .3   .10 .1   .06 .5   .20 .1
G.    .34 .6    .24 1.4   .30 .25  .04 .4   .14 .2   .09 .6   .24 .25
G     .34 .5    .26 .8    .24 .15  .03 .4   .12 .2   .06 .6   .16 .2
NG    .40 .6    .26 1.0   .38 .3   .02 .9   .10 .8   .11 .8   .28 .3
HH    .50 .4    .42 .5    .26 .05  .05 .06  .08 .06  .10 .3   .22 .05
IN    .54 1.1   .47 1.0   .16 .5   0 .5     .04 .5   .08 .5   .20 .5
OUT   .14 .35   .15 .4    .06 .3   0 .3     .04 .3   .02 .4   .06 .4
HA    .52 1.6   .40 1.2   .62 1.0  0 1.5    0 1.5    .26 1.0  .36 .8
WAIT  .17 1.5   .15 1.2   .05 .5   0 .4     .02 .4   .03 .8   .06 .8
SIL   .015 1.0  .05 .8    0 .5     0 .5     0 .5     0 1.0    0 1.0
`;
/** Sound => the seven pairs of place and urgency, in the order of the paths. */
export const asks = Object.fromEntries(table.trim().split('\n').slice(1).map(row => {
  const [sound,...numbers] = row.trim().split(/\s+/);
  if (numbers.length !== 14) throw new SyntaxError('Fourteen numbers belong to '+row);
  return [sound,numbers.map(Number)];
}));

export const manners = {
  // The lips close.
  seal:new Set(['M','P.','B.']),
  // The lower lip lies against the upper teeth.
  bite:new Set(['F','V']),
  // The lips gather for these long before one hears them.
  round:new Set(['W','UW','OW','AO','OY','UH','SH','ZH','CH','JH','RV','TR','SR']),
  // Air hisses through a narrow place that has to stay until the end of the sound.
  tight:new Set(['S','Z','SH','ZH','CH','JH','F','V','TH']),
  // The tongue holds the air back, so lips may close meanwhile without a sound of their own.
  held:new Set(['T.','D.','K.','G.','N','NG']),
  // How far the tip of the tongue is up: between the teeth for TH, behind them for L, T, D and N.
  tip:new Map([['TH',1],['DH',.9],['L',.64],['T.',.56],['D.',.56],['N',.56],['T',.4],['D',.4],['S',.3],['Z',.3],['CH',.4],['JH',.4],['SH',.25]]),
};
