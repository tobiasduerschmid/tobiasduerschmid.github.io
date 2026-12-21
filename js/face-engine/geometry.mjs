// Cubic segments keep the lid and lip tangents continuous as they close.
// Flatten at a change in slope so a highlight never crosses a margin.
function curved(t, width, a, b, left, right) {
  const step = b-a;
  function tangent(delta) {
    return step*delta <= 0 ? 0 : 2*step*delta/(step+delta);
  }
  const start = tangent(left*width), end = tangent(right*width);
  return a + t*step + t*(1-t)*((1-t)*(start-step) + t*(step-end));
}

export function heightAt(points,x,blend = false) {
  if (x <= points[0]) return points[1];
  for (let i=2; i<points.length; i+=2) {
    if (x <= points[i]) {
      const f = (x-points[i-2])/(points[i]-points[i-2]);
      if (!blend) return points[i-1]+(points[i+1]-points[i-1])*f;
      const slope = j => (points[j+1]-points[j-1])/(points[j]-points[j-2]);
      return curved(f,points[i]-points[i-2],points[i-1],points[i+1],
        i>2 ? slope(i-2) : 0, i+2<points.length ? slope(i+2) : 0);
    }
  }
  return points.at(-1);
}

export function eyelid(eyes,x) {
  const near = eyes[0].at(-1), far = eyes[1][0];
  const lid = eyes[x < (near[0]+far[0])/2 ? 0 : 1];
  const left = lid[0][0], right = lid.at(-1)[0];
  const offset = 2*(x-left)/(right-left)-1;
  // The same rows continue across the bridge. Switching their height
  // from one eye to the other mid-nose would shear the cheek below.
  if (x>near[0] && x<far[0]) {
    const y = near[1]+(far[1]-near[1])*smooth((x-near[0])/(far[0]-near[0]));
    return [y,y,0,offset,0];
  }
  const at = Math.min(right, Math.max(left,x));
  let i = 1;
  while (lid[i][0] < at) i++;
  const [x0,top,bottom] = lid[i-1], [x1,a,b] = lid[i];
  const t = (at-x0)/(x1-x0);
  function interpolate(y0,y1,col) {
    const slope = j => (lid[j][col]-lid[j-1][col])/(lid[j][0]-lid[j-1][0]);
    return curved(t,x1-x0,y0,y1,slope(Math.max(1,i-1)),slope(Math.min(lid.length-1,i+1)));
  }
  const upper = interpolate(top,a,1), lower = interpolate(bottom,b,2);
  // The globe stops at the corners. The last few lashes extend
  // past them, so keep the signed distance beyond the aperture.
  // The upper margin does most of the work. The lower tarsus lifts
  // into contact, never travelling down past the resting waterline.
  const contact = (lower-upper)*(.92-.13*Math.min(1,offset*offset));
  return [upper, lower, lower-upper, offset, contact];
}

function smooth(t) {
  const u = Math.max(0,Math.min(1,t));
  return u*u*(3-2*u);
}

export function margin(contour,x,y) {
  let i = 1;
  while (i < contour.length-1 && contour[i][0] < y) i++;
  const [start,left,right] = contour[i-1];
  const [end,l,r] = contour[i];
  const t = Math.max(0,Math.min(1,(y-start)/(end-start)));
  return Math.min(x-left-t*(l-left),right+t*(r-right)-x);
}

// A raised brow cannot pull on the hair that crosses it. Measure
// clearance to adjacent strands too, so the brow doesn't rise into
// sharp peaks in the narrow spaces between locks.
export function hairline({fringe,fringeBlend},x) {
  if (!fringe) return 0;
  if (fringeBlend) {
    // A muscle spans many strands. Integrate its clearance over a
    // neighbourhood so a gap between two locks can't tent the brow.
    const r=fringeBlend*.21;
    return .5*heightAt(fringe,x,true)+.25*(heightAt(fringe,x-r,true)+heightAt(fringe,x+r,true));
  }
  let boundary = heightAt(fringe,x);
  for (let i=0;i<fringe.length;i+=2) {
    const dx = x-fringe[i];
    boundary = Math.max(boundary,fringe[i+1]-dx*dx/52);
  }
  return boundary;
}
