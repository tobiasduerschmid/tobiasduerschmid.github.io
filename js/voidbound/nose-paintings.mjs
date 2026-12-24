// The noses of the crew from the front. The painter showed each head after a pose of the
// engine, so every point of a nose has its exact place there. Made from the front
// portraits and matched to the colours of the first ones.
export const noseURL=new URL('../../assets/voidbound/noses.webp',import.meta.url).href;
const paint=(column,area,base,turn,nod)=>({ url:noseURL, columns:4, column, area, base, pose:{ turn, nod } });
export const nosePaintings={
  engineer:paint(0,[327,259,132],356,-1.142,1.195),
  captain:paint(1,[289,251,132],348,-1.263,1.158),
  pilot:paint(2,[327,244,132],328,-1.383,1.047),
  hana:paint(3,[309,232,132],323,-1.422,-.055),
};

// The teeth, and the lids and lashes of shut eyes, for everybody.
export const partsURL=new URL('../../assets/voidbound/face-parts.webp',import.meta.url).href;
