// A living head between its directed turns. Degrees and film seconds, a pure
// function of time. The game's own body track moves it (js/face-engine/
// body-track.mjs, as the painted faces of the earlier clips use it): slow sway,
// a new place with every phrase, a mark on stressed words, never the same one
// twice running, and the chin that rises a little with a breath.
// The eyes are aimed afterwards, so the gaze stays where it was directed.
import {createBodyTrack} from '/js/face-engine/body-track.mjs';

const degrees=180/Math.PI;
// Everybody moves in their own way, in every scene: how far, and how slowly they breathe.
const manners={
  sophia:{amount:1.1,period:4.46},  // shows everything, far and light
  mara:{amount:.92,period:3.86},    // quick and dry
  malik:{amount:.9,period:4.15},    // warm, unhurried
  captain:{amount:.62,period:4.89}  // hardly moves; his eyes do the work
};

// A phrase lasts until shortly after its last stress, or until the next one begins.
function phrasesOf({onset,end},{beats,phrases}){
  return phrases.map((from,k)=>{
    const next=phrases[k+1];
    if(next===undefined)return [onset+from,end];
    const last=beats.filter(([at])=>at>from&&at<next).at(-1)?.[0]??from;
    return [onset+from,onset+Math.min(next-.03,last+.38)];
  });
}

/** `takes` are the person's lines, `stress` their stressed vowels and phrases by line number. */
export function presence({takes=[],stress={},seed=1,beat=1.7,ease=1}={}){
  const lines=takes.filter(l=>stress[l.n]&&Number.isFinite(l.onset)).sort((a,b)=>a.onset-b.onset);
  const {amount=1,period=4.2}=manners[lines[0]?.speaker?.toLowerCase()]??{};
  const phrases=lines.flatMap(l=>phrasesOf(l,stress[l.n]));
  const beats=lines.flatMap(l=>stress[l.n].beats.map(([at,size])=>({at:l.onset+at,size:size*beat/ease/1.8})));
  const track=createBodyTrack({seed:seed*3.7,period,phrases,beats,energy:1.45*ease*amount});
  return t=>{
    const {pitch,yaw,roll}=track(t);
    return {yaw:degrees*yaw,nod:degrees*pitch,lean:degrees*roll};
  };
}
