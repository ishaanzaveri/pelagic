uniform sampler2D opaqueScene;
uniform vec2 viewport;
varying vec3 p;
void main(){
 vec2 q=p.xz;
 vec2 t=vec2(.022,.035)*clockTime;
 vec2 slope=texture2D(oceanMap,q*.092+t).gb-.5;
 slope+=.65*(texture2D(oceanMap,q*.22-t.yx+slope*.025).gb-.5);
 slope+=.29*(texture2D(oceanMap,q*.63+t*1.6).gb-.5);
 slope+=.26*(texture2D(oceanMap,q*1.49-t.yx*2.1).gb-.5);
 vec2 big=vec2(swell(q+vec2(.04,0.))-swell(q),swell(q+vec2(0.,.04))-swell(q))/.04;
 vec3 n=normalize(vec3(-big.x+slope.x*1.15,1.,-big.y+slope.y*1.15));
 vec3 r=normalize(p-cameraPosition);
 vec3 bounce=reflect(r,n);
 vec3 exitRay=refract(r,-n,1.333);
 float f=pow(clamp(1.-abs(dot(n,r)),0.,1.),5.);
 float glint=pow(max(0.,dot(bounce,sun)),220.);
 float air=smoothstep(-.08,.08,cameraPosition.y-swell(cameraPosition.xz));
 vec3 c=vec3(0.);
 if(air<1.){
 vec3 reflected=mix(vec3(.002,.032,.105),vec3(.065,.50,.65),clamp(.78+bounce.y*1.55,0.,1.));
 reflected+=vec3(.66,1.05,1.03)*pow(max(0.,dot(r,sun)),6.)*(.52+slope.x);
 vec3 under=mix(reflected,skyColor(exitRay),smoothstep(.01,.4,exitRay.y)*(1.-f));
 c=transport(under,p,0.);
 }
 if(air>0.){
 vec3 above=skyColor(bounce)*mix(vec3(.19,.41,.53),vec3(.87,.94,1.),smoothstep(-.12,.45,bounce.y))+glint*vec3(7.,6.,4.);
 c=mix(c,above,air);
 }
 gl_FragColor=vec4(c,.97-.36*smoothstep(.0,.35,exitRay.y));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 if(air>0.){
   vec3 transmitted=refract(r,n,.75);
   vec2 offset=(viewMatrix*vec4(transmitted-r,0.)).xy;
   vec2 uv=gl_FragCoord.xy/viewport;
   vec3 bed=texture2D(opaqueScene,clamp(uv+offset*vec2(.062,.096),0.,1.)).rgb;
   bed=mix(bed,vec3(.025,.39,.53),smoothstep(8.,75.,distance(p,cameraPosition))*.94);
   float fresnel=clamp(.066+.92*f+glint,0.,1.);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(bed,gl_FragColor.rgb,fresnel),air);
   gl_FragColor.a=mix(gl_FragColor.a,1.,air);
 }
}
