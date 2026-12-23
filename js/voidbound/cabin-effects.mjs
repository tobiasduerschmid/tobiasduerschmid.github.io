import { cabinGeometry } from './cabin-geometry.mjs';
import { displayVertex, displayFragment } from './cabin-map.mjs';
import { objectVertex, objectFragment } from './cabin-materials.mjs';
import { particleVertex, particleFragment } from './cabin-particles.mjs';
import { arcLight } from './bay-light.mjs';

const phases = { orders: 0, signal: 1, blackout: 2, reunion: 3 };

function upload(gl, scene) {
  const vertices = cabinGeometry(scene);
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);
  gl.bindVertexArray(null);
  return { array, count: vertices.length/5 };
}

// All three passes read the story clock. Seeking in the narration reconstructs
// the same geometry, illumination and particle trajectories from that timestamp.
export function createCabin(gl, compile) {
  const display = compile(gl,displayFragment,displayVertex);
  const props = compile(gl,objectFragment,objectVertex);
  const particles = compile(gl,particleFragment,particleVertex);
  if (!display || !props || !particles) throw new Error('Cabin program unavailable');
  const models = new Map();
  let arc;
  const bind = (index, image) => {
    gl.activeTexture(gl.TEXTURE0+index);
    gl.bindTexture(gl.TEXTURE_2D,image);
  };
  function use(pass,phase,time) {
    const u = pass.uniforms;
    gl.useProgram(pass.program);
    gl.uniform1f(u.phase,phase);
    gl.uniform1f(u.time,time);
    gl.uniform2f(u.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.uniform1i(u.plate,0);
    gl.uniform1i(u.alloy,1);
    gl.uniform1i(u.frame,2);
    gl.uniform1i(u.plating,3);
  }

  return (scene,seconds,textures) => {
    const phase = phases[scene];
    if (phase === undefined) return;
    if (!models.has(scene)) models.set(scene,upload(gl,scene));
    const model = models.get(scene);
    bind(0,textures.get(scene === 'orders' ? 'bridge' : scene));
    bind(1,textures.get('alloy'));
    bind(2,textures.get('machinery'));
    bind(3,textures.get('hull'));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    if (phase < 2) {
      use(display,phase,seconds);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    use(props,phase,seconds);
    if (phase === 2) gl.uniform1f(arc ??= gl.getUniformLocation(props.program,'arc'),arcLight(seconds));
    gl.bindVertexArray(model.array);
    gl.drawArrays(gl.TRIANGLES,0,model.count);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    // Dust hangs in the light of the bridge. The engine bay has its own air.
    if (phase === 1 || phase === 3) {
      use(particles,phase,seconds);
      gl.drawArraysInstanced(gl.TRIANGLES,0,6,141);
      gl.drawArraysInstanced(gl.TRIANGLES,6,24,41);
    }
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.activeTexture(gl.TEXTURE2);
  };
}
