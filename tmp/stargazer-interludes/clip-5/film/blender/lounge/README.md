# Sophia in the lounge, original camera study

This guide covers the early still study. For the animated cast and moving cameras, see [Filming the Stargazer crew](../../CREW.md).

`03.blend` is the editable set for the first close view of Sophia, held at 13.8 seconds. Camera A is centered on her answer to Mara. Camera B moves 35 mm to the right, 12 mm down and 32 mm back. Look from either camera to judge the space between the lamp, her face and the window. The two cameras are independent, with no motion keys.

The characters in this film use the same painted, fitted 3D heads as the game. Sophia’s mesh comes from the original rig at the recorded expression, including the eyelids, eye openings, teeth, jaw, hair and headset. The material is calibrated to the front view. Keep the camera within a few centimetres of the two marks. Turning around the actor exposes parts for which no painting exists. The neck and upper uniform extend the fitted portrait into the seat. This study covers the side of the room in the shot. The rest of the crew, their seats and full body performances belong to a later pass.

The practical on the table is a portable lamp. The blue comes from the window and the archive plate outside the frame. Amber pin lights mark the controls to the side. The point over the handle is the distant star. The cabin and its trim are modeled from both camera positions. Room details have separate mesh origins and each collection has a handle for moving it as a unit.

## Editing

After editing the camera transforms, object transforms, visibility or light powers in Blender, save the file and export the placements. Run from `clip-5`.

```sh
sketches/tools/models/blend.sh light sketches/tools/sets/blocking.py film/blender/lounge/03.blend
```

The project lens and live renderer use `sketches/assets/clip5/sets/03.json` and `sketches/assets/models/film-lounge.{json,bin}`. The second view uses the same player URL with `&angle=B`. Material, topology and rig changes go through the source builders. Make a copy of any hand-edited Blender file before regenerating it.

## Rebuilding from the recorded take

Start the local sketch server as described in the design document. The first command runs only a muted, headless browser and captures the original actor’s posed vertices and material. The second builds the native scene and both project models. It replaces `03.blend`.

```sh
nice -n 15 node sketches/tools/sets/lounge/cast.mjs
sketches/tools/models/blend.sh light sketches/tools/sets/lounge/build.py
```

Use the shared Blender proof script for a static Cycles exposure. The review images use the film’s offline lens, whose optical response differs slightly from Cycles.

```sh
sketches/tools/models/blend.sh heavy sketches/tools/sets/proof.py film/blender/lounge/03.blend --view B --width 960 --samples 8 --cpu
```
