// A camera path through stops in space, without a corner in place or speed: a monotone cubic curve through each coordinate.

function slopes(at, values) {
  const n = values.length, rise = values.slice(1).map((v, i) => (v-values[i])/(at[i+1]-at[i])), out = Array(n).fill(0);
  for (let i = 1; i < n-1; i++) {
    if (rise[i-1]*rise[i] <= 0) continue;
    // The harmonic mean never overshoots, so the camera does not swing past a stop and back.
    const a = at[i]-at[i-1], b = at[i+1]-at[i];
    out[i] = 3*(a+b)/((2*b+a)/rise[i-1]+(b+2*a)/rise[i]);
  }
  return out;
}

/** A smooth curve through VALUES at the moments AT. It rests at both ends. */
export function curve(at, values) {
  const slope = slopes(at, values);
  return time => {
    if (time <= at[0]) return values[0];
    if (time >= at.at(-1)) return values.at(-1);
    let i = 0;
    while (time >= at[i+1]) i++;
    const h = at[i+1]-at[i], s = (time-at[i])/h, t = 1-s;
    return (1+2*s)*t*t*values[i]+s*t*t*h*slope[i]+s*s*(3-2*s)*values[i+1]-s*s*t*h*slope[i+1];
  };
}

const kept = new WeakMap();
/** STOPS are [moment, eye, target, lean]. Returns [eye, target, lean] for a moment. */
export function alongPath(stops, time) {
  let curves = kept.get(stops);
  if (!curves) {
    const at = stops.map(([moment]) => moment), of = pick => curve(at, stops.map(pick)), three = k => [0, 1, 2].map(i => of(stop => stop[k][i]));
    kept.set(stops, curves = { eye:three(1), target:three(2), lean:of(([, , , lean]) => lean) });
  }
  return [curves.eye.map(c => c(time)), curves.target.map(c => c(time)), curves.lean(time)];
}
