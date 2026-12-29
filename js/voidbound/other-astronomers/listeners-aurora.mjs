// Curtains behind the receivers. A fold is a real overlap of two or
// three sheets seen edge on. Both the eye and the wave mirror see it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const vertexShader = `
  attribute float lane;
  uniform float seconds;
  varying vec3 light;
  varying vec2 sheet;
  void main(){
    float s=position.x, h=position.y+.5;
    float t=seconds-15.;
    // Space between successive folds changes slowly along the oval.
    float arc=s+.013*sin(13.*s-.34*t)+.002*sin(54.*s+.43*t)+.014*lane;
    float fold=17.*arc+.31*t+1.1*sin(9.*arc-.25*t)+lane*1.65;
    float crease=2.6*fold+.26*t+sin(fold*1.8);
    float az=s+.070*sin(fold)+.012*sin(crease)+.002*sin(3.*crease+.33*t);
    float reach=8.7+2.4*sin(6.*arc+1.3)+1.3*sin(10.*arc-.16*t)+
      2.68*cos(fold)+.60*cos(crease)+lane*3.7;
    // Rays follow the local field, converging high overhead.
    float y=.67+1.56*h;
    vec3 ray=vec3(sin(az)*reach-.30*y,y,-cos(az)*reach+.86*y);
    gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*ray,1.)).xyww;
    float bay=1.-smoothstep(.02,.27,abs(s+.21));
    float east=smoothstep(.18,.48,s);
    float glow=(.055+.72*bay+east*.72+.26*(.5+.5*cos(8.*s+lane*1.3)))
      *(.78+.22*sin(fold+.76))*(1.-.25*lane);
    light=glow*mix(vec3(.019,.271,.218),vec3(.042,.185,.34),
               smoothstep(-.36,.34,s)+.13*lane);
    sheet=vec2(s+.41*lane,h);
  }`;

const fragmentShader = `
  varying vec3 light;
  varying vec2 sheet;
  uniform float seconds, intensity;
  float strand(float phase){
    // Average the threads into the light of the sheet as they turn
    // edge-on. They otherwise blink where the curtain turns back.
    float width=fwidth(phase);
    return sin(phase)*(1.-smoothstep(.62,3.4,width));
  }
  void main(){
    float h=sheet.y,t=seconds-15.;
    float x=sheet.x+.002*t;
    float v=x+.0024*sin(x*98.-.62*t)+.00067*sin(x*310.+.23*t)+.00038*h;
    float stream=.91+.28*strand(41.*x+.36*t)+.17*strand(137.*v-.27*t);
    float bars=.16*strand(367.*v)+.14*strand(840.*v+.4*t)+.12*strand(1510.*v+.7*t)+.075*strand(3300.*v);
    float base=.142+.075*sin(18.*x+.37*t)+.012*sin(81.*x+.34*t);
    float height=max(h-base,0.);
    float fine=stream+bars*exp(-2.*height);
    float edge=clamp(length(dFdx(sheet))*180.,0.,1.);
    float glow=smoothstep(base-.12,base+.033,h)*exp(-height*(7.2-2.8*stream))*(1.-smoothstep(.60,1.,h));
    glow*=smoothstep(.0,.06,h)*(1.-.89*edge);
    vec3 colour=light*mix(vec3(1.),vec3(2.6,.31,1.28),smoothstep(.03,.49,height));
    colour+=vec3(.53,.038,.11)*length(light)*exp(-abs(h-base)*27.);
    gl_FragColor=vec4(colour*intensity*max(.05,fine)*glow,0.);
  }`;

/** Share the same bending sheets and clock with the reflected sky. */
export function curtains(sky,reflection){
  const seconds={value:0}, intensity={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{seconds,intensity}, vertexShader, fragmentShader,
    side:T.DoubleSide, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
  });
  const strip=new T.PlaneGeometry(2.3,1,1792,1);
  const geometry=new T.InstancedBufferGeometry().copy(strip);
  geometry.instanceCount=2;
  geometry.setAttribute('lane',new T.InstancedBufferAttribute(new Float32Array([0,1]),1));
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=-98;
  sky.add(mesh);
  reflection.add(mesh.clone());
  return {
    show(time,strength){
      seconds.value=time;
      intensity.value=strength;
    },
    dispose(){ geometry.dispose();material.dispose(); },
  };
}
