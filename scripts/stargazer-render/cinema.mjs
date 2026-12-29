// Shutter choreography for The Other Astronomers at 60 fps. Each window
// eases into a longer exposure for fine moving silhouettes, then returns
// to the short exposure used on still faces and distant stars. Work from
// film time so an insert or a resumed reel has exactly the same exposure.
function ease(x) {
  return x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
}

function angleAt(t) {
  const window = (from,to,rise,fall) => ease(Math.min((t-from)/rise,(to-t)/fall));
  return 72
    + 54*ease((7.1-t)/.55)                         // departing shuttle
    + 60*window(18,31.01,2,.4)
    + 108*window(83.9,94,.47,2.2)                   // descent past cables
    + 60*window(114,118.16,.86,.61)
    + 126*window(127.79,135.99,.5,.55)
    + 168*window(175.11,180.61,1.3,1.55)
    + 84*window(189.62,214.22,.72,1.2)            // surface reflections
    + 48*window(198.8,204.3,1.3,1.1)
    + (63+45*ease((217.32-t)/1.26))*window(214.22,226.61,1/3,.72)
    + 93*window(299.99,308.55,.48,.64)           // moving archive plates
    + 72*window(321.25,329.92,.5,.75);
}

// Resolve the fastest rigging and water crossings with more time slices.
// An odd number leaves the last spatial pass centred on the nominal pose.
function passesAt(t) {
  if (t>90.74 && t<91.32 || t>117.12 && t<117.37 || t>200.44 && t<200.6) return 5;
  if (t>90.45 && t<91.56 || t>92.04 && t<92.26 ||
      t>116.02 && t<116.30 || t>116.96 && t<117.56 ||
      t>200.35 && t<200.78 || t>202.08 && t<203.0) return 3;
  return 1;
}

export function cinemaExposure(t) {
  return { angle:angleAt(t), passes:passesAt(t) };
}
