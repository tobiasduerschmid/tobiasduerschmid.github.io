'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

test('Both astronaut gloves clear Sophia’s helmet as she holds the rail at every detail level', async () => {
  const { bakeHuman, rail } = await import('../../js/voidbound/other-astronomers/building-human.mjs');
  const { bones } = await import('../../js/voidbound/other-astronomers/library/glass-suit-kinds.mjs');
  const { Box3, Vector3 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { shapes } = await bakeHuman({ hand:rail.hand });
  const point = new Vector3();

  // The head and gloves drift together as one rigid mesh. Their separation in
  // the suit's axes holds under every rotation and translation of the shot.
  for (const level of [0, 1, 2]) {
    const { index, attributes:{ position, surface } } = shapes[level];
    const boxes = new Map([bones.head, bones.leftHand, bones.rightHand].map(bone => [bone, new Box3()]));
    // Only indexed vertices are visible. The shared buffer also holds an unused closed glove.
    for (const i of index.array) {
      const box = boxes.get(surface.getY(i));
      if (box) box.expandByPoint(point.fromBufferAttribute(position, i).multiplyScalar(rail.humanScale));
    }
    for (const [bone, box] of boxes) {
      assert.ok(!box.isEmpty() && Number.isFinite(box.getSize(point).length()), `Missing or invalid suit part ${bone} at level ${level}`);
    }
    const helmet = boxes.get(bones.head);
    for (const [side, hand] of [['left', bones.leftHand], ['right', bones.rightHand]]) {
      assert.ok(!helmet.intersectsBox(boxes.get(hand)), `Check the ${side} glove against the helmet at level ${level}`);
    }
  }
});
