// Full-screen "paper" post pass, ported from vuon-giay: depth shadow between layers, cut-edge rim, wash, fibre grain, vignette.
export const PAPER_PASS = { grain: 0.6, shadow: 0.6, edge: 0.5, wobble: 0.4, sat: 1, warm: 0, bright: 1, wash: 0.5, vig: 0.35 }

export const PAPER_VERTEX = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'

const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fb(vec2 p){ return vn(p)*.55+vn(p*2.03+17.1)*.3+vn(p*4.1+5.3)*.15; }`

/** `fade` = (start, end) distances over which shadow and rim fade out; the island scene is ~100x larger than vuon-giay's. */
export const paperPassFragment = () => `uniform sampler2D tColor,tDepth; uniform vec2 res; uniform vec2 fade; uniform float px,near,far,grain,shadow,edge,wobble,sat,warm,bright,wash,vig; varying vec2 vUv; ${NOISE}
float dist(vec2 uv){ float d=texture2D(tDepth,uv).x; return near*far/(far-d*(far-near)); }
void main(){
  vec2 fc=vUv*res/px;
  vec2 j=vec2(vn(fc*.11),vn(fc*.11+41.))-.5 + (vec2(vn(fc*.37+9.),vn(fc*.37+77.))-.5)*.6;
  vec2 uv=vUv+j*wobble*2.6*px/res;
  vec3 c=texture2D(tColor,uv).rgb;
  float d=dist(uv); vec2 o=px/res;
  float sh=0.;
  for(int i=1;i<=4;i++){ float fi=float(i); float dn=dist(uv+vec2(-1.,1.35)*o*fi*1.8);
    sh+=smoothstep(.025,.07,(d-dn)/d)*(1.15-fi*.2); }
  sh=clamp(sh/2.2,0.,1.)*(1.-smoothstep(fade.x,fade.y,d));
  c*=mix(vec3(1.),vec3(.62,.57,.66),sh*shadow);
  float far1=max(max(dist(uv+vec2(-1.6,0.)*o),dist(uv+vec2(0.,1.6)*o)),dist(uv+vec2(1.6,0.)*o));
  float rim=smoothstep(.02,.07,(far1-d)/d)*(1.-smoothstep(fade.x*.7,fade.y*.9,d));
  c=mix(c, c*1.28+vec3(.09,.08,.055)*dot(c,vec3(.5))+vec3(.012), clamp(rim*edge,0.,1.));
  float lum=dot(c,vec3(.27,.66,.07));
  c=max(mix(vec3(lum),c,sat),0.);
  c*=vec3(1.+warm*.16,1.+warm*.025,1.-warm*.17)*bright;
  float blot=fb(fc*.0065)-.5, blot2=fb(fc*.022+13.)-.5;
  c*=1.+(blot*.2+blot2*.09)*wash;
  float g=(vn(fc*.85)-.5)*.55+(vn(fc*.33+5.)-.5)*.35+(h21(floor(fc))-.5)*.25;
  float fib=smoothstep(.76,.95,vn(vec2(fc.x*.055+vn(fc*.03)*5.,fc.y*.5)))*.6;
  c*=1.+(g*.2+fib*.075)*grain;
  c+=vec3(.012,.01,.006)*grain*(g+.5);
  vec2 q=vUv-.5; c*=mix(vec3(1.),vec3(.66,.58,.52),smoothstep(.28,.78,length(q*vec2(1.,.95)))*vig);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
