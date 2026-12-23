import {smoothstep} from '../../solid.mjs';
import {createBed, images as bedImages} from './bed/bed.mjs';
import {sunlight} from './air.mjs';
import {createFoliage} from './foliage.mjs';
import {createMotes} from './motes.mjs';
import {createRoom} from './room.mjs';
import {createPeople, data, images as peopleImages} from './people/people.mjs';

export {retouch} from './retouch.mjs';
export {data};

/**
 * `foliage` holds the leaves and lamps that move and what they hide, `foliageMatte` their outlines, laid out alike.
 * `roomMattes` says where the roof film, the view, the floor and the back beds are.
 */
export const images = {
  foliage: {file: 'foliage.webp', mipmaps: true}, foliageMatte: {file: 'foliage-matte.webp', mipmaps: true},
  sky: {file: 'sky.webp', mipmaps: true}, roomMattes: {file: 'room-mattes.webp'},
  ...peopleImages, ...bedImages,
};

export function createScene(gl, tools) {
  const room = createRoom(gl, tools);
  const people = createPeople(gl, tools, {cleared: true});
  const bed = createBed(gl, tools);
  const foliage = createFoliage(gl, tools);
  const motes = createMotes(gl, tools);
  return {
    /** From back to front: the front bed and the vines hang and stand before everyone who walks by. */
    draw(time, frame) {
      const stir = {wake: smoothstep(0, 1.8, time), bare: smoothstep(.1, 3, time)};
      gl.disable(gl.BLEND);
      room.draw(time, frame, stir);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      // The people act by the story's time, in the light of this moment.
      people.draw(frame.story, frame, {sunlight: (_, place) => sunlight(time, place)});
      bed.draw(time, frame);
      foliage.draw(time, frame, stir);
      motes.draw(time, frame);
    },
  };
}
