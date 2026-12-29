// Stream the game's exact Cathedral templates to Blender. No picture is baked into the scene.
import { templates, parts, mirrors, starSize, cornerSize } from '../../../../../../../js/voidbound/cathedral-shape.mjs';
import { star } from '../../../js/whirl-scene.mjs';

if (process.argv.includes('--plan')) {
  process.stdout.write(JSON.stringify(star));
  process.exitCode=0;
} else {
  exportTemplates();
}

function exportTemplates() {
  const shapes = templates();
  let built = shapes.next();
  while (!built.done) built = shapes.next();
  const partsOf = Object.entries(built.value);
  const lengths = Object.fromEntries(partsOf.map(([kind,list]) => [kind,list[1].length]));
  process.stdout.write(JSON.stringify({parts,starSize,cornerSize,lengths,view:star.from})+'\n');
  for (const [,list] of partsOf) process.stdout.write(Buffer.from(list[1].buffer));
  process.stdout.write(Buffer.from(mirrors.buffer));
}
