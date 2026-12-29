import { stationAt } from './ship-telescope-path.mjs';
import { tub } from './ship-telescope-sizes.mjs';

// The close view around the instrument sees both faces of its bearings.
// These fittings are appended to the model in its own moving frames so
// that they cast real shadows and never slide through the extending hood.
const turn = 2*Math.PI;
const axis = [0,0,1];

export function tubeFittings({ turned, block, bar, bolts }, { brass, steel, bright, black }) {
  const { wide, back, mouth } = tub;
  // Thin retaining bands just inside the thick hoops. Two split clamp
  // seats on each plate meet them, clear of the tilting axis.
  for (const z of [back+.72, mouth-.58]) {
    turned([0,0,z],axis,[[wide-.01,-.046],[wide+.028,-.028],[wide+.028,.028],[wide-.01,.046]],bright,{ sides:200 });
    for (let i=0;i<12;i++) {
      const t = i*turn/12, c = Math.cos(t), s = Math.sin(t), radial = [c,s,0];
      const axes = [radial,[-s,c,0],axis];
      block([(wide+.038)*c,(wide+.038)*s,z],[.043,.135,.17],steel,{ axes, edge:.022 });
      for (const side of [-1,1]) {
        turned([(wide+.076)*c,(wide+.076)*s,z+side*.092],radial,[[.038,0],[.038,.026],[0,.033]],brass,{ sides:6 });
      }
    }
  }
  // Coolant lines in paired saddles bridge the middle hoop and return
  // into the shroud behind the mirror.
  for (const sector of [1,4,7,10]) {
    const theta = (sector+.32)*turn/12, c = Math.cos(theta), s = Math.sin(theta);
    const at = (side, height, z) => [c*(wide+height)-side*s,s*(wide+height)+side*c,z];
    const axes = [[c,s,0],[-s,c,0],axis];
    for (const side of [-.062,.062]) {
      const path = [[.03,-2.28],[.114,-2.20],[.114,-1.26],[.264,-.95],[.264,.95],[.114,1.26],[.114,2.44],[.03,2.52]];
      bar(path.map(([height,z]) => at(side,height,z)),.036,side<0 ? bright : brass,8);
    }
    for (const [z,height] of [[-2.28,0],[-1.52,0],[-.68,.153],[.68,.153],[1.52,0],[2.52,0]]) {
      block(at(0,height+.066,z),[.094,.15,.049],steel,{ axes, edge:.014 });
    }
  }
  // Concentric baffles inside the entrance pupil catch the grazing sun.
  for (const z of [mouth-.08,mouth-.20]) {
    turned([0,0,z],axis,[[wide-.18,-.01],[wide-.24,0],[wide-.24,.028],[wide-.18,.04]],black,{ sides:160 });
  }
  const backAxis = [0,0,-1];
  for (let i=0;i<6;i++) {
    turned([0,0,back-1.23-i*.105],backAxis,[[1.51,0],[1.57,.014],[1.57,.048],[1.51,.06]],i===3 ? brass : steel,{ sides:88 });
  }
  bolts([0,0,back-2.73],backAxis,.77,18,.029);
}

export function bearingFittings({ turned, block, bolts }, { brass, steel, rubber, bright, amber }) {
  const h = stationAt.high;
  for (const side of [-1,1]) {
    const spindle = [side,0,0], flange = [side*6.64,h,0];
    // A recessed oil seal, segmented retaining ring and beveled cap.
    turned(flange,spindle,[[.97,-.01],[.97,.033],[.52,.033],[.52,-.01]],rubber,{ sides:100 });
    for (let i=0;i<8;i++) {
      turned(flange,spindle,[[.916,.03],[.916,.063],[.882,.089],[.634,.089],[.602,.057],[.602,.03]],steel,
        { sides:15, from:(i+.02)/8, to:(i+.98)/8 });
    }
    for (const radius of [.55,.99]) {
      turned(flange,spindle,[[radius+.02,.0],[radius+.02,.051],[radius-.026,.051],[radius-.026,0]],brass,{ sides:100 });
    }
    bolts([side*6.73,h,0],spindle,.765,16,.043,bright);
    turned([side*7.115,h,0],spindle,[[.31,0],[.31,.035],[.275,.053],[.212,.053],[.20,.016]],bright,{ sides:72 });
    // Encoder ticks on the fixed outer rim. The lamp is sunk in its hood.
    for (let i=-8;i<=8;i++) {
      const a = i*.087, c = Math.cos(a), s = Math.sin(a), r = 1.365;
      block([side*6.429,h+r*c,r*s],[.012,i%4 ? .027 : .051,.013],i%4 ? bright : brass,
        { axes:[spindle,[0,c,s],[0,-s,c]], edge:.005 });
    }
    turned([side*7.122,h,0],spindle,[[.097,0],[.097,.03],[.073,.046],[.064,.046]],steel,{ sides:24 });
    turned([side*7.122,h,0],spindle,[[.064,.028],[0,.038]],amber,{ sides:24 });
  }
}
