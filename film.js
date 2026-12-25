// The page in which film.py draws. It knows nothing about the game: ready matrices, meshes and lights come in, pictures go out.
/* global THREE */
const F32 = (s) => new Float32Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
let R, S, C, flash, key, fill, W, H, page, ctx, job;
const tex = {}, meshes = {}, models = {}, pool = {}, sky = { value: null };
const picture = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function texture(name, src, soft) {
  const t = new THREE.Texture(await picture(src));
  t.magFilter = THREE.NearestFilter; t.minFilter = soft ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
  t.generateMipmaps = !!soft; t.anisotropy = soft ? 4 : 1; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  tex[name] = t;
}
// Light that is already known: a torch on the wall, the sky, corners in shadow.
function lit(m, own) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uAmb = m.userData.amb; s.uniforms.uSky = sky;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + (own ? "varying vec3 vUp;" : "attribute vec4 baked; attribute float ao; varying vec4 vBaked; varying float vAo;"))
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n" + (own ? "vUp = normalize(mat3(modelMatrix) * objectNormal);" : "vBaked = baked; vAo = ao;"));
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + (own ? "varying vec3 vUp; uniform vec3 uAmb;" : "varying vec4 vBaked; varying float vAo; uniform vec3 uSky;"))
      .replace("#include <map_fragment>", "#include <map_fragment>\n" + (own ? "" : "diffuseColor.rgb *= vAo;"))
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * " + (own ? "uAmb * (0.7 + 0.3 * vUp.y + 0.12 * abs(vUp.x));" : "(vBaked.rgb + uSky * vBaked.a) / max(vAo, 0.3);"));
  };
  m.customProgramCacheKey = () => (own ? "own" : "block");
  return m;
}
async function setup(o) {
  job = o; W = o.W; H = o.H;
  R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  R.setSize(W, H); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.toneMapping = THREE.ACESFilmicToneMapping;
  sky.value = new THREE.Color(0); S = new THREE.Scene(); S.fog = new THREE.FogExp2(0, 0.02); S.background = new THREE.Color(0);
  C = new THREE.PerspectiveCamera(70, W / H, 0.05, 300);
  flash = new THREE.SpotLight(0xfff1d6, 0, 40, 0.62, 0.75, 1.4);
  key = new THREE.SpotLight(0xbfd2ff, 0, 60, 0.7, 0.5, 0);
  for (const l of [flash, key]) { l.castShadow = true; l.shadow.mapSize.set(o.shadow ?? 1024, o.shadow ?? 1024); l.shadow.bias = -0.0012; l.shadow.normalBias = 0.02; l.shadow.camera.near = 0.2; l.shadow.radius = 3; S.add(l, l.target); }
  fill = new THREE.HemisphereLight(0x8fa6c8, 0x2a2420, 0); S.add(fill);
  for (const [k, v] of Object.entries(o.textures)) await texture(k, v.src, v.soft);
  for (const [k, v] of Object.entries(o.models)) models[k] = v;
  page = document.createElement("canvas"); page.width = W; page.height = H; ctx = page.getContext("2d");
  document.body.append(page);
}
function geometry(d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(F32(d.pos), 3)); g.setAttribute("normal", new THREE.BufferAttribute(F32(d.nor), 3)); g.setAttribute("uv", new THREE.BufferAttribute(F32(d.uv), 2));
  if (d.baked) { g.setAttribute("baked", new THREE.BufferAttribute(F32(d.baked), 4)); g.setAttribute("ao", new THREE.BufferAttribute(F32(d.ao), 1)); }
  const n = g.attributes.position.count / 4, i = new Uint32Array(n * 6);
  for (let k = 0; k < n; k++) i.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);
  g.setIndex(new THREE.BufferAttribute(i, 1));
  return g;
}
function world(id) {
  if (meshes[id]) return meshes[id];
  const all = new THREE.Group();
  for (const p of job.meshes[id]) {
    const clear = p.kind === "clear";
    const m = new THREE.Mesh(geometry(p), lit(new THREE.MeshLambertMaterial({ map: tex[p.tex], alphaTest: clear ? 0 : 0.4, transparent: clear, side: p.kind === "solid" ? THREE.FrontSide : THREE.DoubleSide, depthWrite: !clear })));
    m.castShadow = !clear; m.receiveShadow = true; all.add(m);
  }
  return (meshes[id] = all);
}
function body(name, n) {
  const list = (pool[name] ??= []);
  while (list.length <= n) {
    const g = new THREE.Group(), amb = { value: new THREE.Color() };
    const mat = lit(new THREE.MeshLambertMaterial({ map: tex[name], alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex[name + ":glow"], emissiveIntensity: 2.6 }), true);
    mat.userData.amb = amb; g.userData.amb = amb;
    for (const b of models[name]) { const m = new THREE.Mesh(geometry(b), mat); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); }
    S.add(g); list.push(g);
  }
  return list[n];
}
let shown;
function draw(f) {
  const w = world(f.world);
  if (shown !== w) { if (shown) S.remove(shown); S.add((shown = w)); }
  for (const l of Object.values(pool)) for (const g of l) g.visible = false;
  const used = {};
  for (const b of f.bodies) {
    const g = body(b.model, (used[b.model] = (used[b.model] ?? -1) + 1));
    g.visible = true; g.userData.amb.value.setRGB(...b.amb);
    g.children.forEach((m, i) => { const a = b.m, k = i * 12; m.matrix.set(a[k], a[k + 1], a[k + 2], a[k + 3], a[k + 4], a[k + 5], a[k + 6], a[k + 7], a[k + 8], a[k + 9], a[k + 10], a[k + 11], 0, 0, 0, 1); m.matrixWorldNeedsUpdate = true; });
  }
  const c = f.cam;
  C.fov = c.fov; C.updateProjectionMatrix(); C.position.set(...c.p); C.up.set(0, 1, 0); C.lookAt(...c.to); if (c.roll) C.rotateZ(c.roll); C.updateMatrixWorld();
  const L = f.light, right = new THREE.Vector3(1, 0, 0).applyQuaternion(C.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(C.quaternion);
  flash.intensity = L.flash; flash.position.copy(C.position).addScaledVector(right, 0.28).addScaledVector(up, -0.22); flash.target.position.set(...c.to); flash.angle = L.angle ?? 0.62;
  key.intensity = L.key; if (L.key) { key.position.set(...L.from); key.target.position.set(...L.to); key.color.set(L.color); key.angle = L.wide ?? 0.7; }
  key.castShadow = L.key > 0; flash.castShadow = L.flash > 0; fill.intensity = L.fill;
  sky.value.setRGB(...f.sky);
  S.fog.color.set(f.fog.color); S.fog.density = f.fog.density; S.background.set(f.fog.color); R.toneMappingExposure = f.exposure ?? 1;
  R.render(S, C);
  ctx.filter = "none"; ctx.drawImage(R.domElement, 0, 0);
  if (f.vignette) { const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 1.02); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, `rgba(0,0,0,${f.vignette})`); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H); }
  if (f.fade) { ctx.fillStyle = `rgba(0,0,0,${f.fade})`; ctx.fillRect(0, 0, W, H); }
  const k = H / 720;
  const line = (s, x, y, size, col, align, bold) => {
    ctx.font = `${bold ? "bold " : ""}${size * k}px "DejaVu Sans"`; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineWidth = 5 * k; ctx.strokeStyle = "rgba(0,0,0,.75)"; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
  };
  if (f.title) line(f.title, W / 2, 44 * k, 30, "#f4bf71", "center", true);
  if (f.text) f.text.split("\n").forEach((s, i, l) => line(s, W / 2, H - (46 + (l.length - 1 - i) * 34) * k, 25, "#f1ecdc", "center"));
  (f.sound ?? []).forEach((s, i) => line(s, W - 26 * k, H - (110 + i * 30) * k, 19, "#c9d3da", "right"));
  // Labels are placed as if the picture were 1280 x 720.
  for (const l of f.labels ?? []) line(l[0], l[1] * k, l[2] * k, l[3] ?? 18, l[4] ?? "#e9e5d6", l[5] ?? "center");
  return page.toDataURL("image/jpeg", 0.93).split(",")[1];
}
