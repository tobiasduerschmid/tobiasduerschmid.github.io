import { microphone, interviewBoom } from './headset.mjs';
import { crewMasks, soloMask } from './crew-silhouettes.mjs';
import { nosePaintings, partsURL } from './nose-paintings.mjs';
import { headFor } from './portrait-heads.mjs';
import { defineFace } from '../face-engine/profile.mjs';
export { portraitModel, stride as vertexSize } from '../face-engine/portrait-model.mjs';
export { eyelid } from '../face-engine/geometry.mjs';

// The 724-unit portraits were painted in different
// poses. Coordinates are in each region's own camera, y down, depth toward us.
// Each eye follows the actual lash and waterline [x, upper y, lower y].
// Iris entries end with the neutral displacement from the photographed
// iris. Tune each eye separately for the near and far side of the face.
// Painted rims are the centre and the radii of each iris as painted. They lie
// up to a unit beside the iris that turns, and the eye is cut out along them.
// Skin bounds are [row, left, right], inside the hairline, headset and
// collar. Fringe and lip lines are alternating x,y pairs. The fringe
// traces locks crossing the eyebrows that should only turn with the skull.
// The wider head contours include the outermost moving locks.
// The coarse outline limits head motion near the background. The fine
// visible contours are independent of mesh spacing in crew-silhouettes.
// A separate jaw envelope crosses the visible chin into the shadow on
// the neck. Each joint gives the hinge centre and forward X component
// in the three-quarter view. The upper lip belongs to the skull.
const portraits = {
  hana: {
    lashes:[9.5,.85], clearSkin:[362,342,28,24],
    throat: [458,461],
    ear:[271,338,-.49],
    response:{brow:.21,cheek:.32,corner:.16},
    portraitFill:.91, lipTint:.74, softness:.82,
    // Her irises are deep brown even in direct sunlight. Keep the
    // reflection of the window independent of the pigment underneath.
    irisScatter:.54,
    // The fitted chin is 81 mm anterior to the hinge. At this lens
    // scale a .132 rad rotation gives about 19 units of visible drop.
    radius:32, jawRadius:136, jawAngle:.132, clearance:19, separation:.1,
    lipSlope:-1.35, lipArc:[.22,-.82],
    teeth:[8,.255,-.021,2.94], incisorWear:.52, mouthLight:.79,
    ridge:[452,207,0,0], browDistance:51, browRange:4.6,
    browWeight:.85, gazeRest:.42, restLift:1, eyeLight:.96, sideLit:true, collar:605,
    sideTravel:[.8,1],
    paintedRims:[[399.5,245.4,11.1,10.8],[502.9,243,9.4,10.3]],
    irises:[[399,245,11.7,11.35,397.2,242.9,-5.24,1.37],[503,242,9.45,10.35,503.7,240.3,-.38,1.07]],
    outline: [[0,269,407],[13,235,439],[32,208,471],[69,176,505],[125,151,539],
      [157,144,548],[208,140,556],[261,167,552],[293,195,548],[337,221,532],
      [385,241,517],[411,259,507],[445,271,487],[456,197,472],[465,173,456],
      [477,164,455],[491,156,507],[515,153,548],[537,147,568],[557,72,573],
      [573,35,571],[597,19,616],[616,0,663],[657,0,724]],
    // The cheek needs the full distance from the nose to the lip
    // seam to take up a smile without buckling under the nostrils.
    column: 0, temple: [362,246], nose: [426,493,340,32],
    joint: [345,261,39,.38],
    jaw: [[306,302,526],[382,310,540],[419,332,527],
      [447,359,506],[471,408,487],[491,432,457]],
    // Blend over the whole visible brow, including the fine wisps
    // crossing it. Only the solid locks are fixed to the cranium.
    fringe: [340,224, 365,189, 400,169, 434,183, 452,207, 477,183, 498,168, 529,210],
    fringeBlend: 45,
    skin: [[159,376,495],[192,347,525],[242,333,534],[303,308,540],
      [373,311,524],[427,353,505],[451,390,490],[463,400,474],[482,415,457]],
    head: [[0,165,505],[126,113,574],[253,99,587],[372,163,563],[462,285,485]],
    eyes: [
      [[358,252,252],[368,245,251],[378,240,252],[390,236,254],[401,235,255],[410,237,255],[417,244,254],[422,255,255]],
      [[481,253,253],[486,244,252],[494,237,251],[503,234,251],[512,234,250],[519,238,249],[524,248,248]],
    ],
    // Follow the dark contact line between the rolls. On the far side
    // it passes just below the small reflected light on the upper lip.
    lips: [408,375.5, 414,375.4, 426,376.1, 440,375.3, 450,374.9, 462,376.35,
      470,375.95, 478,374.1, 485,374.15, 491,373.8, 498,372.8],
  },
  engineer: {
    throat: [487,448],
    ear:[272,320,0],
    pickup:add=>microphone(add,interviewBoom),
    response:{brow:.48,cheek:.29,corner:.34},
    mouthLight:.5,
    lidRounding:[0,1], lashes:[12.5,.95], frizz:.75, clearSkin:[378,262,24,18], diode:[226,301], ridge:[444,179,371,-.044],
    // Boom, cable and capsule, including clearance at compact resolution.
    boom: [[352,236,257],[376,252,284],[396,277,327],[404,291,366],
      [409,301,401],[416,318,412],[428,351,413],[441,362,410],[445,393,404]],
    lowerLidRest:1.26,
    paintedRims:[[374.2,217.7,12.8,13.2],[501.8,215.6,11.5,12.4]],
    irises:[[373.5,218,12.5,12.9,379.1,217.3,-5.4,3.81],[501,215.5,11,11.8,503.6,213.9,-6.1,3.17]],
    outline: [[0,227,395],[26,142,451],[66,103,512],[115,89,539],[149,96,555],
      [176,133,560],[224,118,573],[264,122,605],[300,118,600],[361,156,595],
      [408,166,582],[431,187,584],[463,183,562],[469,228,521],[485,211,555],
      [500,199,575],[543,185,592],[549,165,624],[565,97,677],[585,65,708],
      [611,29,724],[637,0,724]],
    column: 0, temple: [341,225], nose: [412,504,306,35],
    joint: [337,249,51,.33],
    jaw: [[292,293,541],[376,304,546],[410,336,529],
      [436,367,508],[454,407,496],[488,439,477]],
    fringe: [310,205, 323,154, 350,118, 413,74, 465,91, 499,131, 529,177],
    skin: [[100,364,464],[146,333,505],[182,315,525],[224,312,534],[280,307,551],
      [350,310,544],[369,315,544],[387,327,540],[416,352,537],[438,376,518],
      [450,395,499],[462,410,483],[475,417,475]],
    head: [[0,111,485],[110,79,579],[254,96,622],[363,106,620],[431,172,590],[466,310,505]],
    eyes: [
      [[337,229,229],[346,221,227],[357,215,227],[371,211,228],[383,213,228],[394,219,228],[405,229,229]],
      [[470,227,227],[479,218,224],[488,212,224],[501,209,225],[510,211,225],[519,218,226],[526,227,227]],
    ],
    lips: [402,355, 414,355, 430,350, 445,345, 457,343, 469,344, 479,343, 490,343, 500,346, 508,351, 514,352],
  },
  captain: {
    throat: [482,470],
    ear:[237,325,-.11],
    response:{brow:.32,cheek:.38,corner:.19},
    teeth:[11.4,.34,.076,5.1], lipSlope:2.5, separation:.42, mouthLight:.5, eyeLight:.51,
    lidLines:.5, lashes:[5.5,.6], clearSkin:[355,272,27,22],
    ridge:[430,165,365,.093],
    lowerLidRest:2.13,
    paintedRims:[[364,196.9,12.3,12.8],[494.7,209.5,11.9,12.8]], whiteJoins:[1.17,1.15],
    irises:[[364,197,12.3,12.8,369.7,194.7,-6.8,3.32],[494,210,11.1,12,499.4,209.4,-7.15,3.74]],
    outline: [[0,327,416],[12,273,443],[39,216,456],[45,200,501],[76,167,529],
      [113,132,545],[159,116,545],[191,104,556],[239,104,561],[280,105,545],
      [307,112,545],[347,121,539],[389,139,531],[421,147,525],[449,156,515],
      [469,175,488],[504,168,481],[523,163,503],[544,156,523],[556,143,521],
      [567,81,524],[581,0,527],[608,0,529],[625,0,569],[680,0,708],
      [693,0,724]],
    column: 1, temple: [327,217], nose: [396,490,302,35],
    joint: [321,247,59,.35],
    jaw: [[296,227,544],[388,228,551],[442,294,536],
      [466,350,514],[492,393,495],[504,430,466]],
    skin: [[131,278,506],[153,279,516],[220,256,531],[298,263,538],
      [360,270,529],[403,275,532],[447,325,526],[468,371,509],[490,383,478]],
    head: [[0,163,494],[112,114,561],[238,90,565],[355,91,550],[466,216,514]],
    eyes: [
      [[324,204,204],[335,199,202],[345,194,202],[356,191,203],[367,190,203],[377,193,204],[387,201,207],[396,210,210]],
      [[464,216,216],[472,209,214],[482,204,214],[491,202,215],[502,203,217],[512,209,219],[521,222,222]],
    ],
    lips: [380,351, 395,349, 412,344, 430,339, 442,340, 454,342, 466,343, 475,346, 484,353, 490,356],
  },
  pilot: {
    throat: [522,460],
    ear:[258,322,-.21],
    response:{brow:.33,cheek:.36,corner:.28},
    // His lips are the fullest of the crew and hide more of the same opening, so
    // jaw and lip travel farther. Most of it is separation, which leaves the
    // closing of the lips alone. They are as dark as the inside of a mouth.
    jawAngle:.175, clearance:23.5, separation:.85, mouthLight:.35,
    teeth:[10,.29,.025,4.12], incisorWear:.84, shoulder:8, eyeLight:.7, irisScatter:.43, ridge:[475,167,0,0],
    lowerLidRest:1.95, lidRounding:[.24,.84], lashes:[7.6,.78], clearSkin:[372,262,28,18],
    paintedRims:[[391.2,202,12.9,13.4],[527.2,207.1,11.7,12.5]], whiteJoins:[1.22,0],
    irises:[[391.5,203,12,12.5,396.8,201.5,-6.35,3.18],[527,207,11,11.7,531.7,205.6,-6,3.08]],
    outline: [[0,345,405],[12,293,446],[34,252,475],[72,219,516],[110,197,541],
      [159,179,557],[221,178,561],[264,196,574],[301,197,576],[332,210,570],
      [357,243,568],[406,251,561],[440,253,548],[462,254,522],[476,238,522],
      [497,221,521],[513,211,520],[546,201,558],[565,181,561],[575,129,561],
      [596,32,559],[614,0,607],[645,0,658],[675,0,724]],
    column: 2, temple: [357,213], nose: [436,536,291,41],
    joint: [350,242,53,.38],
    jaw: [[285,300,572],[376,312,564],[420,367,549],
      [452,405,529],[479,451,522],[494,475,508]],
    skin: [[93,369,475],[139,332,536],[188,318,553],[229,311,558],[279,305,573],
      [351,312,565],[389,332,560],[423,374,551],[446,396,533],[468,423,514],[481,455,497]],
    head: [[0,237,491],[135,164,567],[259,172,583],[361,218,585],[462,296,545]],
    eyes: [
      [[355,212,212],[368,205,210],[381,200,210],[393,198,210],[403,200,209],[414,205,210],[426,212,212]],
      [[496,213,213],[505,207,212],[516,202,212],[527,201,213],[535,203,214],[544,209,215],[551,216,216]],
    ],
    lips: [425,345, 436,345, 447,342, 458,339, 470,335, 485,335, 496,336, 510,335, 520,336, 530,339, 540,345, 545,346],
  },
};

export const faces = Object.fromEntries(Object.entries(portraits).map(([name,measurement])=>
  [name,defineFace({...measurement,model:headFor(name),nosePaint:nosePaintings[name],parts:partsURL,
    masks:name==='hana'?soloMask:crewMasks})]));
