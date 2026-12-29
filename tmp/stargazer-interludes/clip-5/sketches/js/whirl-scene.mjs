// Everything that happens in the whirl, as plain numbers: js/whirl.mjs draws it. Metres, seconds, radians unless a name says degrees.
// The axis of the ship is +Y, away from the star. Up in the picture is +Z, so +X lies at the left. Second 0 is the first picture of the shot.

export const seconds = 15;

// The camera rests at the first stop, sinks through the eye of the whirl, and rests behind the two. Between two stops everything follows t*t*t*(t*(6t-15)+10), which starts and ends
// without a jerk. LENS in mm before a picture 36 mm wide; LEAN turns the picture; FOCUS in metres; APERTURE as in js/lens.mjs, so small that the star stays sharp.
export const camera = [
  { at:0,  eye:[.7, 26, -1.1],   look:[-.4, 0, .3], lens:28,   lean:-.2094, focus:21,  aperture:.10 },
  { at:2,  eye:[.7, 26, -1.1],   look:[-.4, 0, .3], lens:28,   lean:-.2094, focus:21,  aperture:.10 },
  { at:11, eye:[.5, 10.4, -1.5], look:[.05, 0, 0],  lens:32.5, lean:0, focus:7.4, aperture:.10 },
];

// WAY leads from the ship to the star. HALF: half angle of its shell as one sees it. FROM: how far beside and over a rose window of the shell we look at it. DISC: the angle across which
// its light comes, so that shadows get soft with the distance. COUNT: moments at which all plates turn and the star goes dark, shaped as in clip 2, with that DEPTH.
export const star = { way:[0, -1, .035], halfDegrees:19.5, discDegrees:10, from:[-.36, -.40], lean:0, count:[12.6, 13.5], depth:.93 };

// One lamp, the star. NIGHT is the breath of blue from outside on the backs that look away from it.
// SHADOW: how much of the light a body really takes away. The star is wide and wings let light through, so shadows a few metres long are only half dark.
export const light = { sun:3.2, shadow:.62, sunColour:[1, .70, .36], night:1.3, nightAbove:[.10, .27, .95], nightBelow:[.02, .05, .14] };

// What the water does with the light, for every metre: GOLD is thrown forwards (AHEAD, as Henyey and Greenstein say it), BLUE to all sides; both only where the star reaches, so bodies
// throw shadows into it. VEIL is the blue that has been thrown about many times and hangs everywhere. CLEAR: how much of the blue
// stays away from before the star, so that its gold stays gold. TAKES: what is swallowed of red, green and blue.
export const water = { gold:.00016, goldColour:[1, .52, .16], ahead:.85, blue:.0007, blueColour:[.010, .15, 1], veil:.00046, veilColour:[.006, .115, 1], clear:.75, takes:[.0085, .0022, .0006],
  // LANES: how strong the shafts are between the shadows, with their colour at the window and far from it; SHARP: how wide the star is for them, as a part of its true width.
  lanes:.010, nearColour:[.42, .185, .045], farColour:[.10, .42, 1], sharp:.28 };

export const ship = { pane:5, rim:8.4, nave:10.4, straight:[7, 71], nose:130, bay:8, ribs:12 };

// Nose up in the picture, backs to us. AT: the middle of the body, SIZE: half a wing span, LEAN turns them in the picture, FORWARD tips the nose towards the window.
export const pair = [
  { name:'big',    at:[-.72, 3.3, -.20], size:1.25, lean:.13,  forward:.10, start:2.4,  young:0 },
  { name:'little', at:[.74, 2.7, -.62],  size:.62,  lean:-.24, forward:.16, start:11.7, young:1 },
];

// Two arms that wind down to the window. All go round as one stream with SPEED, radians a second, and sink by SINKS metres a second towards the window. Nobody keeps exactly to the line:
// SWAYS says by how many metres each falls back and catches up, drifts in and out, and rises and falls, slowly and in a time of its own. The strokes run through the arms as a wave:
// whoever swims behind begins LATER, seconds for each place in the arm.
export const school = { speed:.115, sinks:.085, sways:[.16, .11, .10], later:.42, rows:[
  // ANGLE round the axis at second 0, from +X towards +Z; HEIGHT over the window; RADIUS; SIZE, half a wing span; BANK into the turn; START and PACE of the strokes, their ENERGY; LOT
  // <rows made by tools/whirl-plan.py>
  [0.0104, 4.0003, 4.9425, 1.2713, 0.3157, 21.58, 0.958, 0.66, 0.8226],
  [0.3157, 4.2328, 4.7572, 1.0468, 0.3724, 3.11, 0.994, 0.8, 0.6113],
  [0.6552, 4.7612, 4.9579, 1.2302, 0.4858, 3.93, 1.031, 0.78, 0.8511],
  [0.9807, 5.063, 4.5205, 1.2491, 0.4544, 0.77, 1.11, 0.63, 0.8134],
  [1.2492, 7.1628, 5.068, 1.1158, 0.2217, 13.7, 1.081, 0.63, 0.3215],
  [1.4252, 6.506, 5.5293, 1.0551, 0.377, 2.35, 1.067, 0.79, 0.205],
  [2.0791, 5.1003, 4.4531, 1.1596, 0.3209, 5.18, 0.899, 0.64, 0.5601],
  [2.2245, 7.229, 5.0083, 0.9651, 0.4883, 11.82, 1.049, 0.58, 0.8395],
  [2.3869, 7.9333, 4.6081, 1.299, 0.291, 26.52, 1.058, 0.88, 0.8497],
  [2.7971, 8.7684, 4.6249, 1.0467, 0.4127, 2.56, 0.991, 0.59, 0.7816],
  [3.0162, 9.5397, 4.518, 0.9716, 0.1894, 14.53, 0.906, 0.75, 0.7768],
  [3.3448, 9.7789, 4.935, 1.0659, 0.2467, 14.91, 0.909, 0.97, 0.0564],
  [3.6552, 10.364, 4.8497, 1.2072, 0.548, 22.76, 1.114, 0.89, 0.9459],
  [4.179, 10.9576, 5.3317, 1.2213, 0.5527, 14.34, 0.933, 0.76, 0.7381],
  [4.3915, 13.0235, 4.7214, 1.1054, 0.2274, 20.75, 0.972, 0.98, 0.0351],
  [4.7518, 12.0774, 4.35, 0.9533, 0.2861, 13.39, 0.889, 0.71, 0.9893],
  [4.9281, 13.7308, 5.5582, 1.2936, 0.1878, 3.18, 1.117, 0.96, 0.6883],
  [5.3441, 14.3703, 4.997, 1.009, 0.1702, 1.51, 0.993, 0.86, 0.0952],
  [5.6464, 14.9158, 5.0676, 0.9928, 0.566, 8.05, 0.902, 0.93, 0.9153],
  [5.9229, 15.4347, 5.0465, 1.1172, 0.5618, 24.94, 1.06, 0.81, 0.0622],
  [6.2094, 15.8557, 5.054, 1.2409, 0.5205, 13, 1.063, 0.89, 0.0267],
  [6.6047, 16.8899, 5.3094, 1.0228, 0.2488, 0.22, 0.901, 0.97, 0.1135],
  [6.9716, 17.3782, 4.8576, 1.2967, 0.3844, 10.54, 0.994, 0.95, 0.1356],
  [7.13, 18.8628, 5.5052, 1.2107, 0.4792, 7.06, 1.065, 0.59, 0.1642],
  [7.6196, 19.3377, 5.0884, 1.0678, 0.5353, 0.68, 1.11, 0.66, 0.5015],
  [7.8454, 17.8476, 5.3365, 1.1348, 0.4892, 10.24, 1.116, 0.87, 0.6011],
  [8.2915, 19.7437, 4.8184, 1.2899, 0.1782, 13.22, 0.944, 0.93, 0.1031],
  [8.5555, 20.3995, 4.9843, 0.9947, 0.5246, 16.79, 0.951, 0.67, 0.4537],
  [8.9053, 21.4024, 4.9689, 1.2113, 0.3861, 5.11, 1.022, 0.58, 0.0188],
  [9.1146, 22.6163, 5.1064, 0.9546, 0.5344, 3.82, 0.902, 0.95, 0.5104],
  [3.2221, 4.3881, 5.1885, 1.2575, 0.3783, 18.33, 1.067, 0.62, 0.9513],
  [3.369, 3.0338, 4.5574, 1.2208, 0.5215, 10.38, 0.99, 0.77, 0.6953],
  [3.8311, 4.5878, 4.7315, 1.2527, 0.3523, 20.75, 0.927, 0.92, 0.4281],
  [4.1239, 5.6681, 5.0103, 1.133, 0.4694, 6.78, 1.087, 0.94, 0.858],
  [4.2459, 6.4751, 4.35, 1.2256, 0.3071, 8.73, 1.099, 0.9, 0.9702],
  [4.6848, 7.3015, 4.8215, 0.9833, 0.5528, 20.38, 1.12, 0.77, 0.7492],
  [5.0862, 5.0181, 4.3787, 1.2218, 0.5073, 21.09, 1.006, 0.78, 0.4004],
  [5.2689, 7.8272, 5.0191, 1.2428, 0.274, 23.45, 0.971, 0.89, 0.5619],
  [5.6461, 8.1813, 4.6112, 1.123, 0.2097, 19.09, 0.954, 0.59, 0.6751],
  [5.9158, 8.6616, 4.35, 0.9519, 0.4454, 3.92, 0.966, 0.9, 0.049],
  [6.2497, 9.1713, 4.7395, 1.0359, 0.1788, 24.6, 1.021, 0.8, 0.6771],
  [6.7288, 9.9247, 4.4622, 1.1693, 0.561, 1.54, 0.885, 0.87, 0.5865],
  [6.9821, 10.5392, 4.6784, 1.057, 0.5298, 17.27, 1.078, 0.67, 0.1609],
  [7.221, 11.4169, 5.0394, 0.9992, 0.3327, 26.16, 0.895, 0.78, 0.624],
  [7.5963, 11.775, 5.3739, 1.2332, 0.2075, 25.79, 0.901, 0.87, 0.0788],
  [7.7755, 12.859, 5.2489, 1.0727, 0.3889, 12.25, 1.029, 0.93, 0.0472],
  [8.1954, 13.6295, 5.1896, 1.0643, 0.4218, 20.21, 0.916, 0.73, 0.9812],
  [8.4745, 14.2008, 5.035, 1.2404, 0.5457, 22.96, 0.898, 0.55, 0.0315],
  [8.8507, 14.9206, 4.35, 1.1509, 0.355, 21.08, 0.889, 0.9, 0.8074],
  [9.014, 16.5173, 5.0457, 1.178, 0.1961, 22.08, 1.105, 0.83, 0.825],
  [9.4844, 15.4242, 4.3894, 1.0921, 0.5367, 14.66, 1.04, 0.58, 0.5506],
  [9.6739, 17.1825, 5.5931, 1.0306, 0.2771, 26.74, 0.973, 0.87, 0.1783],
  [10.1606, 15.9436, 4.35, 1.2361, 0.3153, 13, 1.01, 0.9, 0.3225],
  [10.3376, 17.6541, 4.9757, 1.1391, 0.2242, 12.66, 0.926, 0.81, 0.9398],
  [10.7784, 18.3905, 4.7935, 0.9737, 0.2125, 10.44, 1.038, 0.8, 0.1956],
  [11.0614, 19.2901, 5.9542, 1.0593, 0.4006, 18.8, 0.931, 0.83, 0.9941],
  [11.3406, 19.8538, 5.3474, 1.0021, 0.4737, 8.28, 1.04, 0.7, 0.6443],
  [11.6936, 19.9805, 4.7799, 1.2267, 0.2156, 5.17, 1, 0.9, 0.2132],
  [11.9667, 20.3268, 4.7954, 0.9839, 0.2132, 9.58, 0.934, 0.62, 0.6702],
  [12.2019, 22.4518, 5.0147, 1.2974, 0.1727, 22.45, 1.006, 0.75, 0.3025],
  // </rows>
] };

// The small lamps on the backs: many rest, few are bright. While the star is dark they are all there is, and shine DARK times as strongly to eyes that open wide. RIPPLE: the wave of wonder.
// It begins at the little one and runs through the whole whirl with SPEED, metres a second. It wakes the lamps that rested, and each of them GLOWS on for so many seconds.
export const lamps = { power:4, dark:1.9, ripple:{ at:5.55, speed:9, glows:1.5, power:3.2 } };

// The other ships, sparks of gold round the star between the radii FROM and TO, in parts of the radius of the shell.
export const fleet = { seed:5, count:1500, from:1.05, to:2.75 };

// Fine flakes in the water: COUNT in the whole ship and NEAR in a cloud of six metres round the lens, SIZE of their radius in metres, from and to.
export const motes = { seed:11, count:5200, near:1500, size:[.0005, .0032] };
// Bubbles from the warm pane. THREADS: where each thread begins, radius and angle; SPEED in metres a second; SIZE of their radius.
export const bubbles = { seed:21, count:132, speed:.34, size:[.0016, .0125], threads:[[1.9, 2.2], [2.7, 5.4], [3.3, .7], [4.6, 3.9], [4.75, 1.5], [4.8, 6.0]] };
