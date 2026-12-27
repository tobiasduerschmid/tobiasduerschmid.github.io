import { gate } from './bay-room.mjs';

// How the ground moves in the window of the captain's cabin. The curve of the
// Earth's edge in the painting fits a lens of this length, in pixels, on a ship
// 400 km up. PITCH is how far the lens looks down, ROLL how far it leans.
const lens = 1100, pitch = .5567, roll = -.2442;
const earth = 6371, height = 400, orbitSpeed = 7.67;
const distance = earth+height;

const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = v => v.map(x => x/Math.hypot(...v));

// The ship flies into the sunrise, as in the shot before. The sun stands over
// the Earth's edge at this place of the painting.
export const paintedSun = [423,150];
const down = [Math.sin(roll)*Math.cos(pitch),-Math.cos(roll)*Math.cos(pitch),Math.sin(pitch)];
const toSun = [paintedSun[0]-gate[0]/2,gate[1]/2-paintedSun[1],lens];
const ahead = unit(toSun.map((x,i) => x-dot(toSun,down)*down[i]));
const aside = cross(ahead,down);

// Angles at the centre of the Earth: from the point below the ship to the
// farthest ground that can be seen, and to the nearest that the window shows.
const horizon = Math.acos(earth/distance), nearest = .1;

/** Where the ground at this angle from the point below the ship, and in this direction from the sun's, appears in the painting. */
export function groundPoint(angle, direction) {
  const out = earth*Math.sin(angle), below = distance-earth*Math.cos(angle);
  const cos = Math.cos(direction), sin = Math.sin(direction);
  const axis = i => below*down[i]+out*(cos*ahead[i]+sin*aside[i]);
  const z = axis(2);
  return [gate[0]/2+lens*axis(0)/z,gate[1]/2-lens*axis(1)/z];
}

// The low sun lights the far ground most. How bright it is, by the pixels
// between it and the edge of the Earth straight below the sun.
const edge = groundPoint(horizon,0);
function sunlit(angle) {
  const [x,y] = groundPoint(angle,0);
  return .08+Math.exp(-Math.hypot(x-edge[0],y-edge[1])/42);
}

// Each point on the Earth starts in the same place and light for every frame.
function groundAtStart(angle, direction) {
  const radius = Math.sin(angle);
  return { along:radius*Math.cos(direction), across:radius*Math.sin(direction), up:Math.cos(angle), light:sunlit(angle) };
}

function orbitTurn(seconds) {
  const turned = orbitSpeed/distance*seconds;
  return { cos:Math.cos(turned), sin:Math.sin(turned) };
}

function drift({ along, across, up, light }, { cos, sin }) {
  const far = along*cos+up*sin;
  const before = Math.min(horizon,Math.atan2(Math.hypot(far,across),up*cos-along*sin));
  return { place:groundPoint(before,Math.atan2(across,far)), light:light/sunlit(before) };
}

/**
 * Where that ground was SECONDS earlier, and how much of the light that it had
 * there is left. Ground that was still behind the edge of the Earth came from
 * the edge.
 */
export function groundBefore(angle, direction, seconds) {
  return drift(groundAtStart(angle,direction),orbitTurn(seconds));
}

// The painting ends below the ground that comes near, so what is close grows
// and gets softer. A picture that stays on screen longer than the film needs
// comes to rest before that shows.
const film = 16, rest = 8;
/** Seconds of the flight that the window shows after so many seconds of the shot. */
export function flown(seconds) {
  return seconds < film ? Math.max(0,seconds) : film+rest*(1-Math.exp((film-seconds)/rest));
}

const rows = 36, columns = 48, spread = [-.62,.98];
/** A net over the ground: angle and direction of each knot, and its triangles. */
export function groundNet() {
  const knots = [], triangles = [];
  for (let i=0;i<=rows;i++) for (let j=0;j<=columns;j++) {
    knots.push([horizon+(nearest-horizon)*i/rows,spread[0]+(spread[1]-spread[0])*j/columns]);
    if (i && j) {
      const k = knots.length-1, above = k-columns-1;
      triangles.push(above-1,above,k,above-1,k,k-1);
    }
  }
  const points = knots.map(([angle, direction]) => groundAtStart(angle,direction));
  /** Fill the cabin's vertex buffer with the source x, y and light for each knot. */
  function writePast(past, seconds) {
    const turn = orbitTurn(seconds);
    for (let i=0;i<points.length;i++) {
      const { place, light } = drift(points[i],turn);
      past[3*i] = place[0];
      past[3*i+1] = place[1];
      past[3*i+2] = light;
    }
  }
  return { knots, triangles, writePast };
}
