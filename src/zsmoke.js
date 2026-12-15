  // =====================================================================================================
  //  FUMAÇA (sala personalizada): granada de fumaça com volume de verdade, no estilo do CS2.
  //  Cada fumaça é um domo de ~300 nuvenzinhas (quadrados virados para a câmera, 1 chamada de desenho por fumaça)
  //  que cresce a partir do ponto onde a granada caiu e não atravessa parede nem contêiner.
  //  Tiros abrem um túnel fino (pouco maior que a bala) cortado pixel a pixel, que se fecha em ~0,8 s; explosões abrem um buraco grande por ~2,2 s.
  //  Tudo é visual (cada aparelho desenha o seu); quem decide onde a fumaça está é o anfitrião (g.areas k="smoke").
  // =====================================================================================================
  const SmokeFX = (() => {
    const R = 3.4, H = 3.1, GAP0 = 0.62, LIFE = 18, FADE = 2.2, GROW = 1.5;
    const HOLE_R = 0.11, HOLE_LIFE = 0.8, BLAST_LIFE = 2.2, MAXH = 12;   // túnel da bala: 11 cm de raio (furo de ~22 cm)
    let tex = null, base = null, mat = null;
    const views = new Map(), cans = new Map(), holes = [];
    const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    function makeTex() {                                                  // nuvem macia com falhas (não é um círculo liso)
      const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.5, "rgba(255,255,255,0.8)"); g.addColorStop(0.82, "rgba(255,255,255,0.2)"); g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      x.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * 6.283, r = 18 + Math.random() * 42, px = 64 + Math.cos(a) * r, py = 64 + Math.sin(a) * r, s = 8 + Math.random() * 20;
        const h = x.createRadialGradient(px, py, 0, px, py, s); h.addColorStop(0, "rgba(0,0,0,0.35)"); h.addColorStop(1, "rgba(0,0,0,0)");
        x.fillStyle = h; x.fillRect(px - s, py - s, s * 2, s * 2);
      }
      const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t;
    }
    function ensure() {
      if (mat) return;
      tex = makeTex();
      base = new THREE.BufferGeometry();
      base.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
      base.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      base.setIndex([0, 1, 2, 0, 2, 3]);
      mat = new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, tint: { value: new THREE.Color(0xc4c4bf) }, hN: { value: 0 } }]),
        vertexShader: [
          "attribute vec3 ofs; attribute vec4 dat;", "varying vec2 vUv; varying float vA; varying float vS; varying vec3 vW;", "#include <fog_pars_vertex>",
          "void main() {", "  vUv = uv; vA = dat.y; vS = dat.w;", "  vec4 mvPosition = modelViewMatrix * vec4(ofs, 1.0);",
          "  float c = cos(dat.z), s = sin(dat.z);", "  vec2 q = vec2(c * position.x - s * position.y, s * position.x + c * position.y) * dat.x;",
          "  mvPosition.xy += q;",
          "  vW = ofs + vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * q.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * q.y;",   // o mesmo ponto no mundo
          "  gl_Position = projectionMatrix * mvPosition;", "  #include <fog_vertex>", "}",
        ].join("\n"),
        fragmentShader: [
          "uniform sampler2D map; uniform vec3 tint; uniform vec4 hA[" + MAXH + "]; uniform vec4 hB[" + MAXH + "]; uniform int hN;", "varying vec2 vUv; varying float vA; varying float vS; varying vec3 vW;", "#include <fog_pars_fragment>",
          "void main() {", "  float a = texture2D(map, vUv).a * vA;", "  if (a < 0.004) discard;",
          "  for (int i = 0; i < " + MAXH + "; i++) {",                                        // túneis das balas: some só o que está a poucos centímetros do caminho
          "    if (i >= hN) break;",
          "    vec3 p0 = hA[i].xyz, ab = hB[i].xyz - p0; float t = clamp(dot(vW - p0, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);",
          "    float r = hA[i].w; a *= smoothstep(r * 0.45, r, length(vW - p0 - ab * t));",
          "  }",
          "  if (a < 0.004) discard;", "  gl_FragColor = vec4(tint * vS, a);", "  #include <fog_fragment>", "}",
        ].join("\n"),
        transparent: true, depthWrite: false, fog: true,
      });
      mat.uniforms.map.value = tex;
      mat.uniforms.hA = { value: Array.from({ length: MAXH }, () => new THREE.Vector4()) };   // fora do merge: o merge copiaria a lista
      mat.uniforms.hB = { value: Array.from({ length: MAXH }, () => new THREE.Vector4()) };
    }
    // ---------- montar uma fumaça ----------
    function build(a) {
      ensure();
      const cx = a.x, cy = a.y, gz = a.z || 0, A = L.C.ARENA - 0.25, pts = [];
      const low = typeof S !== "undefined" && S.quality === "low", GAP = low ? 0.82 : GAP0, SZ = low ? 1.3 : 1;   // celular fraco: menos nuvenzinhas, maiores
      for (let x = -R; x <= R + 1e-6; x += GAP) for (let y = -R; y <= R + 1e-6; y += GAP) for (let z = 0.3; z <= H + 1e-6; z += GAP) {
        const jx = x + (Math.random() - 0.5) * GAP * 0.8, jy = y + (Math.random() - 0.5) * GAP * 0.8, jz = Math.max(0.25, z + (Math.random() - 0.5) * GAP * 0.6);
        const e = (jx * jx + jy * jy) / (R * R) + (jz / H) * (jz / H);
        if (e > 1) continue;
        const px = cx + jx, py = cy + jy, pz = gz + jz;
        if (Math.abs(px) > A || Math.abs(py) > A) continue;
        if (L.segBlocked(cx, cy, px, py, pz)) continue;                   // atrás de parede/contêiner (mais alto que a nuvem): não passa
        pts.push([px, pz, -py, Math.sqrt(e)]);                             // já no espaço da cena (x, altura, -y)
      }
      const n = pts.length, P = new Float32Array(n * 8);
      pts.forEach((q, i) => {
        const o = i * 8;
        P[o] = q[0]; P[o + 1] = q[1]; P[o + 2] = q[2]; P[o + 3] = q[3];
        P[o + 4] = (1.25 + Math.random() * 0.6) * SZ;                             // tamanho
        P[o + 5] = Math.random() * 6.283;                                   // giro
        P[o + 6] = (Math.random() - 0.5) * 0.25;                            // velocidade do giro
        P[o + 7] = 0.72 + 0.28 * Math.min(1, (q[1] - gz) / H) + (Math.random() - 0.5) * 0.08;   // embaixo mais escuro
      });
      const g = new THREE.InstancedBufferGeometry();
      g.index = base.index; g.setAttribute("position", base.attributes.position); g.setAttribute("uv", base.attributes.uv);
      const ofs = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), dat = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      ofs.setUsage(THREE.DynamicDrawUsage); dat.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("ofs", ofs); g.setAttribute("dat", dat); g.instanceCount = n;
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh);
      return { mesh, ofs, dat, P, n, c: [cx, gz + 1.2, -cy], age: Math.max(0, (a.dur || LIFE) - (a.t || LIFE)), order: new Uint16Array(n), d2: new Float32Array(n), cur: new Float32Array(n * 3) };
    }
    function segDist(px, py, pz, h) {                                     // distância do ponto até o segmento do tiro
      const vx = h.bx - h.ax, vy = h.by - h.ay, vz = h.bz - h.az, L2 = vx * vx + vy * vy + vz * vz || 1;
      let t = ((px - h.ax) * vx + (py - h.ay) * vy + (pz - h.az) * vz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = h.ax + vx * t - px, dy = h.ay + vy * t - py, dz = h.az + vz * t - pz;
      return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    function holeRadius(h) {                                               // abre na hora, segura um pouco e fecha devagar
      const k = h.t / h.life;
      return h.r * (k < 0.06 ? k / 0.06 : k < 0.35 ? 1 : 1 - sstep(0.35, 1, k));
    }
    function update(v, a, dt) {
      v.age += dt;
      const t = a.t === undefined ? LIFE - v.age : a.t, fade = Math.max(0, Math.min(1, t / FADE)), age = v.age;
      const P = v.P, O = v.ofs.array, D = v.dat.array, cur = v.cur, n = v.n, cam = camera.position;
      const near = holes.filter((h) => h.blast && Math.hypot(h.ax - v.c[0], h.ay - v.c[1], h.az - v.c[2]) < R + h.r + 1);   // bala: corte fino no shader
      const alphaK = [], sizeK = [];
      for (let i = 0; i < n; i++) {
        const o = i * 8, d = P[o + 3];
        const k = Math.max(0, Math.min(1, (age - d * GROW * 0.75) / (GROW * 0.55))), ease = 1 - (1 - k) * (1 - k) * (1 - k);
        const ph = P[o + 5];
        let x = v.c[0] + (P[o] - v.c[0]) * ease + Math.sin(age * 0.37 + ph) * 0.09;
        let y = v.c[1] - 0.8 + (P[o + 1] - v.c[1] + 0.8) * ease + Math.sin(age * 0.29 + ph * 1.7) * 0.06;
        let z = v.c[2] + (P[o + 2] - v.c[2]) * ease + Math.cos(age * 0.33 + ph * 0.7) * 0.09;
        let f = 1;
        for (const h of near) {
          const r = holeRadius(h); if (r <= 0.01) continue;
          const dist = Math.hypot(x - h.ax, y - h.ay, z - h.az);
          const sz = P[o + 4] * 0.5;                                      // a nuvenzinha tem tamanho: some se a borda dela tapar o túnel
          f *= sstep(r * 0.6 + sz * 0.45, r + sz * 0.95, dist);
          if (f <= 0) break;
        }
        cur[i * 3] = x; cur[i * 3 + 1] = y; cur[i * 3 + 2] = z;
        alphaK[i] = 0.7 * Math.min(1, k * 2) * fade * f;
        sizeK[i] = P[o + 4] * (0.55 + 0.45 * ease) * (1 + 0.25 * (1 - fade));
        const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z; v.d2[i] = dx * dx + dy * dy + dz * dz; v.order[i] = i;
        if (v.d2[i] < 1.6) alphaK[i] *= sstep(0.09, 1.6, v.d2[i]);          // colada na câmera: some (menos pintura na tela)
      }
      const d2 = v.d2;
      const ord = Array.prototype.slice.call(v.order).sort((p, q) => d2[q] - d2[p]);   // de trás para a frente (transparência certa)
      for (let j = 0; j < n; j++) {
        const i = ord[j], o = i * 8;
        O[j * 3] = cur[i * 3]; O[j * 3 + 1] = cur[i * 3 + 1]; O[j * 3 + 2] = cur[i * 3 + 2];
        D[j * 4] = sizeK[i]; D[j * 4 + 1] = alphaK[i]; D[j * 4 + 2] = P[o + 5] + age * P[o + 6]; D[j * 4 + 3] = P[o + 7];
      }
      v.ofs.needsUpdate = true; v.dat.needsUpdate = true;
    }
    function drop(v) { scene.remove(v.mesh); v.mesh.geometry.dispose(); }
    // ---------- granada voando ----------
    const flyMats = {};
    function canView(k) {                                                 // modelos do pacote "Flat Grenades" (sem a argola: o pino já foi puxado), maiores para dar para ver de longe
      const o = GrenMdl.make(k, (c) => flyMats[c] || (flyMats[c] = new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.15 })), false);
      o.g.scale.setScalar(1.7); scene.add(o.g); return o.g;
    }
    // ---------- por quadro ----------
    function sync(g, dt) {
      const pvp = !!g && (g.gm === "pvp" || g.gm === "dev");            // laboratório do Zumbi Developer também
      const seen = new Set();
      if (pvp) for (const a of g.areas || []) {
        if (a.k !== "smoke") continue;
        seen.add(a.id);
        let v = views.get(a.id); if (!v) { v = build(a); views.set(a.id, v); }
        update(v, a, dt);
      }
      for (const [id, v] of views) if (!seen.has(id)) { drop(v); views.delete(id); }
      const seenC = new Set();
      if (pvp) for (const p of g.pots || []) {
        if (p.k !== "smoke" && p.k !== "frag") continue;
        seenC.add(p.id);
        let c = cans.get(p.id); if (!c) { c = canView(p.k); cans.set(p.id, c); }
        c.position.set(p.x, p.z, -p.y); c.rotation.set(g.time * 11 + p.id, Math.atan2(p.vx || 0, p.vy || 1), 0.4);
      }
      for (const [id, c] of cans) if (!seenC.has(id)) { scene.remove(c); cans.delete(id); }
      for (let i = holes.length - 1; i >= 0; i--) { holes[i].t += dt; if (holes[i].t >= holes[i].life) holes.splice(i, 1); }
      if (!views.size) holes.length = 0;
      if (mat) {
        let n = 0; const A = mat.uniforms.hA.value, B = mat.uniforms.hB.value;
        for (let i = holes.length - 1; i >= 0 && n < MAXH; i--) { const h = holes[i]; if (h.blast) continue; const r = holeRadius(h); if (r <= 0.004) continue; A[n].set(h.ax, h.ay, h.az, r); B[n].set(h.bx, h.by, h.bz, 0); n++; }
        mat.uniforms.hN.value = n;
      }
    }
    function ray(ax, ay, az, bx, by, bz) {                                // tiro (espaço da cena): abre um túnel se passar perto de alguma fumaça
      if (!views.size) return;
      const h = { ax, ay, az, bx, by, bz, r: HOLE_R, t: 0, life: HOLE_LIFE, blast: false };
      let hit = false; for (const v of views.values()) if (segDist(v.c[0], v.c[1], v.c[2], h) < R + 1) { hit = true; break; }
      if (!hit) return;
      holes.push(h); if (holes.length > 48) holes.shift();
    }
    function blast(x, y, z, r) {                                          // explosão (espaço da cena): buraco grande
      if (!views.size) return;
      holes.push({ ax: x, ay: y, az: z, bx: x, by: y, bz: z, r: r || 2.6, t: 0, life: BLAST_LIFE, blast: true }); if (holes.length > 48) holes.shift();
    }
    function inside(x, y, z) {                                            // ponto (espaço da cena) dentro de uma fumaça cheia?
      for (const v of views.values()) if (Math.hypot((x - v.c[0]) / R, (y - (v.c[1] - 1.2)) / H, (z - v.c[2]) / R) < 0.85 && v.age > GROW) return true;
      return false;
    }
    function clear() { for (const v of views.values()) drop(v); views.clear(); for (const c of cans.values()) scene.remove(c); cans.clear(); holes.length = 0; }
    return { sync, ray, blast, inside, clear, count: () => views.size, holes: () => holes.length, sizes: () => [...views.values()].map((v) => v.n) };
  })();
