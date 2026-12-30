// Position and its derivative share one path, so that a change in swimming
// speed turns the head, then the tail follows. Time zero is the close pass.
const {sin,cos,exp,max}=Math;
function effort(t,centre,width) {
  const u=(t-centre)/width;
  return exp(-u*u);
}

export function amberPath(t) {
  const lift=max(0,t+.18), beat=1.79*t;
  const curl=sin(beat), effortAtTurn=effort(t,.26,.53);
  const climb=.135*lift*lift;
  const glide=.75*t-.023*sin(2.31*t+.42);
  const vx=.75-.023*2.31*cos(2.31*t+.42);
  const vy=-.078*1.79*cos(beat)+.27*lift;
  const vz=-.279-.16*lift;
  return {
    position:[.837+glide,1.21-.078*curl+climb,1.08-.279*t-.08*lift*lift],
    nose:[vx,vy,vz],up:[0,1,.181+.13*curl-.23*effortAtTurn],
    length:.51,fold:.94+.036*sin(3.4*t)-.224*effortAtTurn,
    phase:1.27+10.53*t-.39*sin(2.31*t+.42),flex:.86+.24*effortAtTurn-.27*effort(t,-.75,.27)
  };
}

export function copperPath(t) {
  const lift=max(0,t+.012), beat=1.82*t;
  const bank=effort(t,.52,.47);
  const ledge=.19*effort(t,-3.12,.66);
  // A second kick leads the lens up through the shaft. The fish turns
  // away just beneath the wave. Keep the heading tangent to its path.
  const u=Math.min(1,max(0,(t-.55)/1.19));
  const rise=u*u*u*(10+u*(-15+6*u));
  const speed=30*u*u*(1-u)*(1-u)/1.19;
  const level=max(0,t-1.62),run=max(0,t-.68);
  const climb=.244*lift*lift+ledge+1.746*rise-1.38*level*level;
  const coast=effort(t,-.39,.35), stroke=2.64*t-.49;
  const glide=.83*t+.04*sin(stroke);
  const vx=.83+.04*2.64*cos(stroke)-.16*speed;
  const vy=.112*1.82*cos(beat)+.488*lift-2*(t+3.12)*ledge/(.66*.66)+1.746*speed-2.76*level;
  const vz=.234-.28*lift-1.05*speed-2.05*run;
  return {
    position:[-.152+glide-.16*rise,1.066+.112*sin(beat)+climb,
      1.576+.234*t-.14*lift*lift-1.05*rise-1.025*run*run],
    nose:[vx,vy,vz],up:[-.17*speed,1,-.148+.142*sin(beat)+.32*bank+.36*rise],
    length:.78,fold:.936-.082*coast-.309*bank+.024*cos(3.53*t)-.52*effort(t,1.47,.27),
    phase:9.43*t-.82+.499*sin(stroke)+4.38*rise,flex:.94-.49*coast+.24*bank+.25*speed
  };
}
