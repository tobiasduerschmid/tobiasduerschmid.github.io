import {FRAGMENT_HEADER, FULL_FRAME_VERTEX} from '../../../shaders.mjs';
import {createProgram} from '../../../webgl.mjs';
import {createBoardFigure} from './board.mjs';
import {farWoman} from './far.mjs';
import {nearWoman} from './near.mjs';
import {createPusher} from './pusher.mjs';
import {createEmptyRoom, createPaintedShade, places} from './room.mjs';
import {figureImages} from './sheets.mjs';

export {retouch} from '../retouch.mjs';
export {places};

export const images = {retouch: {file: 'retouch.webp'}, ...places.images, ...figureImages};

/**
 * The people at work in the greenhouse, drawn over a picture of it. A picture that is `cleared` already
 * shows the room without the two walkers: its shader reads the painting through `places`.
 */
export function createPeople(gl, tools, {cleared = false} = {}) {
  const room = cleared ? null : createEmptyRoom(gl, tools);
  const board = createBoardFigure(gl, tools);
  const shade = createPaintedShade(gl, tools);
  const pushers = [farWoman, nearWoman].map(pusher => createPusher(gl, tools, pusher));
  return {
    /** `sunlight(time, [x, y])` is the sun at a place in the painting: 1 as painted, about .7 under a cloud. */
    draw(time, frame, {sunlight = () => 1} = {}) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      room?.(time, frame);
      board.draw(time, frame);
      shade.draw(time, frame, pushers.map(pusher => pusher.gone(time)));
      const byDistance = [...pushers].sort((a, b) => b.distance(time) - a.distance(time));
      for (const pusher of byDistance) pusher.draw(time, frame, sunlight);
    },
  };
}

const STILL = `${FRAGMENT_HEADER}
in vec2 vPoint;
out vec4 color;
void main() { color = vec4(painting(vPoint), 1.); }`;

/** The people alone, over the still painting. */
export function createScene(gl, tools) {
  const still = createProgram(gl, FULL_FRAME_VERTEX, STILL);
  const everywhere = gl.createVertexArray();
  const people = createPeople(gl, tools);
  return {
    draw(time, frame) {
      gl.disable(gl.BLEND);
      gl.useProgram(still.program);
      tools.bind(still, frame, time);
      gl.bindVertexArray(everywhere);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      people.draw(time, frame);
    },
  };
}
