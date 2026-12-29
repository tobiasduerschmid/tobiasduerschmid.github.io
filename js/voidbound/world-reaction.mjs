import { progress } from './discovery.mjs';
import { beginShot } from './night-camera.mjs';
import { study, dissolve, pullBack } from './reaction-cues.mjs';
import { printCamera } from './newsprint.mjs';
import { studyShot } from './study.mjs';
import { paperGoneAt } from './desk-camera.mjs';
import { flightShot, flightVertex } from './telescope-flight.mjs';
import { deepSkyShot, printShot, exposeShot, develop } from './telescope-photo.mjs';
import { hasFilmDetail } from './film-detail.mjs';
import { photoLab } from './photo-lab.mjs';

export const reactionPlates = ['press','study','childPrint','graduation'];
export const deskTextures = ['telescopePrint','spaceTelescope','telescopeSky','deepSky'];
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

export function createReaction(gl,compile,{compact,loadModel}) {
  const { editions, clipping }=printCamera(gl,compile);
  const desk=compile(gl,camera+studyShot,flightVertex);
  const flight=compile(gl,camera+flightShot,flightVertex);
  const print=compile(gl,camera+printShot);
  const heavens=compile(gl,camera+deepSkyShot);
  const sheets=['spaceTelescope','telescopeSky','deepSky','space'];
  if (hasFilmDetail(gl)) sheets.push('telescopePrint');
  let drawSky;
  function shoot(pass,width,textures,names) {
    beginShot(gl,pass,0,0,0,textures,names);
    return exposeShot(gl,pass,width);
  }
  function fly(story,textures) {
    beginShot(gl,flight,story,0,0,textures,sheets);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  // The photograph keeps its sky and its instrument apart. They part when
  // the camera flies in. Resolve the coasts and the fine points of light
  // at screen density. Develop never exceeds the actual drawing buffer.
  const fine = !compact && hasFilmDetail(gl);
  const lab=photoLab(gl,compile,{compact,loadModel,pictures:{
    *skies(textures) {
      textures.set('telescopeSky',develop(gl,fine ? 4096 : 3072,drawSky));
      yield;
      textures.set('deepSky',shoot(heavens,fine ? 3840 : 2048,textures,['clouds']));
      yield;
    },
    assemble:textures=>shoot(print,fine ? 4096 : 2560,textures,['spaceTelescope','telescopeSky','space']),
    // Some drivers finish a program at its first use. Do it here and not
    // in the middle of the flight.
    rehearse:textures=>fly(paperGoneAt,textures),
  }});
  /** Draws the picture, or answers false while a jump still waits for it. */
  function draw(story,textures,lens,sky,window) {
    drawSky=sky;
    if (!lab.advance(story,story>=study-dissolve,textures)) return false;
    if (story<study-dissolve) {
      editions(story,textures,window);
      clipping(story,textures);
      lens('press',story,false,pullBack(story));
      return true;
    }
    if (story>=paperGoneAt) {
      fly(story,textures);
      lens('press',story);
      return true;
    }
    beginShot(gl,desk,story,0,0,textures,[...reactionPlates,'clouds','telescopePrint']);
    gl.drawArrays(gl.TRIANGLES,0,3);
    // The same clipping stays in focus above both backgrounds. Only
    // the papers behind it dissolve into the cork board.
    const board=progress(study-dissolve,study+dissolve,story);
    lens.insert(1-board,()=>editions(story,textures,window));
    clipping(story,textures);
    lens('press',story);
    return true;
  }
  return {draw,release:lab.release,rehearse:lab.rehearse,settled:lab.settled,overdue:lab.overdue};
}
