import { primes, question, study, dissolve, pullBack, pullBackCurve } from './reaction-cues.mjs';
import { observationKey } from './observation-photo.mjs';
import { boardView } from './desk-camera.mjs';
import { brassPin, stock } from './study.mjs';
import { penLayer } from './stellar-record.mjs';

// Editions in press.webp, back to front. Positions are the centre of the
// masthead edge in the 1672 x 941 camera gate, angles are in radians.
// The first four lie under the first edition when the camera leaves it. The
// others land beside it. They may touch its white margin, never its photograph.
export const papers = [
  [6, 606, -14, 424, -.075, -3],
  [7, 984, -20, 424, .05, -3],
  [0, 262, 34, 484, -.106, -3],
  [1, 1422, 14, 478, .091, -3],
  [-1, 835, 74, 740, -.048, -9],
  [2, 254, 248, 470, .122, -.72],
  [3, 1432, 232, 462, -.125, -.22],
  [4, 255, 478, 455, -.105, .32],
  [5, 1462, 486, 455, .094, .79],
];
const headline = [[-2, 650, 171, 523, .021, question-primes-.66]];

// Where the pages carry the photograph, in pixels of press.webp: corner and
// size. All of them print the whole picture, in the shape of the camera gate.
const pictureShape = 941/1672;
export const leadPicture = [32, 279, 960, 960*pictureShape];
const smallPicture = [19, 168, 142, 142*pictureShape];
const pagesWithPicture = [1, 4, 7];
const editionAt = index => [1024+512*(index%2), 304*Math.floor(index/2)];
function pictureOn(index) {
  if (index === -1) return leadPicture;
  if (!pagesWithPicture.includes(index)) return [0, 0, 0, 0];
  const [x, y] = editionAt(index);
  return [x+smallPicture[0], y+smallPicture[1], smallPicture[2], smallPicture[3]];
}

// Draw rows of a ruled sheet. Arc length is preserved as the leading edge
// rolls down, with just a little spring left in the fold after contact.
export const paperVertex = `#version 300 es
precision highp float;
uniform float story;
uniform float phase;
uniform vec4 placement;
uniform vec2 edition;
uniform float seen;
out vec2 paper;
out vec2 local;
out vec2 motion;
out float light;
out float height;
const int columns=48;
const int rows=28;
const vec2 centre=vec2(836.,470.5);
const float beat=${primes.toFixed(3)};
${boardView}
${pullBackCurve}
// Centre and width of the photograph in the first edition. The gate
// initially coincides with the image, before curl or perspective sets in.
const float scale=740./1024.;
const float photographWidth=${leadPicture[2].toFixed(1)}*scale;
const vec2 photograph=vec2(835.,74.+${(leadPicture[1]+leadPicture[3]/2).toFixed(4)}*scale);

mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
vec2 clipping(vec2 st,float time) {
  vec4 view=cameraAt(time);
  float lift=1.-smoothstep(0.,1.18,time-beat-edition.y);
  float angle=(st.y-.5)*(.016+1.32*lift);
  float depth=placement.z*400./1024./(.016+1.32*lift);
  height=depth*(1.-cos(angle))+lift*91.;
  light=(.992-.43*sin(angle))*(1.-.054*st.y);
  vec2 q=vec2((st.x-.5)*placement.z,depth*sin(angle));
  vec2 position=placement.xy+turn(placement.w+.18*lift)*q+vec2(90.,-365.)*lift;
  if(phase<0.) position+=vec2(-.49,.55)*(height+8.);
  return centre+turn(-view.w)*(position-view.xy)/view.z;
}
vec2 project(vec2 st,float time) {
  if(edition.x==-2.) return clipping(st,time);
  float reveal=pullBack(time);
  float tilt=edition.x<0.?reveal:1.;
  float age=time-beat-edition.y;
  float fly=1.-smoothstep(0.,.94,age);
  float side=sign(placement.x-836.);
  float width=placement.z;
  float bend=.001+.034*tilt+fly*.93+.073*exp(-max(0.,age-.88)*10.)*sin(30.*(age-.88))*step(.88,age);
  float theta=bend*(st.x-.5);
  float curl=width*(1.-cos(theta))/bend;
  float edge=st.y*st.y*(3.+fly*34.);
  height=curl+edge+fly*(120.+70.*st.y);
  light=(.98-.38*sin(theta))*(1.-.055*st.y);
  vec2 p=vec2(width*sin(theta)/bend,st.y*width*(edition.x<0.?1.1875:.59375));
  p=placement.xy+turn(placement.w*tilt+side*fly*.22)*p+vec2(side*650.,-177.)*fly;
  if(phase<0.) {
    p+=vec2(.43,.56)*(height+8.);
  }
  float drift=smoothstep(beat,start+.6,time);
  // A narrow window crops the gate. Go back farther there, so that the
  // pages on both sides stay in view.
  float wide=mix(1.,max(seen,.7),.5);
  // Equal steps of the exponent look like an even speed.
  float zoom=(1672./photographWidth)*pow(wide*photographWidth/1672.,reveal)-.07*drift;
  vec2 focus=mix(photograph,centre+vec2(16.,0.)+vec2(6.,-23.)*drift,reveal);
  vec2 film=turn(.017*drift)*(p-focus)*zoom;
  float distanceToLens=max(.46,1.-(height*zoom+film.y*.125)*reveal/2640.);
  return film/distanceToLens+centre;
}
void main() {
  if(phase==3.) {
    // The unoccupied section of the same board sits behind the editions.
    local=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(local*2.-1.,0.,1.);
    return;
  }
  const int corners[6]=int[6](0,1,3,0,3,2);
  int cell=gl_VertexID/6;
  int v=corners[gl_VertexID%6];
  local=vec2(cell%columns+v%2,cell/columns+v/2)/vec2(columns,rows);
  bool lead=edition.x<0.;
  vec2 atlas=lead?vec2(0.):vec2(1024.+512.*mod(edition.x,2.),304.*floor(edition.x/2.));
  vec2 size=lead?vec2(1024.,1216.):vec2(512.,304.);
  paper=lead?local*size:atlas+mix(vec2(2.),size-2.,local);
  if(edition.x==-2.) paper=vec2(1026.,1650.)+local*vec2(1020.,396.);
  vec2 previous=project(local,story-.012);
  vec2 p=project(local,story);
  motion=p-previous;
  gl_Position=vec4((p-centre)/vec2(836.,-470.5),0.,1.);
}`;

const ink = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 paper;
in vec2 local;
in vec2 motion;
in float light;
in float height;
uniform vec2 resolution;
uniform sampler2D plate;
uniform sampler2D notes;
uniform sampler2D photograph;
uniform vec4 picture;
uniform float penned;
uniform float phase;
uniform float story;
out vec4 color;
${brassPin}
${stock}
${penLayer}
${pullBackCurve}
vec2 lookup(vec2 p) { return vec2(p.x,2048.-p.y)/2048.; }
vec3 expose(sampler2D plate,vec2 p,float behind) {
  // Resolve fine type from the projected footprint. Limit the shutter to
  // four screen pixels so fast pages don't leave separate copies of letters.
  vec2 dx=dFdx(p),dy=dFdy(p);
  float filterScale=exp2(-.32+.84*behind);
  vec3 rgb=textureGrad(plate,p,dx*filterScale,dy*filterScale).rgb;
  vec2 velocity=motion*resolution.x/1672.;
  float speed=length(velocity);
  if(speed>1.) {
    vec2 stepUV=(dx*velocity.x-dy*velocity.y)*min(.55,4./speed)*.33;
    vec3 sides=textureGrad(plate,p+stepUV,dx*filterScale,dy*filterScale).rgb
              +textureGrad(plate,p-stepUV,dx*filterScale,dy*filterScale).rgb;
    rgb=mix(rgb,.5*sides,.56*smoothstep(1.,4.,speed));
  }
  return rgb;
}
void main() {
  if(phase==3.) {
    float field=.39+.12*smoothstep(-.3,4.5,story);
    vec2 grain=vec2(.5,.665)+(local-.5)*field;
    color=vec4(.48*texture(plate,grain).rgb,1.);
    return;
  }
  vec2 bounds=min(local,1.-local);
  vec2 edge=bounds/max(fwidth(local),vec2(.00001));
  float inside=min(edge.x,edge.y);
  if(phase<0.) {
    color=vec4(.065,.035,.02,.61*smoothstep(0.,6.+height*.18,inside)*exp(-height*.018));
    return;
  }
  vec2 uv=gl_FragCoord.xy/resolution;
  float behind=phase==2.?0.:smoothstep(${(question-.43).toFixed(3)},${(question+.57).toFixed(3)},story);
  vec3 rgb=expose(plate,lookup(paper),behind);
  // The photograph has its own light. It takes on the matte ink, the fold and
  // the light of the room while the page around it comes into view.
  float printed=pullBack(story);
  float photo=0.;
  if(picture.z>0.) {
    vec2 at=(paper-picture.xy)/picture.zw;
    vec2 inner=(.5-abs(at-.5))/fwidth(at);
    photo=clamp(min(inner.x,inner.y)+.5,0.,1.);
    vec3 shot=expose(photograph,vec2(at.x,1.-at.y),behind);
    vec4 marks=penMarks(notes,at);
    shot=mix(shot,marks.rgb,marks.a*max(penned,smoothstep(0.,.35,printed)));
    float grey=dot(shot,vec3(.26,.62,.12));
    vec3 matte=mix(shot,vec3(grey),.07)*.95+vec3(.021,.019,.016);
    rgb=mix(rgb,mix(shot,matte,printed),photo);
  }
  float onPaper=mix(1.,printed,photo);
  if(phase==1.) {
    float fold=paper.x-518.+1.4*sin(paper.y*.023);
    rgb*=1.+onPaper*(.024*exp(-abs(fold-4.)*.32)-.056*exp(-abs(fold)*.18));
  }
  rgb*=1.+onPaper*(1.-.4*photo)*fibre(paper);
  float shade=1.-.66*dot(uv-.5,uv-.5);
  vec3 window=mix(vec3(.82,.89,1.),vec3(1.095,1.01,.88),smoothstep(-.27,.97,uv.x+uv.y*.45));
  if(phase==2.) {
    float board=smoothstep(${(study-dissolve).toFixed(3)},${(study+dissolve).toFixed(3)},story);
    vec2 offset=(local-.5)*vec2(523.,204.);
    vec2 falloff=(offset-vec2(633.,195.))/vec2(734.,568.);
    float lamp=exp(-dot(falloff,falloff));
    window=mix(window,vec3(.81,.65,.48)+vec3(.45,.37,.31)*lamp,board);
    shade=mix(shade,1.,board);
    rgb=mix(rgb,pin(rgb,offset-vec2(8.,-84.)),board);
  }
  // Dark ink shows the colour of the lamp less than white paper does.
  vec3 room=mix(vec3(1.),window*light*shade,onPaper*(1.-.5*photo));
  color=vec4(rgb*room*(1.-.34*behind),smoothstep(0.,1.1,inside));
}`;

export function printCamera(gl,compile) {
  const pass=compile(gl,ink,paperVertex);
  function draw(story,textures,sheets,{seen,penned}={ seen:1, penned:1 }) {
    gl.useProgram(pass.program);
    const u=pass.uniforms;
    gl.uniform1f(u.story ??= gl.getUniformLocation(pass.program,'story'),story);
    gl.uniform2f(u.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,textures.get('notes') ?? textures.get('press'));
    gl.uniform1i(u.notes ??= gl.getUniformLocation(pass.program,'notes'),1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,textures.get(observationKey) ?? textures.get('press'));
    gl.uniform1i(u.photograph ??= gl.getUniformLocation(pass.program,'photograph'),2);
    gl.uniform1f(u.seen ??= gl.getUniformLocation(pass.program,'seen'),seen);
    gl.uniform1f(u.penned ??= gl.getUniformLocation(pass.program,'penned'),penned);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.plate,0);
    if (sheets===papers) {
      gl.bindTexture(gl.TEXTURE_2D,textures.get('study'));
      gl.uniform1f(u.phase,3);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    gl.bindTexture(gl.TEXTURE_2D,textures.get('press'));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    for (const [index,x,y,width,angle,when] of sheets) {
      if (story<primes+when) continue;
      gl.uniform4f(u.placement ??= gl.getUniformLocation(pass.program,'placement'),x,y,width,angle);
      gl.uniform2f(u.edition ??= gl.getUniformLocation(pass.program,'edition'),index,when);
      gl.uniform4f(u.picture ??= gl.getUniformLocation(pass.program,'picture'),...pictureOn(index));
      gl.uniform1f(u.phase,-1);
      gl.drawArrays(gl.TRIANGLES,0,48*28*6);
      gl.uniform1f(u.phase,Math.max(0,-index));
      gl.drawArrays(gl.TRIANGLES,0,48*28*6);
    }
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
  }
  return {
    /**
     * `seen` is the share of the gate's width that the window shows. `penned`
     * is 1 if the film showed the pen's marks in it before the cut, and 0 if
     * they stood beside the picture. Then they appear as the camera moves.
     */
    editions(story,textures,window) {
      draw(story,textures,papers,window);
    },
    clipping(story,textures) {
      if (story>=question-.66) draw(story,textures,headline);
    },
  };
}
