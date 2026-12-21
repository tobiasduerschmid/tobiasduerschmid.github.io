// Portrait measurements use a square of 724 units with Y down. Texture
// address and optics are independent, so atlases can be repacked freely.
const defaults = {
  column:0, throat:[480,471], radius:36, jawRadius:160, jawAngle:.142, clearance:22,
  separation:.21, lipSlope:1, lipArc:[1.9,1.5], shoulder:17,
  browRange:7.8, browWeight:1, browDistance:65, gazeRest:.07, lowerLidRest:0,
  softness:0, eyeLight:.8, sideLit:false, portraitFill:0, lipTint:0, restLift:0, collar:531, diode:null,
  teeth:[9.4,.31,.044,4.25],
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
  if (typeof face.model?.geometry!=='function') throw new TypeError('A fitted head is required');
  if (!Number.isInteger(face.column) || face.column<0) throw new RangeError('Invalid portrait column');
  for (const key of ['portraitFill','lipTint','softness']) {
    if (!Number.isFinite(face[key]) || face[key]<0 || face[key]>1) throw new RangeError('Invalid '+key);
  }
  for (const key of ['outline','head','skin','jaw']) contour(face[key],key);
  for (const key of ['temple','lipArc','throat']) vector(face[key],2,key);
  for (const key of ['nose','joint','teeth','ridge']) vector(face[key],4,key);
  if (face.eyes?.length!==2 || face.irises?.length!==2) throw new TypeError('Two eyes required');
  for (let i=0; i<2; i++) {
    contour(face.eyes[i],'eyelid');
    const iris=face.irises[i];
    vector(iris,8,'iris');
    if (iris[2]<=0 || iris[3]<=0) throw new RangeError('Invalid iris radius');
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
  const throatY=location('throatY');
  const skullOrigin=location('skullOrigin');
  const lowerLid=location('lowerLidRest');
  const eyes=location('irises[0]'), catchlights=location('catchlights[0]');
  const softness=location('softness');
  const optics=location('optics'), diode=location('diode'), pose=location('portrait');
  const samples=new WeakMap();
  return face=>{
    if (face.column>=columns) throw new RangeError('Missing portrait texture column');
    gl.uniform1f(softness,face.softness);
    gl.uniform2f(region,face.column,columns);
    gl.uniform4f(joint,face.jawRadius,face.jawAngle,face.clearance,face.separation);
    gl.uniform3f(arc,face.lipSlope,...face.lipArc);
    gl.uniform4fv(teeth,face.teeth);
    gl.uniform4fv(ridge,face.ridge);
    gl.uniform4f(brow,face.browDistance,face.browRange,face.browWeight,face.gazeRest);
    gl.uniform1f(throatY,face.throat[1]);
    gl.uniform3fv(skullOrigin,face.model.origin);
    gl.uniform1f(lowerLid,face.lowerLidRest);
    gl.uniform4f(pose,face.shoulder,face.restLift,face.collar,face.diode ? 1 : 0);
    if (face.diode) gl.uniform2fv(diode,face.diode);
    if (!samples.has(face)) samples.set(face,[
      Float32Array.from(face.irises.flatMap(iris=>iris.slice(0,4))),
      Float32Array.from(face.irises.flatMap(iris=>iris.slice(4))),
    ]);
    const [centres, lights]=samples.get(face);
    gl.uniform4fv(eyes,centres);
    gl.uniform4fv(catchlights,lights);
    gl.uniform4f(optics,face.eyeLight,Number(face.sideLit),face.portraitFill,face.lipTint);
  };
}
