import { actorVertex, actorFragment } from './crew-shaders.mjs';
import { bust, faces, depthBytes, vertexSize } from './crew-geometry.mjs';
import { silhouetteAtlas } from './crew-silhouettes.mjs';
import { compile } from './shader-program.mjs';
import { constrainedDevice } from './render-budget.mjs';

let measurements;
async function loadDepth() {
  const response = await fetch(new URL('../../assets/voidbound/crew-depth.bin',import.meta.url));
  if (!response.ok) return;
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength === depthBytes) return new DataView(bytes);
}

// Hana and the crew use separate textures on the same prologue camera.
// Compile their identical shader once per context, including after restoration.
const programs = new WeakMap();
function portraitProgram(gl) {
  if (!programs.has(gl)) {
    programs.set(gl, compile(gl,actorFragment,actorVertex));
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
export function createRig(gl, image, depth, isolate = false, compact = false) {
  if (gl.isContextLost()) return;
  const pass = portraitProgram(gl);
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const plate = fitPortrait(image,limit);
  if (!pass || !plate) return;
  const { program, uniforms } = pass;
  let mask;
  if (isolate) {
    const matte = silhouetteAtlas(plate,limit);
    if (!matte) return;
    mask = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,mask);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,gl.RG,gl.UNSIGNED_BYTE,matte);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,plate);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.useProgram(program);
  gl.uniform1i(uniforms.plate,0);
  const location = name => gl.getUniformLocation(program,name);
  const cutout = location('isolate');
  const silhouette = location('silhouette');
  const lean = location('lean'), radioFeed = location('radioFeed');
  const direction = location('sourceDirection'), key = location('sourceColor'), fill = location('cabinFill');
  const dental = location('dental'), tongue = location('tongue');
  const shaping = location('shaping');
  const lips = location('lips'), look = location('look'), posture = location('posture'), pivot = location('pivot');
  const joint = location('mandible'), expression = location('tissue'), orbit = location('orbit');
  const hinge = location('jawJoint');
  const mood = location('mood'), mouth = location('mouthFrame'), nose = location('nose');
  const buffers = new Map();
  function upload(face) {
    const { points, triangles, mouthFrame } = bust(face, depth, compact);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
    for (const [index,size,offset] of [[0,4,0],[1,3,4],[2,4,7],[3,1,11],[4,1,12],[5,1,13]]) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,size,gl.FLOAT,false,vertexSize*4,offset*4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,triangles,gl.STATIC_DRAW);
    return { vao, count: triangles.length, mouthFrame };
  }

  gl.enable(gl.DEPTH_TEST);
  return (face, pose, light, radio = false) => {
    gl.useProgram(program);
    if (mask) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,mask);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform1i(silhouette,mask ? 1 : 0);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    if (!buffers.has(face)) buffers.set(face, upload(face));
    const { vao, count, mouthFrame } = buffers.get(face);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vao);
    gl.uniform1f(uniforms.phase,face.column);
    gl.uniform1i(cutout,isolate);
    if (isolate) {
      gl.uniform1f(radioFeed,radio ? 1 : 0);
      gl.uniform2fv(direction,light?.direction ?? [0,-1]);
      gl.uniform3fv(key,light?.key ?? [0,0,0]);
      gl.uniform3fv(fill,light?.fill ?? [1,1,1]);
    }
    gl.uniform1f(lean,pose.lean ?? 0);
    gl.uniform2fv(pivot,face.temple);
    gl.uniform4fv(hinge,face.joint);
    gl.uniform4fv(nose,face.nose);
    gl.uniform2fv(mouth,mouthFrame);
    gl.uniform1f(dental,pose.dental ?? 0);
    gl.uniform1f(tongue,pose.tongue ?? 0);
    gl.uniform4f(shaping,pose.pucker ?? pose.round,pose.funnel ?? 0,pose.dimple ?? 0,pose.compression ?? 0);
    gl.uniform4f(lips,pose.jaw,pose.wide,pose.round,pose.smile);
    gl.uniform3f(joint,pose.mandible ?? pose.jaw,pose.lateral ?? 0,pose.forward ?? 0);
    gl.uniform3f(expression,pose.raise ?? 0,pose.depress ?? 0,pose.asymmetry ?? 0);
    // Gaze targets are in the cabin. As the head catches up to a glance,
    // rotate the eyes back in their sockets. Convert the portrait's small
    // head angles into the calibrated horizontal and vertical iris travel.
    const pitch = .86*pose.nod;
    gl.uniform4f(orbit,pose.squint ?? 0,pose.arch ?? 0,pose.tilt ?? 0,(pose.follow ?? pose.gazeY)-pitch);
    gl.uniform3f(mood,pose.inner ?? 0,pose.press ?? 0,pose.incline ?? 0);
    gl.uniform4f(look,pose.gazeX-.69*pose.turn,pose.gazeY-pitch,pose.blink,pose.brow);
    gl.uniform3f(posture,pose.nod,pose.turn,pose.breath);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
  };
}

export function createActor(host, onReady) {
  const compact = constrainedDevice();
  const canvas = document.createElement('canvas');
  canvas.className = 'crew-actor';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden','true');
  host.append(canvas);
  let gl, draw, unavailable, previous, lastFace, depth, image;
  canvas.addEventListener('webglcontextlost',event => {
    if (!unavailable) event.preventDefault();
    canvas.hidden = true;
    draw = previous = undefined;
  });
  // A paused stage has no animation loop to notice a restored context
  // or the first complete set of portrait assets.
  function refresh() {
    if (!unavailable && depth && image?.naturalWidth) onReady?.();
  }
  canvas.addEventListener('webglcontextrestored',refresh);

  function render(person,pose) {
    const face = faces[person];
    if (!face || !pose || unavailable || gl?.isContextLost()) {
      canvas.hidden = true;
      return;
    }
    const size = Math.min(compact ? 1024 : 2048,Math.ceil(host.clientWidth*devicePixelRatio));
    if (!size) return;
    if (!image) {
      image = new Image();
      image.addEventListener('load',refresh,{once:true});
      image.src = new URL('../../assets/voidbound/crew.webp',import.meta.url).href;
      measurements ??= loadDepth().catch(() => undefined);
      measurements.then(data => { depth = data; refresh(); });
    }
    if (!depth || !image.naturalWidth) return;
    if (previous === pose && lastFace === face && canvas.width === size && !canvas.hidden) return;
    if (!draw) {
      gl ??= canvas.getContext('webgl2',{alpha:false,depth:true,antialias:true});
      draw = gl && createRig(gl,image,depth,false,compact);
      if (!draw) { unavailable = true; return; }
    }
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
    draw(face,pose);
    previous = pose;
    lastFace = face;
    canvas.hidden = false;
  }

  // Interviews create a fresh iframe on every visit. Release its private
  // context now rather than evicting the bridge when many rooms are opened.
  render.dispose = () => {
    unavailable = true;
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  };
  return render;
}
