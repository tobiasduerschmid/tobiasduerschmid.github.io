// Portrait measurements use a square of 724 units with Y down. Texture
// address and optics are independent, so atlases can be repacked freely.
const defaults = {
  column:0, throat:[480,471], radius:36, jawRadius:160, jawAngle:.142, clearance:22,
  separation:.21, lipSlope:1, lipArc:[1.9,1.5], shoulder:17,
  browRange:7.8, browWeight:1, browDistance:65, gazeRest:.07, lowerLidRest:0,
  softness:0, eyeLight:.8, sideLit:false, portraitFill:0, lipTint:0, restLift:0, collar:531, diode:null,
  // The fraction of light scattered back through the painted iris.
  irisScatter:1,
  // How far each iris goes with a look to the side, as a share. The eye nearer to us shows more
  // of its white, so on some paintings it seems to look past us if it goes as far as the other.
  sideTravel:[1,1],
  // How deep the lines on a shut upper lid may be, as a share of its light.
  lidLines:.12,
  // Clear skin in the painting, as its middle [x, y] and half its size. Its pores
  // continue where the painting shows too little skin for a turn of the head.
  clearSkin:[372,265,24,18],
  // How far the tips of loose hair reach over its traced edge. 0 for combed hair.
  frizz:0,
  // How long the upper lashes of a shut lid look, and how dark, 0 to 1.
  lashes:[8,.8],
  // For each eye, how far the shade of a shut lid is evened along the lid
  // only, so that it stays round. Both 0 to 1.
  lidRounding:[0,0],
  // For each eye, how far right of the iris, in its radii, the white that a
  // look uncovers meets the painted white. 0 finds the brightest place. Where
  // the ball soon turns away there, a place further out keeps it round.
  whiteJoins:[0,0],
  teeth:[9.4,.31,.044,4.25],
  // Uneven wear along the upper cutting edges, up to one portrait unit.
  incisorWear:0,
  // How much light reaches the tongue and the gums, 0 to 1. Behind dark lips
  // it is less, or an open mouth has the colour of the lips and looks shut.
  mouthLight:1,
  // The line in front of the near ear: a point of it [x, y], and how far it
  // leans to the right on the way down. The painted ear, the hair around it and a
  // headset over it stay one piece. Without an ear the line lies outside.
  ear:[-1e3,0,0],
};

function vector(value, size, name) {
  if (value?.length!==size || !value.every(Number.isFinite)) {
    throw new TypeError('Invalid '+name+' measurement');
  }
}

function contour(rows, name) {
  if (!Array.isArray(rows) || rows.length<2) throw new TypeError('Missing '+name);
  rows.forEach((row,i)=>{
    vector(row,3,name);
    if (row[1]>row[2] || (i && rows[i-1][0]>=row[0])) throw new RangeError('Unordered '+name);
  });
}

export function defineFace(measurements) {
  const face = {...defaults,...measurements};
  // Without its own measurement, the painted iris fills the one that turns.
  face.paintedRims ??= face.irises?.map(iris=>iris.slice(0,4));
  if (typeof face.model?.geometry!=='function') throw new TypeError('A fitted head is required');
  if (!Number.isInteger(face.column) || face.column<0) throw new RangeError('Invalid portrait column');
  for (const key of ['portraitFill','lipTint','softness','irisScatter','incisorWear']) {
    if (!Number.isFinite(face[key]) || face[key]<0 || face[key]>1) throw new RangeError('Invalid '+key);
  }
  if (!(face.mouthLight>0 && face.mouthLight<=1)) throw new RangeError('Invalid mouthLight');
  if (!(face.lidLines>0 && face.lidLines<=1)) throw new RangeError('Invalid lidLines');
  for (const key of ['outline','head','skin','jaw']) contour(face[key],key);
  for (const key of ['temple','lipArc','throat','lidRounding','lashes','whiteJoins']) vector(face[key],2,key);
  for (const key of ['nose','joint','teeth','ridge','clearSkin']) vector(face[key],4,key);
  if (face.eyes?.length!==2 || face.irises?.length!==2 || face.paintedRims.length!==2) throw new TypeError('Two eyes required');
  for (let i=0; i<2; i++) {
    contour(face.eyes[i],'eyelid');
    const iris=face.irises[i];
    vector(iris,8,'iris');
    vector(face.paintedRims[i],4,'painted rim');
    if (face.whiteJoins[i] && !(face.whiteJoins[i]>1 && face.whiteJoins[i]<1.4)) throw new RangeError('Invalid whiteJoins');
    for (const [,,radiusX,radiusY] of [iris,face.paintedRims[i]]) {
      if (radiusX<=0 || radiusY<=0) throw new RangeError('Invalid iris radius');
    }
  }
  for (const key of ['fringe','lips']) {
    const points=face[key];
    if (key==='fringe' && !points) continue;
    if (!points || points.length<4 || points.length%2) throw new TypeError('Incomplete '+key);
    vector(points,points.length,key);
    for (let i=2; i<points.length; i+=2) {
      if (points[i]<=points[i-2]) throw new RangeError('Unordered '+key);
    }
  }
  return Object.freeze(face);
}

// A camera supplies its iris centres, corneal reflections and gaze biases.
// Keep the packed GPU layout private. No actor names reach the shaders.
export function profileUniforms(gl,program,columns) {
  const location = name=>gl.getUniformLocation(program,name);
  const region=location('region'), arc=location('lipArc'), joint=location('jawFit');
  const brow=location('browFit'), ridge=location('ridge'), teeth=location('teeth');
  const mouthLight=location('mouthLight'), incisorWear=location('incisorWear');
  const chinX=location('chinX'), throat=location('throat'), earLine=location('earLine');
  const skullOrigin=location('skullOrigin'), nosePlane=location('nosePlane'), canthus=location('canthus');
  const lowerLid=location('lowerLidRest');
  const eyes=location('irises[0]'), catchlights=location('catchlights[0]'), rims=location('paintedRims[0]');
  const sideTravel=location('sideTravel');
  const irisScatter=location('irisScatter');
  const softness=location('softness'), lidLines=location('lidLines');
  const frizz=location('frizz'), clearSkin=location('clearSkin');
  const lidRounding=location('lidRounding'), lashes=location('lashes'), lidSpans=location('lidSpans');
  const optics=location('optics'), diode=location('diode'), pose=location('portrait');
  const samples=new WeakMap();
  return face=>{
    if (face.column>=columns) throw new RangeError('Missing portrait texture column');
    gl.uniform1f(softness,face.softness);
    gl.uniform1f(lidLines,face.lidLines);
    gl.uniform1f(frizz,face.frizz);
    gl.uniform4fv(clearSkin,face.clearSkin);
    gl.uniform2fv(lidRounding,face.lidRounding);
    gl.uniform2fv(lashes,face.lashes);
    gl.uniform4f(lidSpans,...face.eyes.flatMap(lid=>[(lid[0][0]+lid.at(-1)[0])/2,(lid.at(-1)[0]-lid[0][0])/2]));
    gl.uniform2f(region,face.column,columns);
    gl.uniform4f(joint,face.jawRadius,face.jawAngle,face.clearance,face.separation);
    gl.uniform3f(arc,face.lipSlope,...face.lipArc);
    gl.uniform4fv(teeth,face.teeth);
    gl.uniform1f(mouthLight,face.mouthLight);
    if (incisorWear) gl.uniform1f(incisorWear,face.incisorWear);
    gl.uniform4fv(ridge,face.ridge);
    gl.uniform4f(brow,face.browDistance,face.browRange,face.browWeight,face.gazeRest);
    gl.uniform2fv(throat,face.throat);
    gl.uniform1f(chinX,face.throat[0]);
    gl.uniform3fv(earLine,face.ear);
    gl.uniform3fv(skullOrigin,face.model.origin);
    gl.uniform1f(lowerLid,face.lowerLidRest);
    gl.uniform4f(pose,face.shoulder,face.restLift,face.collar,face.diode ? 1 : 0);
    if (face.diode) gl.uniform2fv(diode,face.diode);
    if (!samples.has(face)) samples.set(face,[
      Float32Array.from(face.irises.flatMap(iris=>iris.slice(0,4))),
      Float32Array.from(face.irises.flatMap(iris=>iris.slice(4))),
      Float32Array.from(face.paintedRims.flat()),
      // Millimetres in the shared skull frame. Use the fitted eyelid
      // for the corner's image position and the measured wing radius
      // for the extent of the nasal base.
      [...face.eyes[1][0].slice(0,2),face.model.sight([16,-14,68])[2]],
      [...face.model.sight([0,23,90]),face.nose[3]],
    ]);
    const [centres, lights, painted, corner, base]=samples.get(face);
    gl.uniform3fv(canthus,corner);
    gl.uniform4fv(nosePlane,base);
    gl.uniform4fv(eyes,centres);
    gl.uniform4fv(catchlights,lights);
    gl.uniform4fv(rims,painted);
    gl.uniform2fv(sideTravel,face.sideTravel);
    if (irisScatter) gl.uniform1f(irisScatter,face.irisScatter);
    gl.uniform4f(optics,face.eyeLight,Number(face.sideLit),face.portraitFill,face.lipTint);
  };
}
