// What all plates of the library have in common, near and far: the dice by which no two are alike, and the way their ground edges gleam. The shelves themselves are in archive-hall-cells.mjs and archive-shelf.mjs.

/** Chance by a number, and how the ground edges of the plates gleam. */
export const gleamLook = `
uint mixed(uvec3 v) { uint h=v.x*1597334677u+v.y*3812015801u+v.z*2798796415u; h^=h >> 16; h*=2246822519u; h^=h >> 13; h*=3266489917u; return h^(h >> 16); }
vec4 fourOf(uint h) { return vec4(float(h&255u),float((h >> 8)&255u),float((h >> 16)&255u),float(h >> 24))/255.; }
// The edges of the plates are ground by hand, and none is straight: along each of them its surface nods a little up and down. So it mirrors a light only where it nods just as much as that light asks for, in one or two gleams, and when we pass, they run along it.
// OWN is the number of the plate, ALONG the place on the edge, 0 to 1, NODS how much the light asks for, and SOFT how broad the light is.
float gleamOn(uint own,float along,float nods,float soft_) {
  vec4 r=fourOf(own), q=fourOf(mixed(uvec3(own,5u,9u))); float is=.36*sin(6.2832*(along*(.45+.55*r.x)+r.y))+.17*sin(6.2832*(along*(1.3+1.1*q.x)+q.y)), off=(is-nods)/soft_; return exp(-off*off);
}
// How a ground edge burns that the star shines on: each stands at an angle of its own, so most are deep gold, some stay dark, and a few throw the star right into our eyes. Which ones these are changes with the WAY_ of our look, one after the other, and so slowly that none flickers: as we swim, an edge needs about half a second to come and go. GLARES_, 0 to 1, is how many of them we meet at all. The mean of many is about 1.
vec3 burnsAs(uint own,vec3 way_,float glares_) {
  vec4 r=fourOf(mixed(uvec3(own,17u,3u))); float glare=pow(.5+.5*cos(6.2832*(r.x+dot(way_,vec3(1.6,2.7,1.2)*(.6+.8*r.y)))),44.); return vec3(1.,.57,.19)*(.03+1.25*r.z*r.z*r.z*r.z+.16*r.w*r.w)+vec3(1.,.82,.50)*32.*glare*glares_;
}`;
