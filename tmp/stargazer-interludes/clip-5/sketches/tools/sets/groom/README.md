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

In the player, attach the group below the transform for the posed head multiplied by the inverse bind matrix. Use the same lamp object as the skin. The expression call follows the face update for that pose. A production with a different asset root can pass its library from `crew/library.mjs` as the third argument to `groom`.

```js
import {groom} from './film-groom.mjs';

const hair = await groom(key, {master, light});
skull.add(hair);
hair.userData.dim(light.power);
hair.userData.express(head.mesh, frames[3]);
```

Both renderers read the guide packets under `sketches/assets/clip5/groom`. The live packets have fewer strands per lock and fewer points along each strand. For a full-density still, use the unabridged packet. The solid undercoat, tapered geometry, silver distribution, and metalwork share one set of dimensions. The authored locks hold their shape when the head turns. There is no secondary motion simulation.

Mara’s cheek curl has a dark body, four finer groups wrapping its surface and a few escaping ends. Edit their path and diameter together in `chignon.py`. The packet can give each strand a `width` byte, with 128 preserving the lock’s usual taper. Blender applies it to each companion hair as well. The browser uses the same scale at both levels of detail.

Blender uses its native hair materials. The player also reads the tint of each strand and the tonal variation along its length. At export, `pigment.py` measures these details in the calibrated front and three-quarter portraits. It reduces the influence of saturated highlights, skin and hidden surfaces. A strand keeps those values as the actor moves. The player lights the hair and headgear with the same fixtures as the face and updates the surface normals beneath the beard and stubble during speech.

## Rebuild and inspect

Start in the clip-5 directory. Build the face packets under `sketches/assets/clip5/faces` first. Keep the matching portraits under `film/assets/faces/sources` available for the export. The guide builder uses the Clip 2 scalp tools and the neutral archives under `film/blender/cast/source`. `conform.py` checks the exported jaw against the current sculpt, then anchors the brows, facial hair and nose stud to the final neutral face triangles, including the eyelid fit. Regenerate the groom after changing the head fit, portrait calibration or source images. The native attachment and the player use the baked packets directly.

```sh
sketches/tools/models/blend.sh light sketches/tools/sets/groom/prepare.py sophia
sketches/tools/models/blend.sh light sketches/tools/sets/groom/check_contact.py sophia
sketches/tools/models/blend.sh heavy sketches/tools/sets/groom/preview.py sophia --yaw -24 --size 800 --samples 12 --out study/keylight/groom/sophia-check.jpg
```

For a fitting while a film export is running, pass `--out` to `prepare.py` with a separate review directory. Both the full and live packets go there. The production library keeps its current files.

```sh
sketches/tools/models/blend.sh light sketches/tools/sets/groom/prepare.py --out study/keylight/groom-polish/packets sophia
```

Omit the key from the first two commands to process all four cast members. The contact check measures one raised brow separately from its resting counterpart, then measures the roots against the turned face. No pose is written to the original cast files. The inspection light uses the neutral cast materials. Check final colour, eye shading and lashes in the assembled shot.

Edit `hairline.py` for the hairline and loose face tendrils. The rails in `parting.py` describe the folds from Sophia’s and Mara’s parts to their ties, with the knots in `chignon.py`. The left and right rails use each actor’s own left and right. Edit `barber.py` for the Captain’s waves and Malik’s curls and fade, `sculpt.py` for the forehead and brows, `beard.py` for facial hair and `hardware.py` for headsets and jewellery. Regenerate each affected packet after editing. Manual edits to curves in a Blender scene remain local to that scene.
