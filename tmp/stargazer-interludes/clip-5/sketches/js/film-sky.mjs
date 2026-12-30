// The stellar catalogue is made in Blender in 3D. Dust between those stars
// reddens their light and makes a broken, slanting river across the sea.
import * as T from '/three/three.module.js';
import {openSkyGrain} from './film-bay-grain.mjs';
import { lots } from './draft-kit.mjs';
import { seaMotion } from '/js/voidbound/film-swell.mjs';

function grains() {
  const random=lots(16803), texels=new Uint8Array(256*256*4);
  for(let i=0;i<texels.length;i++)texels[i]=Math.floor(random()*256);
  const map=new T.DataTexture(texels,256,256,T.RGBAFormat);
  map.magFilter=map.minFilter=T.LinearFilter;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.needsUpdate=true;
  return map;
}

const catalogueGrain=`
  uniform sampler2D grains;
  float roll(vec2 p){
    vec2 fraction=fract(p);
    fraction=fraction*fraction*(3.-2.*fraction);
    return texture2D(grains,(floor(p)+fraction+.5)/256.).r;
  }
`;
const cloudLayers=`
  const mat2 rake=mat2(.751,.660,-.660,.751);
  float clouds(vec2 p){
    float a=.52,f=0.;
    for(int i=0;i<8;i++){
      f+=a*roll(p);
      p=rake*p*2.06+vec2(12.15,23.62);
      a*=.497;
    }
    return f;
  }
`;

export const skyNoise=catalogueGrain+cloudLayers;
export const paradiseSky=openSkyGrain+cloudLayers;
const cloud=`
  uniform mat3 belt;
  varying vec3 line;
  float bell(float x){return exp(-x*x);}
  void main(){
    vec3 look=normalize(line),row=belt*look;
    float lat=asin(clamp(row.y,-1.,1.)),lon=atan(row.x,row.z);
    vec2 p=vec2(lon,lat);
    vec2 drift=vec2(clouds(p*3.4+3.11),clouds(p*4.1-.82));
    p+=.107*(drift-.5);
    float big=clouds(p*5.44+1.);
    float fine=clouds(p*33.+big*.9);
    float wisps=clouds(p*vec2(28.,87.)+4.*big+2.*fine);
    float dust=clouds(p*vec2(59.,266.)+.21*fine+.68*big);
    float peak=bell((lon+.11)*2.1);
    float bend=.015*sin(17.*lon)+.017*cos(4.5*lon)+.007*sin(43.*lon+13.*lat);
    float centre=lat-bend;
    float gas=centre+.18*(big-.51)+.056*(fine-.48)+.019*(wisps-.43);
    float old=bell(.5*gas/.126);
    float strip=bell(gas/.107),ribbon=bell((gas+.025)/.047);
    float knots=bell((gas-.035)/.16)*pow(max(0.,fine+.3*wisps-.18),3.);
    vec3 soft=mix(vec3(.078,.207,.575),vec3(.6,.621,.776),peak*.74);
    vec3 ice=vec3(.385,.624,1.21);
    vec3 mist=soft*(.015+.12*peak)*old+ice*(.52+.9*peak)*knots;
    mist+=vec3(.21,.28,.55)*.29*strip*big;
    // Newborn stars in gas on either side of the much darker arm.
    float hydrogen=smoothstep(.615,.765,.58*fine+.29*big+.37*wisps);
    mist+=vec3(.307,.034,.095)*hydrogen*hydrogen*strip*peak;
    mist+=vec3(1.,.57,.263)*ribbon*peak*(.12+.46*big*wisps);
    float seam=bell((gas+.044+.021*wisps)/(.013+.044*big))+.41*bell((gas-.072)/.016);
    float depth=max(0.,1.34*(wisps-.36)+.93*(fine-.36)+.92*(dust-.37));
    vec3 veil=exp(-vec3(1.72,2.73,4.08)*depth*(.36*strip+2.01*seam+.04));
    vec3 air=vec3(.001,.0028,.013)+vec3(.005,.016,.039)*bell(look.y/.34);
    float haze=exp(-abs(look.y)*22.);
    air+=vec3(.096,.221,.312)*haze*(.24+.76*peak);
    air+=vec3(.653,.214,.032)*haze*bell((lon+.5)/.33);
    gl_FragColor=vec4(air+mist*veil*(.51+1.31*dust),1.);
  }`;

function dust(basis,noise) {
  const material=new T.ShaderMaterial({
    uniforms:{grains:{value:grains()},belt:{value:new T.Matrix3().set(...basis.flat())}},
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 line; void main(){
      line=position;
      gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    }`,
    fragmentShader:noise+cloud
  });
  const dome=new T.Mesh(new T.SphereGeometry(7650,160,80),material);
  dome.name='Molecular clouds';
  dome.renderOrder=-300;
  dome.frustumCulled=false;
  return dome;
}

export function lights({positions,radii,colours},buffer,plankton=null) {
  const shape=new T.BufferGeometry();
  for(const [key,values,width] of [['position',positions,3],['spectrum',colours,3],['radius',radii,1]]){
    shape.setAttribute(key,new T.BufferAttribute(new Float32Array(buffer,...values),width));
  }
  const material=new T.ShaderMaterial({
    uniforms:{pixels:{value:1080},responseGain:{value:1},...plankton?.uniforms},defines:plankton?{LIVING:1,...plankton.defines}:{},
    blending:T.AdditiveBlending,depthWrite:false,transparent:true,
    vertexShader:`
      ${plankton ? seaMotion : ''}
      uniform float pixels,responseGain;
      attribute vec3 spectrum;
      attribute float radius;
      varying vec3 flux;
      void main(){
        vec3 pos=position;
        #ifdef LIVING
          vec2 slope; float crest;
          pos=orbit(position,max(0.,-position.y),slope,crest);
          pos.xz+=tideTime*vec2(.027,-.016);
        #endif
        vec4 ray=modelViewMatrix*vec4(pos,1.);
        gl_Position=projectionMatrix*ray;
        float r=radius*pixels*projectionMatrix[1][1]/max(.002,-ray.z);
        float bright=max(spectrum.g,max(spectrum.r,spectrum.b));
        #ifdef LIVING
          float extent=clamp(3.6*r,2.,32.);
          float response=smoothstep(.006,.072,crest+.021*sin(611.*radius+1.76*tideTime+dot(position.xz,vec2(11.23,37.4))));
          flux=spectrum*responseGain*min(1.,3.6*r/extent)*(.57+1.37*response);
        #else
          float extent=clamp(4.8*r+2.2*sqrt(bright),2.5,47.);
          float scale=min(1.8,6.1*r/extent);
          flux=spectrum*scale*scale;
        #endif
        gl_PointSize=extent;
      }`,
    fragmentShader:`varying vec3 flux;
      void main() {
        vec2 uv=gl_PointCoord*2.-1.;
        float r=dot(uv,uv);
        float energy=exp(-34.*r)+.087*exp(-7.2*r);
        gl_FragColor=vec4(flux*energy,1.);
      }`
  });
  const field=new T.Points(shape,material);
  field.name=plankton?'Light in the water':'Young and old stars';
  field.frustumCulled=false;
  const port=new T.Vector4();
  field.onBeforeRender=r=>{material.uniforms.pixels.value=r.getCurrentViewport(port).w;};
  field.renderOrder=plankton?40:-256;
  return field;
}

export function milkyWay(meta,data,paradise=false) {
  const sky=new T.Group();
  sky.add(dust(meta.basis,paradise?paradiseSky:skyNoise),lights(meta.Suns,data));
  return sky;
}
