import { drawLayers } from './hair-layers.mjs';
import { actorVertex, actorFragment } from './shaders.mjs';
import { portraitModel, stride as vertexSize } from './portrait-model.mjs';
import { silhouetteAtlas, materialFields } from './silhouette.mjs';
import { profileUniforms } from './profile.mjs';
import { characterMaterial } from './material.mjs';
import { expressivePose } from './expression.mjs';
import { eyeTexture } from './eye-layers.mjs';
import { chestRise, gazeArc, headRadians, sightline } from './pose-units.mjs';

// Compile once for all portraits and atlases in the same context.
function compile(gl) {
  const program = gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,actorVertex],[gl.FRAGMENT_SHADER,actorFragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program,gl.LINK_STATUS)) return program;
  console.error(gl.getProgramInfoLog(program));
  gl.deleteProgram(program);
  return null;
}

const programs = new WeakMap();
function portraitProgram(gl) {
  if (!programs.has(gl)) {
    programs.set(gl, compile(gl));
    gl.canvas.addEventListener('webglcontextlost', () => programs.delete(gl), { once:true });
  }
  return programs.get(gl);
}

// The three 724px portraits just exceed a 2048px texture limit. Keep
// each column an integral number of texels so the iris and lip UVs agree.
function fitPortrait(image, limit) {
  if (Math.max(image.naturalWidth,image.naturalHeight) <= limit) return image;
  const columns = image.naturalWidth / image.naturalHeight;
  const scaled = document.createElement('canvas');
  scaled.height = Math.floor(limit / columns);
  scaled.width = scaled.height * columns;
  const ctx = scaled.getContext('2d', { alpha:false });
  if (!ctx) return;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image,0,0,scaled.width,scaled.height);
  return scaled;
}

// A separate small depth buffer lets the stationary interview camera retain
// its square framing while the main scene follows the bridge viewport.
export function createFaceRenderer(gl,image,{masks,compact=false,detailURL,features,headroom=0}={}) {
  const columns=image.naturalWidth/image.naturalHeight;
  if (!Number.isInteger(columns) || columns<1 || (masks && masks.length!==columns)) {
    throw new RangeError('Portrait and silhouette counts must agree');
  }
  const isolate=!!masks;
  if (gl.isContextLost()) return;
  const pass = portraitProgram(gl);
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const plate = fitPortrait(image,limit);
  if (!pass || !plate) return;
  const program = pass;
  const profile = profileUniforms(gl,program,columns);
  const material = characterMaterial(gl,compact,detailURL,features);
  let mask,ownership,maskHeight;
  const side=compact?362:724;
  const fields=gl.getUniformLocation(program,'fields');
  function uploadMask(outlines) {
    const matte = silhouetteAtlas(outlines,limit);
    if (!matte) return;
    maskHeight=matte.height;
    const target=gl.TEXTURE_2D_ARRAY;
    ownership=gl.createTexture();
    gl.bindTexture(target,ownership);
    // Only the outline of the torso reads the smaller levels.
    gl.texStorage3D(target,Math.floor(Math.log2(side))+1,gl.RGBA8,side,side,2*columns);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    materialFields(outlines,side).flat().forEach((data,layer)=>{
      gl.texSubImage3D(target,0,0,0,layer,side,side,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
    });
    gl.generateMipmap(target);
    gl.bindTexture(target,null);
    mask = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,mask);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,matte);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    // A nearly edge-on triangle can request the average of the whole
    // atlas. Stop at the broadest filter used for the rim light so
    // distant hair and background cannot thin the eyelids or nostrils.
    gl.texParameterf(gl.TEXTURE_2D,gl.TEXTURE_MAX_LOD,5);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,plate);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program,'plate'),0);
  const location = name => gl.getUniformLocation(program,name);
  const offset=location('headroom');
  const cutout = location('isolate'), anatomy=location('anatomy'), inspection=location('inspection');
  const silhouette = location('silhouette');
  const silhouetteLod = location('silhouetteLod');
  const lean = location('lean'), chest = location('chest'), radioFeed = location('radioFeed');
  const direction = location('sourceDirection'), key = location('sourceColor'), fill = location('cabinFill');
  const dental = location('dental'), tongue = location('tongue');
  const shaping = location('shaping');
  const lips = location('lips'), look = location('look'), posture = location('posture'), pivot = location('pivot');
  const neckBase = location('neckBase'), neckTop = location('neckTop');
  const joint = location('mandible'), expression = location('tissue'), orbit = location('orbit');
  const headTurn = location('headTurn');
  const hinge = location('jawJoint');
  const mood = location('mood'), mouth = location('mouthFrame'), nose = location('nose');
  const eyeLayers = location('eyeLayers'), eyeFrames = location('eyeFrames[0]'), overLid = location('overLid');
  const buffers = new Map();
  const resources = [];
  const buffer = ()=>{ const b=gl.createBuffer(); resources.push(b); return b; };
  function upload(face) {
    const { points, triangles, hairCount, mouthFrame, axes, joints } = portraitModel(face,compact);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer());
    gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
    for (const [index,size,offset] of [[0,4,0],[1,3,4],[2,4,7],[3,1,11],[4,1,12],[5,1,13],[6,3,14]]) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,size,gl.FLOAT,false,vertexSize*4,offset*4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,triangles,gl.STATIC_DRAW);
    const type = triangles.BYTES_PER_ELEMENT===2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
    return { vao, count: triangles.length, hairCount, mouthFrame, axes, joints, type,
      eyes: eyeTexture(gl,plate,face,compact) };
  }

  gl.enable(gl.DEPTH_TEST);
  function draw(face, input={}, light, radio = false) {
    const pose = expressivePose(input,face.response);
    gl.useProgram(program);
    material(program,face.model.view);
    if (!mask && (masks || face.masks)) uploadMask(masks ?? face.masks);
    if (mask) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY,ownership);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,mask);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform1i(fields,2);
    gl.uniform1i(silhouette,mask ? 1 : 0);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    if (!buffers.has(face)) buffers.set(face, upload(face));
    const { vao, count, hairCount, mouthFrame, axes, joints, type, eyes } = buffers.get(face);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,eyes.texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(eyeLayers,5);
    gl.uniform4fv(eyeFrames,eyes.frames);
    gl.uniform2fv(overLid,eyes.overLid);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vao);
    profile(face);
    gl.uniform1f(offset,headroom);
    const scale=isolate ? 1 : 1-headroom/420;
    // Keep a soft edge of about one capture pixel even on a large
    // display. Only the coverage map uses this minimum footprint.
    if (mask) gl.uniform1f(silhouetteLod,Math.log2(maskHeight/Math.min(568,gl.drawingBufferHeight*scale)));
    gl.uniform1i(cutout,isolate);
    gl.uniformMatrix3fv(anatomy,false,axes);
    gl.uniform2f(inspection,input.inspect ? 1 : 0,input.inspect?.yaw ?? 0);
    if (isolate) {
      gl.uniform1f(radioFeed,radio ? 1 : 0);
      gl.uniform2fv(direction,light?.direction ?? [0,-1]);
      gl.uniform3fv(key,light?.key ?? [0,0,0]);
      gl.uniform3fv(fill,light?.fill ?? [1,1,1]);
    }
    gl.uniform1f(lean,pose.lean ?? 0);
    gl.uniform2f(chest,chestRise*(pose.breath-.5),pose.lean ?? 0);
    gl.uniform2fv(pivot,face.temple);
    gl.uniform3fv(neckBase,joints.base);
    gl.uniform3fv(neckTop,joints.atlas);
    gl.uniform4fv(hinge,face.joint);
    gl.uniform4fv(nose,face.nose);
    gl.uniform2fv(mouth,mouthFrame);
    gl.uniform1f(dental,pose.dental ?? 0);
    gl.uniform1f(tongue,pose.tongue ?? 0);
    gl.uniform4f(shaping,pose.pucker ?? pose.round,pose.funnel ?? 0,pose.dimple ?? 0,pose.compression ?? 0);
    gl.uniform4f(lips,pose.jaw,pose.wide,pose.round,pose.smile);
    gl.uniform3f(joint,pose.mandible ?? pose.jaw,pose.lateral ?? 0,pose.forward ?? 0);
    gl.uniform4f(expression,pose.raise ?? 0,pose.depress ?? 0,pose.asymmetry ?? 0,pose.cheekPull ?? pose.wide);
    // Gaze targets are in the cabin. As the head catches up to a glance,
    // rotate the eyes back in their sockets by the angle of the head.
    const gaze = sightline({look:pose.gazeX, down:pose.gazeY, follow:pose.follow ?? pose.gazeY},
      [pose.turn*headRadians.turn, pose.nod*headRadians.nod],
      face.sideLit ? gazeArc.portraitSideLit : gazeArc.portraitLow);
    gl.uniform4f(orbit,pose.squint ?? 0,pose.arch ?? 0,pose.tilt ?? 0,gaze.lid);
    gl.uniform3f(mood,pose.inner ?? 0,pose.press ?? 0,pose.incline ?? 0);
    gl.uniform4f(look,...gaze.look,pose.blink,pose.brow);
    gl.uniform2fv(headTurn,gaze.counter);
    gl.uniform3f(posture,pose.nod,pose.turn,pose.breath);
    drawLayers(gl,count,hairCount,type);
  }
  draw.loaded = material.loaded;
  draw.dispose = ()=>{
    for (const {vao,eyes} of buffers.values()) {
      gl.deleteVertexArray(vao);
      gl.deleteTexture(eyes.texture);
    }
    buffers.clear();
    for (const resource of resources) gl.deleteBuffer(resource);
    gl.deleteTexture(texture);
    if (mask) gl.deleteTexture(mask);
    if (ownership) gl.deleteTexture(ownership);
  };
  return draw;
}
