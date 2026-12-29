// The lenses, blankets, adhesive lettering and folded leaves are the
// actual survey model. Moisture changes their roughness and their glints.
import * as T from '/three/three.module.js';
import {base} from './film-homecoming-model.mjs';
import {form} from './film-forms.mjs';

const wet=`
  float salt(vec2 p){
    vec3 cell=fract(p.xyx*vec3(.1031,.11369,.13787));
    cell+=dot(cell,cell.yzx+19.19);
    return fract((cell.x+cell.y)*cell.z);
  }
  vec3 bead(vec2 at){
    vec2 grid=floor(at);
    float rand=salt(grid),delay=salt(grid.yx+817.);
    vec2 q=fract(at)-.5-.45*vec2(rand-.5,delay-.5);
    q.y*=.836;
    float r=.052+.139*delay;
    float d=length(q)/r;
    float drop=smoothstep(.19,.72,rand)*(1.-smoothstep(.71,1.,d));
    return vec3(q/r,1.)*drop;
  }
`;

const detail=`
  int kind=int(floor(facingWork.y+.001));
  vec3 panel=localPoint*100.;
  vec3 stock=abs(localNormal);
  vec2 line=stock.x>max(stock.y,stock.z)?panel.zy:stock.z>stock.y?panel.xy:panel.xz;
  float foot=max(.0001,length(fwidth(line)));
  float edge=1.-smoothstep(.1,1.3,foot);
  float variation=salt(floor(line*9.));
  vec3 rain=bead(line*.41)+.79*bead(line*1.072);
  rain*=1.-smoothstep(.54,1.53,foot);
  float brush=sin(line.x*4.9+sin(line.y*.91)*1.69);
  vec3 paint=facingPigment;
  paint*=.95+.074*variation*edge;
  if(kind==16||kind==17){
    vec2 optic=panel.xy-vec2(kind==16?-17.:17.,-61.);
    float d=length(optic)/10.4;
    paint*=.18+.72*smoothstep(.64,.92,d);
    // Light trap, electrode ring and curved surfaces behind each window.
    vec2 glass=optic/10.4;
    float chamber=length(glass+viewMatrix[2].xy*.176);
    paint*=.28+.75*smoothstep(.398,.465,chamber);
    float lip=exp(-99.*abs(chamber-.523))+exp(-70.*abs(chamber-.73));
    paint+=lip*vec3(.067,.125,.149);
    paint+=.094*pow(max(0.,.5+.5*cos(48.*d)),8.)*vec3(.22,.25,.52);
    paint+=vec3(.014,.038,.065)*max(0.,1.-d);
    rain=vec3(0.);
  } else if(kind==23){
    // Folded gold vacuum blanket with narrow cool seams.
    float fold=.5+.5*sin(2.2*line.x+.7*sin(line.y*2.51)+.8*brush);
    paint*=.75+.45*fold;
  } else if(kind==30||kind==41){
    vec2 grid=fract(line*(kind==41?.31:.077));
    float joint=min(min(grid.x,grid.y),min(1.-grid.x,1.-grid.y));
    paint=mix(paint,kind==41?vec3(.11,.12,.147):vec3(.41,.32,.18),
      edge*.79*(1.-smoothstep(.012,.038,joint)));
    if(kind==30)paint+=.03*sin(vec3(5.,9.,11.)*grid.y+line.x*.25);
  } else if(kind==21){
    vec2 uv=(panelUV-vec2(-3.,-7.))/vec2(56.,-11.2)+.5;
    paint*=1.-.92*texture2D(letters,vec2(.80078125*uv.x,.439453+.32*uv.y)).r;
  } else if(kind==18||kind==36){
    bool heat=panel.x>0.;
    vec2 offset=panel.xy-vec2(heat?17.:-17.,-61.);
    vec2 uv;
    if(kind==18){
      vec2 at=(offset+vec2(15.,22.5))/vec2(30.,7.2);
      uv=vec2(.5*(1.-at.x)+(heat?.5:0.),.759765+.240235*at.y);
    } else {
      float turn=fract(.25+atan(offset.y,offset.x)*.15915494);
      float level=clamp((length(offset)-12.1)/1.6,0.,1.);
      uv=vec2(turn,(heat?.333984:.386719)+.05078*level);
    }
    paint+=texture2D(letters,uv).r*vec3(.82,.75,.68);
  } else if(kind==35){
    float ink=texture2D(letters,vec2(panelUV.x*.08203125,.328125-panelUV.y*.08203125)).r;
    bool hazard=panelUV.y>2.&&panelUV.y<3.&&panelUV.x<3.;
    paint=mix(hazard?vec3(.87,.46,.016):paint,vec3(.019,.023,.034),ink);
  }
  diffuseColor.rgb=paint*(.29+.71*clamp(facingWork.x,0.,1.));
`;

function surface(letters){
  const shell=new T.MeshPhysicalMaterial({metalness:1.,roughness:1.,side:T.DoubleSide,
    clearcoat:.42,clearcoatRoughness:.19});
  shell.customProgramCacheKey=()=>'soaked survey';
  shell.onBeforeCompile=shader=>{
    shader.uniforms.letters={value:letters};
    const declarations=`
      varying vec3 localPoint,localNormal,facingPigment,touch;
      varying vec2 facingWork,panelUV;
    `;
    shader.vertexShader='attribute vec2 work;attribute vec3 pigment,finish;'+declarations+
      shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      localPoint=position;localNormal=normal;panelUV=uv;
      facingWork=work;facingPigment=pigment;touch=finish;`);
    shader.fragmentShader='uniform sampler2D letters;'+declarations+wet+shader.fragmentShader
      .replace('#include <color_fragment>',detail)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=max(.048,touch.x-.14*rain.z+.032*brush*edge);
      `)
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=touch.y;')
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(normal+vec3(rain.xy,.02*rain.z));
      `)
      .replace('#include <clearcoat_normal_fragment_maps>',`
        #include <clearcoat_normal_fragment_maps>
        clearcoatNormal=normal;
      `)
      .replace('#include <emissivemap_fragment>',`
        totalEmissiveRadiance=touch.z*paint;
        if(kind==16||kind==17){
          vec2 disk=(panel.xy-vec2(kind==16?-17.:17.,-61.))/10.4;
          vec2 d=disk+vec2(.112*viewMatrix[2].x,-.17);
          float rim=pow(clamp(length(disk),0.,1.),4.);
          vec3 tone=kind==16?vec3(.062,.24,.42):vec3(.27,.091,.017);
          totalEmissiveRadiance+=tone*(.37*rim+.126*max(0.,1.-length(disk)));
          float strip=exp(-34.*abs(d.y-.42+.31*d.x*d.x))*exp(-5.*d.x*d.x);
          float spot=exp(-41.*dot(d-vec2(.33,.19),d-vec2(.33,.19)));
          totalEmissiveRadiance+=(tone+.42)*(strip*.96+spot*.59);
        } else if(kind==18){
          totalEmissiveRadiance+=.176*paint;
        }
      `);
  };
  return shell;
}

function coatings(geometry,table){
  const work=geometry.attributes.work;
  const rgb=new Float32Array(3*work.count),parameters=new Float32Array(3*work.count);
  for(let i=0;i<work.count;i++){
    const id=Math.floor(work.getY(i)+.001);
    const [colour,rough,metal,light=0]=table[id];
    rgb.set(colour,i*3);
    parameters[i*3]=rough;
    parameters[i*3+1]=metal;
    parameters[i*3+2]=light;
  }
  geometry.setAttribute('pigment',new T.BufferAttribute(rgb,3));
  geometry.setAttribute('finish',new T.BufferAttribute(parameters,3));
}

export async function surveys({about,meshes},full){
  const labels=await new T.TextureLoader().loadAsync(base+'labels.png');
  labels.anisotropy=4;
  const material=surface(labels);
  const rows=Object.fromEntries(Object.entries(about.coats).map(([id,[rgb,...values]])=>
    [id,[new T.Color(rgb).toArray(),...values]]));
  for(const part of meshes)coatings(part.geometry,rows);
  return parent=>{
    const group=new T.Group();
    group.rotation.y=Math.PI;
    group.name='Survey assembly';
    parent.add(group);
    for(const {name,geometry,fine} of meshes){
      let chosen=geometry;
      if(!full){
        // Share each large vertex buffer even on a small card.
        chosen=new T.BufferGeometry();
        for(const [key,attribute] of Object.entries(geometry.attributes))chosen.setAttribute(key,attribute);
        chosen.setIndex(geometry.index);
        chosen.setDrawRange(0,geometry.index.count-fine);
      }
      form(group,chosen,material).name=name;
    }
  };
}
