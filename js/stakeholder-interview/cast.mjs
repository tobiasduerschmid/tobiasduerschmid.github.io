/**
 * The cast: who is on screen, as authors describe them.
 *
 * A character sheet (`_data/stakeholder_cast/<id>.yml`) says what a person looks like and how they
 * carry themselves: costume, painted close-up and where its features are, build, hands and persona.
 * A scenario casts a stakeholder with `character: <id>` and adds what belongs to the scene: the
 * light they stand in and how the camera frames them.
 *
 * This module is the only reader of that format. It checks a sheet once, when the interview opens,
 * and hands the portrait an `actor`: plain numbers and paths, with every default filled in. The
 * portrait never sees a sheet, a scenario or a character's name.
 */

import { personaOf } from './persona.mjs';

const hex = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i;
const sitePath = /^\/(?:[\w-]+\/)*[\w-]+\.(?:webp|png|jpg|svg)$/;

function fail(owner, problem) {
  throw new Error(owner + ': ' + problem);
}

function numbers(owner, name, value, length) {
  if (!Array.isArray(value) || (length && value.length !== length) || value.some(n => !Number.isFinite(n))) {
    fail(owner, name + ' needs ' + (length ? length + ' numbers' : 'a list of numbers'));
  }
  return value;
}

function within(owner, name, value, least, most, fallback) {
  if (value === undefined && fallback !== undefined) return fallback;
  if (!Number.isFinite(value) || value < least || value > most) {
    fail(owner, name + ' must be between ' + least + ' and ' + most);
  }
  return value;
}

function colours(owner, name, map, required, optional = []) {
  if (map === undefined) return undefined;
  if (!map || typeof map !== 'object' || Array.isArray(map)) fail(owner, name + ' must map names to colours');
  for (const key of required) if (map[key] === undefined) fail(owner, name + ' needs ' + key);
  for (const [key, value] of Object.entries(map)) {
    if (!required.includes(key) && !optional.includes(key)) fail(owner, 'unknown ' + name + ' entry ' + key);
  }
  return map;
}

function path(owner, name, d) {
  if (typeof d !== 'string' || !/^M[\dMLHVCSQTAZmlhvcsqtaz\s.,-]+$/.test(d)) fail(owner, name + ' must be an SVG path');
  return d;
}

/**
 * Where the painted face's features are, in the painting's own pixels (`size`). The web image may be
 * scaled uniformly from that size. The portrait works in these names.
 */
function material(owner, portrait) {
  if (portrait === undefined) return null;
  const at = owner + ' portrait';
  if (!portrait || typeof portrait !== 'object') fail(owner, 'portrait must describe a painted close-up');
  if (typeof portrait.image !== 'string' || !sitePath.test(portrait.image)) fail(at, 'image must name a picture on this site');
  const [width, height] = numbers(at, 'size', portrait.size, 2);
  for (const line of ['midline', 'eyeline', 'mouthline', 'chin', 'iris']) within(at, line, portrait[line], 1, Math.max(width, height));
  if (!(portrait.eyeline < portrait.mouthline && portrait.mouthline < portrait.chin)) fail(at, 'eyeline, mouthline and chin must run down the face');
  const pupils = numbers(at, 'pupils', portrait.pupils, 2);
  const cheeks = numbers(at, 'cheeks', portrait.cheeks, 2);
  if (!(cheeks[0] < pupils[0] && pupils[0] < portrait.midline && portrait.midline < pupils[1] && pupils[1] < cheeks[1])) {
    fail(at, 'cheeks and pupils must lie either side of the midline');
  }
  if (!hex.test(portrait.complexion ?? '')) fail(at, 'complexion must be a colour such as #cf8b67');
  const { brows, forehead, lips } = portrait;
  if (!brows || !forehead || !lips) fail(at, 'brows, forehead and lips are needed for a moving face');
  const [cx, cy] = numbers(at, 'lips.centre', lips.centre, 2);
  const corners = numbers(at, 'lips.corners', lips.corners, 2);
  const curls = portrait.curls?.map((curl, i) => numbers(at, 'curls[' + i + ']', curl, 4));
  if (portrait.drape !== undefined && !hex.test(portrait.drape.shade ?? '')) fail(at, 'drape.shade must be the colour of hair in shadow');
  const drape = portrait.drape === undefined ? null
    : Object.freeze({ hinge: within(at, 'drape.hinge', portrait.drape.hinge, portrait.chin, height), shade: portrait.drape.shade });
  if (portrait.glasses !== undefined && portrait.glasses !== 'wire') fail(at, 'unknown glasses finish ' + portrait.glasses);
  return Object.freeze({
    image: portrait.image, width, height, complexion: portrait.complexion,
    x: portrait.midline, eyes: portrait.eyeline, mouth: portrait.mouthline, chin: portrait.chin,
    cheeks, pupils, radius: portrait.iris,
    lid: numbers(at, 'eyelid', portrait.eyelid, 12), lashes: within(at, 'lashes', portrait.lashes, 0, 1.5),
    brows: [numbers(at, 'brows.left', brows.left, 5), numbers(at, 'brows.right', brows.right, 5)],
    temple: within(at, 'brows.temple', brows.temple, 0, 8),
    leftTemple: brows.leftTemple === undefined ? undefined : within(at, 'brows.leftTemple', brows.leftTemple, 0, 8),
    forehead: [within(at, 'forehead.crop', forehead.crop, .3, 1.2), within(at, 'forehead.top', forehead.top, 120, 240),
      within(at, 'forehead.height', forehead.height, 2, 20), within(at, 'forehead.shade', forehead.shade, 0, 1)],
    ...(curls && { curls }),
    lips: [cx, cy, within(at, 'lips.halfWidth', lips.halfWidth, 10, width), ...corners],
    neck: numbers(at, 'neckSkin', portrait.neckSkin, 4),
    perimeter: path(at, 'outline', portrait.outline), hair: path(at, 'hairline', portrait.hairline),
    drape, glasses: portrait.glasses ?? null,
    // How readily the skin creases with an expression: about 1 for an adult, more with age.
    lines: within(at, 'lines', portrait.lines, 0, 2, 1),
  });
}

/** Proportions in head heights and face widths, the way a figure is measured on a model sheet. */
function build(owner, sheet = {}) {
  if (!sheet || typeof sheet !== 'object' || Array.isArray(sheet)) fail(owner, 'build must be a map of proportions');
  for (const key of Object.keys(sheet)) if (!['heads', 'neck', 'hands'].includes(key)) fail(owner, 'unknown build entry ' + key);
  const neck = sheet.neck ?? {};
  return Object.freeze({
    // Standing height in head heights: about 7.5 for an adult, fewer for a larger, friendlier head.
    heads: within(owner, 'build.heads', sheet.heads, 6, 8.5, 7.5),
    // The neck between jaw and collar in head heights, and its width in face widths.
    neck: Object.freeze({
      length: within(owner, 'build.neck.length', neck.length, .15, .5, .3),
      width: within(owner, 'build.neck.width', neck.width, .5, 1, .76),
    }),
    // Hand size beside the rig's own.
    hands: within(owner, 'build.hands', sheet.hands, .8, 1.15, 1),
  });
}

/** An SE Gym head: appearance traits and accessories by the customizer's names. */
export function faceDescriptor(owner, descriptor) {
  // Older scenes can use the song character's drawn portrait or a named variation.
  if (descriptor == null || typeof descriptor === 'string') return descriptor;
  if (typeof descriptor !== 'object' || Array.isArray(descriptor)) fail(owner, 'expected a face descriptor');
  for (const field of Object.keys(descriptor)) {
    if (!['appearance', 'accessories'].includes(field)) fail(owner, 'unknown face field ' + field);
  }
  if (descriptor.appearance !== undefined &&
      (!descriptor.appearance || typeof descriptor.appearance !== 'object' || Array.isArray(descriptor.appearance))) {
    fail(owner, 'face.appearance must be a map of SE Gym traits');
  }
  if (descriptor.accessories !== undefined &&
      (!Array.isArray(descriptor.accessories) || descriptor.accessories.some(item => typeof item !== 'string'))) {
    fail(owner, 'face.accessories must be a list of SE Gym accessories');
  }
  return descriptor;
}

const sheetFields = ['thumbnail', 'costume', 'palette', 'face', 'persona', 'build', 'hands', 'portrait'];

/** One checked character, ready to stand in any scene. */
export function characterSheet(id, sheet) {
  const owner = 'Character ' + id;
  if (!sheet || typeof sheet !== 'object' || Array.isArray(sheet)) fail(owner, 'needs a character sheet');
  for (const key of Object.keys(sheet)) if (!sheetFields.includes(key)) fail(owner, 'unknown entry ' + key);
  if (typeof sheet.costume !== 'string' || !sheet.costume.trim()) fail(owner, 'needs a costume');
  if (sheet.thumbnail !== undefined && (typeof sheet.thumbnail !== 'string' || !sitePath.test(sheet.thumbnail))) {
    fail(owner, 'thumbnail must name a picture on this site');
  }
  const palette = colours(owner, 'palette', sheet.palette, ['cloth', 'light', 'shade', 'occlusion'], ['glint', 'body']);
  if (palette?.body !== undefined && (!Array.isArray(palette.body) || palette.body.length !== 3)) {
    fail(owner, 'palette.body needs three colours from lit to shaded');
  }
  const painted = material(owner, sheet.portrait);
  return Object.freeze({
    id, costume: sheet.costume, thumbnail: sheet.thumbnail, face: faceDescriptor(owner, sheet.face),
    palette: palette ? Object.freeze({ ...palette }) : null,
    // The hands take their skin from the painted face. A sheet can still name any of these itself.
    hands: colours(owner, 'hands', sheet.hands, [], ['tone', 'pad', 'light', 'rim', 'shade', 'mid', 'flush', 'palm', 'lines', 'veins']) ?? null,
    persona: personaOf(owner, sheet.persona),
    build: build(owner, sheet.build),
    material: painted,
    // A painted face or a declared persona is acted in close-up. Other figures keep the song stage's manner.
    closeUp: Boolean(painted || sheet.persona),
  });
}

/** A stakeholder who is described in the scenario itself, as the older scenes do. */
function inlineCharacter(person) {
  return characterSheet(person.id, {
    costume: person.cast, face: person.face,
    ...(person.expressionStyle !== undefined && { persona: { style: person.expressionStyle } }),
  });
}

/** Coloured light a scene throws on a face, and the rim it leaves on a figure's edge. */
function lightingRig(owner, name, rigs) {
  if (name === undefined) return null;
  const rig = typeof name === 'string' ? rigs?.[name] : name;
  // A scene may name a light the page only uses for its scenery.
  if (!rig) return typeof name === 'string' ? Object.freeze({ name, face: [], rim: null }) : fail(owner, 'lighting must name a rig or describe one');
  const at = owner + ' lighting';
  const faceLights = (rig.face ?? []).map((light, i) => {
    const label = 'face light ' + (i + 1);
    const [cx, cy] = numbers(at, label + ' at', light.at, 2);
    const [rx, ry] = numbers(at, label + ' reach', light.reach, 2);
    if (!hex.test(light.color ?? '')) fail(at, label + ' needs a colour');
    return Object.freeze({ name: String(light.name ?? 'light-' + i), cx, cy, rx, ry, color: light.color,
      strength: within(at, label + ' strength', light.strength, 0, 1) });
  });
  const rim = rig.rim === undefined ? null : Object.freeze({
    color: hex.test(rig.rim.color ?? '') ? rig.rim.color : fail(at, 'rim needs a colour'),
    // Positive offsets catch the picture's right edge.
    offset: within(at, 'rim offset', rig.rim.offset, -4, 4),
  });
  return Object.freeze({ name: typeof name === 'string' ? name : 'custom', face: Object.freeze(faceLights), rim });
}

/**
 * How the camera frames a speaker: head height as a share of the picture, the room above it,
 * and the side of the picture that has room for an open hand when the scenery fills the other.
 */
function shotOf(owner, shot = {}) {
  if (!shot || typeof shot !== 'object' || Array.isArray(shot)) fail(owner, 'shot must describe the framing');
  for (const key of Object.keys(shot)) if (!['head', 'headroom', 'hands'].includes(key)) fail(owner, 'unknown shot entry ' + key);
  if (shot.hands !== undefined && shot.hands !== 'left' && shot.hands !== 'right') fail(owner, 'shot.hands must be left or right');
  return Object.freeze({
    head: within(owner, 'shot.head', shot.head, .12, .5, .25),
    headroom: within(owner, 'shot.headroom', shot.headroom, 0, .3, .085),
    hands: shot.hands ?? null,
  });
}

/**
 * Everyone in a scenario, each as the actor the portrait plays: a checked character in this
 * stakeholder's scene. Throws with the stakeholder's name on an unknown character or a bad sheet.
 */
export function castActors(scenario, sheets = {}, rigs = {}) {
  const characters = new Map();
  const actors = new Map();
  for (const person of scenario.stakeholders) {
    const id = person.character;
    if (id !== undefined && !Object.hasOwn(sheets, id)) fail(person.id, 'unknown character ' + id);
    if (id !== undefined && !characters.has(id)) characters.set(id, characterSheet(id, sheets[id]));
    const character = id === undefined ? inlineCharacter(person) : characters.get(id);
    const scene = { ...scenario.scene, ...person.scene };
    actors.set(person, Object.freeze({
      ...character, key: person.id,
      lighting: lightingRig(person.id, scene.lighting, rigs),
      shot: shotOf(person.id, scene.shot),
    }));
  }
  return actors;
}
