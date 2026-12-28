// Sky, sea, island, jungle, clouds, magic dust and characters.
import * as THREE from 'three';

export const G = { time: { value: 0 }, night: { value: 0 } };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SUN = V(-0.8, 0.6, -0.36).normalize();
const SUN_AZ = Math.atan2(SUN.z, SUN.x);
export const SUN_LOW = V(Math.cos(SUN_AZ), 0.035, Math.sin(SUN_AZ)).normalize();
export const MOON = V(-0.42, 0.40, -0.80).normalize();
export { SUN };

const loader = new THREE.TextureLoader();
export const manager = loader.manager;
export function tex(name, { srgb = true, repeat = true, aniso = 8, mip = true } = {}) {
  const t = loader.load('tex/' + name);
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso;
  if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
}

/* ------------------------------------------------------------------ haze
   Distance haze takes the colour of the horizon behind it: gold towards the
   sun, violet away from it. Patched into every built-in material. */
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
 varying float vFogDepth; varying vec3 vFogW;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
 vFogDepth = -mvPosition.z; vFogW = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
#endif`;
const HAZE = `
vec3 haze(vec3 d, vec3 far, float night){
  vec2 h = normalize(d.xz + 1e-5); float s = dot(h, vec2(${Math.cos(SUN_AZ).toFixed(5)}, ${Math.sin(SUN_AZ).toFixed(5)}));
  vec3 day = mix(far, vec3(.86,.51,.36), smoothstep(-.6,.75,s)); day = mix(day, vec3(.99,.66,.33), smoothstep(.72,1.,s));
  return mix(day, far, night);
}`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW; uniform float fogDensity;
 ${HAZE}
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 float fogD = length(vFogW) * fogDensity; float fogFactor = 1.0 - exp(-fogD*fogD);
 float isNight = step(fogColor.r, .4);
 gl_FragColor.rgb = mix(gl_FragColor.rgb, haze(vFogW, fogColor, isNight), fogFactor);
#endif`;
export const FOG_DAY = new THREE.Color().setRGB(0.66, 0.47, 0.46, THREE.SRGBColorSpace);
export const FOG_NIGHT = new THREE.Color().setRGB(0.17, 0.155, 0.235, THREE.SRGBColorSpace);

/* ------------------------------------------------------------------- sky */
const tSky = tex('sky.jpg', { srgb: false, mip: false });
const SKY_GLSL = `
uniform sampler2D tSky; uniform float uNight; uniform float uTime;
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 skyDay(vec3 d){ float u=fract((atan(d.z,d.x)-(${SUN_AZ.toFixed(5)}))/6.2831853+.5); return texture2D(tSky, vec2(u, acos(clamp(d.y,-1.,1.))/3.14159265)).rgb; }
float stars(vec3 d, float dens){ vec3 p=d*150.; vec3 c=floor(p); float r=h31(c); if(r<dens) return 0.; vec3 o=vec3(h31(c+7.1),h31(c+3.7),h31(c+9.2))*.6+.2;
  float q=length(fract(p)-o); return smoothstep(.16,.0,q)*(.45+.55*sin(uTime*(1.+3.*h31(c+1.3))+r*90.))*(.35+.65*h31(c+5.5)); }
vec3 skyNight(vec3 d, float detail){ float h=max(d.y,0.);
  vec3 c=mix(vec3(.17,.155,.235), vec3(.020,.032,.098), pow(clamp(h*1.5,0.,1.),.55)); c+=vec3(.20,.10,.03)*exp(-h*13.);
  vec3 m=vec3(${MOON.x.toFixed(4)},${MOON.y.toFixed(4)},${MOON.z.toFixed(4)}); float a=acos(clamp(dot(d,m),-1.,1.));
  c+=vec3(.42,.46,.60)*exp(-a*7.)*.55+vec3(.5,.55,.7)*exp(-a*28.)*.5;
  if(detail>.5){ c+=vec3(.9,.95,1.)*stars(d,.972)*smoothstep(.02,.25,h);
   vec3 ax=normalize(cross(m,vec3(0.,1.,0.))), ay=cross(ax,m); vec2 q=vec2(dot(d,ax),dot(d,ay))/.046; float r=length(q);
   if(r<1.05&&dot(d,m)>0.){ float k=.86; k-=.20*smoothstep(.5,.15,length(q-vec2(-.25,.3))); k-=.16*smoothstep(.42,.1,length(q-vec2(.3,.1))); k-=.13*smoothstep(.35,.1,length(q-vec2(-.05,-.35))); k-=.12*smoothstep(.3,.05,length(q-vec2(.42,.48)));
    c=mix(c, vec3(1.,.97,.88)*k*1.12, smoothstep(1.03,.96,r)); } }
  return c; }
vec3 skyCol(vec3 d, float detail){ if(uNight<.01){ vec3 c=skyDay(d); if(detail>.5) c+=vec3(1.,.95,.85)*stars(d,.986)*smoothstep(.42,.9,d.y)*.7; return c; } if(uNight>.99) return skyNight(d,detail); return mix(skyDay(d),skyNight(d,detail),uNight); }
`;
export function makeSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 32), new THREE.ShaderMaterial({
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
      vec3 c=pow(skyCol(normalize(e),0.),vec3(2.2)); float dn=smoothstep(.05,-.5,d.y); c*=mix(1.,.45,dn);
      vec3 s=vec3(${SUN.x.toFixed(4)},${SUN.y.toFixed(4)},${SUN.z.toFixed(4)});
      if(uNight<.5){ c*=1.75; c+=vec3(26.,17.,8.)*smoothstep(.965,.995,dot(d,s)); c+=vec3(5.,2.6,.9)*pow(max(dot(d,normalize(vec3(s.x,.05,s.z))),0.),18.); }
      else { c*=2.6; c+=vec3(9.,10.,13.)*smoothstep(.985,.997,dot(d,vec3(${MOON.x.toFixed(4)},${MOON.y.toFixed(4)},${MOON.z.toFixed(4)}))); c+=vec3(.32,.17,.06)*smoothstep(.25,-.2,d.y); }
      gl_FragColor=vec4(c,1.); }`,
  })));
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(sc, 0.0, 0.1, 100); p.dispose(); return rt.texture;
}

/* ----------------------------------------------------------------- water */
export function makeWater(tDepth) {
  const geo = new THREE.RingGeometry(0.01, 3900, 64, 24); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position; // pack rings near the viewer
  for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)) / 3900, k = r > 0 ? (r * r * r) / r : 0; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    fog: false, toneMapped: false, transparent: true,
    uniforms: { tSky: { value: tSky }, uNight: G.night, uTime: G.time, tN: { value: tex('waternormals.jpg', { srgb: false }) }, tDepth: { value: tDepth }, uIsle: { value: 1 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: SKY_GLSL + `varying vec3 vW; uniform sampler2D tN,tDepth; uniform float uIsle;
    void main(){ vec3 tc=cameraPosition-vW; float dist=length(tc); vec3 v=tc/dist; vec2 p=vW.xz; float t=uTime;
      vec3 n=texture2D(tN,p/17.+vec2(t*.013,t*.021)).xyz+texture2D(tN,p/53.-vec2(t*.009,-t*.007)).xyz*1.3+texture2D(tN,p/173.+vec2(-t*.004,t*.003)).xyz*.9;
      n=n/3.2*2.-1.; float k=mix(.62,.16,smoothstep(20.,1500.,dist)); vec3 N=normalize(vec3(n.x*k,1.,n.y*k));
      float F=.025+.975*pow(1.-max(dot(N,v),0.),5.); vec3 r=reflect(-v,N); r.y=abs(r.y)+.015; r=normalize(r); vec3 sky=skyCol(r,0.);
      float d=-24.; vec2 uv=(p+600.)/1200.; if(uIsle>.5&&uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.) { vec2 q=abs(uv-.5); d=mix(-24.,texture2D(tDepth,uv).r*32.-24.,smoothstep(.5,.40,max(q.x,q.y))); }
      float dp=max(-d,0.);
      vec3 deep=vec3(.035,.17,.30), mid=vec3(.05,.38,.46), sh=vec3(.22,.66,.62);
      vec3 body=mix(mix(sh,mid,smoothstep(.3,4.5,dp)),deep,smoothstep(4.,17.,dp)); body*=.80+.22*n.x;
      if(uNight>.5) body=vec3(.030,.046,.085);
      vec3 c=mix(body,sky,F);
      vec3 s=uNight>.5?vec3(${MOON.x.toFixed(4)},${MOON.y.toFixed(4)},${MOON.z.toFixed(4)}):vec3(${SUN_LOW.x.toFixed(4)},.09,${SUN_LOW.z.toFixed(4)});
      c+=(uNight>.5?vec3(.55,.6,.72):vec3(1.,.72,.38))*pow(max(dot(r,normalize(s)),0.),uNight>.5?260.:110.)*.9;
      if(uNight>.5) c+=vec3(.55,.30,.10)*pow(max(n.x*.5+.62,0.),6.)*smoothstep(700.,60.,dist)*.35;
      float fo=0.; if(uIsle>.5&&dp<3.2){ float w=n.x*.9+n.y*.7; float a=sin(dp*3.1+t*.9+w*2.6); fo=smoothstep(.62,.98,a)*smoothstep(3.0,.6,dp)*.75; fo=max(fo,smoothstep(.75,.05,dp+w*.35)); }
      c=mix(c,vec3(.97,.93,.88)*(uNight>.5?.5:1.),clamp(fo,0.,1.)*.8);
      float al=uIsle>.5?mix(.55,1.,smoothstep(.1,3.4,dp)):1.; al=max(al,fo*.9); al=max(al,F);
      vec3 hz=skyCol(normalize(vec3(-v.x,.006,-v.z)),0.); float f=1.-exp(-pow(dist*.00078,2.)); c=mix(c,hz,f); al=mix(al,1.,f);
      gl_FragColor=vec4(c,al); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 1; return m;
}

/* ---------------------------------------------------------------- island */
export class Island {
  constructor(d) {
    const b = Uint8Array.from(atob(d.h), c => c.charCodeAt(0)); this.h = new Int16Array(b.buffer); this.n = d.n; this.w = d.w;
    const t = Uint8Array.from(atob(d.t), c => c.charCodeAt(0)), q = new Int16Array(t.buffer); this.trees = [];
    for (let i = 0; i < q.length; i += 8) this.trees.push({ x: q[i] / 10, y: q[i + 1] / 50, z: q[i + 2] / 10, s: q[i + 3] / 1000 * (q[i + 5] ? 1.25 : 1.6), r: q[i + 4] / 1000, ty: q[i + 5], sh: q[i + 6] / 255, ao: q[i + 7] / 255 }), this.trees.at(-1).y -= q[i + 5] ? 0 : 2.3 * this.trees.at(-1).s;
    this.group = new THREE.Group(); this.build();
  }
  height(x, z) {
    const n = this.n, u = (x + this.w / 2) / this.w * (n - 1), v = (z + this.w / 2) / this.w * (n - 1);
    if (u < 0 || v < 0 || u >= n - 1 || v >= n - 1) return -20;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, h = this.h, k = j * n + i;
    return (h[k] * (1 - a) * (1 - b) + h[k + 1] * a * (1 - b) + h[k + n] * (1 - a) * b + h[k + n + 1] * a * b) / 100;
  }
  build() {
    const { n, w, h } = this, C = 5, step = (n - 1) / C, st = w / (n - 1);
    this.tLight = tex('tlight.jpg', { srgb: false, repeat: false }); this.tNorm = tex('tnorm.jpg', { srgb: false, repeat: false });
    const mat = new THREE.ShaderMaterial({
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: `varying vec3 vW; #include <fog_pars_vertex>
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition; #include <fog_vertex>
      }`.replace(/#include/g, '\n#include'),
      fragmentShader: `uniform sampler2D tGrass,tRock,tLight,tNorm,tRockN; varying vec3 vW;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec2 uv=(vW.xz+600.)/1200.; vec3 N=normalize(texture2D(tNorm,uv).xyz*2.-1.); vec3 L=texture2D(tLight,uv).rgb; float dist=length(cameraPosition-vW);
        vec3 g1=texture2D(tGrass,vW.xz/5.5).rgb, g2=texture2D(tGrass,vW.zx/43.).rgb; vec3 g=g1*(g2*2.6+.25); g=mix(g,g2*1.15,smoothstep(60.,420.,dist)); g*=vec3(1.12,1.05,.9);
        vec3 an=abs(N); an.xz=pow(an.xz,vec2(3.)); float bx=an.x/(an.x+an.z+1e-4);
        vec3 r1=mix(texture2D(tRock,vW.xy/15.).rgb,texture2D(tRock,vW.zy/15.).rgb,bx), r2=mix(texture2D(tRock,vW.xy/71.+.3).rgb,texture2D(tRock,vW.zy/71.+.3).rgb,bx); vec3 r=r1*(r2*2.1+.30); r*=vec3(1.16,1.05,.93);
        vec2 rn=mix(texture2D(tRockN,vW.xy/15.).xy,texture2D(tRockN,vW.zy/15.).xy,bx)*2.-1.;
        float mac=texture2D(tGrass,vW.xz/210.).g; float sl=1.-N.y; float rk=smoothstep(.13,.30,sl+(mac-.35)*.35+(vW.y>140.?.12:0.));
        vec3 sd=vec3(.60,.46,.30)*(.80+.55*texture2D(tGrass,vW.xz/3.).r); sd=mix(sd,vec3(.42,.32,.21),smoothstep(.9,.0,vW.y)*step(vW.y,1.5)*.8);
        float sa=smoothstep(4.6,2.2,vW.y+(mac-.35)*4.)*(1.-smoothstep(.16,.34,sl));
        vec3 a=mix(g,r,rk); a=mix(a,sd,sa); a=mix(a,a*vec3(.62,.70,.55),L.b*.55*(1.-rk));
        N=normalize(N+vec3(rn.x*(1.-bx),rn.y*.6,rn.x*bx)*rk*.55);
        float nl=max(dot(N,vec3(${SUN.x.toFixed(4)},${SUN.y.toFixed(4)},${SUN.z.toFixed(4)})),0.);
        vec3 li=vec3(3.5,2.55,1.60)*nl*L.g + mix(vec3(.42,.30,.24),vec3(.46,.56,.80),N.y*.5+.5)*L.r*1.05;
        if(vW.y<0.) a*=mix(vec3(1.),vec3(.35,.8,.85),smoothstep(0.,-3.,vW.y));
        gl_FragColor=vec4(a*li,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    });
    Object.assign(mat.uniforms, { tGrass: { value: tex('grass.jpg') }, tRock: { value: tex('rock.jpg') }, tRockN: { value: tex('rock_n.jpg', { srgb: false }) }, tLight: { value: this.tLight }, tNorm: { value: this.tNorm } });
    this.mat = mat;
    for (let cy = 0; cy < C; cy++) for (let cx = 0; cx < C; cx++) {
      const pos = [], idx = [], N = step + 1;
      for (let j = 0; j <= step; j++) for (let i = 0; i <= step; i++) { const a = cx * step + i, b = cy * step + j; pos.push(a * st - w / 2, h[b * n + a] / 100, b * st - w / 2); }
      for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) {
        const k = j * N + i; const y = [k, k + 1, k + N, k + N + 1].map(q => pos[q * 3 + 1]); if (Math.max(...y) < -5.5) continue;
        if (Math.abs(y[0] - y[3]) < Math.abs(y[1] - y[2])) idx.push(k, k + N, k + N + 1, k, k + N + 1, k + 1); else idx.push(k, k + N, k + 1, k + 1, k + N, k + N + 1);
      }
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere();
      this.group.add(new THREE.Mesh(g, mat));
    }
  }
  /** Close-up ground that can receive real-time shadows around a landing place. */
  patch(x, z, R, kind) {
    const g = new THREE.CircleGeometry(R, 48, 0, Math.PI * 2), rg = new THREE.RingGeometry(0, R, 48, 18); rg.rotateX(-Math.PI / 2); g.dispose();
    const p = rg.attributes.position, c = [], uv = [];
    for (let i = 0; i < p.count; i++) { const px = p.getX(i), pz = p.getZ(i), r = Math.hypot(px, pz) / R; p.setY(i, this.height(x + px, z + pz) + .035); c.push(1, 1, 1, r > .98 ? 0 : 1 - THREE.MathUtils.smoothstep(r, .72, 1)); uv.push((x + px) / (kind === 'sand' ? 2.6 : 3.4), (z + pz) / (kind === 'sand' ? 2.6 : 3.4)); }
    rg.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: .95, envMapIntensity: .5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    if (kind === 'sand') { m.map = sandTex(); m.color.set('#ffffff'); } else { m.map = tex('grass.jpg'); m.color.set('#e2e6c8'); m.bumpMap = m.map; m.bumpScale = 1.5; }
    const o = new THREE.Mesh(rg, m); o.position.set(x, 0, z); o.receiveShadow = true; o.renderOrder = 0; this.group.add(o); return o;
  }
}
let _sand; function sandTex() {
  if (_sand) return _sand; const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), d = x.createImageData(512, 512); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const T = 6.28318 / 512; for (let i = 0; i < 512 * 512; i++) { const u = i % 512, v = i / 512 | 0; const rip = Math.sin(v * T * 14 + 2.2 * Math.sin(u * T * 2) + 1.2 * Math.sin(u * T * 5 + v * T * 3)) * 9 + Math.sin(u * T * 3 + v * T * 2) * 5; const n = (r() - .5) * 38 + rip; d.data[i * 4] = 214 + n; d.data[i * 4 + 1] = 184 + n * .95; d.data[i * 4 + 2] = 138 + n * .85; d.data[i * 4 + 3] = 255; }
  x.putImageData(d, 0, 0); _sand = new THREE.CanvasTexture(c); _sand.colorSpace = THREE.SRGBColorSpace; _sand.wrapS = _sand.wrapT = THREE.RepeatWrapping; _sand.anisotropy = 8; return _sand;
}

/* ---------------------------------------------------------------- jungle */
export class Jungle {
  constructor(isle, src, tLeaf, near = 95) {
    this.t = isle.trees; this.near = near; this.group = new THREE.Group(); this.c = V(1e9, 0, 0); this.uC = { value: V(1e9, 0, 0) };
    const n = this.t.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-5, -.3, 0, 5, -.3, 0, 5, 9.7, 0, -5, 9.7, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(n * 4), b = new Float32Array(n * 4); this.t.forEach((t, i) => { a.set([t.x, t.y, t.z, t.s], i * 4); b.set([t.ty, .24 + .76 * t.sh, .45 + .55 * t.ao, t.r], i * 4); });
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
    this.far = new THREE.Mesh(g, new THREE.ShaderMaterial({
      fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tT: { value: tex('trees.webp', { repeat: false, aniso: 2 }) }, uC: this.uC, uR: { value: near } },
      vertexShader: `attribute vec4 iP,iQ; varying vec2 vU; varying vec3 vL; uniform vec3 uC; uniform float uR;
      #include <fog_pars_vertex>
      void main(){ vec3 c=(modelMatrix*vec4(iP.xyz,1.)).xyz; vec3 to=cameraPosition-c; float d=length(to); vec3 f=to/d; vec3 R=normalize(vec3(f.z,0.,-f.x)); vec3 U=normalize(mix(vec3(0.,1.,0.),cross(f,R),.55));
        float fl=iQ.w>3.14?-1.:1.; float s=iP.w*(distance(uC,c)<uR?0.:1.); float cx=iQ.x>.5?-.9:-.1; vec3 w=c+(R*(position.x+cx*fl*-1.*fl)*1.+U*position.y)*s;
        vU=vec2((uv.x*fl+(fl<0.?1.:0.))*.5+iQ.x*.5,uv.y); float tint=fract(iQ.w*7.3); vec3 hue=mix(vec3(.86,1.,.72),vec3(1.16,1.04,.66),tint);
        vL=hue*(vec3(2.7,2.0,1.22)*iQ.y*(.45+.55*smoothstep(0.,9.,position.y))+vec3(.34,.44,.58)*iQ.z*(.4+.6*smoothstep(0.,8.,position.y)));
        vec4 mvPosition=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader: `uniform sampler2D tT; varying vec2 vU; varying vec3 vL;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec4 c=texture2D(tT,vU); if(c.a<.42) discard; gl_FragColor=vec4(c.rgb*vL,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    })); this.far.frustumCulled = false; this.group.add(this.far);
    const leaf = leafMaterial(tLeaf), bark = new THREE.MeshLambertMaterial({ map: tex('bark.jpg'), vertexColors: true }); bark.color.setRGB(2.5, 2.2, 1.9);
    const mk = (n, m, c) => { const o = src.getObjectByName(n), g = o.geometry || o.children[0].geometry, i = new THREE.InstancedMesh(g, m, c); i.count = 0; i.frustumCulled = false; i.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(i); return i; };
    this.m = [[mk('JungleATrunk', bark, 520), mk('JungleALeaf', leaf, 520)], [mk('PalmTrunk', bark, 170), mk('PalmLeaf', leaf, 170)]];
  }
  update(cam) {
    if (this.c.distanceTo(cam) < 9) return; this.c.copy(cam); this.uC.value.copy(cam); const R2 = this.near ** 2, M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), p = V(0, 0, 0), s = V(1, 1, 1), n = [0, 0], col = new THREE.Color();
    for (const t of this.t) {
      const dx = t.x - cam.x, dy = t.y - cam.y, dz = t.z - cam.z; if (dx * dx + dy * dy + dz * dz > R2) continue; const k = t.ty, i = n[k]; if (i >= this.m[k][0].instanceMatrix.count) continue; n[k]++;
      M.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(up, t.r), s.setScalar(t.s)); const L = .32 + .68 * t.sh, h = (t.r * 7.3) % 1; col.setRGB(L * (.92 + .22 * h), L * 1.02, L * (.80 - .1 * h));
      for (const o of this.m[k]) { o.setMatrixAt(i, M); o.setColorAt(i, col); }
    }
    this.m.forEach((a, k) => a.forEach(o => { o.count = n[k]; o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; }));
  }
}
export function leafMaterial(map, amp = .06) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, alphaToCoverage: true });
  m.color.setRGB(1.55, 1.5, 1.25);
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

/* ---------------------------------------------------------------- clouds */
export class Clouds {
  constructor(list) {
    this.l = list; const n = list.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('iP', this.a); g.setAttribute('iQ', this.b); g.instanceCount = n; this.last = -9;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, toneMapped: false, uniforms: { tC: { value: tex('clouds.webp', { repeat: false, srgb: false, aniso: 1 }) }, tSky: { value: tSky }, uNight: G.night, uTime: G.time },
      vertexShader: `attribute vec4 iP; attribute vec2 iQ; varying vec2 vU; varying vec3 vW; varying float vF;
       void main(){ vec3 c=iP.xyz; vec3 to=cameraPosition-c; float d=length(to); vec3 f=to/d; vec3 R=normalize(vec3(f.z,0.,-f.x)); vec3 U=cross(f,R); vec3 w=c+(R*position.x+U*position.y)*iP.w; vW=w; float q=iQ.x; vec2 u=uv; if(iQ.y>.5) u.x=1.-u.x; vU=(u+vec2(mod(q,2.),floor(q/2.)))*.5;
       vF=smoothstep(iP.w*.25+6.,iP.w*.75+20.,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: SKY_GLSL + `uniform sampler2D tC; varying vec2 vU; varying vec3 vW; varying float vF; void main(){ vec4 c=texture2D(tC,vU); if(c.a<.01) discard; vec3 d=vW-cameraPosition; float L=length(d); vec3 h=skyCol(normalize(vec3(d.x,max(d.y,.004)*.6,d.z)),0.); vec3 col=c.rgb; if(uNight>.5) col=c.rgb*vec3(.20,.24,.38); else { col=mix(col,vec3(dot(col,vec3(.33))),.12)*1.06+vec3(.05,.035,.03); col=mix(col,col*h*1.45,.30); } col=mix(col,h,1.-exp(-pow(L*.00062,2.))); gl_FragColor=vec4(col,c.a*vF*.96); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  update(cam, t) { if (t - this.last < .7) return; this.last = t; const s = this.l.map(c => [(c.x - cam.x) ** 2 + (c.y - cam.y) ** 2 + (c.z - cam.z) ** 2, c]).sort((a, b) => b[0] - a[0]); s.forEach(([, c], i) => { this.a.setXYZW(i, c.x, c.y, c.z, c.s); this.b.setXY(i, c.k, c.f); }); this.a.needsUpdate = this.b.needsUpdate = true; }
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
