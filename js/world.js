// Sky, sea, island, forest, clouds, magic dust and characters.
import * as THREE from 'three';

export const G = { time: { value: 0 }, night: { value: 0 } };
export const Q = { lo: { value: 0 }, big: false }; // lo: lighter shading for slower headsets
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const SUN = V(-0.622, 0.740, 0.256).normalize(); // the same sun that lit the baked island and clouds
const SUN_AZ = Math.atan2(SUN.z, SUN.x), v3 = v => `vec3(${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)})`;
export const MOON = V(-0.42, 0.40, -0.80).normalize();
const UA = navigator.userAgent, PHONE = matchMedia('(pointer:coarse)').matches && !/OculusBrowser|Quest/.test(UA);

const loader = new THREE.TextureLoader();
export const manager = loader.manager;
export function tex(name, { srgb = true, repeat = true, aniso = 8, mip = true } = {}) {
  const t = loader.load('tex/' + name + '?v=2612280834');
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso;
  if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
}
const _t = {}; export const once = (n, o) => _t[n] || (_t[n] = tex(n, o));
const tN = () => once('waternormals.jpg', { srgb: false });

/* ------------------------------------------------------------------ haze
   Distance haze takes the colour of the real horizon behind it. */
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
 varying float vFogDepth; varying vec3 vFogW;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
 vFogDepth = -mvPosition.z; vFogW = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
#endif`;
const HAZE = `
vec3 haze(vec3 d, vec3 far, float night){
  vec2 h = normalize(d.xz + 1e-5); float s = dot(h, vec2(${Math.cos(SUN_AZ).toFixed(5)}, ${Math.sin(SUN_AZ).toFixed(5)}))*.5+.5; s*=s;
  return mix(vec3(.700,.815,.915)+vec3(.150,.085,.025)*s, far, night);
}`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW; uniform float fogDensity;
 ${HAZE}
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 float fogD = length(vFogW) * fogDensity; float fogFactor = 1.0 - exp(-fogD*sqrt(fogD));
 float isNight = step(fogColor.r, .4);
 gl_FragColor.rgb = mix(gl_FragColor.rgb, haze(vFogW, fogColor, isNight), fogFactor);
#endif`;
export const FOG_DAY = new THREE.Color().setRGB(0.76, 0.85, 0.92, THREE.SRGBColorSpace);
export const FOG_NIGHT = new THREE.Color().setRGB(0.17, 0.155, 0.235, THREE.SRGBColorSpace);
const DAYLIGHT = `
const vec3 SUN=${v3(SUN)}; const vec3 SUNC=vec3(3.15,2.86,2.42); const vec3 SKYC=vec3(.40,.56,.82);
float vh(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); } float vn2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(vh(i),vh(i+vec2(1.,0.)),f.x),mix(vh(i+vec2(0.,1.)),vh(i+1.),f.x),f.y); }
float cloudShade(sampler2D n, vec2 p, float t){ p+=vec2(t*2.6,t*.9)+4000.; float a=vn2(p/230.)*.58+vn2(p/97.)*.27+vn2(p/43.)*.15; return mix(.48,1.,smoothstep(.36,.56,a)); }
`;

/* ------------------------------------------------------------------- sky
   A real photographed sky (Poly Haven, CC0), graded for the tropics. */
const tSky = tex(PHONE ? 'sky_s.jpg' : 'sky.jpg', { srgb: false, mip: false, aniso: 1 }); tSky.wrapT = THREE.ClampToEdgeWrapping;
const SKY_GLSL = `
uniform sampler2D tSky; uniform float uNight; uniform float uTime;
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 skyDay(vec3 d){ float u=fract((atan(d.z,d.x)-(${SUN_AZ.toFixed(5)}))/6.2831853+.5935); return texture2D(tSky, vec2(u, acos(clamp(d.y,-1.,1.))/3.14159265/.535065)).rgb; }
float stars(vec3 d, float dens){ vec3 p=d*150.; vec3 c=floor(p); float r=h31(c); if(r<dens) return 0.; vec3 o=vec3(h31(c+7.1),h31(c+3.7),h31(c+9.2))*.6+.2;
  float q=length(fract(p)-o); return smoothstep(.16,.0,q)*(.45+.55*sin(uTime*(1.+3.*h31(c+1.3))+r*90.))*(.35+.65*h31(c+5.5)); }
vec3 skyNight(vec3 d, float detail){ float h=max(d.y,0.);
  vec3 c=mix(vec3(.17,.155,.235), vec3(.020,.032,.098), pow(clamp(h*1.5,0.,1.),.55)); c+=vec3(.20,.10,.03)*exp(-h*13.);
  vec3 m=${v3(MOON)}; float a=acos(clamp(dot(d,m),-1.,1.));
  c+=vec3(.42,.46,.60)*exp(-a*7.)*.55+vec3(.5,.55,.7)*exp(-a*28.)*.5;
  if(detail>.5){ c+=vec3(.9,.95,1.)*stars(d,.972)*smoothstep(.02,.25,h);
   vec3 ax=normalize(cross(m,vec3(0.,1.,0.))), ay=cross(ax,m); vec2 q=vec2(dot(d,ax),dot(d,ay))/.046; float r=length(q);
   if(r<1.05&&dot(d,m)>0.){ float k=.86; k-=.20*smoothstep(.5,.15,length(q-vec2(-.25,.3))); k-=.16*smoothstep(.42,.1,length(q-vec2(.3,.1))); k-=.13*smoothstep(.35,.1,length(q-vec2(-.05,-.35))); k-=.12*smoothstep(.3,.05,length(q-vec2(.42,.48)));
    c=mix(c, vec3(1.,.97,.88)*k*1.12, smoothstep(1.03,.96,r)); } }
  return c; }
vec3 skyCol(vec3 d, float detail){ if(uNight<.01) return skyDay(d); if(uNight>.99) return skyNight(d,detail); return mix(skyDay(d),skyNight(d,detail),uNight); }
`;
export function makeSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(4000, 64, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { tSky: { value: tSky }, uNight: G.night, uTime: G.time },
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; gl_Position.z=p.w*.99999; }`,
    fragmentShader: SKY_GLSL + `varying vec3 vD; void main(){ gl_FragColor=vec4(skyCol(normalize(vD),1.),1.); }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10; return m;
}
/** Reflections for the gold: the same sky, lifted to HDR so the sun really glints. */
export function makeEnv(renderer, night) {
  const sc = new THREE.Scene();
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { tSky: { value: tSky }, uNight: { value: night }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: SKY_GLSL + `varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 e=d; if(e.y<0.) e.y=-e.y*.6;
      vec3 c=pow(skyCol(normalize(e),0.),vec3(2.2)); float dn=smoothstep(.02,-.35,d.y);
      if(uNight<.5){ c*=1.25; c=mix(c,vec3(.045,.17,.26)+c*.12,dn); c+=vec3(34.,30.,24.)*smoothstep(.972,.996,dot(d,${v3(SUN)})); }
      else { c*=mix(1.,.45,dn)*2.6; c+=vec3(9.,10.,13.)*smoothstep(.985,.997,dot(d,${v3(MOON)})); c+=vec3(.32,.17,.06)*smoothstep(.25,-.2,d.y); }
      gl_FragColor=vec4(c,1.); }`,
  })));
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(sc, 0.0, 0.1, 100); p.dispose(); return rt.texture;
}

/* ----------------------------------------------------------------- water
   You look down through it: sand and coral on the sea floor, dimmed and tinted by depth. */
export function makeWater(tDepth) {
  const geo = new THREE.RingGeometry(0.01, 3900, 72, 28); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position; // pack rings near the viewer
  for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)) / 3900, k = r > 0 ? (r * r * r) / r : 0; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    fog: false, toneMapped: false, transparent: true,
    uniforms: { tSky: { value: tSky }, uNight: G.night, uTime: G.time, tN: { value: tN() }, tReef: { value: once('reef.jpg') }, tDepth: { value: tDepth }, uIsle: { value: 1 }, uLo: Q.lo },
    vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: SKY_GLSL + HAZE + DAYLIGHT + `varying vec3 vW; uniform sampler2D tN,tDepth,tReef; uniform float uIsle,uLo;
    float depthAt(vec2 p){ vec2 uv=(p+750.)/1500.; vec2 q=abs(uv-.5); return max(mix(24.,24.-texture2D(tDepth,clamp(uv,0.,1.)).r*32.,smoothstep(.5,.42,max(q.x,q.y))),0.); }
    void main(){ vec3 tc=cameraPosition-vW; float dist=length(tc); vec3 v=tc/dist; vec2 p=vW.xz; float t=uTime;
      vec3 n1=texture2D(tN,p/11.+vec2(t*.021,t*.033)).xyz, n2=texture2D(tN,p.yx/37.-vec2(t*.013,-t*.010)).xyz, n3=texture2D(tN,p/143.+vec2(-t*.005,t*.004)).xyz;
      vec3 n=(n1+n2*1.4+n3*1.1)/3.5*2.-1.; float k=mix(.55,.13,smoothstep(15.,1100.,dist)); vec3 N=normalize(vec3(n.x*k,1.,n.y*k));
      float F=.02+.98*pow(1.-max(dot(N,v),0.),5.); F=min(F,.86); vec3 r=reflect(-v,N); r.y=abs(r.y)+.02; r=normalize(r); vec3 sky=skyCol(r,0.);
      vec3 c; float al=1.;
      if(uNight>.5||uIsle<.5){ vec3 body=vec3(.030,.046,.085)*(.8+.22*n.x); c=mix(body,sky,F); c+=vec3(.55,.6,.72)*pow(max(dot(r,${v3(MOON)}),0.),260.)*.9; c+=vec3(.55,.30,.10)*pow(max(n.x*.5+.62,0.),6.)*smoothstep(700.,60.,dist)*.35; }
      else {
        float dp=depthAt(p); vec2 q=p-v.xz/max(v.y,.72)*min(dp,9.)*.7; float d2=max(depthAt(q),dp*.6); q+=n.xy*min(d2,4.)*.55;
        float pat=textureLod(tN,q/310.,3.).r+textureLod(tN,q/97.,3.).g; float dtl=smoothstep(900.,150.,dist);
        vec3 coral=texture2D(tReef,q/38.).rgb; if(uLo<.5) coral=mix(coral,texture2D(tReef,q.yx/61.+.4).rgb,smoothstep(.94,1.06,pat)); vec3 sand=vec3(.66,.58,.43);
        vec3 bed=mix(sand,coral,smoothstep(.93,1.05,pat+.05*smoothstep(1.,3.,d2)-.10*smoothstep(3.,.4,d2)*step(.0,1.))); bed=mix(bed,bed*vec3(.52,.55,.50),smoothstep(6.,16.,d2)*.6);
        float ca=1.32; if(uLo<.5) ca=texture2D(tN,q/6.3+vec2(t*.05,t*.02)).r+texture2D(tN,q.yx/5.1-vec2(t*.03,t*.045)).g; ca=pow(clamp(1.-abs(ca-1.)*3.2,0.,1.),3.); bed*=1.+ca*.75*dtl*smoothstep(.15,1.2,d2)*exp(-d2*.22);
        vec3 body=bed*2.1*exp(-d2*vec3(.62,.115,.080))+vec3(.004,.105,.215)*(1.-exp(-d2*vec3(.10,.115,.135)));
        float sh=cloudShade(tN,p,t); body*=mix(.62,1.,sh)*(.93+.35*n.x*k*2.); body=pow(body/(body*.30+.92),vec3(.4545));
        c=mix(body,sky,F);
        float sp=max(dot(normalize(reflect(-v,normalize(vec3(n.x*k*1.25,1.,n.y*k*1.25)))),SUN),0.); c+=vec3(1.,.96,.86)*(pow(sp,420.)*2.2+pow(sp,60.)*.16)*sh;
        // surf: lace that breaks on the beach and along the reef
        float lace=texture2D(tN,p/7.3+vec2(t*.012,0.)).r+texture2D(tN,p.yx/4.7-vec2(0.,t*.016)).g; float w=n3.x+n2.y-1.;
        float a=sin(dp*2.6+t*.8+w*5.); float fo=smoothstep(.55,1.,a)*smoothstep(1.9,.35,dp)*smoothstep(.86,1.10,lace)*.95; fo=max(fo,smoothstep(.40,.02,dp+w*.22)*smoothstep(.74,1.0,lace+.12));
        c=mix(c,vec3(.98,.995,1.),clamp(fo,0.,1.)*mix(.75,1.,sh)); float cap=smoothstep(1.20,1.34,lace+n3.x*.28)*smoothstep(9.,20.,dp)*smoothstep(700.,60.,dist)*.4; c=mix(c,vec3(.96),cap);
        al=mix(.45,1.,smoothstep(.02,.55,dp)); al=max(max(al,fo),F); al*=smoothstep(0.,.05,dp+.02);
      }
      vec3 hz=uNight>.5||uIsle<.5?skyCol(normalize(vec3(-v.x,.006,-v.z)),0.):haze(-v,vec3(0.),0.); float fd=dist*${'.00062'}; float f=1.-exp(-fd*sqrt(fd)); c=mix(c,hz,f); al=mix(al,1.,f*step(.001,al));
      gl_FragColor=vec4(c,al); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 1; return m;
}

/* ---------------------------------------------------------------- island
   Shape carved by a rain-and-river erosion simulation; light and forest shade baked from it. */
export class Island {
  constructor(d) {
    const b = Uint8Array.from(atob(d.h), c => c.charCodeAt(0)); this.h = new Int16Array(b.buffer); this.n = d.n; this.w = d.w; this.u = d.u; this.fall = d.fall;
    const t = Uint8Array.from(atob(d.t), c => c.charCodeAt(0)), q = new Int16Array(t.buffer); this.trees = [];
    for (let i = 0; i < q.length; i += 8) this.trees.push({ x: q[i] / 20, y: q[i + 1] / 50, z: q[i + 2] / 20, s: q[i + 3] / 1000, ty: q[i + 4], sh: q[i + 5] / 255, ao: q[i + 6] / 255, hue: q[i + 7] / 255, r: (i * .6180339 * 3.7) % 6.2831853 });
    this.group = new THREE.Group(); this.build();
  }
  height(x, z) {
    const n = this.n, u = (x + this.w / 2) / this.w * (n - 1), v = (z + this.w / 2) / this.w * (n - 1);
    if (u < 0 || v < 0 || u >= n - 1 || v >= n - 1) return -40;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, h = this.h, k = j * n + i;
    return (h[k] * (1 - a) * (1 - b) + h[k + 1] * a * (1 - b) + h[k + n] * (1 - a) * b + h[k + n + 1] * a * b) / this.u;
  }
  build() {
    const { n, w, h, u } = this, C = Q.big ? 5 : 10, step = (n - 1) / C, st = w / (n - 1);
    const mat = this.mat = new THREE.ShaderMaterial({
      fog: true, uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader: `uniform float uLo; uniform sampler2D tCan,tCliff,tCanN,tCliffN,tGrass,tLight,tNorm,tSplat,tN; uniform float uTime; varying vec3 vW;
      #include <common>
      #include <fog_pars_fragment>
      ${DAYLIGHT}
      void main(){ vec2 p=vW.xz, uv=(p+750.)/1500.; vec3 N=normalize(texture2D(tNorm,uv).xyz*2.-1.), L=texture2D(tLight,uv).rgb, S=texture2D(tSplat,uv).rgb; float dist=length(cameraPosition-vW);
        float mac=texture2D(tGrass,p/330.).g*2.2, mid=texture2D(tGrass,p.yx/57.).g*2.2;
        // forest canopy, photographed from above, broken up at two scales
        vec3 c1=texture2D(tCan,p/88.).rgb, c2=c1; if(uLo<.5) c2=texture2D(tCan,vec2(p.x*.6-p.y*.8,p.x*.8+p.y*.6)/57.+.37).rgb; vec3 can=mix(c1,c2,smoothstep(.62,.95,mid)); can*=mix(vec3(.80,.94,.90),vec3(1.40,1.16,.86),S.r);
        vec3 fl=texture2D(tGrass,p/3.7).rgb; can=mix(can,fl*vec3(.72,.62,.55)*(.5+.5*L.b),smoothstep(95.,35.,dist));
        // grassy slopes and ridges
        vec3 g1=texture2D(tGrass,p/6.5).rgb,g2=texture2D(tGrass,p.yx/41.).rgb; vec3 gr=mix(vec3(.085,.150,.030),vec3(.235,.235,.070),S.r); gr*=.42+1.45*mix(dot(g1,vec3(1.2,3.2,1.)),1.,smoothstep(40.,500.,dist)*.6)*dot(g2,vec3(.8,2.4,.8)); gr=mix(gr,fl*vec3(1.15,1.08,.85),smoothstep(70.,20.,dist)*.8);
        // basalt cliffs with ledges, rust stains and moss
        vec3 an=abs(N); float bx=smoothstep(.36,.64,an.x/(an.x+an.z+1e-4)); vec2 qa=vec2(p.x,-vW.y), qb=vec2(p.y+31.,-vW.y);
        vec3 r1,r2,r3=vec3(.12); vec2 na; if(uLo>.5){ vec2 q0=bx>.5?qb:qa; r1=texture2D(tCliff,q0/64.).rgb; r2=texture2D(tCliff,q0/213.+.3).rgb; na=texture2D(tCliffN,q0/64.).xy; }
        else { r1=mix(texture2D(tCliff,qa/64.).rgb,texture2D(tCliff,qb/64.).rgb,bx); r2=mix(texture2D(tCliff,qa/213.+.3).rgb,texture2D(tCliff,qb/213.+.3).rgb,bx); r3=mix(texture2D(tCliff,qa/13.).rgb,texture2D(tCliff,qb/13.).rgb,bx); na=mix(texture2D(tCliffN,qa/64.).xy,texture2D(tCliffN,qb/64.).xy,bx); }
        vec3 rk=r1*(.45+5.2*dot(r2,vec3(.3,.5,.2))); rk*=mix(vec3(1.),.35+r3*6.,smoothstep(130.,25.,dist)*.75);
        float moss=smoothstep(.55,1.0,mac*.62+N.y*.62+(1.-S.r)*.25-.10); rk=mix(rk,rk*vec3(.62,1.12,.42)+can*.30,moss*.8);
        float lb=dot(rk,vec3(.35,.5,.15)), lc=dot(can,vec3(.35,.5,.15));
        float R=smoothstep(.30,.70,S.b+(lb*4.-.45)*.22+(mac-.8)*.18); R*=smoothstep(.95,.84,N.y+(mid-.8)*.10); R=max(R,smoothstep(.62,.46,N.y)); float Gm=smoothstep(.35,.68,S.g+(mid-.8)*.35);
        vec3 a=mix(mix(can,gr,Gm),rk,R);
        float hs=vW.y+(mac-.8)*2.2+(mid-.8)*.8, sa=smoothstep(3.6,2.1,hs)*(1.-R)*smoothstep(.72,.86,N.y);
        vec3 sd=vec3(.66,.575,.43)*(.84+.42*fl.r+.10*sin(dot(p,vec2(1.9,1.2))+mid*9.)); sd=mix(sd,vec3(.36,.30,.215),smoothstep(1.0,.15,vW.y+(mid-.8)*.7)*.85); a=mix(a,sd,sa);
        // relief baked from the photographs
        float far=smoothstep(1100.,250.,dist); na=na*2.-1.; vec3 T=mix(vec3(1.,0.,0.),vec3(0.,0.,1.),bx); vec2 nc=vec2(0.); if(uLo<.5) nc=texture2D(tCanN,p/88.).xy*2.-1.;
        N=normalize(N+(T*na.x-vec3(0.,1.,0.)*na.y)*1.15*R*far+vec3(nc.x,0.,nc.y)*.9*(1.-R)*(1.-Gm*.6)*(1.-sa)*far*smoothstep(35.,95.,dist));
        float nl=max(dot(N,SUN),0.), cs=cloudShade(tN,p,uTime); float ao=mix(L.b,1.,.30)*mix(1.,.62+.95*min(lc*5.,1.),(1.-R)*(1.-Gm)*(1.-sa)*smoothstep(35.,95.,dist));
        vec3 li=SUNC*nl*L.g*cs + mix(vec3(.34,.33,.27),SKYC*1.12,N.y*.5+.5)*ao*1.2 + vec3(.42,.38,.30)*ao*max(dot(N,-SUN)*.5+.35,0.);
        gl_FragColor=vec4(a*li,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    });
    Object.assign(mat.uniforms, { uTime: G.time, uLo: Q.lo, tCan: { value: once('canopy.jpg') }, tCliff: { value: once('cliff.jpg') }, tCanN: { value: once('canopy_n.jpg', { srgb: false }) }, tCliffN: { value: once('cliff_n.jpg', { srgb: false }) }, tGrass: { value: once('grass.jpg') }, tLight: { value: tex('tlight.jpg', { srgb: false, repeat: false }) }, tNorm: { value: tex('tnorm.jpg', { srgb: false, repeat: false }) }, tSplat: { value: tex('tsplat.jpg', { srgb: false, repeat: false }) }, tN: { value: tN() } });
    this.chunks = [];
    for (let cy = 0; cy < C; cy++) for (let cx = 0; cx < C; cx++) {
      const pos = [], N = step + 1, at = (i, j) => h[(cy * step + j) * n + cx * step + i] / u; let mx = -99;
      for (let j = 0; j <= step; j++) for (let i = 0; i <= step; i++) { const y = at(i, j); mx = Math.max(mx, y); pos.push((cx * step + i) * st - w / 2, y, (cy * step + j) * st - w / 2); }
      if (mx < -.8) continue;
      const ring = []; for (let i = 0; i < step; i++) ring.push([i, 0]); for (let j = 0; j < step; j++) ring.push([step, j]); for (let i = step; i > 0; i--) ring.push([i, step]); for (let j = step; j > 0; j--) ring.push([0, j]);
      const b0 = pos.length / 3; ring.forEach(([i, j]) => { const k = (j * N + i) * 3; pos.push(pos[k], pos[k + 1] - 7, pos[k + 2]); });
      const pa = new THREE.Float32BufferAttribute(pos, 3), lod = [1, 2, 5].map(s => {
        const idx = [], Y = k => pos[k * 3 + 1];
        for (let j = 0; j < step; j += s) for (let i = 0; i < step; i += s) { const a = j * N + i, b = a + s, c = a + s * N, d = c + s; if (Math.max(Y(a), Y(b), Y(c), Y(d)) < -1.6) continue; if (Math.abs(Y(a) - Y(d)) < Math.abs(Y(b) - Y(c))) idx.push(a, c, d, a, d, b); else idx.push(a, c, b, b, c, d); }
        const M = ring.length; for (let k = 0; k < M; k += s) { const e = (k + s) % M, A = ring[k][1] * N + ring[k][0], B = ring[e][1] * N + ring[e][0]; if (Math.max(Y(A), Y(B)) < 0) continue; idx.push(A, B, b0 + k, B, b0 + e, b0 + k); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setIndex(idx); g.computeBoundingSphere(); return g; });
      const m = new THREE.Mesh(lod[1], mat); m.matrixAutoUpdate = false; m.userData = { lod, c: lod[0].boundingSphere.center }; this.group.add(m); this.chunks.push(m);
    }
  }
  lod(cam, near, far) { for (const m of this.chunks) { const d = m.userData.c.distanceTo(cam); m.geometry = m.userData.lod[d < near ? 0 : d < far ? 1 : 2]; } }
  /** Close-up ground that can receive real-time shadows around a landing place. */
  patch(x, z, R, kind) {
    const rg = new THREE.RingGeometry(0, R, 56, 24); rg.rotateX(-Math.PI / 2);
    const p = rg.attributes.position, c = [], uv = [], k = kind === 'sand' ? 2.6 : 3.4;
    for (let i = 0; i < p.count; i++) { const px = p.getX(i), pz = p.getZ(i), r = Math.hypot(px, pz) / R; p.setY(i, this.height(x + px, z + pz) + .035 + .10 * r * r); c.push(1, 1, 1, r > .98 ? 0 : 1 - THREE.MathUtils.smoothstep(r, .60, 1)); uv.push((x + px) / k, (z + pz) / k); }
    rg.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: .95, envMapIntensity: .5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    if (kind === 'sand') { m.map = sandTex(); m.color.set('#ffffff'); } else { m.map = once('grass.jpg'); m.color.setRGB(1.05, 1.0, .82); m.bumpMap = m.map; m.bumpScale = 1.5; }
    const o = new THREE.Mesh(rg, m); o.position.set(x, 0, z); o.receiveShadow = true; o.renderOrder = 0; this.group.add(o); return o;
  }
}
let _sand; function sandTex() {
  if (_sand) return _sand; const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), d = x.createImageData(512, 512); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const T = 6.28318 / 512; for (let i = 0; i < 512 * 512; i++) { const u = i % 512, v = i / 512 | 0; const rip = Math.sin(v * T * 14 + 2.2 * Math.sin(u * T * 2) + 1.2 * Math.sin(u * T * 5 + v * T * 3)) * 9 + Math.sin(u * T * 3 + v * T * 2) * 5; const n = (r() - .5) * 38 + rip; d.data[i * 4] = 205 + n; d.data[i * 4 + 1] = 184 + n * .95; d.data[i * 4 + 2] = 148 + n * .85; d.data[i * 4 + 3] = 255; }
  x.putImageData(d, 0, 0); _sand = new THREE.CanvasTexture(c); _sand.colorSpace = THREE.SRGBColorSpace; _sand.wrapS = _sand.wrapT = THREE.RepeatWrapping; _sand.anisotropy = 8; return _sand;
}

/* ---------------------------------------------------------------- forest
   Fifteen modelled plants. Close ones are full models; each one is also photographed
   from sixteen angles when the game loads, and those pictures stand in far away. */
const LEAFLIT = DAYLIGHT + `
vec3 leafLit(vec3 a, vec3 N, vec3 Vw, float sh, float ao, float up){ float d=dot(N,SUN), nl=clamp((d+.22)/1.22,0.,1.); float tr=pow(max(dot(-Vw,SUN),0.),3.)*.55+max(-d,0.)*.22; float lo=mix(.30,1.,smoothstep(.0,.62,up));
  sh=mix(.10,1.,sh); ao=mix(ao,1.,.35); return a*(SUNC*(nl+tr*vec3(.95,1.,.40))*sh*mix(.45,1.,lo) + mix(vec3(.34,.38,.24),SKYC*1.1,N.y*.5+.5)*1.75*ao*mix(.35,1.,lo)); }
vec3 hue(float h){ return mix(vec3(.40,.60,.46),vec3(.92,.90,.50),h*h*.75+h*.25); }`;
export class Jungle {
  constructor(renderer, isle, src, tLeaf, near, hq) {
    this.t = isle.trees; this.near = near; this.group = new THREE.Group(); this.c = V(1e9, 0, 0); this.uC = { value: V(1e9, 0, 0) }; const K = this.K = 15, bark = once('bark.jpg'); tLeaf.anisotropy = 4;
    const geo = []; for (let i = 0; i < K; i++) { const f = n => { const o = src.getObjectByName(n); return o ? (o.geometry || o.children[0].geometry) : null; }; geo.push([f(`S${i}T`), f(`S${i}L`)]); }
    // bounding ball of every plant
    this.B = geo.map(g => { const b = new THREE.Box3(); g.forEach(q => { if (q) { q.computeBoundingBox(); b.union(q.boundingBox); } }); b.min.y = Math.max(b.min.y, -.1); const c = b.getCenter(V()); let r = 0; g.forEach(q => { if (!q) return; const p = q.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > -.2) r = Math.max(r, Math.hypot(p.getX(i) - c.x, p.getY(i) - c.y, p.getZ(i) - c.z)); }); return new THREE.Vector4(c.x, c.y, c.z, r * 1.01); });
    this.bake(renderer, geo, tLeaf, bark, hq ? 192 : 128); this.makeFar(hq); this.makeNear(geo, tLeaf, bark);
  }
  bake(renderer, geo, tLeaf, bark, S) {
    const K = this.K, mk = () => { const r = new THREE.WebGLRenderTarget(S * 16, S * K, { colorSpace: THREE.NoColorSpace, depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter }); return r; }; this.A = mk(); this.Nm = mk();
    const mat = m => new THREE.ShaderMaterial({ side: 2, toneMapped: false, vertexColors: true, uniforms: { tM: { value: null }, uL: { value: 0 }, uMode: { value: m } }, vertexShader: 'varying vec2 vU; varying vec3 vN,vC; void main(){ vU=uv; vN=normal; vC=color.rgb; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform sampler2D tM; uniform float uL,uMode; varying vec2 vU; varying vec3 vN,vC; void main(){ vec4 t=texture2D(tM,vU); if(uL>.5&&t.a<.42) discard; vec3 c=t.rgb*vC*(uL>.5?vec3(1.):vec3(.95,.93,.92)); gl_FragColor=uMode>.5?vec4(normalize(vN)*.5+.5,1.):vec4(sqrt(c),1.); }' });
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 400), old = renderer.getRenderTarget(), ac = renderer.autoClear, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.autoClear = false;
    [[this.A, 0], [this.Nm, 1]].forEach(([rt, mode]) => {
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `void main(){ gl_FragColor=vec4(${mode ? '.5,.8,.5' : '.34,.42,.20'},0.); }` })); bg.frustumCulled = false; bg.renderOrder = -1; sc.add(bg); // edges fade into leaf colour, not black
      renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear();
      geo.forEach((g, i) => { const ms = g.map((q, l) => { if (!q) return null; const m = mat(mode); m.uniforms.tM.value = l ? tLeaf : bark; m.uniforms.uL.value = l; const o = new THREE.Mesh(q, m); o.frustumCulled = false; sc.add(o); return o; }); const b = this.B[i], R = b.w; Object.assign(cam, { left: -R, right: R, top: R, bottom: -R }); cam.updateProjectionMatrix();
        for (let e = 0; e < 2; e++) for (let a = 0; a < 8; a++) { const el = e ? .87 : .12, az = a * Math.PI / 4; cam.position.set(b.x + Math.cos(az) * Math.cos(el) * 150, b.y + Math.sin(el) * 150, b.z + Math.sin(az) * Math.cos(el) * 150); cam.lookAt(b.x, b.y, b.z); rt.viewport.set((e * 8 + a) * S, i * S, S, S); rt.scissor.copy(rt.viewport); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(sc, cam); }
        ms.forEach(o => { if (o) { sc.remove(o); o.material.dispose(); } }); });
      sc.remove(bg); rt.scissorTest = false; rt.viewport.set(0, 0, S * 16, S * K);
      const t = rt.texture; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; renderer.setRenderTarget(rt); renderer.initRenderTarget?.(rt);
    });
    // build the smaller copies used far away
    const g = renderer.getContext(); for (const rt of [this.A, this.Nm]) { const p = renderer.properties.get(rt.texture); g.bindTexture(g.TEXTURE_2D, p.__webglTexture); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LEVEL, 5); g.generateMipmap(g.TEXTURE_2D); g.bindTexture(g.TEXTURE_2D, null); } renderer.state.reset?.(); renderer.resetState();
    renderer.setRenderTarget(old); renderer.autoClear = ac; renderer.setClearColor(cc, ca);
  }
  makeFar(hq) {
    const n = this.t.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n); this.t.forEach((t, i) => { a.set([t.x, t.y, t.z, t.s], i * 4); b.set([t.ty, t.sh, t.ao, t.r], i * 4); c[i] = t.hue; });
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('iH', new THREE.InstancedBufferAttribute(c, 1)); g.instanceCount = n;
    this.far = new THREE.Mesh(g, new THREE.ShaderMaterial({
      fog: true, side: 2, defines: hq ? { BLEND: 1 } : {}, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tA: { value: this.A.texture }, tB: { value: this.Nm.texture }, tN: { value: tN() }, uTime: G.time, uC: this.uC, uR: { value: this.near }, uB: { value: this.B } },
      vertexShader: `attribute vec4 iP,iQ; attribute float iH; uniform vec4 uB[${this.K}]; uniform vec3 uC; uniform float uR,uTime; uniform sampler2D tN; varying vec2 vA,vB; varying float vM,vS,vO,vR,vUp,vPx; varying vec3 vV,vH;
      #include <fog_pars_vertex>
      ${LEAFLIT}
      void main(){ int k=int(iQ.x+.5); vec4 b=uB[k]; float cr=cos(iQ.w), sr=sin(iQ.w); vec3 o=vec3(b.x*cr+b.z*sr,b.y,-b.x*sr+b.z*cr)*iP.w; vec3 c=iP.xyz+o; float R=b.w*iP.w; vec3 to=cameraPosition-c; float d=length(to); vec3 f=to/d;
        float el=asin(clamp(f.y,-1.,1.)); float hi=step(.46+.10*(iH-.5),el); vec3 F=normalize(vec3(normalize(f.xz)*cos(clamp(el,-.1,1.15)),sin(clamp(el,-.1,1.15))).xzy); vec3 X=normalize(vec3(F.z,0.,-F.x)), Y=cross(F,X); vec3 w=c+(X*position.x+Y*position.y)*R;
        if(distance(uC,iP.xyz)<uR) w=vec3(0.,-1e4,0.);
        float az=(atan(f.z,f.x)+iQ.w)/6.2831853*8.; az=mod(az+16.,8.); float a0=floor(az), a1=mod(a0+1.,8.); float m=az-a0;
        #ifdef BLEND
        vM=smoothstep(.25,.75,m);
        #else
        if(m>.5) a0=a1; vM=0.;
        #endif
        vec2 u=(position.xy*.985+1.)*.5; vA=vec2((a0+hi*8.+u.x)/16.,(float(k)+u.y)/${this.K}.); vB=vec2((a1+hi*8.+u.x)/16.,vA.y);
        vPx=d/R; vR=iQ.w; vUp=clamp((w.y-iP.y)/((b.y+b.w*.55)*iP.w),0.,1.); vS=iQ.y*cloudShade(tN,iP.xz,uTime); vO=iQ.z; vH=hue(iH); vV=f;
        vec4 mvPosition=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mvPosition; vec4 q=projectionMatrix*viewMatrix*vec4(w+f*R*.55,1.); gl_Position.z=q.z/q.w*gl_Position.w;
        #include <fog_vertex>
      }`,
      fragmentShader: `uniform sampler2D tA,tB; varying vec2 vA,vB; varying float vM,vS,vO,vR,vUp,vPx; varying vec3 vV,vH;
      #include <common>
      #include <fog_pars_fragment>
      ${LEAFLIT}
      void main(){ vec4 c=texture2D(tA,vA);
        #ifdef BLEND
        c=mix(c,texture2D(tA,vB),vM);
        #endif
        float cut=mix(.46,.20,smoothstep(12.,90.,vPx)); if(c.a<cut) discard; vec3 n=texture2D(tB,vA).xyz;
        #ifdef BLEND
        n=mix(n,texture2D(tB,vB).xyz,vM);
        #endif
        n=n*2.-1.; float cr=cos(vR),sr=sin(vR); n=normalize(vec3(n.x*cr+n.z*sr,n.y,-n.x*sr+n.z*cr)); vec3 a=c.rgb*c.rgb*vH*1.12;
        gl_FragColor=vec4(leafLit(a,n,vV,vS,vO,vUp),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    })); this.far.frustumCulled = false; this.group.add(this.far); this.dump = r => { const w = this.A.width, h = this.A.height, b = new Uint8Array(w * h * 4); r.readRenderTargetPixels(this.A, 0, 0, w, h, b); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), d = x.createImageData(w, h); for (let j = 0; j < h; j++) d.data.set(b.subarray((h - 1 - j) * w * 4, (h - j) * w * 4), j * w * 4); x.putImageData(d, 0, 0); return c.toDataURL(); };
  }
  makeNear(geo, tLeaf, bark) {
    const mk = l => new THREE.ShaderMaterial({
      fog: true, side: l ? 2 : 0, vertexColors: true, alphaToCoverage: !!l, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tM: { value: l ? tLeaf : bark }, tN: { value: tN() }, uTime: G.time },
      vertexShader: `uniform float uTime; uniform sampler2D tN; attribute vec4 iQ; varying vec2 vU; varying vec3 vC,vNn,vV; varying vec3 vK;
      #include <fog_pars_vertex>
      ${LEAFLIT}
      void main(){ vU=uv; vec3 p=position; mat3 m=mat3(instanceMatrix); vec3 o=instanceMatrix[3].xyz; vec4 w=instanceMatrix*vec4(p,1.);
        ${l ? 'float sw=smoothstep(.5,5.,w.y-o.y+.6); w.x+=(sin(uTime*1.2+w.x*.4+w.y*.5)*.05+sin(uTime*2.9+w.z*2.1+w.y)*.018)*sw; w.y+=sin(uTime*1.7+w.z*.8)*.03*sw;' : ''}
        vNn=normalize(m*normal); vC=color.rgb*${l ? 'hue(iQ.z)*1.12' : 'vec3(.55,.60,.56)'}; vK=vec3(iQ.x*cloudShade(tN,o.xz,uTime),iQ.y,clamp((w.y-o.y)/max(iQ.w,.5),0.,1.)); w=modelMatrix*w; vV=normalize(cameraPosition-w.xyz); vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader: `uniform sampler2D tM; varying vec2 vU; varying vec3 vC,vNn,vV,vK;
      #include <common>
      #include <fog_pars_fragment>
      ${LEAFLIT}
      void main(){ vec4 t=texture2D(tM,vU); ${l ? 'float a=(t.a-.42)/max(fwidth(t.a),.0001)+.5; if(a<.02) discard;' : 'float a=1.;'}
        gl_FragColor=vec4(leafLit(t.rgb*vC,normalize(vNn),normalize(vV),vK.x,vK.y,vK.z),clamp(a,0.,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
    const M = [mk(0), mk(1)], CAP = 420; this.m = geo.map(g => { const q = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); q.setUsage(THREE.DynamicDrawUsage); return { q, o: g.map((x, l) => { if (!x) return null; const y = x.clone(); y.setAttribute('iQ', q); const i = new THREE.InstancedMesh(y, M[l], CAP); i.count = 0; i.frustumCulled = false; this.group.add(i); return i; }).filter(Boolean) }; }); this.cap = CAP;
  }
  setNear(r) { this.near = r; this.far.material.uniforms.uR.value = r; this.c.set(1e9, 0, 0); }
  update(cam) {
    if (this.c.distanceTo(cam) < 7) return; this.c.copy(cam); this.uC.value.copy(cam); const R2 = this.near ** 2, M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), p = V(0, 0, 0), s = V(1, 1, 1), n = new Array(this.K).fill(0);
    for (const t of this.t) {
      const dx = t.x - cam.x, dy = t.y - cam.y, dz = t.z - cam.z; if (dx * dx + dy * dy + dz * dz >= R2) continue; const k = t.ty, i = n[k]; if (i >= this.cap) continue; n[k]++;
      M.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(up, t.r), s.setScalar(t.s)); for (const o of this.m[k].o) o.setMatrixAt(i, M); this.m[k].q.setXYZW(i, t.sh, t.ao, t.hue, (this.B[k].y + this.B[k].w * .55) * t.s);
    }
    this.m.forEach((a, k) => { a.q.needsUpdate = true; a.o.forEach(o => { o.count = n[k]; o.visible = n[k] > 0; o.instanceMatrix.needsUpdate = true; }); });
  }
}
export function leafMaterial(map, amp = .06) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, alphaToCoverage: true });
  m.color.setRGB(1.25, 1.25, 1.05);
  m.onBeforeCompile = s => { // leaves keep their outward normals on both sides, and sway
    s.uniforms.uTime = G.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
     vec3 sw=position;
     #ifdef USE_INSTANCING
      sw+=instanceMatrix[3].xyz;
     #endif
     transformed.x+=sin(uTime*1.3+sw.x*.5+sw.y*.7)*${amp.toFixed(3)}; transformed.y+=sin(uTime*1.7+sw.z*.8)*${(amp * .6).toFixed(3)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
  };
  return m;
}

/* ---------------------------------------------------------------- clouds
   Real volumetric cumulus, ray-marched under the same sun and stored from eight sides. */
export class Clouds {
  constructor(list) {
    this.l = list; const n = list.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('iP', this.a); g.setAttribute('iQ', this.b); g.instanceCount = n; this.last = -9;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, toneMapped: false, uniforms: { tC: { value: once('cumulus.webp', { repeat: false, srgb: false, aniso: 1 }) }, uNight: G.night },
      vertexShader: `attribute vec4 iP; attribute float iQ; varying vec2 vA,vB; varying vec3 vD; varying float vM,vF;
       void main(){ vec3 c=iP.xyz; vec3 to=cameraPosition-c; float d=length(to); vec3 f=to/d; vec3 X=normalize(vec3(f.z,0.,-f.x)), Y=cross(f,X); vec3 w=c+(X*position.x+Y*position.y*.58333)*iP.w; vD=w-cameraPosition; float az=mod(atan(f.z,f.x)/6.2831853*8.+16.,8.), a0=floor(az); vM=smoothstep(.12,.88,az-a0);
       vec2 u=uv*.98+.01; vA=vec2((a0+u.x)/8.,(iQ+u.y)/5.); vB=vec2((mod(a0+1.,8.)+u.x)/8.,vA.y); vF=smoothstep(iP.w*.3,iP.w*.8,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: HAZE + `uniform sampler2D tC; uniform float uNight; varying vec2 vA,vB; varying vec3 vD; varying float vM,vF; void main(){ vec4 a=texture2D(tC,vA), b=texture2D(tC,vB); float al=mix(a.a,b.a,vM); if(al<.01) discard; vec3 c=mix(a.rgb*a.a,b.rgb*b.a,vM)/max(al,1e-3); float L=length(vD);
       if(uNight>.5) c*=vec3(.20,.24,.38); else c=mix(c,vec3(1.),.22)*vec3(1.,1.005,1.02); float fd=L*.00036; c=mix(c,haze(vD,vec3(.17,.155,.235),step(.5,uNight)),1.-exp(-fd*fd)); gl_FragColor=vec4(c,al*vF); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  update(cam, t) { if (t - this.last < .7) return; this.last = t; const s = this.l.map(c => [(c.x - cam.x) ** 2 + (c.y - cam.y) ** 2 + (c.z - cam.z) ** 2, c]).sort((a, b) => b[0] - a[0]); s.forEach(([, c], i) => { this.a.setXYZW(i, c.x, c.y, c.z, c.s); this.b.setX(i, c.k); }); this.a.needsUpdate = this.b.needsUpdate = true; }
}

/* ----------------------------------------------------------- magic dust */
export class Dust {
  constructor(n = 1500) {
    this.n = n; this.i = 0; const g = new THREE.BufferGeometry(); this.at = {}; for (const [k, s] of [['position', 3], ['vel', 3], ['born', 4], ['col', 3]]) { const a = new THREE.BufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.at[k] = a; } this.at.born.array.fill(-99);
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, uniforms: { uTime: G.time, uPx: { value: 900 } },
      vertexShader: `attribute vec3 vel,col; attribute vec4 born; uniform float uTime,uPx; varying vec4 vC; void main(){ float a=uTime-born.x; float k=a/born.y; vec3 p=position+vel*a*(1.-.35*k)+vec3(0.,-.5*born.w*a*a,0.); p+=.12*vec3(sin(a*3.+position.y*9.),cos(a*2.3+position.x*9.),sin(a*2.7+position.z*7.))*min(a,1.);
       vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; float tw=.65+.35*sin(uTime*14.+position.x*40.+position.z*31.); vC=vec4(col,(k<0.||k>1.)?0.:tw*(1.-k)*min(1.,a*9.)); gl_PointSize=clamp(born.z*uPx/max(-m.z,.05),1.5,48.); if(k<0.||k>1.) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec4 vC; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=length(q); float s=exp(-r*r*7.)+.45*exp(-abs(q.x)*14.)*exp(-abs(q.y)*3.)+.45*exp(-abs(q.y)*14.)*exp(-abs(q.x)*3.); gl_FragColor=vec4(vC.rgb*s*vC.a*smoothstep(1.,.7,r),1.); }`,
    })); this.pts.frustumCulled = false; this.pts.renderOrder = 6;
  }
  emit(x, y, z, vx, vy, vz, life, size, grav = 0, c = [1, .74, .28]) { const i = this.i, a = this.at; this.i = (i + 1) % this.n; a.position.setXYZ(i, x, y, z); a.vel.setXYZ(i, vx, vy, vz); a.born.setXYZW(i, G.time.value, life, size, grav); a.col.setXYZ(i, ...c); this.dirty = true; }
  burst(p, n, sp, life = 1.6, size = .06, grav = 1.5, cols = [[1, .74, .28], [1, .92, .6], [1, .55, .2]]) { for (let k = 0; k < n; k++) { const u = Math.random() * 2 - 1, f = Math.random() * 6.283, r = Math.sqrt(1 - u * u), s = sp * (.35 + .65 * Math.random()); this.emit(p.x, p.y, p.z, r * Math.cos(f) * s, u * s, r * Math.sin(f) * s, life * (.6 + .6 * Math.random()), size * (.6 + .8 * Math.random()), grav, cols[k % cols.length]); } }
  flush() { if (this.dirty) { for (const k in this.at) this.at[k].needsUpdate = true; this.dirty = false; } }
}
let _glow; export function glowTex() { if (_glow) return _glow; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.12, 'rgba(255,240,200,.75)'); g.addColorStop(.35, 'rgba(255,205,120,.25)'); g.addColorStop(1, 'rgba(255,170,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return _glow = new THREE.CanvasTexture(c); }
export function glow(size, color = '#ffd28a', op = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, toneMapped: false })); s.scale.setScalar(size); s.renderOrder = 5; return s; }

/* ------------------------------------------------------------ characters
   Each painted figure is pressed into a sculpted relief so it has real depth in a headset. */
export function relief(p, name, opt = {}) {
  const z = Uint8Array.from(atob(p.z), c => c.charCodeAt(0)), { nx, ny, w, h } = p, dep = opt.depth ?? .3, pos = [], uv = [], idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = z[j * (nx + 1) + i]; const x = (i / nx - .5) * w, y = (1 - j / ny) * h, d = (v === 255 ? 0 : v / 200) * Math.min(w, h) * dep; opt.flat ? pos.push(x, d, -(y - h / 2)) : pos.push(x, y, d); uv.push(i / nx, j / ny); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; if (z[a] === 255 && z[b] === 255 && z[c] === 255 && z[d] === 255) continue; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const map = tex(name + '.webp', { repeat: false }); const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: opt.glow ?? .16, roughness: .85, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, envMapIntensity: .75 });
  if (opt.tint) m.color.set(opt.tint);
  const o = new THREE.Mesh(g, m); o.castShadow = !opt.flat; o.receiveShadow = false; return o;
}
