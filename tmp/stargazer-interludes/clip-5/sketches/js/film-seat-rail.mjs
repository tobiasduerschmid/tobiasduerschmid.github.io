// The loaded seat rolls away from the table as Sophia stands. The return
// springs settle the depth first, so the lamp clears the corner on the turn.
// Metres in the local station axes, time in seconds from the cut to shot 75.
function ease(t,start,end){
  const u=Math.min(1,Math.max(0,(t-start)/(end-start)));
  return u*u*u*(10+u*(-15+6*u));
}

export function chairSlide(seconds){
  const out=ease(seconds,1.925,3.12);
  const inboard=ease(seconds,3.55,5.142);
  const forward=ease(seconds,3.285,4.566);
  return [.309*(out-inboard),0,-.19*(out-forward)];
}

export function seatRail(actor){
  const parts=actor.station.children
    .filter(child=>child!==actor.root)
    .map(child=>[child,child.position.clone()]);
  return seconds=>{
    const [x,,z]=chairSlide(seconds);
    for(const [part,home] of parts)part.position.set(home.x+x,home.y,home.z+z);
  };
}
