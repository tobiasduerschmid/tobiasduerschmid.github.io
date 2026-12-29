// The existing night map, two cloud layers and sunrise all move through
// this view. Sample in their own coordinates, even during the launch.
export const earthLight = `
#ifdef FILM_DETAIL
// Small impacts are bowls with raised rims on a sphere. Their inside
// slopes point inwards, the outer ones outwards. Broaden a rim according
// to its projected size before letting it contribute to the terminator.
vec3 impactSlope(vec3 n,vec3 centre,float width,float pixel) {
  centre=normalize(centre);
  float r=length(n-centre)/width;
  float blur=pixel*(1.55-n.z)/width;
  float inner=exp2(-sq((r-.78)/(.24+blur)));
  float outer=exp2(-sq((r-1.10)/(.17+blur)));
  vec3 tangent=n*dot(centre,n)-centre;
  return tangent*(.31*outer-.57*inner)/(width*(1.+3.*blur));
}

vec3 lunarLight(vec3 n,vec3 sun,vec3 rock,float pixel) {
  vec3 slope=impactSlope(n,vec3(.58,.37,.73),.117,pixel)
            +impactSlope(n,vec3(.58,-.53,.62),.142,pixel)
            +impactSlope(n,vec3(.42,-.74,.53),.084,pixel)
            +impactSlope(n,vec3(.71,-.36,.62),.069,pixel)
            +impactSlope(n,vec3(.66,.11,.75),.062,pixel)
            +impactSlope(n,vec3(.45,.21,.87),.079,pixel)
            +impactSlope(n,vec3(.39,.75,.54),.089,pixel)
            +impactSlope(n,vec3(.29,-.21,.93),.054,pixel)
            +impactSlope(n,vec3(.84,.39,.39),.124,pixel);
  vec2 ground=n.xy+.5*n.z;
  float level=max(1.,log2(pixel*360.));
  float dust=textureLod(clouds,ground*.52,level).r;
  vec2 ridges=vec2(textureLod(clouds,ground*.52+vec2(.011,0.),level).r,
                 textureLod(clouds,ground*.52+vec2(0.,.011),level).r)-dust;
  vec3 face=normalize(n+.89*slope+.28*vec3(ridges,0.));
  float side=dot(n,sun);
  float light=max(0.,dot(face,sun))*smoothstep(-.055,.015,side)+.048*max(0.,side-dot(face,sun));
  vec3 bounce=vec3(.043,.056,.084)*(.77+.52*max(-n.y,0.));
  return rock*(.92+.28*dust)*(1.94*pow(light,.62)+bounce);
}

// The weather sheet has already been projected onto a cloud shell.
// One density owns the silhouette, lighting and shadow. A second lookup
// at a different altitude would draw a displaced copy of every bank.
float foldCloud(vec2 cloud,float bank) {
  mat2 wind=mat2(11.,-7.,3.,5.);
  vec2 at=wind*cloud;
  vec2 dx=dFdx(at), dy=dFdy(at);
  float detail=textureGrad(clouds,at,dx,dy).r-textureGrad(clouds,at,dx*6.,dy*6.).r;
  return clamp(bank+.84*detail*bank*(1.-bank),0.,1.);
}

// Blue skylight fills the hollows. Only the exposed upper edges take the
// low gold light. Colour the existing surface without extending its outline.
vec3 grazingLight(vec3 cloud,float body,float edge,float swell,
                  float storm,float shine,float air,Dawn dawn) {
  float rise=clamp(2.3*edge+1.4*swell,-1.,1.);
  float sunward=smoothstep(-.08,.8,rise);
  float rim=smoothstep(.13,.64,body)*(1.-smoothstep(.54,.9,body));
  float scatter=(.29+.67*dawn.light)*(1.-.68*dawn.crest);
  cloud+=vec3(.32,.43,.61)*scatter*(.22+.78*sunward)*(.4+.77*storm);
  cloud*=1.-.36*dawn.crest*(1.-sunward)*(1.-air);
  vec3 glow=mix(vec3(1.,.36,.07),vec3(1.,.74,.32),sunward);
  return cloud+glow*sunward*(.14+.68*rim+.63*shine)*(.055+.945*dawn.crest);
}

// The narrow path of reflected sunlight breaks into facets on the sea.
// Give it length along the view ray, letting a cloud interrupt the path.
vec3 sunPath(vec2 delta,float depth,float waves,float shade) {
  float x=(delta.x+.12*depth)/(5.+.049*depth);
  float path=exp2(-x*x-depth*.0032);
  float facets=smoothstep(.2,.72,waves);
  return mix(vec3(1.,.37,.045),vec3(1.,.78,.38),path)*path*
    (.15+1.86*facets)*(1.-.89*shade);
}

// Rough water collects colour from the band of sky above it even
// where there is no direct reflection of the solar disc.
vec3 bayLight(vec2 sea,float light,float glint,float bank,float shade,float waves) {
  vec2 at=rotate(-.28)*sea*vec2(90.,204.);
  float chop=texture(clouds,at).r;
  float wake=texture(clouds,rotate(.67)*sea*144.).r;
  float facet=clamp(1.45*chop+1.15*wake-.62,-.37,1.18);
  vec3 sky=vec3(.005,.020,.041)*(.52+light)*(.6+facet);
  vec3 gold=vec3(1.,.55,.23)*(.48*glint+.056*light)*facet;
  return (sky+gold+bank*vec3(.014,.057,.043)*waves)*(1.-.9*shade);
}
#endif
`;
