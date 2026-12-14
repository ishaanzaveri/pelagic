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
 vec3 reflected=mix(vec3(.002,.032,.105),vec3(.065,.50,.65),clamp(.78+bounce.y*1.55,0.,1.));
 reflected+=vec3(.66,1.05,1.03)*pow(max(0.,dot(r,sun)),6.)*(.52+slope.x);
 vec3 under=mix(reflected,skyColor(exitRay),smoothstep(.01,.4,exitRay.y)*(1.-f));
 vec3 above=skyColor(bounce)+glint*vec3(7.,6.,4.);
 vec3 c=mix(transport(under,p,0.),above,smoothstep(-.04,.04,cameraPosition.y-swell(cameraPosition.xz)));
 gl_FragColor=vec4(c,cameraPosition.y>swell(cameraPosition.xz)?.15+.84*f+glint:.97-.36*smoothstep(.0,.35,exitRay.y));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
