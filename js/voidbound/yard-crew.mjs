import { uploadMesh } from './night-camera.mjs';
import { inspectors, sleeveCount } from './yard-crew-pose.mjs';

// The two inspectors as solid bodies. Hard parts follow a bone. Sleeves are
// swept along the bent limb, so fabric runs through elbow and knee without a
// seam and creases only where the joint folds it.
const kinds={shell:0,cloth:1,ring:2,helmet:3,pack:4,boot:5,glove:6};
const bones={pelvis:0,torso:1,skull:2,hand:3,foot:5}, boneCount=7;
// Sleeves are numbered on from the bones: arms, legs, then the digits.
const sleeves={arm:boneCount,leg:boneCount+2,digit:boneCount+4};
const {shell,cloth,ring,helmet,pack,boot,glove}=kinds;
const {pelvis,torso,skull,hand,foot}=bones;
const {arm,leg,digit}=sleeves;
const names=Object.entries({...kinds,...bones,...sleeves})
  .map(([name,value])=>`const float ${name}=${value}.;`).join('\n');
// The helmet is an ellipsoid with a visor let into its front.
const shape={centre:[0,-14.6,-1.6],radii:[15.6,16.6,16.8]};
const visor={wide:1.22,tall:.66,tilt:.03,frame:1.13};
const tau=2*Math.PI;

function figure() {
  const vertices=[], indices=[];
  // A closed surface over two parameters. The normal comes from its
  // neighbours, which keeps bevels and rounded ends consistent. It points
  // away from the middle of each row, whichever way the rows are listed.
  function skin(rows,cols,kind,bone,at) {
    const start=vertices.length/9, d=1e-3;
    let outward=0;
    for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++) {
      const u=i/rows, v=j/cols, p=at(u,v), across=at(u,v+.5);
      const lo=Math.max(0,u-d), hi=Math.min(1,u+d);
      const [a,b,c,e]=[at(hi,v),at(lo,v),at(u,v+d),at(u,v-d)];
      const s=a.map((x,k)=>x-b[k]), t=c.map((x,k)=>x-e[k]);
      let n=[s[1]*t[2]-s[2]*t[1],s[2]*t[0]-s[0]*t[2],s[0]*t[1]-s[1]*t[0]];
      const size=Math.hypot(...n);
      if(size<1e-12) n=[0,0,0];
      else n=n.map(x=>x/size);
      outward+=n.reduce((sum,x,k)=>sum+x*(p[k]-across[k]),0);
      vertices.push(...p,...n,kind,bone,u);
      if(i&&j) {
        const q=start+i*(cols+1)+j, w=cols+1;
        indices.push(q-w-1,q-w,q,q-w-1,q,q-1);
      }
    }
    if(outward<0) for(let i=start*9;i<vertices.length;i+=9) for(let k=3;k<6;k++) vertices[i+k]*=-1;
  }
  // Stations along an axis with half widths and a squareness of the section.
  const between=(stations,u)=>{
    const x=u*(stations.length-1), i=Math.min(stations.length-2,Math.floor(x)), f=x-i;
    const s=k=>stations[Math.min(stations.length-1,Math.max(0,k))];
    return stations[i].map((_,k)=>{
      const [a,b,c,e]=[s(i-1)[k],s(i)[k],s(i+1)[k],s(i+2)[k]];
      return b+.5*f*(c-a+f*(2*a-5*b+4*c-e+f*(3*(b-c)+e-a)));
    });
  };
  const round=(angle,square)=>[Math.cos(angle),Math.sin(angle)]
    .map(x=>Math.sign(x)*Math.abs(x)**(2/square));
  function upright(stations,square,kind,bone,x=0) {
    skin(4*stations.length,32,kind,bone,(u,v)=>{
      const [y,w,d,z]=between(stations,u), [c,s]=round(tau*v,square);
      return [x+w*c,y,z+d*s];
    });
  }
  function level(stations,square,kind,bone,x=0) {
    skin(4*stations.length,24,kind,bone,(u,v)=>{
      const [z,w,top,low]=between(stations,u), [c,s]=round(-tau*v,square);
      return [x+w*c,(top+low)/2+(low-top)/2*s,z];
    });
  }

  upright([[-17,14,10.6,-.5],[-12,15.8,11.6,-.3],[-5,17.6,12.6,.4],[2,17.6,12.6,.8],[8,13,10,.6],[12.5,5,5,0],[13,.2,.2,0]],2.2,cloth,pelvis);
  // Hard upper torso between the waist bearing and the neck ring.
  upright([[3.2,14.8,11.2,0],[2.6,15.9,12.3,0],[-1.6,15.9,12.3,0],[-2.2,14.8,11.2,0]],2.2,ring,torso);
  upright([[-1,15,11.4,0],[-8,16.8,12.8,-.4],[-19,19.2,14.2,-.8],[-30,20.2,14.2,-.6],[-38,18.4,13.4,-.2],[-44,14.2,12.6,0],[-48,12.6,12.2,0]],2.5,shell,torso);
  upright([[-45.4,12.6,12.4,-.4],[-46,14.6,14.4,-.4],[-49.4,14.6,14.4,-.4],[-50,12.6,12.4,-.4]],2,ring,torso);
  upright([[-55,.2,.2,21.5],[-55,12.6,5,21.5],[-53.4,16.4,7.4,21.6],[-50,17.7,8.6,21.8],[-30,18.2,9,22],[-6,18,8.8,22],[3,17.2,8,21.6],[6.4,14.4,6,21],[6.6,.2,.2,21]],7,pack,torso);
  skin(32,44,helmet,skull,(u,v)=>{
    // The visor bulges out of the shell, and its frame hides the step.
    const el=(u-.5)*Math.PI*.98, az=tau*v;
    const d=[Math.cos(el)*Math.sin(az),-Math.sin(el),-Math.cos(el)*Math.cos(az)];
    const a=Math.atan2(d[0],-d[2])/visor.wide, e=(Math.asin(d[1])+visor.tilt)/visor.tall;
    const edge=Math.hypot(a*a,e*e)**.5;
    const swell=1+.045*Math.min(1,Math.max(0,(visor.frame+.01-edge)/.12));
    return d.map((v,k)=>shape.centre[k]+shape.radii[k]*v*swell);
  });
  for(const [i,side] of [-1,1].entries()) {
    // The digits are sleeves, because they close on the rail and stretch.
    const bone=hand+i;
    level([[13,.2,-7,-6],[13,5.1,-11,-2.2],[9,5.4,-10.8,-2.6],[4,5.9,-10,-2.9],[0,6.2,-9.3,-2.9],[-3.4,5.8,-7.8,-2.6],[-5,4.4,-6.2,-3],[-5.2,.2,-5,-4]],2.7,glove,bone);
    const heel=foot+i;
    level([[9,.2,5,8],[8.6,4,1,10.6],[6,6.2,-3,11],[0,6.8,-5.4,11],[-6,7,-2.6,11],[-12,7.3,1.6,11],[-17,6.6,4,11],[-20.4,4,5.8,10.6],[-20.8,.2,7,8]],3.2,boot,heel);
    upright([[2,6.6,6.8,.8],[-3,7.4,7.6,.8],[-10,7.9,8.1,.8],[-13,7.9,8.1,.8],[-13.6,6.4,6.6,.8]],2,boot,heel);
  }
  for(let part=arm;part<arm+sleeveCount;part++) {
    const thin=part>=digit;
    skin(thin ? 12 : 44,thin ? 10 : 22,thin ? glove : cloth,part,(u,v)=>[u,tau*v,0]);
  }
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)};
}

// Both people cast shadows on themselves, on each other and on the deck.
const castersEach=11, shadows=2*castersEach;
export const crewShadow=`
uniform vec4 bodyFrom[${shadows}];
uniform vec3 bodyTo[${shadows}];
// Distance between the ray to the sun and the middle of each limb.
float crewLight(vec3 p, vec3 sun) {
  float open=1.;
  for(int i=0;i<${shadows};i++) {
    vec3 a=bodyFrom[i].xyz-p, d=bodyTo[i]-bodyFrom[i].xyz;
    float b=dot(d,sun), c=dot(d,d), e=dot(d,a), f=dot(sun,a);
    float s=clamp((b*f-e)/max(c-b*b,.001),0.,1.);
    float t=max(0.,f+s*b);
    s=clamp((t*b-e)/c,0.,1.);
    float miss=length(a+s*d-t*sun)/bodyFrom[i].w;
    open*=mix(1.,smoothstep(.55,.95,miss),step(.001,t));
  }
  return open;
}
// Boots darken the deck around them where they stand.
float crewContact(vec3 p) {
  float open=1.;
  for(int i=0;i<${shadows};i++) {
    vec3 d=(p-bodyTo[i])/vec3(9.,14.,13.);
    open*=1.-.8*exp(-dot(d,d));
  }
  return open;
}`;

const vertex=gantry=>`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 surface;
uniform float time;
uniform vec4 root;
uniform mat4x3 bones[${boneCount}];
uniform vec3 joints[${4*sleeveCount}];
out vec3 facing;
out vec3 place;
out vec3 local;
out vec3 along;
out vec4 fold;
flat out float kind;
flat out float part;
${gantry}
${names}
// Half the width of a sleeve, measured from the shoulder or the hip.
float width(float s, float whole, float mid, float bend, float inner) {
  float u=s/whole, r;
  if(part<leg) r=u<.5 ? mix(8.6,6.7,smoothstep(0.,.5,u)) : mix(6.7,5.3,smoothstep(.62,1.,u))+.5*smoothstep(.5,.62,u)*(1.-smoothstep(.62,.9,u));
  else if(part<digit) r=u<.5 ? mix(10.9,8.,smoothstep(0.,.5,u)) : mix(8.,7.2,smoothstep(.7,1.,u))+.7*smoothstep(.5,.64,u)*(1.-smoothstep(.64,.9,u));
  else return 1.75*sqrt(max(0.,1.-pow(max(0.,u-.9)*9.6,2.)));
  float d=(s-mid)/6.;
  // Compressed fabric swells on the inside of the joint and gathers
  // above the cuff.
  // Shoulder and hip close in a dome inside the trunk.
  if(s<0.) r*=sqrt(max(0.,1.-s*s/64.));
  r+=bend*1.9*inner*exp(-d*d)+.55*exp(-pow((whole-s-5.)/3.,2.));
  return r;
}
void main() {
  kind=surface.x;
  part=surface.y;
  local=position;
  fold=vec4(100.,100.,0.,0.);
  along=vec3(0.);
  vec3 p,n;
  if(part<arm) {
    mat4x3 bone=bones[int(part)];
    p=bone*vec4(position,1.);
    n=mat3(bone)*normal;
  } else {
    int limb=int(part-arm);
    vec3 a=joints[4*limb],b=joints[4*limb+1],c=joints[4*limb+2],pole=joints[4*limb+3];
    float l1=length(b-a),l2=length(c-b),whole=l1+l2;
    float dome=part<digit ? 8. : 0., s=position.x*(whole+dome)-dome;
    vec3 d1=(b-a)/l1,d2=(c-b)/l2;
    float k=part<digit ? 9. : 2.;
    float t=clamp((s-l1+k)/(2.*k),0.,1.);
    vec3 centre=s<l1-k ? a+d1*s : s>l1+k ? b+d2*(s-l1) : mix(mix(b-k*d1,b,t),mix(b,b+k*d2,t),t);
    vec3 dir=normalize(mix(d1,d2,t));
    vec3 side=normalize(cross(dir,pole)), up=cross(side,dir);
    vec3 radial=cos(position.y)*up+sin(position.y)*side;
    float bend=clamp(1.-dot(d1,d2),0.,1.);
    float inner=max(0.,-cos(position.y));
    float r=width(s,whole,l1,bend,inner);
    float slope=clamp((width(s+.2,whole,l1,bend,inner)-width(s-.2,whole,l1,bend,inner))/.4,-9.,9.);
    p=centre+r*radial;
    n=normalize(radial-slope*dir);
    along=dir;
    fold=vec4(s-l1,min(s,whole-s),bend,position.y);
    local=vec3(s,whole-s,position.y);
  }
  facing=n;
  place=root.xyz+root.w*p;
  gl_Position=gantryClip(place,time);
}`;

const fragment=light=>`#version 300 es
precision highp float;
uniform sampler2D plate;
uniform float person;
in vec3 facing;
in vec3 place;
in vec3 local;
in vec3 along;
in vec4 fold;
flat in float kind;
flat in float part;
out vec4 color;
${light}
${names}
${crewShadow}
const float visorWide=${visor.wide}, visorTall=${visor.tall}, visorTilt=${visor.tilt}, visorFrame=${visor.frame};
float band(float x,float lo,float hi) {
  float e=max(.05,.7*fwidth(x));
  return smoothstep(lo-e,lo+e,x)*(1.-smoothstep(hi-e,hi+e,x));
}
// Slope of one soft crease that runs across the limb at a slant.
float crease(float x,float width) { x/=width; return -2.*x*exp(-x*x)/width; }
float creases() {
  float seed=part*1.7+person*5.;
  float inside=.5-.5*cos(fold.w), a=fold.w;
  float x=fold.x;
  // Fabric folds where the joint is bent, most on the inner side.
  float joint=crease(x+7.4+1.9*sin(a+seed),2.7)*.7+crease(x+2.2-2.3*sin(a+.6*seed),2.3)
    +crease(x-2.4+1.4*sin(a-seed),2.5)*.9+crease(x-7.7-2.1*sin(a+2.+seed),3.2)*.55;
  float ends=crease(fold.y-4.3+1.5*sin(a+seed*2.),1.9)*.6+crease(fold.y-10.4+2.8*sin(a-seed),3.1)*.5;
  // A crease narrower than two pixels would twinkle as the camera glides.
  float fine=1.-smoothstep(.9,2.8,fwidth(fold.x));
  return fine*(2.3*joint*(.3+1.5*fold.z)*(.35+.65*inside)+1.1*ends);
}
vec3 yardMirror(vec3 r) {
  // The gold visor shows the yard ahead: its lights on the horizon, the
  // dark ground below and black sky above.
  vec2 at=vec2(.5+.42*atan(r.x,-r.z),.47-.85*r.y);
  vec3 seen=textureLod(plate,at,4.6).rgb;
  return seen*1.1*smoothstep(.02,.16,at.y)*(1.-smoothstep(.75,1.,at.y));
}
void main() {
  vec3 n=normalize(facing);
  if(part>=arm && part<digit) n=normalize(n-along*creases()*1.15);
  bool red=person<.5;
  vec3 base=vec3(.8,.81,.82);
  float gloss=.12, tight=9.;
  vec3 extra=vec3(0.);
  if(kind==cloth) {
    gloss=.05;
    // One stripe round the upper arm and one round the thigh tell the two apart.
    if(red) base=mix(base,vec3(.62,.085,.035),part<leg ? band(local.x,11.5,15.) : band(local.x,22.,26.));
    base=mix(base,vec3(.075,.08,.09),part<arm ? 0. : max(part<leg ? band(local.x,5.6,8.) : 0.,band(local.y,-2.,1.8)));
  }
  if(kind==shell) { gloss=.34; tight=26.; }
  if(kind==ring) { base=vec3(.2,.215,.235); gloss=.8; tight=34.; }
  if(kind==boot) {
    base=mix(vec3(.5,.5,.5),vec3(.055,.058,.065),band(local.y,8.4,20.));
    base=mix(base,vec3(.12),band(local.y,-10.6,-8.4));
  }
  if(kind==glove) base=vec3(.36,.37,.385);
  if(kind==pack) {
    gloss=.24; tight=22.;
    float rear=smoothstep(28.,29.4,local.z);
    float lid=band(local.y,-41.,-40.)*rear;
    float vent=rear*band(local.x,-12.,12.)*band(local.y,-33.,-9.);
    base=mix(base,vec3(.09,.1,.115),max(vent,.75*lid));
    base+=vec3(.05,.055,.06)*vent*smoothstep(.2,.6,abs(fract(local.y/6.)-.5))*(1.-smoothstep(.12,.4,fwidth(local.y/6.)));
    base=mix(base,red ? vec3(.62,.085,.035) : vec3(.16,.2,.25),rear*band(local.y,-48.,-44.5));
    base=mix(base,vec3(.09,.1,.115),band(local.y,1.5,3.));
    extra+=vec3(.2,.72,.78)*rear*band(local.x,6.,12.)*band(local.y,-5.4,-3.4);
  }
  vec3 view=normalize(gantryEye()-place);
  if(kind==helmet) {
    gloss=.7; tight=42.;
    vec3 d=(local-vec3(${shape.centre}))/vec3(${shape.radii});
    d=normalize(d);
    float a=atan(d.x,-d.z)/visorWide, e=(asin(clamp(d.y,-1.,1.))+visorTilt)/visorTall;
    float edge=sqrt(length(vec2(a*a,e*e)));
    float aa=max(.012,fwidth(edge));
    float glass=1.-smoothstep(1.-aa,1.+aa,edge);
    float frame=(1.-glass)*(1.-smoothstep(visorFrame-aa,visorFrame+aa,edge));
    base=mix(base,vec3(.11,.115,.125),frame);
    // A lamp and the ear cover on either side.
    base=mix(base,vec3(.3,.31,.33),1.-smoothstep(.2,.24,length(vec2(d.z-.18,d.y-.1))));
    if(glass>0.) {
      vec3 mirror=reflect(-view,n);
      float facingEye=pow(1.-max(0.,dot(n,view)),4.);
      base*=1.-glass;
      extra+=glass*(vec3(1.,.67,.3)*(yardMirror(mirror)*(.8+.9*facingEye)+.018));
      gloss=mix(gloss,2.4,glass); tight=mix(tight,150.,glass);
    }
  }
  // Moon dust clings to the boots and thins out below the knee.
  float dust=kind==cloth || kind==boot ? .55*(1.-smoothstep(4.,44.,-place.y)) : 0.;
  base=mix(base,vec3(.2,.195,.19),dust);

  vec3 sun=gantrySun;
  float open=crewLight(place+n*1.5,sun);
  // The lit front of the trunk peeps past its outline by less than a pixel
  // and would sparkle there. Let the light fall off before that edge.
  if(kind==shell && part==torso) open*=smoothstep(.08,.42,dot(n,normalize(gantryEye()-place)));
  // Woven fabric scatters light a little way round the edge of the shadow.
  float soft=kind==cloth ? .18 : .04;
  float direct=max(0.,(dot(n,sun)+soft)/(1.+soft))*open;
  // The Earth above the camera and the lamps of the yard below the ship
  // fill the side that is turned away from the sun.
  float earth=max(0.,.35+.65*dot(n,normalize(vec3(.21,-.62,.75))));
  float yard=max(0.,dot(n,normalize(vec3(-.52,.18,-.83))));
  float ground=max(0.,n.y);
  // Where limbs, pack and body meet, the sky is partly hidden.
  float hollow=part>=digit ? 1. : part>=leg ? .55+.45*smoothstep(0.,26.,local.x)
    : part>=arm ? .62+.38*smoothstep(0.,16.,local.x) : part==torso && kind==shell ? 1.-.45*smoothstep(4.,13.,local.z) : part==pelvis ? .72 : 1.;
  vec3 fill=vec3(.105,.15,.215)*earth+vec3(.3,.165,.075)*yard+vec3(.05,.042,.036)*ground+liftGlow(n)+.018;
  vec3 rgb=base*(vec3(1.86,1.38,.88)*direct+fill*hollow*1.3);
  vec3 half1=normalize(sun+view);
  rgb+=gloss*vec3(1.,.76,.46)*pow(max(0.,dot(n,half1)),tight)*open;
  vec3 half2=normalize(normalize(vec3(.21,-.62,.75))+view);
  rgb+=gloss*.13*vec3(.55,.76,1.)*pow(max(0.,dot(n,half2)),tight);
  rgb+=extra;
  color=vec4(rgb,1.);
}`;

// Middle lines of the body for the shadows: trunk, pack, helmet, arms, legs.
export function silhouette({root,size,bones,sleeves}) {
  const world=p=>p.map((v,i)=>root[i]+size*v);
  const at=(bone,p)=>world(bone.origin.map((v,i)=>v+bone.frame[0][i]*p[0]+bone.frame[1][i]*p[1]+bone.frame[2][i]*p[2]));
  const chest=bones[torso], head=bones[skull];
  const parts=[[at(chest,[0,8,0]),at(chest,[0,-36,0]),14],[at(chest,[0,-4,21]),at(chest,[0,-46,21]),13],
    [at(head,[0,-13,-1]),at(head,[0,-16,-2]),16]];
  for(const {a,b,c} of sleeves.slice(0,2)) parts.push([world(a),world(b),7],[world(b),world(c),6]);
  for(const {a,b,c} of sleeves.slice(2,4)) parts.push([world(a),world(b),9],[world(b),world(c),7]);
  if(parts.length!==castersEach) throw new Error('The shader expects '+castersEach+' shadows for each person');
  return parts.map(([a,b,r])=>[a,b,r*size]);
}

export function gantryCrew(gl,compile,{gantry,light}) {
  const pass=compile(gl,fragment(light),vertex(gantry));
  const mesh=figure(), vao=uploadMesh(gl,mesh), count=mesh.indices.length;
  const locations=new Map();
  const where=(program,name)=>{
    const key=locations.get(program) ?? locations.set(program,new Map()).get(program);
    if(!key.has(name)) key.set(name,gl.getUniformLocation(program,name));
    return key.get(name);
  };
  let people=[];
  return {
    pose(time) { people=inspectors(time); },
    // Any surface near the two can ask for their shadows.
    shade(program) {
      const parts=people.flatMap(silhouette);
      gl.uniform4fv(where(program,'bodyFrom'),parts.flatMap(([a,,r])=>[...a,r]));
      gl.uniform3fv(where(program,'bodyTo'),parts.flatMap(([,b])=>b));
    },
    draw(seconds,bind) {
      gl.useProgram(pass.program);
      gl.uniform1f(pass.uniforms.time,seconds);
      bind('yard',0,pass.uniforms.plate);
      this.shade(pass.program);
      gl.bindVertexArray(vao);
      people.forEach(({root,size,bones,sleeves},i)=>{
        gl.uniform1f(where(pass.program,'person'),i);
        gl.uniform4f(where(pass.program,'root'),...root,size);
        gl.uniformMatrix4x3fv(where(pass.program,'bones'),false,bones.flatMap(({frame,origin})=>[...frame.flat(),...origin]));
        gl.uniform3fv(where(pass.program,'joints'),sleeves.flatMap(({a,b,c,pole})=>[...a,...b,...c,...pole]));
        gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
      });
      gl.bindVertexArray(null);
    },
  };
}
