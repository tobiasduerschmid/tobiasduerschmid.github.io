import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';

// The jump clock follows the pilot's spoken count and stops at twelve, just as
// the bubble starts to collapse. From then on it names what has happened.
const { starts, duration } = openingAudio.crossing;
/** When a word of the shot is spoken, on the clock of the voices. */
export function onWord(index, word) {
  return starts[index] + openingPerformances['crossing-'+index][1][word]/100;
}
export const jumpCommand = onWord(2,'now');
/** The drive engages half a second after the pilot says "Jumping now". */
export const jumpStart = jumpCommand + .53;
const ten = onWord(3,'ten');
const numbers = [ten-10,ten,onWord(3,'eleven'),onWord(3,'twelve')];
/** The pilot shouts that a rock has hit the ship. */
export const impact = starts[4];

// All three marks are on the voice clock. Debris disrupts the boundary
// on “twelve”. The field is down before the fragment reaches the hull.
export const collapseStart = numbers.at(-1);
export const hullStrike = impact - .42;
export const fieldOff = hullStrike - .17;

// Give the listener the same information as the pilot, one beat at a time.
// A transcript can still use the unbroken original line.
export function pilotCues(index, words) {
  const marks = index === 3 ? numbers.slice(1,4) : [];
  const phrases = words.split(/(?<=\.) /);
  if (phrases.length !== marks.length) return;
  return phrases.map((words,i) => ({ words, start:marks[i] }));
}

export function jumpSeconds(time) {
  if (time >= numbers.at(-1)) return 12;
  const index = numbers.findLastIndex(mark => time >= mark);
  return index < 1 ? Math.max(0,time-numbers[0]) : index+9;
}

const alarm = { words:'EMERGENCY EXIT', text:'#ffc46b', bars:'#ffab3d' };
/**
 * What the clock reads, and how far it has turned into the alarm. The numbers
 * give way softly, while the corridor closes.
 */
export function clockReading(time) {
  const value = String(Math.floor(jumpSeconds(time))).padStart(2,'0');
  const turned = Math.max(0,Math.min(1,(time-collapseStart-.15)/.3));
  return { words:turned < 1 ? 'JUMP    +00:'+value : alarm.words, turned };
}

export function flightClock(ctx, time) {
  const start = numbers[0]+.22;
  // The words stay until the picture fades to black.
  const end = duration+.5;
  if (time <= start || time >= end) return;
  const { width, height } = ctx.canvas;
  const seconds = Math.floor(jumpSeconds(time));
  const { words:label, turned } = clockReading(time);
  const portrait = height >= width;
  const scale = Math.max(width/1920,Math.min(width/(portrait ? 480 : 440),height/780));
  ctx.save();
  // In portrait the top row is occupied by the playback controls. Keep the
  // timer below the ship and to the left of the pilot as he finishes speaking.
  const x = width*(portrait ? .05 : .074), y = height*(portrait ? .4 : .19);
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  const shown = Math.min(1,(time-start)/.42,(end-time)/.44);
  ctx.globalAlpha = shown;
  ctx.font = 'bold 24px Menlo, monospace';
  ctx.letterSpacing = '2px';
  const step = ctx.measureText(label).width/12;
  // Keep the full shade behind the tops of the outermost letters.
  const shade = ctx.createRadialGradient(6*step,-1,6.5*step,6*step,-1,9*step);
  shade.addColorStop(0,'#030919b3');
  shade.addColorStop(1,'#03091900');
  ctx.save();
  ctx.scale(1,.47);
  ctx.fillStyle = shade;
  ctx.fillRect(-3*step,-9*step,18*step,18*step);
  ctx.restore();
  ctx.shadowColor = '#010711';
  ctx.shadowBlur = 8*scale;
  const write = (words, text, bars, share) => {
    if (share <= 0) return;
    ctx.globalAlpha = shown*share;
    ctx.fillStyle = text;
    ctx.fillText(words,0,0);
    for (let i=0;i<12;i++) {
      ctx.fillStyle = i >= seconds ? '#c7e5ff70' : bars;
      ctx.fillRect(i*step,13,step-4,4);
    }
  };
  // One is gone before the other comes, so that two texts never overlap.
  if (turned < .5) write(label,'#cef6ff','#94edff',1-2*turned);
  else write(alarm.words,alarm.text,alarm.bars,2*turned-1);
  ctx.restore();
  // Include the entire feathered shade in the area to erase next frame.
  const radius = 9*step*scale;
  return [x-radius/3,y-radius*.47,2*radius,radius*.94];
}
