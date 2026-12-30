// One exposure per output frame. Subframes are evaluated on the animation
// clock, independent of wall time. Never borrow light from a neighbouring cut.
export function cutTimes(film) {
  const times = film.scenes.flatMap(shot => [shot.at,...(shot.innerCuts ?? [])]);
  return [...new Set(times)].sort((a,b)=>a-b);
}

// Work in frame units until the last division. Adding two separately
// rounded times can put the first picture of an insert just before its
// camera cut (338.4 + 1131/30 falls short of 376.1).
export function frameTime(from,index,fps) {
  const position=from*fps+index;
  const nearest=Math.round(position);
  return (Math.abs(position-nearest)<1e-8 ? nearest : position)/fps;
}

export function shutterSpan(angle,fps,elapsed,remaining) {
  return Math.max(0,Math.min(angle/(360*fps),2*elapsed,2*remaining));
}

export function frameSpan(angle,fps,frame) {
  const {seconds,duration,from,innerCuts=[]} = frame;
  let span = shutterSpan(angle,fps,seconds,duration-seconds);
  for (const cut of innerCuts) span=Math.min(span,2*Math.abs(from+seconds-cut));
  return span;
}

// Layered films resolve the entire spatial grid at each of these times.
export function shutterTimes(count) {
  return Array.from({length:count},(_,i)=>(i+.5)/count-.5);
}

// For a moving 3D set each ray gets a different time. Use each coarse time
// interval once per row AND column. This prevents a moving horizontal edge
// becoming softer than a vertical one, or sharpening as it reverses course.
export function shutterGrid(points) {
  const n=points.length, side=Math.sqrt(n);
  // Coprime strides for the supported grid sizes. Larger diagonals separate
  // the exposure times of adjacent pixels when the size permits it.
  const stride=[0,1,1,2,1,2,5,3,3][side];
  const cell=x=>Math.floor((x+.5)*side);
  const [cx,cy]=points.at(-1).map(cell);
  const times=shutterTimes(n), centre=Math.floor(n/2);
  return points.map(([x,y])=>{
    // Anchor the depth sample at the middle of the exposure.
    const dx=cell(x)-cx+side, dy=cell(y)-cy+side;
    const offset=(dx+stride*dy)%side;
    const interval=(offset+Math.floor(centre/side))%side;
    const fine=(dy+side-offset+centre%side)%side;
    return times[interval*side+fine];
  });
}

// Repeat the same spatial grid over equal portions of one exposure. Visit
// the two outer intervals first, working inward to the nominal depth pose.
export function motionSamples(times,passes) {
  const samples = [];
  for (let pass=passes-1; pass>=0; --pass) {
    const zone = (pass%2 ? -1 : 1)*Math.ceil(pass/2);
    times.forEach((time,index) => samples.push({index,offset:(zone+time)/passes}));
  }
  return samples;
}

export function atMoment(frame,offset) {
  if (offset===0) return frame;
  const seconds=frame.seconds+offset;
  return {...frame, seconds, time:frame.time+offset, progress:seconds/frame.duration};
}
