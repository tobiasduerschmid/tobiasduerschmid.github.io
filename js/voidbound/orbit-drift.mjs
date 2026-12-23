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
  const [x,y,z] = down.map((d,i) => below*d+out*(Math.cos(direction)*ahead[i]+Math.sin(direction)*aside[i]));
  return [gate[0]/2+lens*x/z,gate[1]/2-lens*y/z];
}

// The low sun lights the far ground most. How bright it is, by the pixels
// between it and the edge of the Earth straight below the sun.
const edge = groundPoint(horizon,0);
function sunlit(angle) {
  const [x,y] = groundPoint(angle,0);
  return .08+Math.exp(-Math.hypot(x-edge[0],y-edge[1])/42);
}

/**
 * Where that ground was SECONDS earlier, and how much of the light that it had
 * there is left. Ground that was still behind the edge of the Earth came from
 * the edge.
 */
export function groundBefore(angle, direction, seconds) {
  const turned = orbitSpeed/distance*seconds;
  const along = Math.sin(angle)*Math.cos(direction), up = Math.cos(angle);
  const far = along*Math.cos(turned)+up*Math.sin(turned), across = Math.sin(angle)*Math.sin(direction);
  const before = Math.min(horizon,Math.atan2(Math.hypot(far,across),up*Math.cos(turned)-along*Math.sin(turned)));
  return { place:groundPoint(before,Math.atan2(across,far)), light:sunlit(angle)/sunlit(before) };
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
  return { knots, triangles };
}
