// How a part of the body takes up a movement. It starts softly, is fastest
// early on and eases into the end. Responses to several commands add up, so
// a new movement in the middle of an old one never jumps.

// The share of a step that has arrived `x` time constants after the command:
// four equal lags in a row. Its speed peaks at x = 3 with .224 per time
// constant, and it has settled at about x = 10.
export function arrived(x) {
  return x <= 0 ? 0 : 1-Math.exp(-x)*(1+x+x*x/2+x*x*x/6);
}

// A stroke begins this many `rise` before the moment it marks.
export const strokeLead = 6;

// One stroke there and back, about 1 high and at its height shortly after
// u = 0. `u` counts seconds from the moment it marks. `rise` and `fall` are
// the time constants of the way there and the way back, in seconds.
export function stroke(u, rise, fall) {
  return 1.16*(arrived(u/rise+strokeLead)-arrived((u+1.4*rise)/fall));
}

// The same response to a command that changes all the time: the mean of what
// it was at ten moments of the past, which carry equal shares of the lag.
// `command` returns an object of numbers and changes smoothly: a jump would
// arrive in ten small steps, so use `arrived` for it. It runs ten times per call.
const lags = [1.366,2.039,2.535,2.988,3.438,3.916,4.455,5.109,6.014,7.754];

export function followed(command, seconds, pace) {
  const sum = {};
  for (const x of lags) {
    const past = command(seconds-pace*x);
    for (const key of Object.keys(past)) sum[key] = (sum[key] ?? 0)+past[key]/lags.length;
  }
  return sum;
}

/**
 * The same response for somebody who reacts live and has no past to look up:
 * four equal lags in a row, `pace` seconds each. Call it once a picture with
 * where the head is wanted and the seconds since the last call. The first call
 * puts it there. However far a target leaps, the head sets out softly.
 */
export function createFollower(pace) {
  let lags;
  return (target,seconds) => {
    lags ??= Array.from({ length:4 },() => ({ ...target }));
    const share = 1-Math.exp(-seconds/pace);
    let ahead = target;
    for (const lag of lags) {
      for (const key of Object.keys(target)) lag[key] += (ahead[key]-lag[key])*share;
      ahead = lag;
    }
    return { ...ahead };
  };
}
