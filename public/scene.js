// Logo dyal Trackili b 3D: kaych3el mn ltehht l fo9 3la 7ssab l'pourcentage.
import * as THREE from 'three';
import { THICK, NODES, THIN, TARGET } from './logo.js';

const P = ([x, y], z = 0) => new THREE.Vector3((x - 966) / 100, (752 - y) / 100, z);
const BOTTOM = P([966, 1249]).y, TOP = P([966, 254]).y;

function buildGeometry() {
  const pos = [], nor = [], white = [];
  const add = (geo, matrix, w = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(matrix);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) white.push(w);
  };
  const at = (v) => new THREE.Matrix4().makeTranslation(v.x, v.y, v.z);
  const Y = new THREE.Vector3(0, 1, 0);
  const pipe = (pts, r, seg) => {
    pts.forEach((v, i) => {
      add(new THREE.SphereGeometry(r, seg, seg), at(v));
      if (!i) return;
      const a = pts[i - 1], d = v.clone().sub(a);
      const q = new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize());
      const m = new THREE.Matrix4().compose(a.clone().add(v).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
      add(new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true), m);
    });
  };
  const disc = (v, r, h, w) => {
    const m = at(v).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
    add(new THREE.CylinderGeometry(r, r, h, 32), m, w);
  };
  THICK.forEach((t) => pipe(t.p.map((p) => P(p, t.z)), 0.22, 16));
  THIN.forEach((t) => {
    pipe(t.map((p) => P(p, -0.12)), 0.065, 8);
    add(new THREE.SphereGeometry(0.2, 18, 18), at(P(t.at(-1), -0.12)));
  });
  NODES.forEach(([x, y, z]) => { disc(P([x, y], z), 0.39, 0.5, 0); disc(P([x, y], z), 0.155, 0.62, 1); });
  const c = P(TARGET);
  add(new THREE.TorusGeometry(0.94, 0.17, 18, 64), at(c));
  disc(c, 0.42, 0.42, 0);
  disc(c, 0.17, 0.56, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('white', new THREE.Float32BufferAttribute(white, 1));
  return g;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(120,205,255,.55)');
  g.addColorStop(1, 'rgba(30,120,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function initScene(canvas) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const root = new THREE.Group();
  scene.add(root);

  const uniforms = { uLevel: { value: BOTTOM - 0.5 }, uFlash: { value: 0 }, uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `attribute float white; varying vec3 vP, vN, vE; varying float vW;
      void main(){ vP=position; vW=white; vN=normalize(normalMatrix*normal);
        vec4 mv=modelViewMatrix*vec4(position,1.); vE=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uLevel,uFlash,uTime; varying vec3 vP,vN,vE; varying float vW;
      void main(){
        float t=clamp((vP.x*.6-vP.y*.8+6.)/12.,0.,1.);
        vec3 lit=mix(vec3(.21,.86,1.),vec3(.11,.58,1.),smoothstep(0.,.5,t));
        lit=mix(lit,vec3(.10,.36,1.),smoothstep(.45,1.,t));
        vec3 off=vec3(.075,.17,.40);
        float on=1.-smoothstep(uLevel-.12,uLevel+.12,vP.y);
        on=max(on,uFlash);
        vec3 N=normalize(vN);
        float d=max(dot(N,normalize(vec3(-.4,.7,.8))),0.);
        float s=pow(max(dot(reflect(-normalize(vec3(-.4,.7,.8)),N),vE),0.),28.);
        float f=pow(1.-max(dot(N,vE),0.),2.5);
        vec3 c=mix(off*(.55+.75*d),lit*(.62+.5*d),on);
        c+=mix(vec3(.10,.24,.55),vec3(.35,.75,1.),on)*f*.55+s*mix(.12,.5,on);
        c=mix(c,mix(vec3(.45,.56,.78),vec3(1.),on),vW);
        float edge=exp(-pow((vP.y-uLevel)*5.,2.))*(.7+.3*sin(uTime*3.));
        c+=vec3(.45,.85,1.)*edge*.8*(1.-uFlash);
        gl_FragColor=vec4(c,1.);
      }`,
  });
  root.add(new THREE.Mesh(buildGeometry(), mat));

  const tex = glowTexture();
  const sprite = (size, opacity, color = 0xffffff) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size);
    return s;
  };
  const halo = sprite(13, 0.16, 0x2a7bff);
  halo.position.set(0, 0, -2);
  root.add(halo);
  const targetGlow = sprite(3.6, 0.5, 0x3d8dff);
  targetGlow.position.copy(P(TARGET, -0.5));
  root.add(targetGlow);

  // Dow li kayjri f les traces, mn la cible l fo9
  const paths = [...THICK.filter((_, i) => i !== 1).map((t) => ({ pts: t.p.map((p) => P(p, t.z + 0.24)) })), ...THIN.map((t) => ({ pts: t.map((p) => P(p, 0)) }))];
  const pulses = paths.map((p, i) => {
    const pts = p.pts[0].y < p.pts.at(-1).y || i === 0 ? p.pts : [...p.pts].reverse();
    const len = pts.slice(1).map((v, k) => v.distanceTo(pts[k]));
    const s = sprite(i < 5 ? 0.95 : 0.5, 0);
    root.add(s);
    return { pts, len, total: len.reduce((a, b) => a + b, 0), s, off: i * 1.7 };
  });

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 270 }, (_, i) => (Math.random() - 0.5) * (i % 3 === 2 ? 9 : 17)), 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: tex, size: 0.16, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x5fb4ff }));
  scene.add(dust);

  let target = 0, shown = still ? 0 : 1, flash = still ? 0 : 1, energy = 0;
  let px = 0, py = 0, visible = true, raf = 0, last = 0, time = 0;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // l'logo khasso yban kamel, f portrait w f paysage
    const half = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(0, 0, Math.max(5.9 / half, 6.3 / (half * camera.aspect)));
    camera.updateProjectionMatrix();
    draw(0);
  }

  function draw(dt) {
    time += dt;
    const k = Math.min(1, dt * 1.6);
    shown = still ? target : shown + (target - shown) * k;
    flash = Math.max(0, flash - dt * 0.55);
    energy = Math.max(0, energy - dt * 0.6);
    uniforms.uTime.value = time;
    uniforms.uFlash.value = Math.min(1, flash * 1.4);
    uniforms.uLevel.value = BOTTOM - 0.3 + shown * (TOP - BOTTOM + 0.6);
    root.rotation.y += ((still ? -0.28 : Math.sin(time * 0.45) * 0.36) + px * 0.5 - root.rotation.y) * (still ? 1 : 0.06);
    root.rotation.x += ((still ? 0.08 : Math.sin(time * 0.33) * 0.07) + py * 0.28 - root.rotation.x) * (still ? 1 : 0.06);
    root.position.y = still ? 0 : Math.sin(time * 0.8) * 0.1;
    root.scale.setScalar(1 + energy * 0.05);
    targetGlow.material.opacity = 0.4 + Math.sin(time * 2) * 0.12 + energy * 0.6;
    halo.material.opacity = 0.13 + shown * 0.12 + energy * 0.25;
    dust.rotation.y = time * 0.025;
    for (const p of pulses) {
      if (still) break;
      const span = p.total + 7;
      let d = ((time * (2.2 + energy * 9) + p.off * 2) % span);
      const t = d / p.total;
      let i = 0;
      while (i < p.len.length && d > p.len[i]) d -= p.len[i++];
      if (i >= p.len.length) { p.s.material.opacity = 0; continue; }
      p.s.position.lerpVectors(p.pts[i], p.pts[i + 1], d / p.len[i]);
      p.s.material.opacity = Math.sin(Math.min(1, t) * Math.PI) * 0.95;
    }
    renderer.render(scene, camera);
  }

  function loop(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    draw(Math.min(0.05, (now - last) / 1000 || 0));
    last = now;
    raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (!raf && !still && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } };

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  addEventListener('pointermove', (e) => { px = (e.clientX / innerWidth) * 2 - 1; py = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });
  resize();
  wake();

  return {
    setLevel(p) { target = p; if (still) draw(0); },
    pulse() { energy = 1; wake(); },
  };
}
