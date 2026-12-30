// Positions on the packed lamp stay in its original bench coordinates even
// when Sophia rotates the loop. Keep the same blown jacket and spun opal
// in the virtual image, the carried practical and the exterior window.
export function turning(part,material){
  if(part!=='Power cell'&&part!=='Crown')return material;
  // Those two parts share their blue alloy with the walls in the source.
  // Separate their local finish before the carry and its reflection are cloned.
  const metal=material.clone();
  metal.userData.turned=true;
  return metal;
}

export const casing=`
  vec3 caseAt=stockAt-vec3(.186,1.227,.195);
  vec2 spindle=vec2(atan(caseAt.z,caseAt.x+1e-9)/6.28318531,(caseAt.y+.25)*2.5);
  vec2 dx=dFdx(spindle),dy=dFdy(spindle);
  dx.x-=round(dx.x);dy.x-=round(dy.x);
  vec3 tool=textureGrad(serviceMarks,spindle,dx,dy).rgb;
  float milled=striation(caseAt.y*6523.+1.39*stain);
  float polish=1.-smoothstep(.002,.009,footprint);
  float bronze=tool.g*polish;
  diffuseColor.rgb*=1.+polish*(-tool.b+.069*milled);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.598,.321,.116),bronze*.79);
  roughnessFactor=clamp(roughnessFactor+polish*(.093*tool.b-.171*tool.g),.12,.68);
  float score=(tool.r-1.)*.000947;
  normal=tooling(normal,-vViewPosition,(score+.000031*milled)*polish);
`;

const jacket=`
  vec3 sight=normalize(vViewPosition);
  float edge=pow(max(0.,1.-abs(dot(sight,normal))),3.);
  float reflection=dot(normalize(reflect(-sight,normal)),normalize(vec3(.59,.11,.8)));
  float strip=smoothstep(.981,.999,reflection+.009*fleck);
  float sealing=smoothstep(.068,.101,abs(bulb.y));
  outgoingLight=mix(outgoingLight,vec3(.092,.132,.21),.39);
  outgoingLight+=vec3(.67,.95,1.45)*strip*(.46+.39*edge);
  outgoingLight+=vec3(.47,.231,.071)*(sealing*.52+edge*.76);
  diffuseColor.a=min(1.,diffuseColor.a*(.57+.47*sealing+1.65*edge+1.6*strip+.53*fleck));
`;

const opal=`
  float edge=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),1.45);
  float socket=smoothstep(.067,.099,abs(bulb.y));
  float press=cos(2942.*bulb.y+.38*fleck)*(1.-smoothstep(.9,3.,fwidth(bulb.y)*2942.));
  float taper=smoothstep(.036,.096,abs(bulb.y));
  float wash=.818-.226*taper-.232*socket+.29*fleck+.027*press;
  vec3 transmission=mix(vec3(1.17,1.075,.96),vec3(.89,.517,.198),.22*taper+.65*edge);
  outgoingLight*=wash*transmission;
`;

export function spunGlass(material,texture){
  const glaze=material.name==='Glass'?jacket:opal;
  material.machineStock=texture;
  material.customProgramCacheKey=()=>glaze;
  material.onBeforeCompile=s=>{
    s.uniforms.enamelGrain={value:texture};
    const varying='centroid varying vec3 bulb;\n';
    s.vertexShader=varying+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      bulb=position-vec3(.186,1.227,.195);`);
    s.fragmentShader=varying+'uniform sampler2D enamelGrain;\n'+s.fragmentShader.replace(
      '#include <opaque_fragment>',`
        float theta=atan(bulb.z,bulb.x)/6.28318531;
        vec2 polar=vec2(theta,bulb.y*4.21);
        vec2 dx=dFdx(polar),dy=dFdy(polar);
        dx.x-=round(dx.x);dy.x-=round(dy.x);
        vec3 tool=textureGrad(enamelGrain,polar,dx,dy).rgb;
        float fleck=tool.r+tool.g-.99-tool.b*.53;
        ${glaze}
        #include <opaque_fragment>`);
  };
  material.needsUpdate=true;
}
