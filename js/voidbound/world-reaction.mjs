import { progress } from './discovery.mjs';
import { astronomyCamera, beginShot } from './night-camera.mjs';
import { study, dissolve } from './reaction-cues.mjs';
import { printCamera } from './newsprint.mjs';
import { discoveryInk, studyShot } from './study.mjs';

export const reactionPlates = ['press','study','childPrint','graduation'];
export const deskTextures = ['observatoryPrint','findingInk'];
const camera = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D plate;
uniform float story;
in vec2 uv;
out vec4 color;
const vec2 gate=vec2(1672.,941.);
vec2 at(vec2 p) { return vec2(p.x,941.-p.y)/gate; }
vec2 pixel() { return vec2(uv.x,1.-uv.y)*gate; }
vec3 ink(vec2 p) { return texture(plate,vec2(p.x,2048.-p.y)/2048.,-.32).rgb; }
mat2 rotate(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float hash(vec2 p) {
  vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
`;

// Keep the telescope photograph still. Expose the instrument against
// a fixed sky only once per visit, including after a direct seek.
function makePrint(gl,expose) {
  const width=Math.min(1536,gl.drawingBufferWidth);
  const height=Math.floor(width*9/16);
  gl.viewport(0,0,width,height);
  expose(width);
  const print=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,print);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,width,height,0,gl.RGB,gl.UNSIGNED_BYTE,null);
  gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,width,height);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  return print;
}

export function createReaction(gl,compile,makeTexture) {
  const { editions, clipping }=printCamera(gl,compile);
  const desk=compile(gl,camera+studyShot);
  const telescope=astronomyCamera(gl,compile);
  return (story,textures,lens,sky)=>{
    if (story<study-dissolve) {
      editions(story,textures);
      clipping(story,textures);
      lens('press',story);
      return;
    }
    if (!textures.has('findingInk')) textures.set('findingInk',makeTexture(gl,discoveryInk(),'findingInk'));
    if (!textures.has('observatoryPrint')) {
      const print=makePrint(gl,width=>{
        sky(width);
        telescope(textures);
      });
      textures.set('observatoryPrint',print);
    }
    beginShot(gl,desk,story,0,0,textures,[...reactionPlates,'clouds',...deskTextures]);
    gl.drawArrays(gl.TRIANGLES,0,3);
    // The same clipping stays in focus above both backgrounds. Only
    // the papers behind it dissolve into the cork board.
    const board=progress(study-dissolve,study+dissolve,story);
    lens.insert(1-board,()=>editions(story,textures));
    clipping(story,textures);
    lens('press',story);
  };
}
