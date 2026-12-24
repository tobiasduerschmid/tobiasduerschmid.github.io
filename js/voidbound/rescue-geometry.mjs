// Camera coordinates in the hangar. The deck is y = 0, and the airlock is
// down the negative Z axis. Each vertex has a position and a material index.
const tau = 2 * Math.PI;
export const steel = 0, ceramic = 1, orange = 2, glass = 3, seal = 4, chrome = 5;
export const amber = 6, white = 7, drive = 8, brake = 9, lock = 10, deck = 11, hazard = 12;
export const cells = 13, insulation = 14, reflector = 15;

export function workshop() {
  const vertices = [];
  function triangle(a, b, c, material) {
    vertices.push(...a, material, ...b, material, ...c, material);
  }
  function quad(a, b, c, d, material) {
    triangle(a, b, c, material);
    triangle(a, c, d, material);
  }
  function join(a, b, material) {
    for (let i = 0; i < a.length; i++) {
      const next = (i + 1) % a.length;
      quad(a[i], a[next], b[next], b[i], material);
    }
  }
  function cap(ring, material) {
    for (let i = 2; i < ring.length; i++) triangle(ring[0], ring[i - 1], ring[i], material);
  }
  function box(x, y, z, width, height, length, material) {
    const end = depth => [[-1,-1], [1,-1], [1,1], [-1,1]].map(([a,b]) =>
      [x + width * a / 2, y + height * b / 2, depth]);
    const a = end(z - length / 2), b = end(z + length / 2);
    join(a, b, material);
    cap(a, material);
    cap(b, material);
  }
  // Surface of revolution around the pilot's forward axis. Both the inside
  // of a nozzle bell and the throat are visible through its opening.
  function lathe(x, y, profile, count = 24) {
    let previous;
    for (const [z, radius, material] of profile) {
      const ring = Array.from({ length: count }, (_, i) => {
        const angle = i * tau / count;
        return [x + radius * Math.cos(angle), y + radius * Math.sin(angle), z];
      });
      if (previous) join(previous, ring, material);
      previous = ring;
    }
  }
  return { vertices, quad, join, box, lathe, cap };
}

function engine({ lathe, quad }, x) {
  const y = -3.1;
  lathe(x, y, [[43, 10], [47, 12, steel], [49, 12, chrome], [50, 10.3, steel],
    [52.5, 10.8, seal], [54, 11.4, chrome], [55.4, 11.4, steel], [56, 10, chrome],
    [56, 9.6, seal], [58, 9.3, steel], [58.9, 8.4, chrome], [58.5, 7.9, seal],
    [52.8, 5.9, steel], [52, 5.5, chrome], [51, 5, drive], [51, 0, drive]], 36);
  for (let i = 0; i < 32; i++) {
    const at = (r, z, phase = 0) => {
      const angle = (i + phase) * tau / 32;
      return [x + r * Math.cos(angle), y + r * Math.sin(angle), z];
    };
    quad(at(10.9, 49.5), at(11.2, 52.9), at(11.2, 52.9, .42), at(10.9, 49.5, .42), steel);
    quad(at(7.93, 58.5), at(5.6, 52), at(5.6, 52, .54), at(7.93, 58.5, .54), i % 2 ? seal : chrome);
    quad(at(11.48, 54), at(11.48, 55.4), at(11.48, 55.4, .28), at(11.48, 54, .28), orange);
  }
}

export function rescuePod() {
  const shop = workshop();
  const { vertices, join, cap, box, lathe, quad } = shop;
  const rib = [[-18,18],[18,18],[28,9],[28,-10],[18,-17],[-18,-17],[-28,-10],[-28,9]];
  const section = (z, radius) => rib.map(([x,y]) => [x * radius, y * radius, z]);
  const body = [[-51,.49],[-48,.75],[-39,.92],[-23,.985],[36,.985],[45,.89]];
  cap(section(...body[0]), glass);
  for (let i = 1; i < body.length; i++) join(section(...body[i - 1]), section(...body[i]), steel);
  cap(section(...body.at(-1)), steel);
  // Each pressure section wears a flanged shell over a dark mechanical core.
  for (const [a,b,r,m] of [[-47,-39,.91,ceramic],[-39,-25,.99,glass],[-24,-9,1,ceramic],
    [-8,5,1.015,ceramic],[6,23,1,ceramic],[24,36,1.025,ceramic],[37,44,.98,ceramic]]) {
    const profile = [[a,r-.05],[a+.81,r],[b-.76,r],[b,r-.05]];
    for (let i = 1; i < profile.length; i++) join(section(...profile[i-1]), section(...profile[i]), m);
    if (m !== glass) {
      join(section(a+.95,r+.004), section(a+1.52,r+.004), chrome);
      join(section(b-2.4,r+.004), section(b-1.01,r+.004), a===24 ? orange : steel);
    }
  }
  for (const side of [-1,1]) {
    engine(shop, side * 12.5);
    box(side*13.7,10.6,45,9,4,4,seal);
    box(side*13.7,10.6,47.2,6.5,1.43,.45,amber);
    // Light metal solar shields, cockpit mullions, pipes and door tracks.
    for (const z of [-37,-31,-25]) {
      box(side*27.8,-.9,z,1.2,17,1.6,chrome);
      quad([18*side,18,z],[28*side,9,z],[28*side,9,z+1.3],[18*side,18,z+1.3],steel);
    }
    box(side*28.1,2.1,-32,1,1,13,steel);
    box(side*28.35,6.2,8,1.1,4.2,60,orange);
    box(side*28.96,6.9,8,.16,.53,59,amber);
    box(side*28.3,-8.4,8,1.1,2.8,63,steel);
    box(side*28.8,-8.57,7,.51,.61,62,chrome);
    lathe(side*23.1,-12.6,[[-34,1],[34,1,chrome]],10);
    for (const z of [-18,-10,1,16,29]) {
      box(side*28.8,1.5,z,.8,2.5,3.1,steel);
      box(side*29.29,1.7,z,.2,.8,1.73,chrome);
    }
    for (const z of [-17,16]) {
      box(side*12.8,18.3,z,7,1.32,10,seal);
      for (let i=0;i<6;i++) box(side*12.8,19,z-3.6+1.4*i,6.5,.52,.73,chrome);
    }
    // Forward-facing retro jets and the four spring-mounted landing skids.
    lathe(side*22,-2,[[-36,4.1],[-44,4,steel],[-45,3.5,chrome],[-45.2,0,brake]],16);
    box(side*17,-19.92,1,5.7,2.72,58,seal);
    box(side*17,-19.2,1,6,1.1,57,chrome);
    for (const z of [-22,23]) {
      box(side*17,-16,z,3.5,6,5,steel);
      box(side*17,-19.8,z,6.52,1,4.2,lock);
      box(side*22,-14.7,z,5.1,4.8,6.2,steel);
      box(side*28.3,-2,z,1.8,3.1,5.5,seal);
    }
    for (const z of [-10,21,30]) {
      box(side*3.4,18.8,z,4,1.12,5,steel);
      box(side*3.4,19.51,z,3,.7,3.65,ceramic);
    }
  }
  box(0,18.9,-34,28,1.73,13,ceramic);
  box(0,19.1,4,12,1.48,22,ceramic);
  box(0,20.1,4,10,1.15,14,steel);
  for (let i=0;i<9;i++) box(0,20.8,-2+i*1.47,9.4,.5,.72,chrome);
  box(-5,22,-12,.65,7,.63,steel);
  box(-5,25.5,-12,1.1,1.23,1.22,white);
  return new Float32Array(vertices);
}

export function rescueDeck() {
  const { vertices, box, quad, lathe } = workshop();
  box(8,-6,-506,264,12,538,deck);
  box(8,-9,-506,250,16,536,steel);
  for (const side of [-1,1]) {
    const x = 8 + side*129;
    box(x,.24,-506,6,1.2,536,chrome);
    box(x,-5.8,-506,7,6.5,538,steel);
    lathe(x+side*3,-8,[[-775,1.1],[-237,1.1,chrome]],12);
    for(let i=0;i<18;i++) {
      const z=-252-i*29.9;
      box(x+side*2,-4.7,z,7.1,8,8.4,steel);
      box(x+side*3,-4.7,z,5.6,3,6.2,orange);
    }
  }
  for (const x of [-116,0,131]) {
    box(x,.14,-506,6.5,.37,536,seal);
    box(x+2.3,.37,-506,.77,.26,536,chrome);
    for (let i=0;i<18;i++) box(x,.47,-252-i*29.9,2.23,.44,7,amber);
  }
  for (const center of [-57,57]) {
    for (let i=0;i<15;i++) {
      const z=-256-i*35;
      for (const sign of [-1,1]) {
        box(center+sign*39,.12,z,2,.19,27.7,chrome);
        box(center+sign*44,.14,z,4,.17,19,hazard);
        if (i%3===0) {
          const p=(x,offset)=>[center+sign*x,.32,z+offset];
          quad(p(0,-10),p(20,4),p(16,4),p(0,-6),ceramic);
        }
      }
    }
  }
  for(let i=0;i<20;i++){
    const x=-112+12.45*i;
    box(x,-6,-236.6,11.8,9.4,2.3,steel);
    box(x,-4.7,-235.3,9.7,2.8,.68,seal);
    box(x,-4.7,-234.9,8.6,1.24,.31,amber);
    box(x,-8,-235.3,8.2,2.1,.61,seal);
    box(x,-8.2,-234.9,7.4,.39,.4,chrome);
    box(x+5.3,-7.1,-235.1,1.2,12.6,2.8,chrome);
    if(i%4===0) {
      box(x,-8.2,-235.3,9.9,11.7,4.7,steel);
      box(x,-4.2,-232.7,8.7,1.44,.7,hazard);
      box(x,-10,-232.7,5.9,5.9,.8,seal);
      lathe(x,-10,[[-232.7,2.7],[-231.1,2.6,chrome],[-230.7,1.86,seal],[-230.6,0,steel]],12);
    }
  }
  return new Float32Array(vertices);
}

// The hub of the buoy with its dish, which faces the ship, and the mast on top.
// The dish is open at the rim.
export function buoyHub({ box, lathe, quad }) {
  lathe(0, 0, [[-79,0],[-79,44,steel],[-74,50,chrome],[-68,50,ceramic],
    [-66,48,seal],[-17,48,insulation],[-15,51,steel],[-9,51,orange],[-8,47,chrome],
    [23,47,ceramic],[24,48,seal],[27,48,steel],[28,33,chrome],[32,24,steel],
    [44,24,insulation],[45,0,steel]], 12);
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12, x = Math.cos(a), y = Math.sin(a);
    lathe(48*x,48*y,[[-67,1.8],[-16,1.8,chrome]],8);
    lathe(47*x,47*y,[[-7,1.6],[20,1.6,steel]],8);
    lathe(42*x,42*y,[[26,2],[29,2,chrome],[30,0,steel]],8);
  }
  // A shallow paraboloid with a raised lip, radial ribs and feed struts.
  const dish = [[40,0],[40,14,steel],[43,29,chrome],[49,44,chrome],[58,60,chrome],
    [62,61,steel],[63,61,orange],[64,59,reflector],[54,43,reflector],
    [48,28,reflector],[45,14,reflector],[45,0,steel]];
  lathe(0,0,dish,64);
  for (let i = 0; i < 24; i++) {
    const at = (r,z,w) => {
      const a = i*tau/24;
      return [r*Math.cos(a)-w*Math.sin(a),r*Math.sin(a)+w*Math.cos(a),z];
    };
    for (const [end,start] of [[9,10],[8,9],[7,8]]) {
      const [z,r] = dish[start], [zz,rr] = dish[end];
      quad(at(r,z+.3,-.46),at(rr,zz+.3,-.46),at(rr,zz+.3,.46),at(r,z+.3,.46),chrome);
    }
    if (i%8===0) quad(at(57,63,-1.5),at(57,63,1.5),at(0,97,1.5),at(0,97,-1.5),steel);
  }
  lathe(0,0,[[88,0],[88,9,steel],[92,9,insulation],[96,5,chrome],
    [101,5,seal],[102,3,chrome],[103,0,white]]);
  for (const side of [-1,1]) {
    box(side*76,0,-35,65,11,12,steel);
    for (const x of [55,61,78,85]) box(side*x,0,-35,4,17,18,chrome);
    box(side*24,39,-12,13,10,22,ceramic);
    box(side*24,39,0,8,4,3,amber);
  }
  box(0,54,-19,20,22,21,steel);
  box(0,92,-19,4,61,4,chrome);
  for (const y of [75,98,118]) box(0,y,-19,8,4,8,steel);
  box(0,112,-19,32,3,4,orange);
  box(0,124,-19,6,7,6,white);
}

// One of the three leaves of a solar wing, counted from the hub.
export function wingLeaf({ box }, side, i) {
  const x = side * (134 + i*86);
  box(x,0,-35,83,135,5,chrome);
  box(x,0,-32,79,131,1,cells);
  box(x,0,-31,2,132,1,steel);
  for (const y of [-44,0,44]) box(x,y,-31,80,1.6,1,steel);
  for (const y of [-56,56]) box(x-side*42,y,-35,7,9,9,insulation);
}

// The buoy as it hangs outside the bridge: its wings are open, and its instruments
// look the same way as the dish.
export function surveyBuoy() {
  const shop = workshop(), { vertices, box, lathe } = shop;
  buoyHub(shop);
  for (const side of [-1,1]) {
    for (let i=0;i<3;i++) wingLeaf(shop,side,i);
    box(side*15,-57,-19,24,29,30,insulation);
    lathe(side*15,-59,[[-5,11],[6,11,steel],[7,10,chrome],[8,9,seal],[8,8,orange],
      [6,7,steel],[4,6,chrome],[3,5,glass],[4,0,glass]],24);
    box(side*15,-74,-17,19,7,19,steel);
    box(side*15,-78,-17,17,2,16,glass);
  }
  return new Float32Array(vertices);
}
