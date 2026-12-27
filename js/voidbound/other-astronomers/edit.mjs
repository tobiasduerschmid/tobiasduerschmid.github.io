// Cue the picture from the start of a recorded take, by its number, or from a moment of the music, by its name in the cues of times.mjs. A negative lead lets the eye get there before Sophia.
const cuts = [
  ['return',1,-3.4,'Back aboard','Two survey pods climb from the library to the Stargazer.'],
  ['sophia',1,3.7,'All eight','Sophia studies a plate in the reflected light of the scanner.'],
  ['glass',2,0,'Through the glass','A narrow beam crosses twelve transparent plates. Their inscriptions separate into layers.'],
  ['library',4,-.55,'The archive','A sea of writing gives way to photographs. A wing moves in one of them.'],
  ['reef',5,-2,'Their home','In a shaft of sunlight two winged swimmers glide above an underwater city.'],
  ['mind',6,-.4,'The city thinks','Light runs from a builder’s wing into the stone and branches through the whole city. The great hoops turn, and the stream finds a new way.'],
  ['spots',7,-.7,'Three spots','The small swimmer banks. Three white spots catch the sun on its left wing.'],
  ['window',9,-1,'The last window','Dusk settles over the reef. The child approaches the light of an observatory.'],
  ['descent',12,-.84,'Below the reef','Cables lead down through the trench, past the last of the daylight.'],
  ['detector',14,-.79,'The array','Rows of illuminated sensors hang in the deep ocean.'],
  ['origin',16,-.65,'An early sky','In a film from the archive, a luminous sea thins and streams of tiny particles travel freely. A single capture registers on an instrument.'],
  ['watch',19,-1.28,'The night watch','The swimmer with three white spots has grown. It spreads its hands over the map.'],
  ['measure',20,-.55,'The map','The points settle into distinct groups.'],
  ['count',21,-.4,'A familiar pattern','Two, three, five, seven and eleven peaks turn gold in time with Sophia’s voice.'],
  ['recognition',24,-.58,'Before the stars','The camera pulls away. The astronomer hangs suspended against the luminous ridges.'],
  ['ice',26,-1.03,'The second observatory','Under the polar ice hangs a second observatory. Its detector is of a completely different kind.'],
  ['other',27,-.78,'The same groups','A second glass plate, the one from the ice, slides over the first. Every peak on it comes to stand on a peak.'],
  ['meaning',29,-.8,'Before atoms','The astronomer drifts before a luminous field of measured peaks.'],
  ['crowd',31,-.85,'The gathering','Swimmers gather at the observatory and turn away in different directions.'],
  ['listen',32,-1.18,'The Listeners','A receiver unfolds under the surface.'],
  ['everywhere',33,-.44,'A greeting','Tiny lights come on in every direction across the reef.'],
  ['silent',35,-.56,'An unsent reply','The transmitting array closes. Its lights go out.'],
  ['check',36,-.6,'The Architects','A researcher feeds a known pattern into a calculating instrument. A second set of marks appears.'],
  ['simulation',38,-.76,'Inside the calculation','The camera pulls back from the astronomer to reveal hundreds of copies in a simulation.'],
  ['tide',40,-1.39,'The Skeptics','The tide sweeps sand into evenly spaced ridges across the sea floor.'],
  ['models',44,-.56,'Initial conditions','Two models start with different amounts of variation in the density of matter.'],
  ['gravity',46,-.75,'Two calculations','One model forms a bright spiral of stars. The other stays dark and diffuse.'],
  ['record',49,-1.96,'A record for strangers','A swimmer brings three accounts to the archive. The plates fill with marks.'],
  ['launch',50,-.7,'Out of the sea','A slender glass vessel full of water rises from the deep, breaks through the surface and climbs into the sky on burning hydrogen.'],
  ['building','beat1',-3.37,'The builders at work','Builders in clear suits filled with water close the last gaps in the great mirrors around their star.'],
  ['star','swell',0,'The invitation','The builders’ mirrors fold around the star. It dims twice.'],
  ['child',54,-1.3,'A place at the window','The three white spots turn into the light. The astronomer makes room for a child.'],
  ['question',56,-1,'Their proposal','A hand with six fingers reaches across two spaces for measurements. Only the first is filled. The other stays empty.'],
];
// How far into a shot its best picture lies, for those who see one held picture of each. Without a number it is a little after the middle.
const bestMoment = { glass:.86, library:.62, window:.76, watch:.34, count:.83, other:.83, gravity:.36, record:.83, launch:.65, building:.53 };
export function plan({length,lines,cues}) {
  const begins = mark => {
    const time = typeof mark === 'number' ? lines[mark-1]?.at : cues?.[mark];
    if (time === undefined) throw Error('times.mjs has no line or cue '+mark);
    return time;
  };
  const shots = cuts.map(([name,mark,offset,title,picture]) => ({
    name,title,picture,from:begins(mark)+offset,
  }));
  return shots.map((shot,i)=>{
    const duration=(shots[i+1]?.from??length)-shot.from;
    return {...shot,duration,held:shot.from+duration*(bestMoment[shot.name]??.55)};
  });
}
