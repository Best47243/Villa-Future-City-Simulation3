/* Future City Villa (Erbil) - rooftop PV 3D simulation (SOE ENGINEERING)
   Geometry: client SketchUp model villa_future_city.dae (78 panels with frames, base plates, anchors, clamps).
   Energy: hour-by-hour simulation of a typical year at 36.239973 N, 44.073530 E (Solargis site data), 3D shading of every
   half-cell, LONGi LR7-72HVH-645M + Deye SUN-100K-SG02HP3-EU-GM10 + 2 x EENOVANCE RT 5.12-H12. three.js r147 classic build. */
(function () {
'use strict';
const A = window.VD, TX = window.VTX, H = A.hourly;
const LITE = /lite/.test(location.search) || innerWidth < 820, STILL = /still/.test(location.search);
if (STILL) document.body.classList.add('still');
const D2R = Math.PI / 180, LAT = 36.239973, LON = 44.073530, TZ = 3;
const $ = id => document.getElementById(id);
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MDAYS = [31,28,31,30,31,30,31,31,30,31,30,31]; const CUM = MDAYS.reduce((a, d, i) => (a.push(a[i] + d), a), [0]);
const fmt = (x, d = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const iqd = x => x >= 1e6 ? fmt(x / 1e6, 2) + ' million IQD' : fmt(Math.round(x / 1000) * 1000) + ' IQD';
const monthOf = d => { let m = 0; while (m < 11 && d > CUM[m + 1]) m++; return m; };
const dayName = n => { const m = monthOf(n); return (n - CUM[m]) + ' ' + MONTHS[m]; };
const tName = t => { const h = Math.floor(t), m = Math.round((t - h) * 60) % 60; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function b64(s, T) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); }
// building axes in the scene (the villa is turned 30 deg: its front faces bearing 150 deg)
const XM = new THREE.Vector3(Math.cos(30 * D2R), 0, -Math.sin(30 * D2R)), YM = new THREE.Vector3(-Math.sin(30 * D2R), 0, -Math.cos(30 * D2R)); // villa 'east' and 'north'
const BTH = 30 * D2R;

// ---------------- renderer / scene ----------------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: LITE, powerPreference: 'high-performance', preserveDrawingBuffer: STILL });
renderer.setPixelRatio(STILL ? 1 : LITE ? Math.min(devicePixelRatio, 1.25) : Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const POST = !LITE;
renderer.outputEncoding = POST ? THREE.LinearEncoding : THREE.sRGBEncoding; renderer.toneMapping = POST ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xc8d3dc, 0.0009);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 20000);
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.497; controls.minDistance = 0.6; controls.maxDistance = 400;
const sky = new THREE.Sky(); sky.scale.setScalar(15000); scene.add(sky);
const envScene = new THREE.Scene(); const skyEnv = new THREE.Sky(); skyEnv.scale.setScalar(1000); envScene.add(skyEnv);
const gEnv = new THREE.Mesh(new THREE.CircleGeometry(900, 32), new THREE.MeshBasicMaterial({ color: 0x8a7a64 })); gEnv.rotation.x = -Math.PI / 2; gEnv.position.y = -2; envScene.add(gEnv);
[sky, skyEnv].forEach(s => { const u = s.material.uniforms; u.turbidity.value = 8; u.rayleigh.value = 1.5; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.82; });
const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null, lastEnv = null;
function updateEnv(dir) { if (lastEnv && lastEnv.distanceTo(dir) < 0.012) return; lastEnv = dir.clone(); skyEnv.material.uniforms.sunPosition.value.copy(dir);
  const ex = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; if (envRT) envRT.dispose(); envRT = pmrem.fromScene(envScene, 0.02); scene.environment = envRT.texture; renderer.toneMapping = ex; }
const sun = new THREE.DirectionalLight(0xfff4e5, 3.4);
sun.castShadow = true; sun.shadow.mapSize.set(LITE ? 2048 : 4096, LITE ? 2048 : 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.045; sun.shadow.radius = 2;
scene.add(sun); scene.add(sun.target);
const fill = new THREE.HemisphereLight(0xcfe0f2, 0x8a7356, 0.2); scene.add(fill);
const night = new THREE.AmbientLight(0x6c7f9c, 0); scene.add(night);
let composer = null, aces = null, fxaa = null;
if (POST) {
  const rt = new THREE.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: STILL ? 4 : 0 });
  composer = new THREE.EffectComposer(renderer, rt); composer.addPass(new THREE.RenderPass(scene, camera));
  composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.18, 0.6, 1.6));
  aces = new THREE.ShaderPass(THREE.ACESFilmicToneMappingShader); aces.uniforms.exposure.value = 1.0; composer.addPass(aces);
  composer.addPass(new THREE.ShaderPass(THREE.GammaCorrectionShader));
  const vig = new THREE.ShaderPass(THREE.VignetteShader); vig.uniforms.offset.value = 0.9; vig.uniforms.darkness.value = 0.9; composer.addPass(vig);
  fxaa = new THREE.ShaderPass(THREE.FXAAShader); composer.addPass(fxaa); setFXAA();
}
function setFXAA() { if (fxaa) { const pr = renderer.getPixelRatio(); fxaa.material.uniforms.resolution.value.set(1 / (innerWidth * pr), 1 / (innerHeight * pr)); } }

// ---------------- textures ----------------
const ANISO = renderer.capabilities.getMaxAnisotropy();
function ctex(w, h, draw, opt = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = opt.linear ? THREE.LinearEncoding : THREE.sRGBEncoding; t.anisotropy = ANISO;
  if (opt.rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opt.rep[0], opt.rep[1]); } return t; }
const loader = new THREE.TextureLoader();
function itex(uri) { const t = loader.load(uri); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t; }
// LONGi Hi-MO X10 (LR7-72HVH): 144 back-contact half-cells (6 x 24), no front busbars, split in the middle, silver frame
const modTex = ctex(320, 672, (g, w, h) => {
  g.fillStyle = '#b9c0c8'; g.fillRect(0, 0, w, h); const f = 7; g.fillStyle = '#10141c'; g.fillRect(f, f, w - 2 * f, h - 2 * f);
  const cols = 6, rows = 24, gw = w - 2 * f, gh = h - 2 * f - 6, cw = gw / cols, ch = gh / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = f + c * cw + 1.4, y = f + r * ch + (r >= 12 ? 6 : 0) + 1.2, ww = cw - 2.8, hh = ch - 2.4; const v = 16 + rnd() * 5;
    const gr = g.createLinearGradient(x, y, x + ww, y + hh); gr.addColorStop(0, `rgb(${v},${v + 8},${v + 24})`); gr.addColorStop(1, `rgb(${v - 5},${v},${v + 12})`); g.fillStyle = gr; g.fillRect(x, y, ww, hh);
    g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(x, y, ww, 1); }
  g.fillStyle = 'rgba(70,76,88,0.9)'; g.fillRect(f, f + gh / 2 + 1.5, gw, 3);
});
modTex.wrapS = modTex.wrapT = THREE.ClampToEdgeWrapping;
const noise = (w, h, base, amp, rep) => ctex(w, h, (g) => { const im = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const x = i % w, y = i / w | 0;
  const n = (Math.sin(x * 0.07) * Math.cos(y * 0.05) + Math.sin((x + y) * 0.013)) * amp * 0.25 + rnd() * amp; im.data.set([base[0] + n, base[1] + n, base[2] + n, 255], i * 4); } g.putImageData(im, 0, 0); }, { rep });
const groundTex = noise(512, 512, [150, 138, 115], 18, [120, 120]);
const lawnTex = noise(256, 256, [78, 104, 48], 24, [10, 10]);
const asphTex = noise(256, 256, [62, 62, 64], 18, [1, 1]);
const roofTex = ctex(256, 256, (g, w, h) => { g.fillStyle = '#c9c6bf'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = 180 + rnd() * 40; g.fillStyle = `rgba(${v},${v - 3},${v - 9},.35)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  g.strokeStyle = 'rgba(120,115,105,.35)'; g.lineWidth = 2; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * w / 4, 0); g.lineTo(k * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, k * h / 4); g.lineTo(w, k * h / 4); g.stroke(); } }, { rep: [1, 1] });
const pavTex = ctex(256, 256, (g, w, h) => { g.fillStyle = '#b3aa9a'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,82,70,.45)'; g.lineWidth = 2;
  for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 32; x < w; x += 64) g.strokeRect(x, y, 64, 32); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${150 + rnd() * 60},${140 + rnd() * 50},120,.2)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } }, { rep: [1, 1] });

const concTex = ctex(128, 128, (g, w, h) => { const im = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = 168 + rnd() * 26 - (rnd() < 0.03 ? 30 : 0); im.data.set([v, v - 3, v - 9, 255], i * 4); } g.putImageData(im, 0, 0); });
// ---------------- materials ----------------
const cream = itex(TX.cream);
const MAT = {
  Wall: new THREE.MeshStandardMaterial({ map: cream, roughness: 0.85 }),
  Roof: new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.95 }),
  Parapet: new THREE.MeshStandardMaterial({ color: 0xece4d2, roughness: 0.8 }),
  AC: new THREE.MeshStandardMaterial({ color: 0xd9dcdf, roughness: 0.45, metalness: 0.2 }),
  AC_Top: new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.6, metalness: 0.3 }),
  AC_Fan: new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.5, metalness: 0.4 }),
  Tank: new THREE.MeshStandardMaterial({ color: 0xf2f2ef, roughness: 0.35, metalness: 0.1 }),
  PV_Glass: new THREE.MeshPhysicalMaterial({ map: modTex, roughness: 0.28, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.05, envMapIntensity: 0.9 }),
  Alu_Frame: new THREE.MeshStandardMaterial({ color: 0xc2c8cf, roughness: 0.32, metalness: 0.8 }),
  Steel_Galv: new THREE.MeshStandardMaterial({ color: 0xaab2bb, roughness: 0.42, metalness: 0.62 }),
  Plate: new THREE.MeshStandardMaterial({ color: 0x8b9199, roughness: 0.5, metalness: 0.55 }),
  Anchor: new THREE.MeshStandardMaterial({ color: 0x5d636b, roughness: 0.45, metalness: 0.7 }),
  Clamp: new THREE.MeshStandardMaterial({ color: 0xd0d5db, roughness: 0.3, metalness: 0.8 }),
  Concrete: new THREE.MeshStandardMaterial({ map: concTex, roughness: 0.95 })
};
['Wall','Roof','Parapet'].forEach(k => MAT[k].side = THREE.DoubleSide);
Object.entries(MAT).forEach(([k, m]) => { if (k !== 'PV_Glass') m.envMapIntensity = /Alu|Steel|Clamp|Plate|Anchor|AC|Tank/.test(k) ? 0.6 : 0.35; });

// ---------------- villa model (client DAE) ----------------
const G = { pv: new THREE.Group(), steel: new THREE.Group(), bld: new THREE.Group(), eq: new THREE.Group() };
Object.values(G).forEach(g => scene.add(g));
const BOX = {}; let cellsGeo = null;
Object.entries(A.geo).forEach(([key, e]) => {
  const [cat, mname] = key.split('|');
  const q = b64(e.p, Int16Array), pos = new Float32Array(q.length); for (let i = 0; i < q.length; i++) pos[i] = q[i] / 500;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (e.uv) g.setAttribute('uv', new THREE.BufferAttribute(b64(e.uv, Float32Array), 2));
  g.computeVertexNormals(); g.computeBoundingBox();
  const m = new THREE.Mesh(g, MAT[mname]); m.castShadow = true; m.receiveShadow = true; G[cat].add(m);
  BOX[cat] = BOX[cat] ? BOX[cat].union(g.boundingBox) : g.boundingBox.clone();
  if (mname === 'Wall' || mname === 'Roof' || mname === 'Parapet') BOX[mname] = BOX[mname] ? BOX[mname].union(g.boundingBox) : g.boundingBox.clone();
  if (mname === 'PV_Glass') { cellsGeo = g; cellsGeo.userData.mod = b64(e.mod, Uint8Array); }
});
const NM = A.modArray.length, MODC = Array.from({ length: NM }, () => new THREE.Vector3()), MODN = new Float32Array(NM);
{ const p = cellsGeo.attributes.position, mod = cellsGeo.userData.mod; for (let t = 0; t < mod.length; t++) for (let k = 0; k < 3; k++) { const i = t * 3 + k; MODC[mod[t]].x += p.getX(i); MODC[mod[t]].y += p.getY(i); MODC[mod[t]].z += p.getZ(i); MODN[mod[t]]++; }
  MODC.forEach((c, i) => c.divideScalar(MODN[i])); }
const ovGeo = cellsGeo.clone(); { const p = ovGeo.attributes.position, n = ovGeo.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.008, p.getY(i) + n.getY(i) * 0.008, p.getZ(i) + n.getZ(i) * 0.008); }
const ovCol = new Float32Array(ovGeo.attributes.position.count * 4); ovGeo.setAttribute('color', new THREE.BufferAttribute(ovCol, 4));
const overlay = new THREE.Mesh(ovGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); overlay.visible = false; overlay.renderOrder = 2; G.pv.add(overlay);
function paintModules(fn) { const mod = cellsGeo.userData.mod; for (let t = 0; t < mod.length; t++) { const c = fn(mod[t]); for (let k = 0; k < 3; k++) ovCol.set(c, (t * 3 + k) * 4); } ovGeo.attributes.color.needsUpdate = true; }
const heat = f => { f = Math.max(0, Math.min(1, f)); const a = [0.18, 0.75, 0.44], b = [0.95, 0.79, 0.3], c = [0.92, 0.34, 0.34]; const u = f < 0.5 ? f * 2 : (f - 0.5) * 2, p = f < 0.5 ? a : b, q = f < 0.5 ? b : c; return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u, 0.82]; };

// ---------------- plot, street and the Future City neighbourhood (context only) ----------------
const WB = BOX.Wall, C0 = WB.getCenter(new THREE.Vector3()); C0.y = 0;
const at = (u, v) => C0.clone().addScaledVector(XM, u).addScaledVector(YM, v);   // villa axes: u to villa-east, v to villa-north
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; scene.add(ground);
function flat(w, d, mat, u, v, y, rep) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.copy(at(u, v)).setY(y); m.rotation.y = BTH; m.receiveShadow = true;
  if (rep && mat.map) { mat.map = mat.map.clone(); mat.map.needsUpdate = true; mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping; mat.map.repeat.set(w / rep, d / rep); } scene.add(m); return m; }
function box(w, h, d, mat, u, v, y) { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); const m = new THREE.Mesh(g, mat); m.position.copy(at(u, v)).setY(y || 0); m.rotation.y = BTH; m.castShadow = m.receiveShadow = true; scene.add(m); return m; }
// villa footprint in villa axes (from the model): main block 22.4 x 15 m with the lower terrace in front of its east end
const PLOT = { u0: -15.5, u1: 15.5, v0: -16.5, v1: 13.5 };
flat(PLOT.u1 - PLOT.u0, PLOT.v1 - PLOT.v0, new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 1 }), (PLOT.u0 + PLOT.u1) / 2, (PLOT.v0 + PLOT.v1) / 2, 0.01, 3);
flat(6, 9.5, new THREE.MeshStandardMaterial({ map: pavTex, roughness: 0.9 }), -8.5, -12, 0.02, 2.5);              // driveway
flat(24, 2.2, new THREE.MeshStandardMaterial({ map: pavTex, roughness: 0.9 }), 0, -8.6, 0.025, 2.5);              // front path
const wallMat = new THREE.MeshStandardMaterial({ color: 0xd9ceb6, roughness: 0.9 });
[[PLOT.u1 - PLOT.u0, 0.25, (PLOT.u0 + PLOT.u1) / 2, PLOT.v1], [0.25, PLOT.v1 - PLOT.v0, PLOT.u0, (PLOT.v0 + PLOT.v1) / 2], [0.25, PLOT.v1 - PLOT.v0, PLOT.u1, (PLOT.v0 + PLOT.v1) / 2]].forEach(([w, d, u, v]) => box(w, 2.0, d, wallMat, u, v, 0));
box(9.5, 2.0, 0.25, wallMat, PLOT.u0 + 4.75 + 6.0, PLOT.v0, 0); box(14.5, 2.0, 0.25, wallMat, PLOT.u1 - 7.25, PLOT.v0, 0);
const gate = box(5.8, 1.9, 0.08, new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.5, metalness: 0.6 }), -8.5, PLOT.v0, 0);
// streets of the compound around the plot
const asph = new THREE.MeshStandardMaterial({ map: asphTex, roughness: 0.93 });
flat(400, 12, asph, 0, PLOT.v0 - 7.5, 0.005, 8); flat(12, 400, asph, PLOT.u1 + 9, 0, 0.004, 8); flat(12, 400, asph, PLOT.u0 - 9, 0, 0.004, 8); flat(400, 10, asph, 0, PLOT.v1 + 21, 0.004, 8);
const kerb = new THREE.MeshStandardMaterial({ color: 0xbdb7aa, roughness: 0.9 });
flat(400, 1.8, kerb, 0, PLOT.v0 - 0.9, 0.015, 0); flat(400, 1.8, kerb, 0, PLOT.v0 - 14.1, 0.015, 0);
// neighbouring villas in the same street pattern (same height as this villa: lower than the panels, so they cannot shade them)
const nbMat = new THREE.MeshStandardMaterial({ map: cream.clone(), roughness: 0.85 }); nbMat.map.needsUpdate = true; nbMat.map.repeat.set(1 / 3.2, 1 / 3.5);
const nbRoof = new THREE.MeshStandardMaterial({ color: 0xcfc9be, roughness: 0.95 });
const parMat = new THREE.MeshStandardMaterial({ color: 0xe9e1cf, roughness: 0.85 });
const nbMat2 = new THREE.MeshStandardMaterial({ color: 0xd8ccb2, roughness: 0.85 });
const tankGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.4, 20); tankGeo.rotateZ(Math.PI / 2);
const trees = [];
for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) {
  if (i === 0 && j === 0) continue; const cu = i * 40, cv = j * 42; if (Math.abs(cu) > 150 || Math.abs(cv) > 150) continue;
  const w = 18 + rnd() * 5, d = 13 + rnd() * 3, hgt = [6.6, 7.0, 7.0, 7.4][Math.floor(rnd() * 4)];
  const m = box(w, hgt, d, nbMat, cu + (rnd() - 0.5) * 3, cv + 1, 0);
  // UVs for the facade texture (box faces)
  const uv = m.geometry.attributes.uv; const pos = m.geometry.attributes.position, nrm = m.geometry.attributes.normal;
  for (let k = 0; k < uv.count; k++) { const nx = nrm.getX(k), nz = nrm.getZ(k), ny = nrm.getY(k); if (Math.abs(ny) > 0.5) uv.setXY(k, 0, 0); else uv.setXY(k, (Math.abs(nx) > 0.5 ? pos.getZ(k) : pos.getX(k)), pos.getY(k)); }
  const ou = cu + (rnd() - 0.5) * 0, ov = cv + 1;
  [[w + 0.3, 0.25, 0, d / 2], [w + 0.3, 0.25, 0, -d / 2], [0.25, d, w / 2, 0], [0.25, d, -w / 2, 0]].forEach(([pw, pd, du, dv]) => { const pm = box(pw, 0.6, pd, parMat, m.position.clone().sub(C0).dot(XM) + du, m.position.clone().sub(C0).dot(YM) + dv, hgt); });
  const mu = m.position.clone().sub(C0).dot(XM), mv = m.position.clone().sub(C0).dot(YM);
  box(w - 0.5, 0.04, d - 0.5, nbRoof, mu, mv, hgt);
  for (let t = 0; t < 2 + Math.floor(rnd() * 3); t++) { const tk = new THREE.Mesh(tankGeo, MAT.Tank); tk.position.copy(at(mu + (rnd() - 0.5) * (w - 4), mv + d / 2 - 2 - rnd() * 2)).setY(hgt + 0.55); tk.rotation.y = BTH; tk.castShadow = true; scene.add(tk); }
  box(1.6, 1.2, 1.0, MAT.AC, mu + (rnd() - 0.5) * (w - 5), mv - d / 2 + 2.5, hgt);
  box(w * 0.42, 3.2, 2.2, nbMat2, mu - w * 0.18, mv - d / 2 - 1.1, 0);
  [[30, 0.2, 0, -15.5], [0.2, 31, -15, 0], [0.2, 31, 15, 0]].forEach(([pw, pd, du, dv]) => box(pw, 1.8, pd, wallMat, cu + du, cv + dv, 0));
  for (let t = 0; t < 3; t++) trees.push([cu + (rnd() - 0.5) * 26, cv - d / 2 - 4 - rnd() * 6, 4 + rnd() * 3]);
}
// garden and street trees (kept away from the south and west of the panels)
[[-13, -6], [-13, 2], [-13, 10], [13.5, 10], [5, 11.5], [-4, 11.5]].forEach(([u, v]) => trees.push([u, v, 4.5 + rnd() * 1.5]));
for (let k = -8; k <= 8; k++) trees.push([k * 12 + 3, PLOT.v0 - 1.0, 5 + rnd() * 1.5]);
{ const NT = trees.length, NC = 5;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.16, 1, 7), new THREE.MeshStandardMaterial({ color: 0x5e4a33, roughness: 1 }), NT);
  const cg = new THREE.SphereGeometry(1, 28, 18); { const p = cg.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (Math.sin(p.getX(i) * 7.1) * Math.cos(p.getY(i) * 6.3 + p.getZ(i) * 5.7)) * 0.12; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } cg.computeVertexNormals(); }
  const crown = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.3 }), NT * NC); const o = new THREE.Object3D(), col = new THREE.Color();
  trees.forEach((t, i) => { const p = at(t[0], t[1]), h = t[2]; o.rotation.set(0, 0, 0); o.position.set(p.x, h * 0.28, p.z); o.scale.set(1, h * 0.56, 1); o.updateMatrix(); trunk.setMatrixAt(i, o.matrix);
    for (let c = 0; c < NC; c++) { const r = h * (0.2 + rnd() * 0.1), a = rnd() * 6.28, d = c ? h * 0.17 : 0;
      o.position.set(p.x + Math.cos(a) * d, h * (0.62 + rnd() * 0.18) + (c ? 0 : h * 0.08), p.z + Math.sin(a) * d); o.scale.set(r, r * 0.85, r); o.rotation.y = rnd() * 3; o.updateMatrix(); crown.setMatrixAt(i * NC + c, o.matrix);
      crown.setColorAt(i * NC + c, col.setRGB(0.16 + rnd() * 0.06, 0.27 + rnd() * 0.08, 0.10 + rnd() * 0.04)); } });
  trunk.castShadow = crown.castShadow = true; crown.receiveShadow = true; scene.add(trunk, crown); }
// north arrow
let NORTH_P; { const s = new THREE.Shape([new THREE.Vector2(0, 4), new THREE.Vector2(1.4, -1.4), new THREE.Vector2(0, -0.4), new THREE.Vector2(-1.4, -1.4)]); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf47920 })); NORTH_P = at(PLOT.u0 - 4, PLOT.v1 + 8).setY(0.05); m.position.copy(NORTH_P); scene.add(m); }

// ---------------- labels ----------------
const labelsEl = $('labels'), labels = [], tmpV = new THREE.Vector3(); const labelGroups = { bld: true, arr: true, detail: false };
function addLabel(text, pos, cls, group) { const el = document.createElement('div'); el.className = 'lbl ' + (cls || ''); el.textContent = text; labelsEl.appendChild(el); const l = { el, pos, group }; labels.push(l); return l; }
const KEYS = Object.keys(H.arrays), COLS = ['#3987e5', '#eb6834', '#1baf7a'];
const ARRC = {}; KEYS.forEach(k => { const c = new THREE.Vector3(); let n = 0; A.modArray.forEach((a, i) => { if (a === k) { c.add(MODC[i]); n++; } }); ARRC[k] = c.divideScalar(n); });
addLabel('Future City Villa', new THREE.Vector3(C0.x, BOX.pv.max.y + 3, C0.z).addScaledVector(YM, 4), 'o', 'bld'); addLabel('N', NORTH_P.clone().add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(YM, 5), 'd', 'bld');
const arrLbl = {}; KEYS.forEach(k => { arrLbl[k] = addLabel(H.arrays[k].name, ARRC[k].clone().add(new THREE.Vector3(0, k === 'Lower' ? 1.6 : 2.4, 0)), '', 'arr'); });
// structure labels at the west end frame of the main table
const mainMods = A.modArray.map((a, i) => a === 'Main' ? i : -1).filter(i => i >= 0);
const endMod = mainMods.reduce((b, i) => MODC[i].dot(XM) < MODC[b].dot(XM) ? i : b, mainMods[0]);
let FR = new THREE.Vector3(); { const lowEnd = mainMods.filter(i => Math.abs(MODC[i].dot(XM) - MODC[endMod].dot(XM)) < 0.6); lowEnd.forEach(i => FR.add(MODC[i])); FR.divideScalar(lowEnd.length); }
[['LONGi 645 Wp panels, 4 up the slope', 1.2], ['Michano 40×40×2 tube: rafter and purlins', 0.2], ['Diagonals and X-bracing (40×40×2)', -1.3], ['Concrete block 400 mm + base plate + 4 × M16', -2.6]].forEach(([t, dy], i) =>
  addLabel(t, FR.clone().addScaledVector(XM, -0.5).addScaledVector(YM, (i - 1.5) * 1.4).add(new THREE.Vector3(0, dy, 0)), 'd', 'detail'));
function updateLabels() { const w = innerWidth, h = innerHeight;
  labels.forEach(l => { if (!labelGroups[l.group] || STILL) { l.el.style.display = 'none'; return; } tmpV.copy(l.pos).project(camera); const dist = camera.position.distanceTo(l.pos);
    const vis = tmpV.z < 1 && Math.abs(tmpV.x) < 1.05 && Math.abs(tmpV.y) < 1.05 && dist < (l.group === 'detail' ? 25 : 260);
    l.el.style.display = vis ? 'block' : 'none'; if (vis) { l.el.style.left = ((tmpV.x + 1) / 2 * w) + 'px'; l.el.style.top = ((1 - tmpV.y) / 2 * h) + 'px'; } }); }

// ---------------- sun (NOAA equations, same as the energy simulation) ----------------
function sunPos(doy, clock) {
  const g = 2 * Math.PI / 365 * (doy - 1 + (clock - 12) / 24);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = ((clock * 60 + eot + 4 * LON - 60 * TZ) / 4 - 180) * D2R, phi = LAT * D2R;
  const cz = Math.max(-1, Math.min(1, Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha))), alt = 90 - Math.acos(cz) / D2R;
  const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) / D2R + 180 + 360) % 360;
  const a = alt * D2R, E = Math.cos(a) * Math.sin(az * D2R), N = Math.cos(a) * Math.cos(az * D2R);
  return { alt, az, dir: new THREE.Vector3(E, Math.sin(a), -N).normalize() };
}

// ---------------- energy model (identical to the SOE simulation report) ----------------
const st = { day: 172, hour: 12, dust: 1, out: 0, cons: 4000, exp: false, mode: 'plant', playing: false, shYear: false, ddays: 15, dustOn: true, clean: null, xray: false };
const UPH = b64(A.uph, Uint16Array), SHQ = b64(A.shade, Uint8Array), UPIDX = new Int32Array(8760).fill(-1); UPH.forEach((h, i) => UPIDX[h] = i);
const P = H.INV, PAC = H.PAC, etaInv = x => x > 0 ? x / (x + P[0] + P[1] * x + P[2] * x * x) : 0;
const KWP = 64.5, CO2 = 0.518;           // Iraq grid: 517.8 g CO2/kWh (Ember)
function simulatePV(o) {
  const N = 8760, per = KEYS.map(() => new Float32Array(N)), tot = new Float32Array(N);
  const soilAdj = H.SOIL.map(s => (1 - Math.min(0.35, s * o.dust)) / (1 - s));
  for (let h = 0; h < N; h++) { const m = monthOf(Math.floor(h / 24) + 1); let pdc = 0; const parts = [];
    for (let k = 0; k < KEYS.length; k++) { const v = H.arrays[KEYS[k]].Pdc[h] * 10 * soilAdj[m]; parts.push(v); pdc += v; }
    if (pdc <= 0) continue; let pac = Math.min(pdc * etaInv(pdc / PAC), PAC); pac *= 1 - H.ACL * pac / H.PEAK; pac *= 1 - H.AVAIL;
    tot[h] = pac; for (let k = 0; k < KEYS.length; k++) per[k][h] = pac * parts[k] / pdc; }
  let E = 0; const mon = new Array(12).fill(0); for (let h = 0; h < N; h++) { E += tot[h]; mon[monthOf(Math.floor(h / 24) + 1)] += tot[h]; }
  return { tot, per, E: E / 1000, mon: mon.map(v => v / 1000) };
}
// villa load: typical Erbil villa (cooling in summer afternoons/evenings, heating in winter evenings); month factors sum to 12
const MF = [1.08, 0.95, 0.78, 0.72, 0.92, 1.22, 1.38, 1.38, 1.12, 0.80, 0.78, 0.87];
const SUMMER = [2.6,2.4,2.3,2.2,2.2,2.3,2.6,3.0,3.4,3.8,4.2,4.6,5.0,5.3,5.5,5.6,5.6,5.5,5.4,5.3,5.0,4.4,3.7,3.0];
const WINTER = [2.4,2.2,2.1,2.1,2.2,2.6,3.6,4.6,4.4,3.8,3.4,3.3,3.3,3.2,3.2,3.4,4.2,5.6,6.4,6.6,6.2,5.4,4.2,3.0];
function loadProfile(cons) { const L = new Float32Array(8760); const ms = MF.reduce((a, b) => a + b, 0) / 12;
  for (let d = 0; d < 365; d++) { const m = monthOf(d + 1), w = m >= 4 && m <= 8 ? 1 : (m <= 1 || m >= 10 ? 0 : 0.5);
    const sh = SUMMER.map((v, i) => w * v + (1 - w) * WINTER[i]), s = sh.reduce((a, b) => a + b, 0), day = cons * MF[m] / ms * 12 / 365;
    for (let h = 0; h < 24; h++) L[d * 24 + h] = day * sh[h] / s; } return L; }
const CAPU = 192 * 0.9, ETA_C = 0.96, ETA_D = 0.96, PBAT = 92;   // 2 x Genex Green 96 kWh, 90 % DoD; Deye 100 A per battery input x 460.8 V
const outage = (h, n) => n > 0 && (((h % 24) - 18 + 24) % 24) < n;
function dispatch(pv, L, o) {   // pv in W (hourly mean) -> kWh; returns hourly arrays and totals
  const N = 8760, soc = new Float32Array(N), imp = new Float32Array(N), used = new Float32Array(N), unmet = new Float32Array(N);
  let s = CAPU * 0.5, chg = 0, dis = 0, exp = 0, cur = 0, outH = 0, outOk = 0;
  for (let pass = 0; pass < 2; pass++) { chg = dis = exp = cur = outH = outOk = 0;
    for (let h = 0; h < N; h++) { const p = pv[h] / 1000, l = L[h], off = outage(h, o.out); const direct = Math.min(p, l); let sur = p - direct, def = l - direct;
      const c = Math.min(sur, (CAPU - s) / ETA_C, PBAT); s += c * ETA_C; sur -= c; chg += c;
      const d = Math.min(def, s * ETA_D, PBAT); s -= d / ETA_D; def -= d; dis += d;
      if (off) { unmet[h] = def; outH++; if (def < 0.01) outOk++; imp[h] = 0; cur += sur; } else { imp[h] = def; unmet[h] = 0; if (o.exp) exp += sur; else cur += sur; }
      used[h] = direct + d; soc[h] = s / CAPU; } }
  return { soc, imp, used, unmet, chg, dis, exp, cur, outH, outOk };
}
const TIERS = [[400, 72], [400, 108], [400, 175], [400, 265], [1e12, 350]];
function bill(kwh) { let b = 0, r = kwh; for (const [w, p] of TIERS) { const x = Math.min(r, w); b += x * p; r -= x; if (r <= 0) break; } return b; }
let RES = simulatePV(st), LOAD = loadProfile(st.cons), BAT = dispatch(RES.tot, LOAD, st);
function interp(arr, h0, t) { const f = t - 0.5, i = Math.floor(f), w = f - i; if (i < 0) return arr[h0] * Math.max(0, 1 + f); if (i >= 23) return arr[h0 + 23] * Math.max(0, 1 - (f - 23)); return arr[h0 + i] + (arr[h0 + i + 1] - arr[h0 + i]) * w; }

// ---------------- day chart ----------------
const chart = $('chart'), cg = chart.getContext('2d');
$('leg').innerHTML = KEYS.map((k, i) => `<span><i style="background:${COLS[i]}"></i>${H.arrays[k].name}</span>`).join('');
function drawChart() { const w = chart.width, h = chart.height, h0 = (st.day - 1) * 24; cg.clearRect(0, 0, w, h);
  const X = t => 40 + (t - 4.5) / 15.5 * (w - 50), Y = v => h - 26 - v / 60 * (h - 40);
  cg.strokeStyle = 'rgba(255,255,255,.12)'; cg.fillStyle = '#9FB0C4'; cg.font = '19px Consolas,monospace';
  [0, 15, 30, 45, 60].forEach(v => { cg.beginPath(); cg.moveTo(40, Y(v)); cg.lineTo(w - 10, Y(v)); cg.stroke(); cg.fillText(v, 0, Y(v) + 6); });
  [6, 9, 12, 15, 18].forEach(t => cg.fillText(String(t).padStart(2, '0'), X(t) - 11, h - 3));
  const base = new Float32Array(24);
  KEYS.forEach((k, i) => { const up = [], dn = []; for (let j = 0; j < 24; j++) { const v = RES.per[i][h0 + j] / 1000; dn.push([X(j + 0.5), Y(base[j])]); base[j] += v; up.push([X(j + 0.5), Y(base[j])]); }
    cg.beginPath(); up.forEach((p, n) => n ? cg.lineTo(...p) : cg.moveTo(...p)); dn.reverse().forEach(p => cg.lineTo(...p)); cg.closePath(); cg.fillStyle = COLS[i]; cg.fill(); });
  cg.strokeStyle = '#fff'; cg.lineWidth = 2; cg.beginPath(); cg.moveTo(X(st.hour), 8); cg.lineTo(X(st.hour), h - 26); cg.stroke(); cg.lineWidth = 1; }

// ---------------- updates ----------------
let SUN = sunPos(st.day, st.hour);
function shadeNow() { const h = (st.day - 1) * 24 + Math.min(23, Math.max(0, Math.floor(st.hour))), i = UPIDX[h]; return i < 0 ? null : SHQ.subarray(i * NM, i * NM + NM); }
function paintOverlay() {
  if (st.mode === 'shade') { overlay.visible = true;
    if (st.shYear) { const mx = Math.max(0.02, ...A.modAnnual); paintModules(m => heat(A.modAnnual[m] / mx * 0.5)); }
    else { const s = shadeNow(); paintModules(m => s && SUN.alt > 0 ? heat(s[m] / 16) : [0.2, 0.25, 0.35, 0.55]); } }
  else if (st.mode === 'dust' && st.dustOn) { overlay.visible = true; paintModules(m => [0.72, 0.6, 0.42, dustAlpha(m)]); }
  else overlay.visible = false; }
function updateSun() {
  SUN = sunPos(st.day, st.hour); const h0 = (st.day - 1) * 24, s = SUN;
  ['dayv','dayv2'].forEach(id => $(id).textContent = dayName(st.day)); ['hourv','hourv2'].forEach(id => $(id).textContent = tName(st.hour));
  const sv = s.alt > 0 ? s.alt.toFixed(1) + '° / ' + s.az.toFixed(0) + '°' : 'below horizon'; $('sunv').textContent = sv; $('sunv2').textContent = sv;
  const p = Math.max(0, interp(RES.tot, h0, st.hour)) / 1000; $('pw').innerHTML = fmt(p, 1) + '<small>kW</small>';
  let tc = 0, n = 0; KEYS.forEach(k => { tc += interp(H.arrays[k].Tc, h0, st.hour) * H.arrays[k].n; n += H.arrays[k].n; });
  $('tmpv').textContent = fmt(interp(H.TA, h0, st.hour), 1) + ' / ' + (s.alt > 0 && p > 0.05 ? fmt(tc / n) : '–') + ' °C';
  const sh = shadeNow(); let ns = 0; if (sh && s.alt > 0) for (let i = 0; i < NM; i++) if (sh[i] > 0) ns++;
  $('shv').textContent = s.alt > 0 ? ns + ' of ' + NM : 'night'; $('shn').textContent = s.alt > 0 ? ns + ' of ' + NM : 'night';
  KEYS.forEach((k, i) => { const v = Math.max(0, interp(RES.per[i], h0, st.hour)) / 1000; arrLbl[k].el.textContent = `${H.arrays[k].name} · ${fmt(v, 1)} kW`; });
  let e = 0; for (let j = 0; j < 24; j++) e += RES.tot[h0 + j]; e /= 1000; $('ed').textContent = fmt(e) + ' kWh'; $('edq').textContent = fmt(e * CO2) + ' kg CO₂';
  $('b1').textContent = fmt(BAT.soc[Math.min(8759, h0 + Math.floor(st.hour))] * 100) + ' %';
  const dir = s.dir; sky.material.uniforms.sunPosition.value.copy(dir); updateEnv(dir);
  const k = THREE.MathUtils.clamp(s.alt / 20, 0, 1), kd = THREE.MathUtils.clamp((s.alt + 4) / 8, 0, 1);
  sun.intensity = s.alt > 0 ? 0.6 + 3.0 * k : 0; sun.color.setRGB(1, 0.78 + 0.2 * k, 0.55 + 0.38 * k); fill.intensity = 0.05 + 0.15 * kd; night.intensity = s.alt > 0 ? 0 : 0.25;
  scene.fog.color.copy(new THREE.Color(0x1a2433).lerp(new THREE.Color(0xd9a77a), kd).lerp(new THREE.Color(0xc9d4dd), k));
  const exp = 0.30 + 0.20 * kd + 0.16 * (1 - k); if (aces) aces.uniforms.exposure.value = exp; else renderer.toneMappingExposure = exp + 0.25;
  flareLight.intensity = s.alt > 0 ? 1 : 0; paintOverlay(); drawChart(); if (st.mode === 'batt') drawBatt(); }
function placeSunLight() { const dir = SUN.dir, d = camera.position.distanceTo(controls.target); const t = controls.target.clone(); t.y = 0;
  const R = THREE.MathUtils.clamp(d * 0.8 + 14, 22, 160); sun.position.copy(t).addScaledVector(dir, 500); sun.target.position.copy(t);
  const sc = sun.shadow.camera; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 300; sc.far = 800; sc.updateProjectionMatrix();
  flareLight.position.copy(camera.position).addScaledVector(dir, 9000); }
const flareLight = new THREE.PointLight(0xffffff, 0, 1);
if (!LITE && !STILL && THREE.Lensflare) { const fl = new THREE.Lensflare(); const ft = (r0, c) => ctex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, c); gr.addColorStop(r0, c.replace(/[\d.]+\)$/, '0.08)')); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  fl.addElement(new THREE.LensflareElement(ft(0.25, 'rgba(255,240,210,1)'), 380, 0, new THREE.Color(1, 0.95, 0.85))); fl.addElement(new THREE.LensflareElement(ft(0.5, 'rgba(255,200,150,.35)'), 70, 0.4)); fl.addElement(new THREE.LensflareElement(ft(0.5, 'rgba(160,200,255,.3)'), 110, 0.7));
  flareLight.add(fl); scene.add(flareLight); }

// ---------------- energy pane ----------------
const mchart = $('mchart'), mg = mchart.getContext('2d');
function lifeFactor() { let f = 0; for (let y = 0; y < 25; y++) f += Math.pow(1 - 0.0035, y); return f; }
function updateEnergy() { RES = simulatePV(st); LOAD = loadProfile(st.cons); BAT = dispatch(RES.tot, LOAD, st); const E = RES.E;
  $('consv').textContent = fmt(st.cons) + ' kWh'; $('k1').textContent = fmt(Math.round(E / 10) * 10) + ' kWh'; $('k2').textContent = fmt(Math.round(E / 120) * 10) + ' / ' + fmt(E / 365) + ' kWh';
  let used = 0; for (let h = 0; h < 8760; h++) used += BAT.used[h]; $('k8').textContent = fmt(Math.round(used / 10) * 10) + ' kWh (' + fmt(used / E * 100) + ' %)';
  // bills month by month, with and without the solar system (grid energy only)
  let b0 = 0, b1 = 0; const monL = new Array(12).fill(0), monI = new Array(12).fill(0);
  for (let h = 0; h < 8760; h++) { const m = monthOf(Math.floor(h / 24) + 1); if (!outage(h, st.out)) monL[m] += LOAD[h]; monI[m] += BAT.imp[h]; }
  for (let m = 0; m < 12; m++) { b0 += bill(monL[m]); b1 += bill(monI[m]); }
  const sav = b0 - b1; $('k3').textContent = iqd(sav); $('k4').textContent = iqd(sav / 12);
  $('k5').textContent = fmt(E / KWP) + ' kWh/kWp'; $('k6').textContent = fmt(A.res.PR * 100 * E / A.res.E, 1) + ' %'; $('k7').textContent = fmt(E * CO2 / 1000, 1) + ' t/yr';
  $('eyear').textContent = fmt(Math.round(E / 10) * 10) + ' kWh'; const lf = lifeFactor(); $('l1').textContent = fmt(E * lf / 1000) + ' MWh'; $('l2').textContent = iqd(sav * lf);
  const w = mchart.width, h = mchart.height; mg.clearRect(0, 0, w, h); const ml = MF.map(f => st.cons * f / (MF.reduce((a, b) => a + b, 0) / 12));
  const top = Math.ceil(Math.max(...RES.mon, ...ml) / 2000) * 2000, bw = (w - 50) / 12, Y = v => h - 26 - v / top * (h - 40);
  mg.font = '18px Consolas,monospace'; mg.strokeStyle = 'rgba(255,255,255,.12)'; mg.fillStyle = '#9FB0C4';
  for (let v = 0; v <= top; v += top / 4) { mg.beginPath(); mg.moveTo(44, Y(v)); mg.lineTo(w - 6, Y(v)); mg.stroke(); mg.fillText(fmt(v / 1000, 1) + 'k', 0, Y(v) + 6); }
  RES.mon.forEach((v, m) => { mg.fillStyle = '#3987e5'; mg.fillRect(44 + m * bw + bw * 0.14, Y(v), bw * 0.4, h - 26 - Y(v)); mg.fillStyle = '#F47920'; mg.fillRect(44 + m * bw + bw * 0.54, Y(ml[m]), bw * 0.32, h - 26 - Y(ml[m])); mg.fillStyle = '#9FB0C4'; mg.fillText(MONTHS[m][0], 44 + m * bw + bw * 0.38, h - 4); });
  updateBatt(); updateSun(); }

// ---------------- battery pane ----------------
const bchart = $('bchart'), bg = bchart.getContext('2d');
function updateBatt() { $('outv').textContent = st.out ? st.out + ' h' : 'none';
  $('b2').textContent = fmt(BAT.dis / CAPU); let L = 0, un = 0; for (let h = 0; h < 8760; h++) { L += LOAD[h]; un += BAT.unmet[h]; }
  let used = 0; for (let h = 0; h < 8760; h++) used += BAT.used[h]; $('b3').textContent = fmt(used / L * 100) + ' %';
  $('b4').textContent = st.out ? fmt(BAT.outOk / BAT.outH * 100) + ' %' : 'no outages set'; $('b5').textContent = fmt(CAPU * ETA_D / 10, 1) + ' h'; }
function drawBatt() { const w = bchart.width, h = bchart.height, h0 = (st.day - 1) * 24; bg.clearRect(0, 0, w, h);
  const X = t => 40 + t / 24 * (w - 50), top = Math.max(10, Math.ceil(Math.max(...Array.from(RES.tot.subarray(h0, h0 + 24)).map(v => v / 1000), ...Array.from(LOAD.subarray(h0, h0 + 24))) / 10) * 10), Y = v => h - 26 - v / top * (h - 40);
  bg.font = '18px Consolas,monospace'; bg.fillStyle = '#9FB0C4'; bg.strokeStyle = 'rgba(255,255,255,.12)';
  for (let v = 0; v <= top; v += top / 4) { bg.beginPath(); bg.moveTo(40, Y(v)); bg.lineTo(w - 10, Y(v)); bg.stroke(); bg.fillText(fmt(v), 0, Y(v) + 6); }
  for (let j = 0; j < 24; j++) if (outage(h0 + j, st.out)) { bg.fillStyle = 'rgba(235,87,87,.25)'; bg.fillRect(X(j), 8, X(j + 1) - X(j), h - 34); }
  bg.fillStyle = 'rgba(57,135,229,.85)'; for (let j = 0; j < 24; j++) { const v = RES.tot[h0 + j] / 1000; bg.fillRect(X(j) + 2, Y(v), X(j + 1) - X(j) - 4, h - 26 - Y(v)); }
  bg.strokeStyle = '#F47920'; bg.lineWidth = 3; bg.beginPath(); for (let j = 0; j < 24; j++) { const p = [X(j + 0.5), Y(LOAD[h0 + j])]; j ? bg.lineTo(...p) : bg.moveTo(...p); } bg.stroke();
  bg.strokeStyle = '#2fbf71'; bg.beginPath(); for (let j = 0; j < 24; j++) { const p = [X(j + 1), h - 26 - BAT.soc[h0 + j] * (h - 40)]; j ? bg.lineTo(...p) : bg.moveTo(...p); } bg.stroke(); bg.lineWidth = 1;
  [0, 6, 12, 18, 24].forEach(t => { bg.fillStyle = '#9FB0C4'; bg.fillText(String(t).padStart(2, '0'), X(t) - 11, h - 3); }); }

// ---------------- shading pane ----------------
{ const S = A.res.shade; $('shBars').innerHTML = KEYS.map(k => `<div class="bar"><span>${H.arrays[k].name}</span><div><i style="width:${Math.min(100, S[k] * 5000).toFixed(0)}%"></i></div><b>${(S[k] * 100).toFixed(2)}%</b></div>`).join('');
  $('shTxt').textContent = `Yearly energy lost to shade: main roof table ${(S.Main * 100).toFixed(2)} %, lower terrace table ${(S.Lower * 100).toFixed(2)} %. No panel is shaded at any hour of the year: every panel is higher than the parapets (lowest panel edge 0.70 m, parapets 0.60 m), the AC units and water tanks stand behind the main table, and the main building stands behind the lower terrace table, so it could only block the sun when the sun is already behind the panels. Checked for all 144 cells of every panel, three sun positions per hour, every hour of the year.`; }

// ---------------- dust ----------------
const SOILD = H.SOIL.map(s => s / 15);
$('dustTab').innerHTML = MONTHS.map((m, i) => `<span>${m}</span><span>${(SOILD[i] * 100).toFixed(2)} % per day</span>`).join('');
const dustLoss = () => Math.min(0.25, SOILD[monthOf(st.day)] * st.ddays);
const modDust = new Float32Array(NM).fill(1);
function dustAlpha(m) { return Math.min(0.85, dustLoss() * 3.2) * modDust[m]; }
function updateDust() { const L = dustLoss(); $('ddv').textContent = st.ddays + ' days'; $('dl').textContent = (L * 100).toFixed(1) + ' %';
  const m = monthOf(st.day), dayE = RES.mon[m] / MDAYS[m]; $('dk').textContent = fmt(dayE * L / (1 - H.SOIL[m])) + ' kWh'; $('dq').textContent = fmt(dayE * L / (1 - H.SOIL[m]) * MDAYS[m]) + ' kWh'; paintOverlay(); }
const sprayN = 900, sprayPos = new Float32Array(sprayN * 3), sprayVel = new Float32Array(sprayN * 3);
const sprayGeo = new THREE.BufferGeometry(); sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ color: 0xcfe8ff, size: 0.05, transparent: true, opacity: 0.85, depthWrite: false })); spray.visible = false; scene.add(spray);
const orderX = Array.from({ length: NM }, (_, i) => i).sort((a, b) => MODC[a].dot(XM) - MODC[b].dot(XM)); const xs = orderX.map(i => MODC[i].dot(XM));
function startClean() { modDust.fill(1); st.clean = { t: 0, d: 8 }; spray.visible = true; }
function stepClean(dt) { if (!st.clean) return; const c = st.clean; c.t += dt; const k = Math.min(1, c.t / c.d), front = xs[0] - 1 + (xs[xs.length - 1] - xs[0] + 2) * k;
  orderX.forEach((m, j) => { if (xs[j] < front) modDust[m] = Math.max(0, modDust[m] - dt * 3); });
  const act = orderX.filter((m, j) => Math.abs(xs[j] - front) < 1.0);
  for (let i = 0; i < sprayN; i++) { if (sprayVel[i * 3 + 1] < -2.5 || sprayPos[i * 3 + 1] === 0) { if (act.length) { const m = act[(Math.random() * act.length) | 0], p = MODC[m];
        sprayPos.set([p.x + (Math.random() - 0.5) * 1.0, p.y + 0.7 + Math.random() * 0.3, p.z + (Math.random() - 0.5) * 1.8], i * 3); sprayVel.set([(Math.random() - 0.5) * 0.8, 1 + Math.random(), (Math.random() - 0.5) * 0.8], i * 3); } else sprayPos[i * 3 + 1] = -50; }
    sprayVel[i * 3 + 1] -= 9.8 * dt; for (let a = 0; a < 3; a++) sprayPos[i * 3 + a] += sprayVel[i * 3 + a] * dt; }
  sprayGeo.attributes.position.needsUpdate = true; paintOverlay();
  if (k >= 1) { st.clean = null; spray.visible = false; st.ddays = 0; $('dd').value = 0; modDust.fill(1); updateDust(); } }

// ---------------- cameras ----------------
const FWD = new THREE.Vector3(0.5, 0, 0.866);            // the panels face bearing 150 deg
const presets = {
  overview: () => [C0.clone().addScaledVector(FWD, 36).addScaledVector(XM, 22).add(new THREE.Vector3(0, 26, 0)), C0.clone().add(new THREE.Vector3(0, 7, 0))],
  top: () => [C0.clone().add(new THREE.Vector3(0, 95, 0.01)), C0.clone()],
  main: () => [ARRC.Main.clone().addScaledVector(FWD, 15).addScaledVector(XM, -9).add(new THREE.Vector3(0, 7, 0)), ARRC.Main.clone()],
  canopy: () => [ARRC.Canopy.clone().addScaledVector(FWD, -14).addScaledVector(XM, -10).add(new THREE.Vector3(0, 6, 0)), ARRC.Canopy.clone().add(new THREE.Vector3(0, -1.5, 0))],
  lower: () => [ARRC.Lower.clone().addScaledVector(FWD, 8).addScaledVector(XM, 5).add(new THREE.Vector3(0, 3.5, 0)), ARRC.Lower.clone()],
  street: () => [C0.clone().addScaledVector(FWD, 33).addScaledVector(XM, -4).setY(1.7), C0.clone().addScaledVector(XM, 2).add(new THREE.Vector3(0, 7.0, 0))],
  frame: () => [FR.clone().addScaledVector(XM, -6).addScaledVector(YM, -2.5).add(new THREE.Vector3(0, -0.6, 0)), FR.clone().addScaledVector(XM, 1.2).add(new THREE.Vector3(0, -1.2, 0))],
  under: () => [ARRC.Main.clone().addScaledVector(XM, -8.5).addScaledVector(YM, 1.2).setY(BOX.Roof.max.y + 1.65), ARRC.Main.clone().addScaledVector(XM, 4).setY(BOX.Roof.max.y + 1.4)],
  sunview: () => { const d = SUN.alt > 2 ? SUN.dir : sunPos(st.day, 12).dir; return [C0.clone().addScaledVector(d, 90), C0.clone()]; }
};
let anim = null, tour = null;
function flyTo(p, t, d = 2.2) { tour = null; anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: p, t1: t, s: performance.now(), d: d * 1000 }; }
function setCam(name, instant) { const [p, t] = presets[name](); if (instant) { anim = null; camera.position.copy(p); controls.target.copy(t); } else flyTo(p, t); document.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('on', b.dataset.cam === name)); }
function startTour() { const keys = ['overview', 'main', 'frame', 'under', 'canopy', 'lower', 'street', 'overview'].map(k => presets[k]());
  tour = { pc: new THREE.CatmullRomCurve3(keys.map(k => k[0])), tc: new THREE.CatmullRomCurve3(keys.map(k => k[1])), s: performance.now(), d: 42000 }; }

// ---------------- modes ----------------
function setMode(m) { st.mode = m;
  document.querySelectorAll('#modes button[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  document.querySelectorAll('.pane').forEach(p => p.hidden = p.dataset.pane !== m);
  labelGroups.detail = m === 'struct' && $('labelsT').classList.contains('on'); labelGroups.arr = labelGroups.bld = m !== 'struct'; setXray(m === 'struct' && st.xray);
  if (m === 'energy' || m === 'batt') updateEnergy(); if (m === 'dust') updateDust(); if (m === 'struct') setCam('frame'); if (m === 'shade' && camera.position.y < 25) setCam('overview');
  paintOverlay(); }
function setXray(on) { [...G.pv.children].forEach(c => { if (c !== overlay) c.visible = !on; }); }

// ---------------- UI ----------------
document.querySelectorAll('#modes button[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
document.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => setCam(b.dataset.cam)));
const syncDay = v => { st.day = +v; $('day').value = st.day; $('day2').value = st.day; updateSun(); if (st.mode === 'energy') updateEnergy(); if (st.mode === 'dust') updateDust(); };
const syncHour = v => { st.hour = +v; $('hour').value = st.hour; $('hour2').value = st.hour; updateSun(); };
['day','day2'].forEach(id => $(id).addEventListener('input', e => syncDay(e.target.value)));
['hour','hour2'].forEach(id => $(id).addEventListener('input', e => { st.playing = false; $('play').textContent = '▶ Play day'; syncHour(e.target.value); }));
$('play').addEventListener('click', () => { st.playing = !st.playing; $('play').textContent = st.playing ? '❚❚ Pause' : '▶ Play day'; if (st.playing && st.hour > 19.8) st.hour = 4.5; });
$('d21').addEventListener('click', () => syncDay(355)); $('j21').addEventListener('click', () => syncDay(172)); $('m21').addEventListener('click', () => syncDay(80));
$('shLive').addEventListener('click', () => { st.shYear = false; $('shLive').classList.add('on'); $('shYear').classList.remove('on'); paintOverlay(); });
$('shYear').addEventListener('click', () => { st.shYear = true; $('shYear').classList.add('on'); $('shLive').classList.remove('on'); paintOverlay(); });
$('cons').addEventListener('input', e => { st.cons = +e.target.value; updateEnergy(); });
$('exp').addEventListener('change', e => { st.exp = e.target.checked; updateEnergy(); });
$('out').addEventListener('input', e => { st.out = +e.target.value; updateEnergy(); });
$('dd').addEventListener('input', e => { st.ddays = +e.target.value; modDust.fill(1); updateDust(); });
$('clean').addEventListener('click', startClean); $('dustOff').addEventListener('click', () => { st.dustOn = !st.dustOn; $('dustOff').textContent = st.dustOn ? 'Hide dust' : 'Show dust'; paintOverlay(); });
$('xray').addEventListener('click', () => { st.xray = !st.xray; $('xray').classList.toggle('on', st.xray); setXray(st.xray); });
$('labelsT').addEventListener('click', () => { const on = !$('labelsT').classList.contains('on'); $('labelsT').classList.toggle('on', on); labelGroups.detail = on && st.mode === 'struct'; });
$('tour').addEventListener('click', startTour);
$('bPanel').addEventListener('click', () => { $('side').classList.toggle('min'); $('bPanel').textContent = $('side').classList.contains('min') ? 'Panel ▴' : 'Panel ▾'; });
$('lgS').src = TX.soe;
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (composer) composer.setSize(innerWidth, innerHeight); setFXAA(); });

// ---------------- loop ----------------
const clock = new THREE.Clock(); const cmpR = $('cmpR');
function frame(dt) { controls.update(); placeSunLight(); stepClean(dt);
  const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z); cmpR.setAttribute('transform', `rotate(${(-az / D2R + 180).toFixed(1)})`);
  composer ? composer.render() : renderer.render(scene, camera); updateLabels(); }
function loop() { requestAnimationFrame(loop); const dt = Math.min(clock.getDelta(), 0.1);
  if (st.playing) { st.hour += dt * 0.45; if (st.hour > 20) st.hour = 4.5; $('hour').value = st.hour; $('hour2').value = st.hour; updateSun(); }
  if (tour) { const k = (performance.now() - tour.s) / tour.d; if (k >= 1) tour = null; else { const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; camera.position.copy(tour.pc.getPoint(e)); controls.target.copy(tour.tc.getPoint(e)); } }
  else if (anim) { const k = Math.min(1, (performance.now() - anim.s) / anim.d), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; camera.position.lerpVectors(anim.p0, anim.p1, e); controls.target.lerpVectors(anim.t0, anim.t1, e); if (k === 1) anim = null; }
  frame(dt); }
const [p0, t0] = presets.overview(); camera.position.copy(p0); controls.target.copy(t0);
updateEnergy(); updateSun(); $('load').remove(); if (!STILL) loop();
window.SIM = { st, setMode, setCam, presets, camera, controls, scene, updateSun, updateEnergy, syncDay, syncHour, frame: () => frame(0.016), RES: () => RES, BAT: () => BAT, at, FWD, XM, YM, C0, ARRC };
})();
