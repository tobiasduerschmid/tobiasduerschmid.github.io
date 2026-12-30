// Two kinds of movement for everything in the glass archive: along marks, and from one place to another.

/**
 * A curve through MARKS [second, ...numbers] that bends as little as possible, so that neither its speed nor the change of its speed ever jumps. At an end that RESTS it stands still; beyond any other
 * it goes on as it was going.
 */
export function smoothly(marks, rests = []) {
  const last = marks.length-1, long = i => marks[i+1][0]-marks[i][0], slope = (i, k) => (marks[i+1][k]-marks[i][k])/long(i);
  const bends = marks[0].map((_, k) => {
    if (!k) return [];
    // Each row says how the bends of three neighbours belong together: before, own, after, and what they add up to.
    const rows = marks.map((_, i) => i === 0 ? (rests.includes('first') ? [0, 2*long(0), long(0), 6*slope(0, k)] : [0, 1, 0, 0])
      : i === last ? (rests.includes('last') ? [long(last-1), 2*long(last-1), 0, -6*slope(last-1, k)] : [0, 1, 0, 0])
        : [long(i-1), 2*(long(i-1)+long(i)), long(i), 6*(slope(i, k)-slope(i-1, k))]);
    for (let i = 1; i <= last; i++) {
      const share = rows[i][0]/rows[i-1][1];
      rows[i][1] -= share*rows[i-1][2];
      rows[i][3] -= share*rows[i-1][3];
    }
    const bend = [];
    for (let i = last; i >= 0; i--) bend[i] = (rows[i][3]-(i < last ? rows[i][2]*bend[i+1] : 0))/rows[i][1];
    return bend;
  });
  // The poses ask for hundreds of these for every picture, nearly always for a time close to the last one, so it looks from there.
  const many = marks[0].length-1, first = marks[0][0], end = marks[last][0];
  let i = 0;
  return time => {
    while (i > 0 && marks[i][0] > time) i--;
    while (i < last-1 && marks[i+1][0] <= time) i++;
    const from = marks[i], to = marks[i+1], h = to[0]-from[0], t = Math.min(end, Math.max(first, time)), a = (to[0]-t)/h, b = 1-a, beyond = time-t, p = (a*a*a-a)*h*h/6, q = (b*b*b-b)*h*h/6, all = new Array(many);
    for (let n = 0; n < many; n++) {
      const k = n+1, m = bends[k][i], o = bends[k][i+1];
      all[n] = a*from[k]+b*to[k]+p*m+q*o+(beyond === 0 ? 0 : beyond*(slope(i, k)+h*((3*b*b-1)*o-(3*a*a-1)*m)/6));
    }
    return all;
  };
}
/** From 0 to 1 between two seconds, at one even speed in the middle: so many seconds go by until that speed is reached, and so many until it has died away. Neither the speed nor its change ever jumps. */
export function glide(time, from, to, starts, stops) {
  const t = Math.min(to, Math.max(from, time)), fastest = 1/(to-from-(starts+stops)/2), gained = (waited, lasts) => { const u = Math.min(1, waited/lasts); return lasts*(u**3-u**4/2)+Math.max(0, waited-lasts); };
  return t < to-stops ? fastest*gained(t-from, starts) : 1-fastest*gained(to-t, stops);
}
