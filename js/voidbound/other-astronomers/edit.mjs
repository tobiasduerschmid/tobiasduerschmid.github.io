// Cue the picture from the start of a recorded take, by its number, or from a moment of the music, by its name in the cues of times.mjs. A negative lead lets the eye get there before Sophia.
// Offsets into Sophia’s two takes, at “then” and “deep down”.
const dropLead = .245, tiltLead = 1.635, tiltDuration = 2.05;
export const extraOnMoon = 1.5;
const cuts = [
  ['return',1,-3.4,'Back aboard','Two survey pods climb from the library to the Stargazer.'],
  ['sophia',1,3.7,'All eight','Sophia studies a plate in the reflected light of the scanner.'],
  ['glass',2,0,'Through the glass','A narrow beam crosses twelve transparent plates. Their inscriptions separate into layers.'],
  ['library',4,-.55,'The archive','A sea of writing gives way to photographs. Children reach for planets in a star dome. Swimmers glide beneath two immense shell galleries that curve around a luminous pearl. Golden plankton sparkles around two pink-eyed newlyweds. They smile and touch noses, their wings glowing gold and turquoise. Two artists shape a flower from glowing plankton as the current carries it away. In a moving picture a suited swimmer cuts lunar rock with a glowing wire.'],
  ['reef',5,-2+extraOnMoon,'Their home','Winged swimmers glide through shafts of sunlight toward a golden observatory. Blue towers stretch away into the depths.'],
  ['mind',6,-.4,'The city thinks','A builder reaches out and touches the stone. Light branches through the whole city. Swimmers follow a tunnel of hoops as it bends around a rock.'],
  ['spots',7,-.7,'Three spots','The small swimmer banks. Focus shifts from its bright yellow eyes to three white spots on its left wing.'],
  ['window',9,-1,'The last window','Dusk settles over the reef. The window reflects another swimmer holding a camera. The child tilts its head to look inside. As the child moves aside, a ringed planet and a blue planet come into focus around a miniature star. The camera sinks below the window.'],
  ['descent',13,tiltLead+tiltDuration,'Below the reef','Cables lead down through a trench. Tiny lights drift like stars beyond the last of the daylight.'],
  ['detector',14,-.79,'The array','Rows of illuminated sensors hang in the deep ocean. The camera operator appears again in the curved glass.'],
  ['origin',16,-.65,'An early sky','In a film from the archive, a luminous sea thins and streams of tiny particles travel freely. A single capture registers on an instrument.'],
  ['watch',19,-1.06,'The night watch','The swimmer with three white spots has grown. It spreads its hands over the spectrum.'],
  ['measure',20,-.55,'The momentum spectrum','The points settle into distinct groups.'],
  ['count',21,-.4,'A familiar pattern','Two, three, five, seven and eleven peaks turn gold in time with Sophia’s voice.'],
  ['recognition',24,0,'Before the stars','The camera pulls away. The astronomer hangs suspended against the luminous ridges.'],
  ['ice',26,-1.03,'The second observatory','Under the polar ice, a wave of light crosses the lenses inside a sapphire dome.'],
  ['other',27,-.78,'The same groups','A second glass plate, the one from the ice, slides over the first. Every peak on it comes to stand on a peak.'],
  ['meaning',29,-.29,'Before atoms','The astronomer drifts before a luminous field of measured peaks.'],
  ['crowd',31,-.54,'The gathering','Swimmers gather at the observatory and turn away in different directions.'],
  ['listen',32,-1.18,'The Listeners','A swimmer with long golden ears glides past a receiver as it unfolds under the surface.'],
  ['everywhere',33,-.44,'A greeting','Tiny lights come on in every direction across the reef.'],
  ['silent',35,-.56,'Did it reach anyone?','Golden rays trace a swimmer’s wings as it reaches toward a receiver. From the waterline, we see a tall blue tower on the left and a bright band of stars on the right. The fans fold shut and their reflections go dark.'],
  ['check',36,-.6,'The Architects','A researcher feeds a known pattern into a calculating instrument. A second set of marks appears.'],
  ['simulation',38,-.76,'Inside the calculation','An Architect wearing a crystal collar swims past. The camera pulls back through glass to reveal a vast spiral of tiny blue worlds.'],
  ['tide',40,-.65,'The Skeptics','The tide sweeps sand into evenly spaced ridges across the sea floor. A swimmer with ripples of green light across its wings reaches toward a ridge. Seagrass ribbons trail along its back.'],
  ['models',44,-.56,'Initial conditions','Violet lights trace hexagons across the Architect’s back. Two models start with different amounts of variation in the density of matter.'],
  ['gravity',46,-.75,'Two calculations','One model forms a bright spiral of stars. The other stays dark and diffuse.'],
  ['record',49,-1.36,'A record for strangers','A swimmer brings three accounts to the archive. The plates fill with marks.'],
  // Begin on the amber window as the archive narration ends. Give the
  // release and breach room before the orchestra brings in the builders.
  ['launch',50,-1.35,'Out of the sea','Trains glide past the amber observatory. Beyond the last towers, a water-filled ship rises between two turbines. Its tail clears the waves before the engines light. Three folded robots hang above the crew. The swimmers grip a rail until the engines cut out. One lets go and glides past a rib.'],
  // Let both faces settle at the rail before “We grew up”. The weld
  // stays on the next line and the second beat, independently of this cut.
  ['building',51,-.25,'The builders at work','Sophia and a swimmer in a water-filled suit reach toward each other. Two small robots weld adjacent faces of a bronze girder. Another pair draws a truss from a hub while four more follow the surrounding beams. Rows of triangular mirrors turn toward the star.'],
  // The invitation begins on the first weld. Let the orchestra carry the
  // unfolding mirrors into the wide shot after six seconds of assembly.
  ['star','beat3',6,'The invitation','In time lapse, tiny lights trace the growing ends of two arches. Mirrors fill the gaps across the face of the star. Above a swirl of clouds on the ocean planet, the mirrors close and open twice.'],
  ['child',54,-1.3,'A place at the window','Blue-green lights ripple along the astronomer’s wings, past three familiar white spots. The sea pens beside the window have grown. The astronomer makes room for another child.'],
  ['question',56,-1,'Their proposal','A hand with six fingers reaches across two spaces for measurements. Only the first is filled. The other stays empty.'],
];
// How far into a shot its best picture lies, for those who see one held picture of each. Without a number it is a little after the middle.
// Hold the second pinch while the other thumb is still planted on the rail.
const bestMoment = { glass:.86, library:.82, reef:.28, spots:.33, window:.63, detector:.98, watch:.34, count:.974, other:.83, silent:.50, check:.395, gravity:.36, record:.83, launch:.225, building:.014, star:.17 };
// The transcript and the camera still refer to whole recording takes.
// On longer takes with measured pauses, reveal one clause at a time.
// Offsets are local to the recording so recutting earlier scenes is safe.
export function narration(takes, speaker) {
  const lines=takes.map(take=>({...take,speaker}));
  const englishCaptions=lines.flatMap(line=>{
    if(!line.phraseStarts) return [line];
    const phrases=line.words.split(/(?<=[,.?!]) /);
    const starts=[0,...line.phraseStarts].map(offset=>line.at+offset);
    if(phrases.length!==starts.length) return [line];
    // Clear the caption when the score carries a pause between phrases.
    return phrases.map((words,i)=>{
      const end=line.phraseEnds?.[i];
      const until=end==null ? (starts[i+1]??line.until) : line.at+end;
      return {words,speaker,at:starts[i],until};
    });
  });
  return {lines,englishCaptions};
}

export function plan({length,lines,cues}) {
  const begins = mark => {
    const time = typeof mark === 'number' ? lines[mark-1]?.at : cues?.[mark];
    if (time === undefined) throw Error('times.mjs has no line or cue '+mark);
    return time;
  };
  const shots = cuts.map(([name,mark,offset,title,picture]) => ({
    name,title,picture,from:begins(mark)+offset,
  }));
  const descent = shots.find(s=>s.name==='descent'), detector = shots.find(s=>s.name==='detector');
  const window = shots.find(s=>s.name==='window');
  const builders = shots.find(s=>s.name==='building');
  // The second pause in the suits take leads into “They grew up in the sea”.
  builders.lightAt = begins(51) + (lines[50].phraseStarts?.[1] ?? 5.30) - builders.from;
  window.dropAt = begins(12)+dropLead-window.from;
  window.tiltAt = begins(13)+tiltLead-window.from;
  detector.approach = detector.from-descent.from;
  return shots.map((shot,i)=>{
    const duration=(shots[i+1]?.from??length)-shot.from;
    // The cut to the swimmer leads “I found dozens” by a tenth of a
    // second. The waterline returns in the pause before “But they never knew”.
    let innerCuts=[];
    if(shot.name==='silent') innerCuts=[begins(35)-.1,begins(35)+2.5];
    if(shot.name==='building') innerCuts=[cues?.beat2,cues?.beat3].filter(Number.isFinite);
    return {...shot,duration,innerCuts,held:shot.from+duration*(bestMoment[shot.name]??.55)};
  });
}
