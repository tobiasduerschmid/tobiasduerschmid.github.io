import { arrived } from '../face-engine/soft-move.mjs';

// A performance as a row of attitudes, `{ at, pace, ...controls }`, in the
// order of time. The body sets off for an attitude at its time, from wherever
// it is by then. `pace` is the time constant in seconds. A control that a
// mark leaves out is at 0 there. LATE and SLOW describe a heavier part that
// follows: it sets off so many seconds later and takes so many times as long.
export function attitudes(marks) {
  const [first] = marks;
  const controls = [...new Set(marks.flatMap(Object.keys))].filter(key => key !== 'at' && key !== 'pace');
  return (seconds, { late = 0, slow = 1 } = {}) => {
    const pose = Object.fromEntries(controls.map(key => [key,first[key] ?? 0]));
    for (const [i,{ at, pace }] of marks.entries()) {
      const share = i ? arrived((seconds-at-late)/(pace*slow)) : 0;
      if (!share) continue;
      for (const key of controls) pose[key] += share*((marks[i][key] ?? 0)-(marks[i-1][key] ?? 0));
    }
    return pose;
  };
}
