import { portraitCamera } from '/js/voidbound/crew-actor.mjs';
import { faces } from '/js/voidbound/crew-geometry.mjs';
import { prepareCharacterMaps } from '/js/voidbound/character-material.mjs';
import { auditionLine } from '/js/voidbound/delivery.mjs';
import { openingAudio } from '/js/voidbound/opening-cues.mjs';
import { openingTracks, portraitCuts, performanceAt } from '/js/voidbound/opening-acting.mjs';
import { playable } from '/js/voidbound/meta-performance.mjs';

const assets = '/assets/voidbound/';
async function request(file) {
  const response = await fetch(assets + file);
  if (!response.ok) throw new Error('Could not load ' + file);
  return response;
}
const bytes = async file => (await request(file)).arrayBuffer();
const json = async file => (await request(file)).json();
let openingBundle;

// Preserve the actual eye and breathing plan, which spans adjacent lines in the film.
async function recording(clip, { person, shot, index }) {
  if (!shot) {
    const track = await json('metahuman/' + clip + '.json');
    if (!playable(track, clip)) throw new Error('Invalid performance for ' + clip);
    return { duration:track.duration, offset:0,
      compile:settings => auditionLine(person, clip, track.duration, track, settings) };
  }
  openingBundle ??= await Promise.all(['opening-performances.json', 'opening-cutaways.json'].map(json))
    .then(([portraits, cutaways]) => ({ ...portraits, ...cutaways }));
  const tracks = openingTracks(shot, openingBundle);
  if (!tracks.has(clip)) throw new Error('Missing or stale performance for ' + clip);
  const offset = openingAudio[shot.id].starts[index];
  return { duration:tracks.get(clip).duration, offset,
    compile(settings) {
      const cuts = portraitCuts(shot, tracks, { [clip]:settings });
      const cut = cuts.find(c => c.person === person && c.indices.includes(index));
      return time => performanceAt(shot, cut, offset + time);
    },
  };
}

async function loadRig(canvas, atlas) {
  const gl = canvas.getContext('webgl2', { alpha:false, depth:true, antialias:true });
  if (!gl) throw new Error('This preview needs a browser with WebGL 2 enabled.');
  const image = new Image();
  image.src = assets + atlas + '.webp';
  await Promise.all([image.decode(), prepareCharacterMaps()]);
  const draw = portraitCamera(gl, image);
  if (!draw) throw new Error('Could not prepare the face renderer.');
  await draw.loaded;
  return draw;
}

// A bounded audio source prevents scrubbing into Sophia’s adjacent lines.
// Each seek samples the pose directly, including when playback is paused.
export function createPlayer(canvas, onTime) {
  const clock = new AudioContext();
  const volume = clock.createGain();
  volume.gain.value = 0;
  volume.connect(clock.destination);
  const rigs = new Map();
  let source, origin, frame, audio, offset, draw, sample, pending, position = 0;

  function show(seconds) {
    position = Math.min(audio.duration, Math.max(0, seconds));
    draw(sample(position));
    onTime(position, !!source);
  }
  function tick() {
    show(clock.currentTime - origin);
    frame = requestAnimationFrame(tick);
  }
  function pause(time = position) {
    pending = null;
    cancelAnimationFrame(frame);
    if (source) {
      source.onended = null;
      source.stop();
      source = null;
    }
    if (sample) show(time);
  }
  async function play() {
    const resume = pending = clock.resume();
    await resume;
    if (pending !== resume) return;
    pending = null;
    if (position >= audio.duration) position = 0;
    source = clock.createBufferSource();
    source.buffer = audio.buffer;
    source.connect(volume);
    source.onended = () => pause(audio.duration);
    origin = clock.currentTime - position;
    source.start(0, offset + position, audio.duration - position);
    tick();
  }
  async function load(clip, actor) {
    pause();
    const atlas = actor.person === 'hana' ? 'hana' : 'crew';
    const reel = actor.shot?.id ?? clip;
    if (!rigs.has(atlas)) rigs.set(atlas, loadRig(canvas, atlas));
    const [render, take, buffer] = await Promise.all([
      rigs.get(atlas),
      recording(clip, actor),
      audio?.reel === reel ? audio.buffer : bytes('speech/' + reel + '.mp3').then(data => clock.decodeAudioData(data)),
    ]);
    offset = take.offset;
    audio = { reel, buffer, duration:Math.min(take.duration, buffer.duration - offset) };
    draw = pose => render(faces[actor.person], pose);
    position = 0;
    return {
      duration:audio.duration,
      update(settings) {
        sample = take.compile(settings);
        if (!source) show(position);
      },
    };
  }
  return { load, pause, toggle:() => source || pending ? pause() : play(),
    sound:enabled => volume.gain.setTargetAtTime(+enabled, clock.currentTime, .01) };
}
