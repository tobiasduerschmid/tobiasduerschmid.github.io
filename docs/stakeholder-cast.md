# Casting a stakeholder interview

A close-up in a stakeholder interview is described in data and drawn by an engine that knows nothing about any one person or place. To put a new person in a new room you write three things and no code.

| You write | In | It says |
| --- | --- | --- |
| A character sheet | `_data/stakeholder_cast/<id>.yml` | What the person looks like and how they carry themselves, in any scene |
| The scene | the stakeholder's `scene` in the [scenario](stakeholder-interviews.md) | Where they stand, the light they stand in and how the camera frames them |
| The performance | each turn's `delivery`, `phrasing`, `expressions`, `gesture` and `counts` | What they feel and do, line by line |

[`cast.mjs`](../js/stakeholder-interview/cast.mjs) is the only reader of the first two. It checks them when the interview opens, names the stakeholder and the entry in any error, fills in every default, and hands the portrait an *actor*: plain numbers, paths and colours. The modules that draw and move the figure (`portrait*.mjs`, `wardrobe*.mjs`, `collars.mjs`) take an actor and the recording's clock. A unit test fails if one of them ever names a character, a scenario or a scene.

Write decimals below one with a leading zero when they are negative (`-0.5`). The browser's YAML reader takes `-.5` as text.

## A character sheet

```yaml
# _data/stakeholder_cast/lea.yml
thumbnail: /assets/stakeholder-interviews/cast/lea.webp
costume: flight-crew
palette: {cloth: '#2a4564', light: '#739dc0', shade: '#101f35', occlusion: '#040e20', body: ['#446788', '#2b4863', '#1b3445']}
face:
  appearance: {skin: '#b78965', hairColor: '#897e79', hairStyle: loose-waves}
persona: {style: composed, gestures: 0.8}
build:
  heads: 7.5
  neck: {width: 0.72, length: 0.31}
hands: {lines: 0.38, veins: 0.12}
portrait:
  image: /assets/stakeholder-interviews/cast/materials/lea.webp
  size: [971, 1619]
  # … the landmarks listed below
```

A scenario casts the person with `character: lea` beside `name`, `role` and `voice`. The same sheet can appear in several scenarios under different names and in different rooms. A stakeholder without a sheet keeps the older form: `cast` (a song costume), an optional `face` and `expressionStyle` in the scenario itself. That figure is played on the song stage's terms, with its broad gestures.

- **`thumbnail`** is the square picture beside the name in the cast list.
- **`costume`** names a costume of the [song cast](../js/song-video/opera-cast.js). `casual-hoodie` and `flight-crew` carry interview-size cloth detail and collars. [`wardrobe.mjs`](../js/stakeholder-interview/wardrobe.mjs) hands each to its own garment, [the hoodie](../js/stakeholder-interview/wardrobe-fleece.mjs) or [the flight jacket](../js/stakeholder-interview/wardrobe-flight-jacket.mjs), painted with the brushes in [`wardrobe-paint.mjs`](../js/stakeholder-interview/wardrobe-paint.mjs); [`collars.mjs`](../js/stakeholder-interview/collars.mjs) draws the collar round the neck. Both garments are painted like the face beside them, with edges given by light and shade instead of outlines. One light lies across the whole front, so a pocket, a welt or a hem is lit as the body around it is. The hoodie is cotton fleece with a fine pile, soft folds, raglan shoulders, a hood that rolls round the neck, rib-knit cuffs and hem, and twisted cords with metal tips. The flight jacket is matte nylon twill with a soft sheen, padded seams, welt pockets cut into the cloth, a zip whose teeth catch the light, an embroidered patch and a sewn-on pen pocket.
- **`palette`** recolours that costume for this person: `cloth`, `light`, `shade` and `occlusion`, an optional `glint` for hardware, and `body`, three colours from lit to shaded for the body and sleeves. Pick the colours the room's light would give the cloth: Ari's rust is muted for an evening kitchen.
- **`face`** is an SE Gym head by the customizer's own names. It turns the head in depth, and it is what a learner sees if the painting cannot load.
- **`hands`** is optional. [The renderer](../js/stakeholder-interview/portrait-skin.mjs) samples the cheekbones, the skin just below them and the sides of both cheeks under the scene’s lighting. The hands take the middle of the cheeks' tones, so a cheekbone's sheen shows in their highlights but never lightens the skin itself, and a highlight on darker skin is darker too. The body is lit from the same side as the face. Each finger catches the light as it turns. Palms are lighter than the backs of the hands, with a greater difference for darker skin. Name a colour here (`tone`, `pad`, `light`, `rim`, `shade`, `mid`, `flush`, `palm`) only to override one. `lines` and `veins` (0 to 1) show more of an older hand.

### Build

The cast draws one body. `build` says how this person's head and neck sit on it, in the measures of a model sheet.

- **`heads`** is standing height in head heights. An adult is about 7.5. A smaller number gives a larger head on the same body. Every character with the same `heads` gets the same head height, however their painting was cropped.
- **`neck.length`** is the visible neck from chin to the pit of the throat, in head heights, about 0.3. Measure from the edge of a beard, which hangs below the chin, and use less.
- **`neck.width`** is the neck's width in face widths: about 0.72 for a slender neck and 0.84 for a broad one.

[`portrait-build.mjs`](../js/stakeholder-interview/portrait-build.mjs) turns these and the painting's landmarks into the head's size, where the chin rests, the neck between jaw and collar, and the places a hand can touch (temple, chin, heart).

### Persona

`persona` is how this person carries a feeling. Name a `style` (`natural`, `animated`, `gentle` or `composed`) and adjust single traits around 1 where the person differs.

| Trait | What it changes |
| --- | --- |
| `pace` | how fast a feeling arrives and passes |
| `expressiveness` | how far the face travels for a feeling |
| `brow`, `cheek` | how much of that the brows and the cheeks take |
| `bias` | how lopsided a smile or a raised brow is; its sign picks the leading side |
| `tilt` | how much the head and shoulders join in |
| `energy` | how much the body moves while listening and between words |
| `gestures` | how readily the hands join the talk; 0 keeps them down |
| `reach` | how large those gestures are |
| `gaze` | how readily the eyes wander and leave the listener to think, from 0 to 1 |
| `blink` | how often the eyes blink |
| `hand` | the hand that leads, `left` or `right` in the picture |

The styles and the limits of each trait are in [`persona.mjs`](../js/stakeholder-interview/persona.mjs).

### The painted close-up

`portrait` registers a painting of the head and shoulders. All positions are in the painting's own pixels at the `size` you give. The published image may be a uniformly smaller copy. Cropping changes the registration.

| Entry | Meaning |
| --- | --- |
| `image`, `size` | the transparent painting and the pixel size its landmarks refer to |
| `complexion` | a mid skin tone, for the neck and the lids |
| `midline` | x of the middle of the face |
| `eyeline`, `mouthline`, `chin` | y of the pupils, of the line between the lips, and of the chin's (or beard's) lower edge |
| `cheeks` | x of the face's left and right edge at the cheekbones, without ears or hair |
| `pupils`, `iris` | x of both pupils, and the iris radius |
| `eyelid` | six points around the left eye's opening, outer corner first. The right eye mirrors them |
| `lashes` | 0 to 1.5: how heavy the lashes are |
| `brows` | `left` and `right`: five heights along each brow from temple to nose, in the head's units (pupils at 185). `temple` insets the outer end |
| `forehead` | the strip of forehead that backs a raised brow: `crop`, `top`, `height`, `shade` |
| `curls` | hair that hangs over the brows and must stay with the scalp when a brow moves |
| `lips` | `centre`, `halfWidth`, and how far each corner sits below the centre (`corners`) |
| `neckSkin` | a rectangle of plain skin to texture the neck |
| `outline`, `hairline` | SVG paths around the face's skin and around the hair that covers it |
| `lines` | how readily the skin creases with an expression: about 1 for an adult, more with age |
| `drape` | long hair that rests on the shoulders: the row (`hinge`) below which it hangs free, and its `shade` behind the neck |
| `glasses` | `wire` to give fitted wire frames the scene's light |

The engine keeps the painting’s skin, hair and light. The lids follow the pupils during a glance. The lips and cheek folds share the same moving corners, while the heavier jaw follows the sound more slowly. The neck stays in the collar as the head turns and casts a moving shadow. Check these details in a close view during speech and again when the speaker listens.

## The scene

```yaml
scene:
  location: 'Space station in **Mars** orbit'
  backdrop: /assets/stakeholder-interviews/scenes/mars-orbital-station.svg
  lighting: orbit
  shot: {head: 0.25, headroom: 0.085, hands: right}
```

- **`lighting`** names a rig in [`_data/stakeholder_lighting.yml`](../_data/stakeholder_lighting.yml), or is a rig itself. Each `face` light has a `color` and a `strength`. Measure its position (`at`) and size (`reach`) in pupil distances from the midpoint of the eyes, with x increasing to the right and y down. The `rim` light tints the edges of the hands and sleeves, the rim of a hood and the tops of a hoodie's shoulders, and a flight jacket's shoulder and arm on the side the light comes from. Its direction is one pixel up and `offset` pixels to the right. Use a negative offset for a window on the left. The clothing, hands and shadows follow that direction as the speaker gestures. Without a rim light, the renderer estimates the direction from the painted cheeks.
- **`shot`** frames the speaker. `head` is the head's height as a share of the picture's height and `headroom` the room above the crown, so every speaker is framed alike whatever their build. `hands` names the side of the picture with room for an open hand when scenery fills the other.

## The performance

A turn's directions are described in [Authoring a stakeholder interview](stakeholder-interviews.md). The portrait reads them as cues on the recording's clock ([`expression-cues.mjs`](../js/stakeholder-interview/expression-cues.mjs)).

A feeling names one of the faces in [`scenario.mjs`](../js/stakeholder-interview/scenario.mjs). Each follows what faces do: joy lifts the cheeks as well as the corners of the mouth, sorrow raises the inner brows, surprise lifts the whole brow and parts the lips and passes quickly, resolve lowers the brows and presses the lips, doubt lifts one brow. The persona decides how far and how fast.

A turn can open with a `chest`, `shrug`, `reassure`, `finger` or `temple` gesture. To time one gesture to a particular thought, [give it a phrase](stakeholder-interviews.md). Otherwise the hands follow the words. A small lift marks a stress, a half-turned palm offers an explanation and a hand drawn in suggests a personal admission. The persona’s `gestures` setting controls how often the hands join in.

In close-up the eyes find the listener first. A gesture takes some of the emphasis off the chin. The [body track](../js/stakeholder-interview/portrait-body.mjs) combines the speaker’s posture, stresses and gestures into a smooth curve on the recording clock. The head and shoulders follow that curve while the lips, blinks and hands keep their own timing.

Define each movement in [`portrait-gestures.mjs`](../js/stakeholder-interview/portrait-gestures.mjs). Use the picture’s right arm as the reference. The cast mirrors it on the left.

- For a free gesture, set `arm` to the upper arm and forearm angles measured from hanging. Keep the wrist inside the elbow throughout the motion. A small `beat` lifts a cupped hand just above the waist. A `shrug` is the one exception: both forearms open to the sides with the palms up and the elbows by the waist. In a shallow frame, such as a phone's, the palms come up in front of the chest instead.
- For a touch, set `touch` to a landmark on the character. [`portrait-arms.mjs`](../js/stakeholder-interview/portrait-arms.mjs) works back from the fingertip or palm to place the wrist and elbow. The opposite hand reaches the heart. A finger approaches the temple from beside the cheek.

As the arm comes forward, perspective shortens the upper arm (`lift`) and forearm (`depth`). The forearm can pass in front of the upper sleeve. Check the whole lift and return, including the fingers as they curl and the palm as it turns. Use `near` to keep the gesture visible above the captions in a shallow frame. The speaker’s `reach` scales free movements while touches stay on their landmarks.

## Checking a new character

```sh
node --test scripts/tests/stakeholder-interview-cast.test.js scripts/tests/opera-cast-motion.test.js scripts/tests/stakeholder-interview-eyes.test.js scripts/tests/stakeholder-interview-expressions.test.js
```

The first test reads every sheet, rig and scenario. It checks that pictures exist, that a head is the size its build asks for and the neck is in proportion, that every gesture is one an arm can make (the elbow bends within comfort, the forearm keeps its length, the hand arrives and returns to rest), and that the engine names nobody. The second holds the arms and the head to how they behave while someone speaks: which words get a hand, a count that stays up through its numbers, a palm that stays on the chest, what a phone's frame changes, and a head that re-sets between thoughts. The third holds the eyes to what eyes do: they rest and leap, blink at uneven intervals and never on a stressed word, and a listener never stares. The fourth holds the face to the script's directions. Then watch the person listen, speak a long reply and make each directed gesture, on a wide screen and a phone, in both themes and with reduced motion. A long reply in one feeling is the one to watch: the face must not become one held pose.
