import { limitOf } from './card.mjs';
import { drawLayers, drawRange } from './hair-layers.mjs';
import { portraitPasses, units } from './portrait-pass.mjs';
import { portraitModel, stride as vertexSize } from './portrait-model.mjs';
import { silhouetteAtlas, materialFields } from './silhouette.mjs';
import { characterMaterial } from './material.mjs';
import { expressivePose } from './expression.mjs';
import { eyeTexture } from './eye-layers.mjs';
import { headTurn, heldCounter } from './neck.mjs';
import { gazeArc, sightline } from './pose-units.mjs';

// The three 724px portraits just exceed a 2048px texture limit. Keep
// each column an integral number of texels so the iris and lip UVs agree.
const sizeOf = image => ({ width:image.naturalWidth ?? image.width, height:image.naturalHeight ?? image.height });
function fitPortrait(image, limit) {
  const { width, height } = sizeOf(image);
  if (Math.max(width,height) <= limit) return image;
  const columns = width / height;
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
//
// `lifelike` draws finer skin, eyes that mirror the light, and lids that lie round on the eye. A film says true, or false on a weak card.
// The game says nothing and gets exactly the pictures that it always had.
export function createFaceRenderer(gl,image,{masks,compact=false,detailURL,features,headroom=0,lifelike}={}) {
  const { width, height }=sizeOf(image), columns=width/height;
  if (!Number.isInteger(columns) || columns<1 || (masks && masks.length!==columns)) {
    throw new RangeError('Portrait and silhouette counts must agree');
  }
  const isolate=!!masks;
  if (gl.isContextLost()) return;
  const limit = limitOf(gl,gl.MAX_TEXTURE_SIZE);
  const plate = fitPortrait(image,limit);
  if (!plate) return;
  const material = characterMaterial(gl,compact,detailURL,features);
  const passes = portraitPasses(gl,columns,material,lifelike);
  if (!passes) return;
  let mask,ownership,maskHeight;
  const side=compact?362:724;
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
  const buffers = new Map();
  const resources = [];
  const buffer = ()=>{ const b=gl.createBuffer(); resources.push(b); return b; };
  function *upload(face) {
    const { points, triangles, hairCount, starts, mouthFrame, axes, joints, neck } = portraitModel(face,compact);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer());
    gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
    for (const [index,size,offset] of [[0,4,0],[1,3,4],[2,4,7],[3,1,11],[4,1,12],[5,1,13],[6,3,14],[7,3,17],[8,3,20],[9,2,23],[10,4,25],[11,1,29],[12,1,30],[13,2,31]]) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,size,gl.FLOAT,false,vertexSize*4,offset*4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,triangles,gl.STATIC_DRAW);
    const type = triangles.BYTES_PER_ELEMENT===2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
    yield;
    return { vao, count: triangles.length, hairCount, starts, mouthFrame, axes, joints, neck, type,
      eyes: yield* eyeTexture(gl,plate,face,compact) };
  }

  // All that has to be worked out before the first picture of a face. It takes
  // a tenth of a second for each, so a running film does it piece by piece.
  function *prepare(face) {
    const outlines=masks ?? face.masks;
    if (!mask && outlines) {
      for (const outline of outlines) {
        materialFields([outline],side);
        yield;
      }
      if (!mask) uploadMask(outlines);
      yield;
    }
    if (buffers.has(face)) return;
    const mesh=yield* upload(face);
    // Somebody may have asked for a picture meanwhile.
    if (buffers.has(face)) discard(mesh);
    else buffers.set(face,mesh);
  }

  function discard({ vao, eyes }) {
    gl.deleteVertexArray(vao);
    gl.deleteTexture(eyes.texture);
  }

  // Everything up to the hair, in the order in which the parts cover each
  // other. The shader throws away the cabin of a cut-out portrait and every
  // triangle of the skin that faces the lens with its inside. Leave both
  // out here, so that the card does not shade them first.
  function drawBody({ starts, type }, end, scene) {
    const range = (from,to) => drawRange(gl,type,from,to);
    if (!isolate) {
      passes.skin(scene);
      range(0,starts.torso);
    }
    passes.torso(scene);
    range(starts.torso,starts.skin);
    passes.skin(scene);
    gl.cullFace(gl.FRONT);
    if (!scene.view.inspect) gl.enable(gl.CULL_FACE);
    range(starts.skin,starts.eyes);
    passes.eyes(scene);
    range(starts.eyes,starts.mouth);
    passes.skin.resume();
    range(starts.mouth,starts.gear);
    gl.disable(gl.CULL_FACE);
    range(starts.gear,end);
    passes.hair(scene);
  }

  // Leaves out the foot of the portrait if only its top is SHOWN, as a share
  // of its height. The guard is what a filter reads across the edge.
  function limitTo(shown) {
    const guard=16, height=gl.drawingBufferHeight;
    const foot=Math.max(0,Math.floor((1-shown)*height)-guard);
    gl.scissor(0,foot,gl.drawingBufferWidth,height-foot);
    gl.enable(gl.SCISSOR_TEST);
  }

  gl.enable(gl.DEPTH_TEST);
  function draw(face, input={}, light, radio = false, shown = 1) {
    const pose = expressivePose(input,face.response);
    if (!buffers.has(face)) for (const _ of prepare(face));
    const mesh = buffers.get(face);
    const show = (unit,target,image) => { gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(target,image); };
    if (mask) show(units.fields,gl.TEXTURE_2D_ARRAY,ownership);
    show(units.silhouette,gl.TEXTURE_2D,mask ?? texture);
    show(units.eyeLayers,gl.TEXTURE_2D_ARRAY,mesh.eyes.texture);
    show(units.plate,gl.TEXTURE_2D,texture);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    limitTo(shown);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(mesh.vao);
    const scale=isolate ? 1 : 1-headroom/420;
    // Keep a soft edge of about one capture pixel even on a large
    // display. Only the coverage map uses this minimum footprint.
    const silhouetteLod=mask ? Math.log2(maskHeight/Math.min(568,gl.drawingBufferHeight*scale)) : 0;
    // Gaze targets are in the cabin. As the head catches up to a glance,
    // rotate the eyes back in their sockets by the angle of the head.
    const head = headTurn(mesh.neck,pose);
    const arcY = face.sideLit ? gazeArc.portraitSideLit : gazeArc.portraitLow;
    const gaze = {head, ...sightline({look:pose.gazeX, down:pose.gazeY, follow:pose.follow ?? pose.gazeY},
      lifelike ? heldCounter(head,pose,arcY) : head.counter,arcY)};
    const scene={ face, mesh, pose, gaze, light, view:{ headroom, silhouetteLod, isolate, radio, inspect:input.inspect } };
    drawLayers(gl,mesh.count,mesh.hairCount,mesh.type,end => drawBody(mesh,end,scene));
    gl.disable(gl.SCISSOR_TEST);
  }
  draw.prepare = prepare;
  draw.loaded = material.loaded;
  draw.dispose = ()=>{
    buffers.forEach(discard);
    buffers.clear();
    for (const resource of resources) gl.deleteBuffer(resource);
    gl.deleteTexture(texture);
    if (mask) gl.deleteTexture(mask);
    if (ownership) gl.deleteTexture(ownership);
  };
  return draw;
}
