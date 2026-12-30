import { clear, cut, disc, line, palmOf, swimmer, wave } from './library-valley-pencil.mjs';
import { createStore, readAs } from './library-valley-passes.mjs';
import { aroundTheEnd, inRow, middleOf } from './library-valley-places.mjs';
import { pagePictures, pictures, signLayers, signUnit } from './library-valley-pictures.mjs';

// What is carved in the reading wall, on its front, on its back, and around its end. It is stone: nothing of it ever moves, appears or goes. Only the light on it changes, and that a moment tells.
// Places are given as one sees them: along the wall from the left, and up from its foot, in kilometres.

/** Signs stand so high on the lower and on the upper storey, and the middle of the framed picture to which they belong is so far above them. */
const signsAt = [.20, 1.04], over = .26;
/** On which monolith of the front which framed picture stands, on the lower and on the upper storey. */
const framed = { low:{ 4:'two', 5:'eleven', 6:'twelve', 8:'big', 9:'big and little', 10:'big turns to little' }, high:{ 8:'light', 9:'only water', 10:'light again' } };
/** Signs that stand under the figures of a large picture. */
const single = { front:{ 0:['little'], 3:['big'], 7:['big'], 11:['big', 'back'] }, behind:{ 1:['big', 'unread'], 2:['little'] } };
/** The one monolith whose back carries a page of small pictures. */
const pageBehind = 2;
/** The monolith of the front that carries one of the builders, whole, and nothing over it: it glides upwards and stretches both hands out before it, so that one can count twelve fingers. */
const whole = { monolith:7, at:[middleOf(7), 1.05], heading:Math.PI/2, size:.280, beat:6.2 };
/** Another row, which stands in the place of the reading wall when a moment says `story:1`: two builders that swim, the little one far behind, and the big one has turned round and waits. */
const waiting = [[4.86, .66, 3.30, .44, 2.4, 1, -.05], [1.83, .54, .13, .24, 5.2, 1, .06]];
/** The figures, from the left of the wall. Every head and every hand lies on a monolith, never in a gap between two. In the sea of the lesson one does not see the surface. */
const lesson = { swimmers:[[2.60, .67, 3.21, .56, 2.6], [.29, .55, .05, .24, 1.2]], dots:1.17 }, surface = .86;
/** The monoliths on which a hand or a wing reaches into the page of small pictures. */
const taken = { lesson:[2, 3], waiting:[6, 7] };
const alone = [[8.95, .60, .95, .17, 2.4]], behind = [[[.37, .47, 1.50, .125, 1.2], [.42, 1.17, -1.70, .34, 2.3, 1, .03]], [[1.23, 1.16, 1.18, .46, 2.9, 1, -.04]], [[1.95, .63, 1.50, .15, 1.1]]];
const faces = [
  ...[0, 1, 2, 3].map(monolith => ({ monolith, front:true, swimmers:lesson.swimmers, dots:monolith === 1 })), { monolith:whole.monolith, front:true, swimmers:[[...whole.at, whole.heading, whole.size, whole.beat, 1, .015]] }, { monolith:11, front:true, swimmers:alone, surface },
  ...Array.from({ length:8 }, (_, monolith) => ({ monolith, front:true, story:1, swimmers:waiting })), ...behind.map((swimmers, monolith) => ({ monolith, front:false, swimmers, surface })),
];
/** The lines of the sea: the lowest, how far apart they are, and where they end. */
const sea = { ground:.282, first:.335, apart:.112, ends:.925 };
/** Where the dots of the lesson stand: one, two and three, and under each the smaller ones that the little one has made after it. */
const dots = [0, 1, 2].flatMap(group => [0, 1].flatMap(small => Array.from({ length:group+1 }, (_, n) => ({ group, small, n, x:(n-group/2)*(small ? .074 : .115), y:.862-.125*(2*group+small)+.012*small, r:small ? .025 : .040 }))));

function shapesOf({ monolith, front, story, swimmers, dots:counts, surface:top = 9 }) {
  const middle = middleOf(monolith), along = middle+(front ? 0 : aroundTheEnd.behind), signs = story ? [] : (front ? single.front : single.behind)[monolith] ?? [];
  const lines = Array.from({ length:7 }, (_, n) => sea.first+n*sea.apart).flatMap((y, n) => y < Math.min(top-.05, sea.ends-.02) ? [cut(wave({ y, high:.020, often:3.1, from:3.1*along+1.9*n, more:.010, moreOften:7.7, moreFrom:7.7*along-2.7*n, wide:.0052 }))] : []);
  return [
    ...lines, cut(line([-1, sea.ground], [1, sea.ground], .0060)), ...top < 2 ? [wave({ y:top, high:.012, often:5.1, from:5.1*along+1, more:.006, moreOften:13, moreFrom:13*along, wide:.0105 })] : [],
    ...signs.map((_, n) => clear(disc([(n-(signs.length-1)/2)*.150, signsAt[0]], 1.02*signUnit))), ...counts ? dots.map(({ x, y, r }) => disc([lesson.dots-middle+x, y], r)) : [], ...swimmers.map(([x, ...how]) => swimmer(x-middle, ...how)),
  ];
}

const f = x => x.toFixed(6), covers = [.56, 1.68], points = [448, 1344], all = make => Array.from({ length:inRow }, (_, monolith) => make(monolith));
const listOf = make => all(make).join(','), slotSigns = [...all(m => framed.low[m] ? pictures[framed.low[m]].signs : (single.front[m] ?? []).map(name => signLayers[name])), ...all(m => framed.high[m] ? pictures[framed.high[m]].signs : []), ...all(m => (single.behind[m] ?? []).map(name => signLayers[name]))];
/** How much of a monolith such a face covers, which one of them stands on the back of a MONOLITH, and the first swimmer there: where it is, from the middle of the monolith and up, its heading, its size, and the beat of its wings. */
export const carvedCovers = covers, carvedBehind = monolith => faces.findIndex(one => !one.front && one.monolith === monolith), swimmerBehind = monolith => { const [[x, ...how]] = behind[monolith]; return [x-middleOf(monolith), ...how.slice(0, 4)]; };
/** For the shader of the monoliths. It needs pictureLook, and from() and signNear() of library-valley-monoliths.mjs. */
export const wallLook = `
uniform sampler2DArray faceStack;    // faces of the wall that carry figures
uniform vec4 signsLit[${2*inRow}];         // how much gold light falls on each of the signs of a monolith, first on the lower and then on the upper storey, and on the number of its picture
uniform vec4 slotLight[${2*inRow}];        // how brightly the monolith stands in the light there, and how many dots or fingers of its picture somebody has counted
uniform vec3 counting;               // how many of the dots of the lesson are lit: of the one, the two and the three
uniform vec3 copied;                 // and of the smaller ones under them
uniform ivec2 onCard;                // for the photograph of a picture that stands nowhere on the wall: the monolith on whose lower storey it is laid, and its layer
uniform float side;                  // 1 if the light is on the front, -1 if we are behind the wall
uniform float litBelow;              // up to this height the light of the plates falls on the wall
uniform vec2 cornersLit;             // light on the numbers in the corners of the small pictures: gold on the front, and blue from inside on the back
const vec2 faceCovers=vec2(${covers.map(f)});
const int lowPicture[${inRow}]=int[](${listOf(m => pictures[framed.low[m]]?.layer ?? -1)}), highPicture[${inRow}]=int[](${listOf(m => pictures[framed.high[m]]?.layer ?? -1)});
const int faceFront[${inRow}]=int[](${listOf(m => faces.findIndex(one => one.front && !one.story && one.monolith === m))}), faceBehind[${inRow}]=int[](${listOf(m => faces.findIndex(one => !one.front && one.monolith === m))});
const int faceStory[${inRow}]=int[](${listOf(m => faces.findIndex(one => one.story && one.monolith === m))});
uniform float story;                 // 1 if another row stands in the place of the reading wall
const ivec4 cornerDigits[${pagePictures}]=ivec4[](${Object.values(pictures).slice(0, pagePictures).map(({ number }) => `ivec4(${number.join(',')})`).join(',')});
float clearing=0.; // how far everything that is carved steps back here, because a number shines through it
// The number of a small picture as it stands in the glass behind it: Q is seen from the middle of the picture. It begins in the upper left corner and is one and a half times as large as the one that is cut into the stone.
float inTheGlass(vec2 q,int kind,float fine) {
  const float apart=.0225;
  vec2 p=(q-vec2(-.0855,.0385))/apart; int n=int(clamp(floor(p.x+.5),0.,3.)); p.x-=float(n);
  float hour=float(cornerDigits[kind][n])*.5236, soft_=clamp(.7*fine/apart,.03,.30);
  clearing=min(1.,1.6*cornersLit.y)*smoothstep(1.10,.55,abs(p.y))*smoothstep(1.10,.55,abs(p.x));
  // Each has the form of the digits around it, but it is bolder, because one has to read it from here, and there is a little light about it.
  vec2 hand=.46*vec2(sin(hour),cos(hour)); float along=clamp(dot(p,hand)/dot(hand,hand),0.,1.), near_=max(.250-length(p),mix(.160,.125,along)-length(p-hand*along));
  return smoothstep(-.5*soft_,.5*soft_,near_)*(.80+2.2*max(0.,near_))+.16*exp(-11.*max(0.,-near_))*step(near_,0.)*smoothstep(.70,.50,abs(p.x));
}
const ivec4 slotSigns[${3*inRow}]=ivec4[](${slotSigns.map(signs => `ivec4(${[0, 1, 2].map(i => signs[i] ?? -1)},0)`)});
// The lines of the sea go on around the right end of the wall, over the narrow side of the last monolith. ALONG goes on there, and Y is the height over its foot.
float seaAt(float along,float y) {
  float high=y-${f(sea.first)}, n=clamp(floor(high/${f(sea.apart)}+.5),0.,4.), line=${f(sea.apart)}*n+.020*sin(along*3.1+n*1.9)+.010*sin(along*7.7-n*2.7);
  return max(.0052-abs(high-line),.0060-abs(y-${f(sea.ground)}));
}
vec2 endAt(float along,float y) { return vec2(.0105-abs(y-${f(surface)}-.012*sin(along*5.1+1.)-.006*sin(along*13.)),seaAt(along,y)); }
const float endOfWall=${f(aroundTheEnd.end)};
float lightOn(int m,float y) { return mix(slotLight[m].x,slotLight[m+${inRow}].x,smoothstep(.62,.98,y))*smoothstep(litBelow+.06,litBelow-.06,y); }`;
export const wallFound = `
// What is carved at a place Q of a monolith M of the reading wall. What comes back is the light on it alone: X gold, Y blue from inside.
vec2 findOnWall(vec2 q,int m,bool front,float tall,vec2 ax,vec2 ay,float fine) {
  bool other=front && story > .5;
  int low=other ? -1 : front ? (m == onCard.x ? onCard.y : lowPicture[m]) : -1, high=front && !other ? highPicture[m] : -1, face=other ? faceStory[m] : front ? faceFront[m] : faceBehind[m], storey=q.y > .94 && low >= 0 ? 1 : 0, slot=m+${inRow}*storey;
  bool pages=front && (other || m != ${whole.monolith}) || !front && m == ${pageBehind};
  if (face >= 0) {
    from(4,vec2(0.,.5*faceCovers.y),.5*faceCovers,float(face),1.);
    if (q.y > faceCovers.y-.01) source=0;
  }
  float signs_=storey == 0 ? ${f(signsAt[0])} : ${f(signsAt[1])}, middle=signs_+${f(over)};
  // Signs, alone or under a framed picture.
  ivec4 signs=other ? ivec4(-1) : slotSigns[front ? slot : m+${2*inRow}];
  if (signs.x >= 0 && abs(q.y-signs_) < 1.05*signUnit) {
    int before=source; vec3 b=begins_; vec2 l=large_;
    signNear(q,vec2(0.,signs_),signs,.150,signUnit);
    if (source == 3 && length(q-begins_.xy-.5*large_) < 1.05*signUnit) {
      vec4 lit=front ? signsLit[slot] : vec4(0.);
      return vec2((int(begins_.z+.5) == signs.x && q.x < 0. || signs.y < 0 ? lit.x : signs.z >= 0 && q.x > .075 ? lit.z : lit.y)*smoothstep(-.003,.004,carvedAt(q,ax,ay,fine).y),0.);
    }
    source=before; begins_=b; large_=l; scaled=1.;
  }
  int picture=storey == 0 ? low : high;
  if (picture >= 0 && abs(q.y-middle) < .150) {
    from(2,vec2(0.,middle),pictureHalf*pictureUnit,float(picture),1.);
    frame_=vec4(0.,middle,.232,.142); frameWide=.0046;
    vec2 u=vec2(q.x,q.y-middle)/pictureUnit, c=carvedAt(q,ax,ay,fine);
    float counted=slotLight[slot].y;
    if (inCorner(u)) return vec2(signsLit[slot].w*smoothstep(-.002,.003,c.y)*step(max(abs(q.x)-.232,abs(q.y-middle)-.142),-.010),0.);
    if (picture == ${pictures.eleven.layer} || picture == ${pictures.twelve.layer}) return vec2(.42*clamp(counted-(clamp(floor((u.x+1.05)/.42+.5),0.,5.)+(u.y > 0. ? 0. : 6.)),0.,1.)*smoothstep(-.002,.004,c.x),0.);
    return vec2(0.);
  }
  // A page of small pictures begins over the figures, or right over a framed picture. Under an upper one it ends, and goes on over it.
  if (pages) {
    float begins=low < 0 ? .945 : high >= 0 && q.y > .99 ? 1.467 : .632, lines=floor((tall-begins-.02)/.165), line_=floor((q.y-begins)/.165), column=q.x < 0. ? 0. : 1.;
    // Where a wing or a hand reaches up into the page, its place has been left free.
    bool taken=front && (other ? line_ < .5 && (m == ${taken.waiting[0]} && column < .5 || m == ${taken.waiting[1]} && column > .5) : m == ${taken.lesson[0]} && line_ < .5 && column < .5 || m == ${taken.lesson[1]} && (line_ < .5 || line_ < 1.5 && column > .5));
    if (!taken && line_ >= 0. && line_ < lines && abs(q.x) < .235 && !(high >= 0 && q.y > .962 && q.y < 1.467) && !(face >= 0 && carvedAt(q,ax,ay,fine).x > -.012)) {
      // No picture comes twice on a page.
      int kind=int(mod(float(m)*5.+(front ? 0. : 3.)+14.*(line_+(begins > 1.4 ? 5. : 0.))+7.*column,${pagePictures}.));
      vec2 at=vec2((column-.5)*.232,begins+line_*.165+.104);
      if (q.y > at.y-.060) {
        from(2,at,pictureHalf*.052,float(kind),.052/pictureUnit); frame_=vec4(at,.102,.054);
        return !front ? vec2(0.,cornersLit.y*inTheGlass(q-at,kind,fine)) : inCorner((q-at)/.052) ? vec2(cornersLit.x,0.)*smoothstep(-.001,.0015,carvedAt(q,ax,ay,fine).y)*step(max(abs(q.x-at.x)-.102,abs(q.y-at.y)-.054),-.0045) : vec2(0.);
      }
      signNear(q,at-vec2(0.,.083),signsOf[kind],.054,.0216);
      return vec2(0.);
    }
  }
  if (front && !other && m == ${whole.monolith}) {
    // Both hands, from the left to the right: the fingers that somebody has counted are brighter.
    vec2 d=vec2(abs(q.x)-${f(palmOf(whole.beat).aside*whole.size)},q.y-${f(whole.at[1]+palmOf(whole.beat).ahead*whole.size)})/${f(whole.size)};
    float i=clamp(floor((atan(d.x,d.y)-${f(palmOf(whole.beat).leans)}+1.08)/.43+.5),0.,5.);
    return vec2(.45*clamp(slotLight[slot].y-(q.x < 0. ? 5.-i : 6.+i),0.,1.)*smoothstep(.09,.13,length(d))*smoothstep(.42,.38,length(d))*step(-.12,d.y)*smoothstep(-.002,.004,carvedAt(q,ax,ay,fine).x),0.);
  }
  if (front && !other && m == 1 && face >= 0 && abs(q.x) < .2) {
    // The dots of the lesson: they are all there, and those that somebody has counted are brighter.
    float n=floor((.925-q.y)/.125), group=floor(n/2.), small_=n-2.*group;
    if (n >= 0. && n < 6.) {
      vec3 made=small_ < .5 ? counting : copied;
      float i=clamp(floor(q.x/(small_ < .5 ? .115 : .074)+.5*(group+1.)),0.,group);
      return vec2(.40*clamp((group < .5 ? made.x : group < 1.5 ? made.y : made.z)-i,0.,1.)*smoothstep(-.002,.004,carvedAt(q,ax,ay,fine).x),0.);
    }
  }
  return vec2(0.);
}`;

/** The light on the wall in a moment that says nothing about it. FRAMED tells of pictures { on, high, light, lit, marked, counted }, and `lit` has one number for each of their signs. */
export const quietWall = { side:1, story:0, framed:[], others:1, litBelow:9, counting:[0, 0, 0], copied:[0, 0, 0], pageLit:[0, 0, 0, 0], cornersGlow:0 };
/** Tells the program PASS how the light falls on the wall NOW. */
export function tellWall(tell, pass, { side, story, framed:told, others, litBelow, counting, copied, pageLit, cornersGlow }) {
  const at = (on, high) => told.find(one => one.on === on && Boolean(one.high) === high), slots = [false, true].flatMap(high => all(on => ({ one:at(on, high), beside:at(on, !high) })));
  const card = told.find(({ on, high, picture }) => !high && picture && picture !== pictures[framed.low[on]]);
  tell.pair(pass, 'onCard', card ? [card.on, card.picture.layer] : [-1, -1]);
  tell.numbers(pass, { side, story, litBelow, counting:counting.slice(-3), copied, cornersLit:[pageLit[3], cornersGlow] });
  tell.lists(pass, {
    signsLit:slots.map(({ one }) => [...[0, 1, 2].map(i => one?.lit?.[i] ?? 0), one?.marked ?? 0]),
    // Where only one of two storeys is told of, its light falls on the whole monolith.
    slotLight:slots.map(({ one, beside }) => [one || beside ? (one ?? beside).light ?? 1 : others, one?.counted ?? 0, 0, 0]),
  }, 2*inRow);
}
/** The faces that carry figures. JOBS draw them, one after the other, and they stay as they are. */
export function createWall(gl, pencil) {
  const store = createStore(gl);
  let stack, framebuffer;
  return {
    jobs:[
      () => {
        stack = store.texture();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, stack);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 7, gl.RG8, ...points, faces.length);
        readAs(gl, gl.TEXTURE_2D_ARRAY, { small:gl.LINEAR_MIPMAP_LINEAR, slanted:8 });
        framebuffer = store.framebuffer();
      },
      ...faces.map((one, layer) => () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, stack, 0, layer);
        pencil.begin({ width:points[0], height:points[1], from:[-covers[0]/2, 0], to:[covers[0]/2, covers[1]], unit:1 });
        pencil.draw(shapesOf(one));
        pencil.end();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }),
      () => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, stack); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); },
    ],
    stack:() => [stack, gl.TEXTURE_2D_ARRAY],
    release:store.release,
  };
}
