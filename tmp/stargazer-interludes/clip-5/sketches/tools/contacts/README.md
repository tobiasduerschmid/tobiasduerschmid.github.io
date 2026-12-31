# Contacts across the film

Run from `sketches` with the local Clip 5 studio serving the same checkout at `127.0.0.1:4795`. The sequence check needs Playwright and a WebGL 2 browser. It uses software rendering and does not play or record the film. It looks for Chrome in Applications on macOS and otherwise uses Playwright's Chromium. Set `CHROME_PATH` to choose a different executable. Crew shots also need Python, NumPy and the original seated cast archives used by the film tools.

## Acceptance test

1. Select the production script, set, character instances and shot times. Include the frames before and after a reach, grasp, handoff, release, turn or fully folded stroke. For a full pass leave the actor and time filters off.
2. Pose the set at each output time. Measure every visible character in the same world coordinates as the props. Keep bodies, other limbs, neighbouring performers, clothing, accessories, scenery, vessels and held objects in place.
3. Check for a limb piercing any of those surfaces. Between frames, follow both sides, including moving props. Reset the paths at cuts. During a dissolve, continue evaluating both performances independently until the outgoing one disappears. A secondary camera can keep showing the first world through a pane or across the surface of a pool. Track that world until it leaves the composite. Count duplicate views of the same scene only once.
4. Permit a palm resting on a pane, fingers tangent to a handle, connected skin at a joint and silhouettes overlapping in the lens. A hand holding something still has to pass the test against the object. A real crossing fails regardless of whether the camera can see it.
5. On failure, inspect the reported location at the previous, reported and following times from the shooting camera and a second angle. Fix the movement or prop placement. Retest the whole action at output cadence, increase the sample rate around fast turns, then check the other shots that use the same rig. Check both the live and master versions where meshes differ.
6. Review the action in the lens for a convincing hold, skin contact, relaxation on release, inertia and clear silhouettes. A clean intersection check alone cannot tell whether a hand is hovering over a handle.

## Commands

Run the complete alien regression suite with the studio serving this checkout. It visits every shot, including all outgoing dissolves, at 24 fps in the master and all three live settings. It also checks between frames. The four runs are serial and can take several hours. Set `CONTACT_GPU=1` to use hardware WebGL. For an individual run add `--test-name-pattern=master` or `--test-name-pattern='live 2'` before the test file.

```sh
CONTACT_GPU=1 node --test tools/contacts/film.test.mjs
CONTACT_GPU=1 node --test --test-name-pattern='trial pool|departing gallery|approaching ship|gardener' tools/contacts/film.test.mjs
node --test tools/contacts*.test.mjs tools/garden-pressure.test.mjs
node tools/contacts/verify.mjs --aliens --gpu --shots 15-16 --fps 24
node tools/contacts/verify.mjs --aliens --gpu --shots 35 --from 406.1 --to 417 --fps 24
```

The full suite fails on a missing shot, incomplete frame count, lost cast in a populated shot, a penetration, or an error in the checker. The `--aliens` filter covers whole alien bodies, including the head, against scenery, props and other performers. It excludes the seated human cast and contacts within the same rig. Use the unfiltered checker for self-intersections. A mounted ornament follows the same stroke and neck motion as its wearer and remains solid against every other swimmer. The lamp hoop, moving bowl, flower and deforming sand are still tested against the hands.

In shot 35 the two hands must also reach the bed during each working stroke. The test sweeps a copy of the posed fingers 5 mm down towards the displaced sand. A miss means the hand is hovering. The real fingers still have to pass the ordinary penetration check. Returns and releases are free to lift. The fast pressure tests check that the ridges stay clear of the other hand.

For a crossing strictly between frames the checker replays the interval at least four times more finely and at a minimum of 120 Hz. Each shorter interval also uses swept triangles. It checks the same two participants in the same lens at both endpoints. This removes false alarms where a straight chord cuts through a rail on the inside of a turn. Frame contacts remain failures. Review the witness on the current set before changing the motion. Geometry alone cannot assess whether a grip looks convincing.

Other focused checks are available below.

```sh
node --test tools/contacts.test.mjs tools/contacts-scene.test.mjs
node tools/contacts/verify.mjs --shots 1,5 --actor "Archive reader" --fps 24
node tools/contacts/verify.mjs --shots 1,5,8-10,40,41,68 --actor "Camera operator" --fps 24
node tools/contacts/verify.mjs --shots 9 --from 55.92 --to 58.36 --fps 60
node tools/contacts/verify.mjs --shots 17 --from 178.24 --to 183.58 --fps 24
node tools/contacts/verify.mjs --shots 29 --from 314.3 --to 314.65 --fps 24
node tools/contacts/verify.mjs --shots 34 --from 404.1 --to 405.2 --fps 60
node tools/contacts/verify.mjs --shots 27-30 --live --level 0
node tools/contacts/verify.mjs --shots 35 --from 408.12 --to 408.44 --fps 120
node tools/contacts/verify.mjs --shots 20,34,40,44,75 --fps 48
node tools/contacts/verify.mjs --script film-ember-dialogue-v3 --fps 24
```

The last command checks the whole film. Times are absolute seconds in the film, with the start included and end excluded. A precise start between output frames is tested in addition to the regular output times. Swept checks follow the motion to within one microsecond of the end, so the last fraction of a frame before a cut is covered. Shot totals and the first witness per pair go to standard error. `--json` sends all witnesses and totals as one JSON object per line to standard output. A witness has a shot, time interval and the two surface names. The point uses world metres. For a surface crossing, `triangles` gives the three vertex indices on each of the two posed meshes at that witness, in `a`, `b` order. Packed parts use the unpacked member’s local indices. A containment failure has no surface intersection to identify. The span measures how far apart the witnesses are. It does not measure penetration depth.

A nonzero exit means a crossing, a failed check or a selection with no performers. Read the shot totals too. Shots without any actors can occur within a wider selection.

## Coverage

The test reads the rigged geometry used in the scene. Swimmer poses come from WebGL transform feedback using the production stroke programs and bone matrices. Individual instrument parts are unpacked from renderer batches, including their per-instance transforms, current geometry, visibility and unused buffer space. A draw slot can be reused during a camera move. Set `mesh.userData.instanceKeys[slot]` or supply `mesh.userData.instanceKey(slot)` for a moving cast or load. A newly arrived character must get a new key. On repeated stationary architecture set `mesh.userData.fixedInstances = true` to identify each object by its transform in the parent frame. The parent can still move. Human skin and clothing use the posed vertices and the matching Blender joint palette. The checker saves each distinct version of a vertex or index buffer before the next frame can overwrite it. As in the renderer, mark an attribute as needing an update after editing its array. The checker follows moving vertex buffers, ordinary skinned props and absolute or relative morph targets, including different weights on instances of a shared mesh. The shoulder, elbow, hand, digits, leg and foot regions are grouped by their strongest skin weights. Wings and tails are classified on the resting mesh before the shader moves them. Shared seam triangles and adjoining layers at a joint are excluded from self-contact. Water, light effects and hair strands are outside the rigid obstacle set.

For a Three.js `SkinnedMesh`, assign `mesh.userData.contactRegions` a map from bone names to anatomical regions before the first evaluation. Group bones belonging to one digit or wing under the same label. Use separate region names for other digits, upper arms, forearms and palms. Unlisted bones belong to the trunk. A rig with no mapped limbs fails the check. The checker uses each vertex’s strongest influence for its region and all the skin weights to pose it. The film’s swimmer and seated cast rigs supply their own regions automatically.

A lens that composites glass over a hand can expose the physical layers together with `scene.userData.contactLayers = () => [solid, glass]`. Include all layers sharing that physical space. Keep a reflected camera operator in a separate world. The checker tracks that operator independently every time the lens draws the reflection.

For the gliders, the checker runs each material’s vertex motion including the fold, flex and individual beat of each fish. It assembles the separate fins, rods and body meshes into one animal per instance. Only the fin root where it is sewn into that fish’s own mantle and scales is exempt from the attachment check. The same root is still checked against other fins, other animals and the scenery.

For vegetation that bends in the current, the material carries the same vertex code for lighting, the shadow pass and the geometry check. The checker saves each stem’s time and placement before the next frame compacts the visible slots. It tests the full reach of the frond first and reads the deformed vertices for nearby pairs. A material can supply this motion as `material.userData.contactMotion` with a `seconds` uniform, `inputs` naming the static vertex attributes and `code` updating the local `transformed` vertex. Set `localMargin` to the maximum local displacement and `worldMargin` to any additional displacement in metres in the planting frame. Keep both bounds conservative. An underestimated reach can exclude a real collision.

By default the checker treats a single-sided solid box as filled and other surfaces as shells. For a closed, outward-facing mesh that represents solid matter, set `mesh.userData.filled = true` so the checker can catch a limb already entirely inside it at the start of a shot. Use `filled = false` for rooms and hollow boxes. To include a physical custom shader mesh, set `mesh.userData.solid = true` or `mesh.geometry.userData.solid = true` on shared geometry and keep its posed vertex buffer current. A clear or implied part, such as a window drawn by its rim, can return a local mesh from `group.userData.contactSurface()`. This mesh is only created during a check. The glass itself still needs to meet the skin where it is supposed to be touched. Set `solid = false` only on a nonphysical effect.

For a quick diagnosis use `--sample-only` to check just the selected instants. `--individual` omits instanced schools. `--actor` takes a case-sensitive substring of the actor name. These filters remove other performers from the check. Re-run without them before clearing a crowd.

The continuous test follows line segments between posed vertices. A touch exactly on a sampled frame uses the arriving and departing motion to distinguish penetration from release. It cannot infer an unsampled curved gesture, or interpolate through a change of mesh topology or visibility. Increase the frame rate when a hand or a freely swinging tail changes direction quickly. An apparent crossing on a coarse sweep can follow a straight chord through a curved path. The containment check assumes a closed and consistently oriented mesh. Open shells only support surface crossings. Procedural effects without a posed collision surface need separate checks. A missing rig, an untested rendering variant or an omitted time interval must be reported separately.
