# Clip 5 crew hair and communications gear

The groom sits in each character's neutral body space, in metres. Blender uses Z up and the face points towards −Y. The player reads the same coordinates as (x, z, −y).

Attach the groom after fitting the head, before applying a pose. The baked points include the same fit as the face packets. Applying the sculpt to the groom a second time would move the brow roots off the skin. The production order is in `faces/rehearse.py`.

```python
# With the same imports and paths as faces/rehearse.py
member = crew.load(scene, 'sophia')
install(member, study(member.key))
group = groom.attach(member)
```

The four keys are `sophia`, `mara`, `malik` and `captain`. Each attachment creates a collection of editable hair curves, an undercoat, and separate meshes for any ear gear and jewellery. The head bone carries the groom. A Geometry Nodes modifier samples the evaluated face under the eyebrows, facial hair and nose stud. Those strands keep their root positions as the face deforms. Keep the original head point order and the neutral bind shape.

In the player, attach the group below the transform for the posed head multiplied by the inverse bind matrix. Use the same lamp object as the skin. The expression call follows the face update for that pose.

```js
import {groom} from './film-groom.mjs';

const hair = await groom(key, {master, light});
skull.add(hair);
hair.userData.dim(light.power);
hair.userData.express(head.mesh, frames[3]);
```

Both renderers read the guide packets under `sketches/assets/clip5/groom`. The live packets have fewer strands per lock and fewer points along each strand. For a full-density still, use the unabridged packet. The solid undercoat, tapered geometry, silver distribution, and metalwork share one set of dimensions. The authored locks hold their shape when the head turns. There is no secondary motion simulation.

## Rebuild and inspect

Start in the clip-5 directory. Building the guide packets uses the project's existing Clip 2 scalp tools and the neutral archives under `film/blender/cast/source`. `conform.py` applies `faces/sculpt.py` before export, with exact triangle offsets for brows, facial hair and the nose stud. Regenerate the groom after changing the head fit. The native attachment and the player use the baked packets directly.

```sh
sketches/tools/models/blend.sh light sketches/tools/sets/groom/prepare.py sophia
sketches/tools/models/blend.sh light sketches/tools/sets/groom/check_contact.py sophia
sketches/tools/models/blend.sh heavy sketches/tools/sets/groom/preview.py sophia --yaw -24 --size 800 --samples 12 --out study/keylight/groom/sophia-check.jpg
```

Omit the key from the first two commands to process all four cast members. The contact check measures one raised brow separately from its resting counterpart, then measures the roots against the turned face. No pose is written to the original cast files. The inspection light uses the neutral cast materials. Check final colour, eye shading and lashes in the assembled shot.

Edit `hairline.py` for the sweep and the part, `barber.py` for waves and fades, `sculpt.py` for the forehead, brows and silhouette, `beard.py` for facial hair, and `hardware.py` for the headsets and jewellery. Regenerate each affected packet after editing. Manual edits to curves in a Blender scene remain local to that scene.
