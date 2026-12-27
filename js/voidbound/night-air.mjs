import { uniformLocation } from './shader-program.mjs';
import { sceneTime, timing } from './edit.mjs';

// The clock of everything on the hill that moves by itself: wind, flame, mist
// and the light of the stars. In the film it is the recording time, so a seek
// and a replay agree. The start page holds the film's first moment for as long
// as somebody looks, and there the air goes on.

export const firstMoment = -timing('lost').lead/1000;

// After the press the air of the start page blows on beside that of the film
// and fades into it. Neither stops, so nothing jumps, not even in a gust.
const handOver = 1.6;
const smooth = u => u*u*(3-2*u);

export const filmAir = story => ({ now:story, before:story, share:0, waiting:false });

export function createAir() {
  let last, from, ahead, shown;
  return (story, seconds) => {
    // The scene clock runs on while the recording stands still.
    const waited = seconds-sceneTime('lost',story-firstMoment);
    if (waited > .02) {
      last = story+waited;
      from = undefined;
      return { ...filmAir(last), waiting:true };
    }
    if (last !== undefined) {
      from = story;
      ahead = last-story;
      last = shown = undefined;
    }
    // Whoever seeks back has left the start page behind.
    if (from === undefined || story < (shown ?? from) || story >= from+handOver) {
      from = undefined;
      return filmAir(story);
    }
    shown = story;
    return { now:story, before:story+ahead, share:1-smooth((story-from)/handOver), waiting:false };
  };
}

export const setAir = (gl, pass, { now,before,share }) =>
  gl.uniform3f(uniformLocation(gl, pass, 'airs'),now,before,share);

// LIVING(f) is f of the time of the air. While two airs blow it is both.
export const airShader = `
uniform vec3 airs;
#define LIVING(f) (airs.z>0. ? mix(f(airs.x),f(airs.y),airs.z) : f(airs.x))`;
// The same for an expression, written as a function of the name of the time.
export const living = expression => `mix(${expression('airs.x')},${expression('airs.y')},airs.z)`;
