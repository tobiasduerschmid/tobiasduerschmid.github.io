import { skin } from './other-astronomers/flight/wanderer-mesh.mjs';

// The bell, armored sleeve and exhaust of each engine share a centerline.
export const nozzles = [[469,346,0], [473,420,64], [465,400,-64]];
export const bellScale = 1.22;

// Service lamps share the ends of the exchanger rails with the lighting pass.
export const exchangers = [[551,619],[631,695],[707,764]];
export const deckLights = exchangers.map(([first,last]) => skin((first+last)*.5,.57,24));

// Metres forward, up and to starboard. Keep the original flight mark
// while setting the wide marshalling hall back behind a single pod door.
export const mouth = { along:[527,667], high:[-15,37], face:95, deep:74 };
// At this skin depth the original 142° lane crosses x=593.16, y=4.43.
// Centring on the crossing keeps a 7 m pod clear of both slanted jambs.
export const shuttleDoor = { along:[576,610], high:[-3,12], face:98 };
export const hallInset = 34;
// The approach is oblique. The forward jamb needs extra room under the
// armour to let the lane turn inboard. The external lip hides this cut.
export const doorFrame = {
  along:[shuttleDoor.along[0]-5,shuttleDoor.along[1]+5],
  rake:1.28,
  descent:.17,
  high:[shuttleDoor.high[0]-4,shuttleDoor.high[1]+4],
};

// Materials from the sculpt have their own UVs, normals and baked light.
// Their numbers continue the construction materials in wanderer-mesh.
export const finishes = { plates:34, works:35, bronze:36, glass:37, lamp:38 };
