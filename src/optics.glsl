uniform float clockTime;
uniform float clarity;
uniform sampler2D oceanMap;
const vec3 sun = vec3(0.374,0.83,-0.414);
float swell(vec2 q) {
 return .078*sin(dot(q,vec2(.72,1.23))+clockTime*1.25)+.045*sin(dot(q,vec2(-1.88,.87))-clockTime*1.68)+.016*cos(q.x*4.31+clockTime*2.37);
}
vec3 skyColor(vec3 dir) {
 float s=max(0.,dot(dir,sun));
 return mix(vec3(1.2,1.56,1.72),vec3(.18,.58,1.05),pow(max(dir.y,.0),.45))+vec3(1.,.94,.8)*(1.75*pow(s,14.)+16.*pow(s,900.));
}
vec3 oceanColor(vec3 ray,float depth){
 float glow=pow(max(dot(ray,sun),0.),7.);
 float up=clamp(ray.y*.86+.46,0.,1.);
 vec3 water=mix(vec3(.001,.032,.087),vec3(.006,.41,.62),up*up);
 water+=vec3(.19,.72,.77)*glow;
 water+=vec3(.001,.072,.064)*exp(-depth*.095);
 return water*exp(-depth*vec3(.084,.058,.036));
}
// Integrate in-scattering through drifting surface irradiance.
vec3 transport(vec3 c,vec3 p,float lighting){
 vec3 delta=p-cameraPosition;
 float dist=length(delta);
 vec3 ray=delta/max(.001,dist);
 float d=max(0.,-cameraPosition.y);
 float h=max(0.,-p.y);
 float path=dist;
 if(cameraPosition.y>0.) path*=h/(h+cameraPosition.y);
 if(p.y>0.) path*=d/(d+p.y);
 vec2 q=p.xz-p.y*sun.xz/sun.y;
 vec2 drift=vec2(.021,.014)*clockTime;
 vec2 warp=texture2D(oceanMap,q*.069+drift*.25).gb-.5;
 float caustic=texture2D(oceanMap,q*.19+drift+warp*.064).r+
 texture2D(oceanMap,q*.14-drift.yx-warp*.045).r;
 c*=mix(vec3(1.),exp(-vec3(.128,.046,.025)*h)*vec3(.9,1.08,1.16)
    *(.79+caustic*caustic*1.65*lighting*exp(-h*.072)),smoothstep(0.,.38,h));
 float fog=path*(1.+.012*d)/clarity;
 vec3 tr=exp(-fog*vec3(.147,.077,.063));
 vec3 back=oceanColor(ray,d);
 vec2 origin=cameraPosition.xz-cameraPosition.y*sun.xz/sun.y;
 vec2 stepRay=ray.xz-ray.y*sun.xz/sun.y;
 float shafts=0.;
 float reach=min(32.,path);
 for(int i=0;i<7;i++){
   vec2 uv=(origin+stepRay*reach*(float(i)+.5)/7.)*.048;
   float n=texture2D(oceanMap,uv+drift*.16).a;
   shafts+=smoothstep(.49,.84,n);
 }
 back+=vec3(.058,.21,.23)*(shafts/7.)*(.45+2.1*max(ray.y,0.))*exp(-d*.079);
 return mix(back,c,tr);
}
