import { createHair, scalpPainter } from './hill-hair.mjs';
import { box, createHead } from './hill-head.mjs';
import { headPoint, placed, stanceAt } from './hill-stance.mjs';
import { createCoat } from './hill-coat.mjs';
import { createLeftLeg, createRightLeg } from './hill-legs.mjs';
import { tieAt } from './hill-ponytail.mjs';

const tie = placed(tieAt,26);

// Young Sophia on the hill, seen from behind.
export function createHillFigure(gl, compile, compact) {
  const hair = createHair(gl,compile,compact), head = createHead(gl,compile,scalpPainter(gl,compile,compact,box));
  const coat = createCoat(gl,compile), legs = [createRightLeg(gl,compile),createLeftLeg(gl,compile)];
  // How many texels of her painted parts go on a pixel of the painting. A
  // little finer than the film is enough, but never so few that the rim of
  // her collar, one pixel of the painting wide, gets lost between them.
  const leastDensity = 1.6;
  const density = () => Math.max(1.3*gl.drawingBufferWidth/1672,leastDensity);
  const pose = story => {
    const stance = stanceAt(story);
    return { stance, root:headPoint(tie,tieAt[1],stance) };
  };
  return {
    // What needs a picture of its own, before the frame itself is open.
    prepare(story, air) {
      const { stance,root } = pose(story);
      head.paint(density());
      for (const cloth of [...legs,coat]) cloth.paint(density());
      hair.blow(story,air,root,stance);
    },
    draw(story, air, aside = [0,0]) {
      const { stance,root } = pose(story);
      gl.enable(gl.DEPTH_TEST);
      // Grass stands before her boots, nothing before the rest of her.
      for (const leg of legs) leg.draw(story,air,stance,aside,density());
      gl.depthFunc(gl.ALWAYS);
      head.draw(story,air,stance,aside,density());
      coat.draw(story,air,stance,aside,density());
      hair.draw(story,air,aside,root);
      gl.depthFunc(gl.LESS);
      gl.disable(gl.DEPTH_TEST);
    },
  };
}
