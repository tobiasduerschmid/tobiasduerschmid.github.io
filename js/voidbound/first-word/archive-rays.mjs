// The light that goes from the wall that burns up to the vault. Every ground edge of a plate there throws one narrow patch of the star's light, and together they are the word, see archive-word-patches.mjs. In the haze one sees their way. Hundreds of single rays would be a bunch of straws,
// so the rays whose patches lie beside each other are taken together as one broad, soft bundle: it is as wide at each place as those rays are apart there, and as bright as their light is dense.
//
// The bundles are light in the gas like the shaft. So archive-air.mjs draws them with it, each worked out at one stroke for a whole look: how near the look comes to the middle of the bundle, and how much of it lies before whatever stands there.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { writtenAt } from './archive-word-patches.mjs';
import { real } from './hall-measures.mjs';

/** So many numbers tell of a ray: from where, the length of its edge, to where, half its width there, its strength, and three that do not matter here. */
const ofEach = 12, many = 8;
/** How bright the bundles are beside the star, and how fast their front climbs beside the plates that flare: above 1 it is at the vault before the last of them. */
const bright = .078, climbs = 1.6;

/** For archive-air.mjs, after fogLook: `throughBundles` is the light that a look from EYE_ in the way V meets in them, as far as FAR. */
export const bundlesLook = `
  uniform vec3 raysFrom[${many}], raysTo[${many}], raysWide[${6*many}], rayBodies[2], rayLight; uniform float raysMuch[${many}], raysRisen;
  // How far the rays of a bundle are apart in the way N, at a share T of their way.
  float widthOf(int n,vec3 w,float t) {
    int k=6*n; vec3 squares=w*w, mixed=2.*w.xxy*w.yzz; float a=1.-t;
    return sqrt(max(.55*(a*a*(dot(squares,raysWide[k])+dot(mixed,raysWide[k+1]))+t*t*(dot(squares,raysWide[k+2])+dot(mixed,raysWide[k+3]))+2.*a*t*(dot(squares,raysWide[k+4])+dot(mixed,raysWide[k+5]))),0.)+.02);
  }
  vec3 throughBundles(vec3 eye_,vec3 v,float far,float cell) {
    float sum=0.;
    for (int n=0;n<${many};n++) {
      vec3 way=raysTo[n]-raysFrom[n], r=eye_-raysFrom[n]; float long_=length(way); way/=long_;
      // Where the look and the middle of the bundle come nearest to each other: S metres from us, at a share T of the way.
      float c=dot(v,way), e=dot(r,way), apart=max(1.-c*c,.03), t=clamp((e-c*dot(r,v))/apart/long_,0.,1.); vec3 p=raysFrom[n]+way*t*long_; float s=max(dot(p-eye_,v),0.); vec3 q=eye_+v*s, off=q-p;
      vec3 across=cross(v,way); across/=max(length(across),1e-3); float wide=widthOf(n,across,t), deep=widthOf(n,v,t), near=dot(off,off)/(wide*wide); if (near > 7.) continue;
      float light=raysMuch[n]/wide*exp(-near)/sqrt(apart)*smoothstep(-deep,deep,far-s)*smoothstep(.4,2.5,s)*(.17+.22/pow(1.46+1.36*c,1.5));
      // The front climbs from the plates, and where it has been the light stays.
      light*=smoothstep(0.,.025,t)*mix(1.,.62,t)*smoothstep(t-.18,t+.02,raysRisen*1.2-.02);
      // Whoever floats in the light leaves a darker way behind him.
      for (int b=0;b<2;b++) { vec3 from=q-rayBodies[b]; float after_=dot(from,way); vec3 aside=from-way*after_; light*=1.-.88*exp(-dot(aside,aside)/.24)*smoothstep(-.1,.4,after_);
        // Where one looks at him himself there is hardly any light in the gas before him, or he would be a pale drawing and no body. Beside him it stays, and he is dark before it.
        vec3 to_=rayBodies[b]-eye_; float away_=dot(to_,v), past=dot(to_,to_)-away_*away_; light*=1.-.92*exp(-past/1.1)*(1.-smoothstep(.4,1.2,far-away_)); }
      sum+=light*(.45+.55*fogOnWay(q,s,cell,0.));
    }
    return rayLight*sum;
  }`;

/** The rays of a TABLE in so many groups as there are bundles: each goes to the middle that is nearest, and the middles move until they stay. The first ones are as far apart as can be. */
function grouped(rows) {
  const places = rows.map(row => [...row.slice(0, 3), ...row.slice(4, 7)]), far = (a, b) => a.reduce((sum, v, i) => sum+(v-b[i])**2, 0);
  let middles = [places[0]], groups;
  while (middles.length < many) middles.push(places.reduce(([best, most], place) => { const away = Math.min(...middles.map(one => far(place, one))); return away > most ? [place, away] : [best, most]; }, [undefined, -1])[0]);
  for (let round = 0; round < 30; round++) {
    groups = middles.map(() => []);
    places.forEach((place, i) => { const away = middles.map(one => far(place, one)); groups[away.indexOf(Math.min(...away))].push(i); });
    middles = groups.map((group, n) => group.length ? middles[n].map((_, k) => group.reduce((sum, i) => sum+places[i][k], 0)/group.length) : middles[n]);
  }
  return groups.map((group, n) => ({ rays:group.map(i => rows[i]), middle:middles[n] }));
}

/** The bundles for a hall. `load` gets the table, `live` sets them for a second: GOLD is how strong the star is then, and BODIES are the places of the two, in three.js. */
export function createRays() {
  const three = length => Array.from({ length }, () => new T.Vector3()), inputs = { raysFrom:three(many), raysTo:three(many), raysWide:three(6*many), raysMuch:new Array(many).fill(0), rayBodies:three(2), rayLight:new T.Color(0, 0, 0), raysRisen:0 };
  let loading;
  return {
    inputs,
    load:() => loading ??= (async () => {
      const answer = await fetch(new URL('../../../assets/voidbound/film/first-word-archive-rays.bin', import.meta.url));
      if (!answer.ok) throw Error(`The rays of the archive answered ${answer.status}`);
      const table = new Float32Array(await answer.arrayBuffer()), rows = Array.from({ length:table.length/ofEach }, (_, i) => Array.from(table.subarray(ofEach*i, ofEach*(i+1))));
      grouped(rows).forEach(({ rays, middle }, n) => {
        const from = middle.slice(0, 3), to = middle.slice(3), light = row => Math.abs(row[8]);
        /** How A and B, two places of each ray, spread together: first along the axes, then between two of them. */
        const spread = (a, atA, b, atB) => { const both = (i, k) => rays.reduce((sum, row) => sum+(row[a+i]-atA[i])*(row[b+k]-atB[k])+(row[a+k]-atA[k])*(row[b+i]-atB[i]), 0)/2/Math.max(1, rays.length); return [[both(0, 0), both(1, 1), both(2, 2)], [both(0, 1), both(0, 2), both(1, 2)]]; };
        inputs.raysFrom[n].set(...from);
        inputs.raysTo[n].set(...to);
        [...spread(0, from, 0, from), ...spread(4, to, 4, to), ...spread(0, from, 4, to)].forEach((three, k) => inputs.raysWide[6*n+k].set(...three));
        inputs.raysMuch[n] = rays.reduce((sum, row) => sum+light(row), 0)/rows.length*many;
      });
    })(),
    live(after, gold, bodies) {
      const written = writtenAt(after);
      inputs.raysRisen = Math.min(1, climbs*written);
      inputs.rayLight.setRGB(1, .76, .43).multiplyScalar(written > 0 ? bright*gold : 0);
      bodies.forEach((body, n) => inputs.rayBodies[n].set(...body));
    },
  };
}
