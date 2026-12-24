// The boom is fixed to the earcup, ahead of the movable jaw. Cross
// sections are centre, radius and material in the engineering camera.
// It leaves the cup as deep in the picture as the ear, passes the jaw and
// ends in front of the corner of her mouth, in a crimp, a collar and a
// rounded pickup with its own end grille.
const sections = [
  // The hinge sits inside the earcup. The stem passes behind the
  // index finger before it emerges between her first two knuckles.
  [298,303,96,2.75,0],[300,307,97,2.55,1],[303,312,98.5,2.12,0],
  [307,319,100.5,1.9,0],[312,324,103,1.8,0],[316,326.3,106,1.7,0],
  [320,328,109.1,1.7,0],[325,330,112.9,1.72,0],[333,333.5,119,1.74,0],
  [341,336.4,126,1.76,0],[349,338.9,133,1.78,0],[357,341,139.9,1.8,0],
  [363,342,145,1.85,0],[363.5,342,145.4,2.9,1],[365,342.3,146.7,3,1],
  [368.1,342.7,149.4,3,1],[369,342.8,150.1,2.6,0],[370,343,151,3.6,0],
  [371,343.1,151.9,5.2,2],[372,343.2,152.7,6.2,2],[374,343.4,154.4,7.1,2],
  [377,343.7,157,7.5,2],[388,344.9,161.5,7.5,2],[390,345.1,162.3,7.36,2],
  [390.5,345.2,162.5,7.18,0],[391,345.3,162.7,7.36,2],[392,345.4,163.1,7.28,2],
  [395,345.7,164.4,6.55,2],[397,345.9,165.2,5.0,2],[398.3,346.1,165.7,3.1,3],
  [398.7,346.2,165.9,.01,3],
];

// Mara's interview camera sees the entire cable and the rear of the cup. The cable
// leaves the cup as deep as the cup (`worn` in portrait-heads.mjs), or it would come
// off in a turn, and ends a finger's width in front of her skin.
// Dimensions include the collar around the capsule and the grille bevel.
export const interviewBoom = [
  [236,345,30,6,1], [245,357,34,5,1], [251,367,39,4.2,0],
  [265,380,56,4.1,0], [283,391,81.9,4,0], [303,399,115.6,4,0],
  [323,405,146.6,4,0], [330,407,155.4,4.3,0], [333,408,158.9,6,1],
  [336,409,162.1,6,1], [338,410,164,10,2], [341,411,166.8,14.4,2],
  [345,412,170,15,2], [396,414.7,199.1,15,2], [397,414.8,199.6,14.6,0],
  [398,414.9,200,15,2], [401,415,201.3,15,2], [405,415.5,202.8,14.3,2],
  [407,415.8,203.6,13,2], [409,416,204.3,11,2], [411,416.3,205.1,7,3],
  [412,416.4,205.4,.01,3],
];

export function microphone(add, profile=sections) {
  const segments=56;
  for (const [i,[x,y,z,r,finish]] of profile.entries()) {
    const a=profile[Math.max(0,i-1)], b=profile[Math.min(profile.length-1,i+1)];
    const azimuth=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const tilt=Math.atan2(b[2]-a[2],Math.hypot(b[0]-a[0],b[1]-a[1]));
    const dx=Math.cos(azimuth), dy=Math.sin(azimuth);
    for (let j=0;j<=segments;j++) {
      const angle=j*2*Math.PI/segments;
      const side=r*Math.cos(angle), front=r*Math.sin(angle);
      const along=-front*Math.sin(tilt);
      add([x+dx*along-dy*side,y+dy*along+dx*side,z+front*Math.cos(tilt),
        7,finish,angle],segments+1,i && j);
    }
  }
}
