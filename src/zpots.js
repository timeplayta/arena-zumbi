  // ======================================================================
  //  POÇÕES ARREMESSÁVEIS (teste) — visual: garrafa voando, poça de fogo e nuvem de cura
  // ======================================================================
  const PotFX = (() => {
    const COL = { fire: 0xff6a1a, heal: 0x3dff7a };
    const radial = (stops) => {
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      stops.forEach((s) => gr.addColorStop(s[0], s[1])); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    };
    const flameTex = (() => {                                     // chama: gota com miolo claro
      const c = document.createElement("canvas"); c.width = 32; c.height = 64;
      const x = c.getContext("2d"), gr = x.createRadialGradient(16, 46, 0, 16, 40, 30);
      gr.addColorStop(0, "rgba(255,200,80,1)"); gr.addColorStop(0.3, "rgba(255,120,20,0.95)"); gr.addColorStop(0.65, "rgba(220,40,0,0.6)"); gr.addColorStop(1, "rgba(120,10,0,0)");
      x.fillStyle = gr; x.beginPath(); x.moveTo(16, 0); x.quadraticCurveTo(32, 36, 28, 50); x.quadraticCurveTo(16, 68, 4, 50); x.quadraticCurveTo(0, 36, 16, 0); x.fill();
      return new THREE.CanvasTexture(c);
    })();
    const poolTex = { fire: radial([[0, "rgba(255,110,10,0.95)"], [0.45, "rgba(200,40,0,0.85)"], [0.8, "rgba(60,15,5,0.6)"], [1, "rgba(30,10,5,0)"]]), heal: radial([[0, "rgba(40,255,110,0.75)"], [0.6, "rgba(20,200,80,0.5)"], [1, "rgba(10,120,40,0)"]]) };
    const wallTex = (() => {                                      // parede da nuvem: some para cima
      const c = document.createElement("canvas"); c.width = 4; c.height = 64;
      const x = c.getContext("2d"), gr = x.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.6, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0.9)");
      x.fillStyle = gr; x.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(c);
    })();
    const dotTex = radial([[0, "rgba(255,255,255,1)"], [0.4, "rgba(255,255,255,0.5)"], [1, "rgba(255,255,255,0)"]]);
    const addMat = (map, color, op, normal) => new THREE.MeshBasicMaterial({ map, color: color || 0xffffff, transparent: true, opacity: op, blending: normal ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const disc = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
    const tube = new THREE.CylinderGeometry(1, 1, 2.2, 28, 1, true).translate(0, 1.1, 0);
    // ---------- modelos GoldSrc (CS 1.6) convertidos: ver potdata.js ----------
    const texCache = {};
    const gsTex = (uri) => texCache[uri] || (texCache[uri] = new THREE.TextureLoader().load(uri));
    // luz do ambiente forte (tarde) deixava a pele dos braços amarela/estourada: escurece o material na proporção da luz
    function vmShade(mats) { const L = hemi.intensity + moon.intensity * 0.8, f = Math.max(0.45, Math.min(1, 1.15 / L)); for (const m of mats) m.color.setScalar(f); }
    function gsGeom(J, skinned) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(J.pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(J.nrm, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(J.uv, 2));
      if (skinned) {
        const n = J.bi.length, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) { si[i * 4] = J.bi[i]; sw[i * 4] = 1; }
        g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
      }
      const keys = Object.keys(J.groups), idx = [];
      keys.forEach((k, m) => { g.addGroup(idx.length, J.groups[k].length, m); for (const v of J.groups[k]) idx.push(v); });
      g.setIndex(idx);
      const mats = keys.map((k) => new THREE.MeshLambertMaterial({ map: gsTex(J.tex[k]), skinning: !!skinned, side: THREE.DoubleSide }));
      return { g, mats, keys };
    }
    // objeto parado (garrafa voando): centraliza, converte eixos (x frente, y esquerda, z cima) e põe no tamanho certo em metros
    function gsStatic(J, size) {
      const P = J.pos, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let i = 0; i < P.length; i++) { const a = i % 3; lo[a] = Math.min(lo[a], P[i]); hi[a] = Math.max(hi[a], P[i]); }
      const c = lo.map((v, a) => (v + hi[a]) / 2), s = size / Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      const { g, mats, keys } = gsGeom(J, false), pos = g.attributes.position, nr = g.attributes.normal;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) - c[0], y = pos.getY(i) - c[1], z = pos.getZ(i) - c[2]; pos.setXYZ(i, x * s, z * s, -y * s);
        nr.setXYZ(i, nr.getX(i), nr.getZ(i), -nr.getY(i));
      }
      return { g, mats, keys, c, s };
    }
    let MW = null;
    function worldModels() {
      if (MW) return MW;
      const fire = gsStatic(POT_MODELS.w, 0.3), heal = gsStatic(POT_MODELS.p, 0.26);
      // ponta do pano do molotov (onde fica a chama)
      const P = POT_MODELS.w.pos, rag = POT_MODELS.w.groups["0"], tip = [0, 0, 0];
      let far = -1; for (const v of rag) { const x = P[v * 3] - fire.c[0], y = P[v * 3 + 1] - fire.c[1], z = P[v * 3 + 2] - fire.c[2], d = Math.hypot(x, y, z); if (d > far) { far = d; tip[0] = x * fire.s; tip[1] = z * fire.s; tip[2] = -y * fire.s; } }
      fire.tip = tip;
      return (MW = { fire, heal });
    }
    function bottle(k) {
      const M = worldModels()[k], g = new THREE.Group();
      g.add(new THREE.Mesh(M.g, M.mats));
      if (k === "fire") {                                           // pano em chamas
        const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, depthWrite: false, opacity: 0.95 }));
        f.scale.set(0.16, 0.28, 1); f.position.set(M.tip[0], M.tip[1] + 0.08, M.tip[2]); g.add(f); g.userData.flame = f;
      }
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: COL[k], transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      gl.scale.set(0.45, 0.45, 1); g.add(gl);
      scene.add(g); return g;
    }
    const potV = new Map(), areaV = new Map();
    // luzes do fogo criadas uma vez só: adicionar luz nova faz o three.js recompilar todos os materiais (travada)
    let LT = [];
    function areaView(a) {
      const root = new THREE.Group(), fire = a.k === "fire", parts = [];
      const pool = new THREE.Mesh(disc, addMat(poolTex[a.k], 0xffffff, 0.9, true)); pool.position.y = 0.04; pool.renderOrder = 3; root.add(pool);
      let wall = null, light = null;
      if (fire) {
        for (let i = 0; i < Math.round(16 * fxK() + 4); i++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, depthWrite: false, opacity: 0.95 }));
          const r = Math.sqrt(Math.random()) * a.r * 0.85, an = Math.random() * 6.283;
          parts.push({ sp, x: Math.cos(an) * r, z: Math.sin(an) * r, ph: Math.random() * 6.283, s: 0.6 + Math.random() * 0.7 }); root.add(sp);
        }
        const free = LT.find((q) => !q.used); if (free) { free.used = true; light = free; free.l.position.set(a.x, a.z + 1, -a.y); }
      } else {
        wall = new THREE.Mesh(tube, addMat(wallTex, 0x2bd862, 0.35, true)); wall.renderOrder = 3; root.add(wall);
        for (let i = 0; i < Math.round(14 * fxK() + 4); i++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0x3dff7a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
          const r = Math.sqrt(Math.random()) * a.r * 0.9, an = Math.random() * 6.283;
          parts.push({ sp, x: Math.cos(an) * r, z: Math.sin(an) * r, ph: Math.random(), s: 0.1 + Math.random() * 0.08 }); root.add(sp);
        }
      }
      root.position.set(a.x, a.z, -a.y); scene.add(root);
      return { root, pool, wall, parts, light, fire, dur: a.t, r: a.r };
    }
    let warmed = false;
    function ensureLights() {                                      // luzes do fogo/cura: sempre na cena (a contagem de luzes não muda e nada recompila)
      if (!LT.length) LT = [0, 1].map(() => { const l = new THREE.PointLight(0xff6a1a, 0, 9, 2); scene.add(l); return { l, used: false }; });
    }
    function warm() {                                              // compila os materiais das poções antes de usar (sem travar no 1º arremesso)
      if (warmed) return;
      warmed = true;
      ensureLights();
      const tmp = [bottle("fire"), bottle("heal")], ar = [areaView({ k: "fire", x: 0, y: 0, z: -50, r: 3, t: 1 }), areaView({ k: "heal", x: 0, y: 0, z: -50, r: 3.5, t: 1 })];
      try { renderer.compile(scene, camera); } catch (e) {}
      for (const o of tmp) scene.remove(o);
      for (const v of ar) { if (v.light) { v.light.used = false; v.light.l.intensity = 0; } scene.remove(v.root); }
    }
    function sync(g, t) {
      if (!warmed && g.gm === "infect") warm();
      const pots = g.pots || [], areas = g.areas || [];
      const seenP = new Set();
      for (const p of pots) {
        if (p.k === "smoke" || p.k === "frag") continue;            // granadas da sala personalizada: desenhadas em zsmoke.js
        seenP.add(p.id);
        let v = potV.get(p.id); if (!v) { v = bottle(p.k); potV.set(p.id, v); }
        v.position.set(p.x, p.z, -p.y); v.rotation.set(t * 9 + p.id, Math.atan2(p.vx || 0, p.vy || 1), 0);
        if (v.userData.flame) { const f = v.userData.flame, k = 0.85 + 0.25 * Math.sin(t * 31 + p.id); f.scale.set(0.16 * k, 0.28 * k, 1); }
      }
      for (const [id, v] of potV) if (!seenP.has(id)) { scene.remove(v); potV.delete(id); }
      const seenA = new Set();
      for (const a of areas) {
        if (a.k === "smoke") continue;
        seenA.add(a.id);
        let v = areaV.get(a.id); if (!v) { v = areaView(a); areaV.set(a.id, v); }
        const life = Math.max(0, a.t), fadeIn = Math.min(1, (v.dur - life) / 0.25 + 0.2), fadeOut = Math.min(1, life / 0.8), k = Math.min(fadeIn, fadeOut);
        v.pool.scale.setScalar(v.r * (0.6 + 0.4 * fadeIn)); v.pool.material.opacity = (v.fire ? 0.85 + Math.sin(t * 17) * 0.1 : 0.7) * k;
        if (v.wall) { v.wall.scale.set(v.r, 0.4 + 0.6 * fadeIn, v.r); v.wall.material.opacity = (0.35 + Math.sin(t * 3) * 0.06) * k; }
        for (const q of v.parts) {
          if (v.fire) {
            const f = 0.75 + 0.35 * Math.sin(t * 13 + q.ph) + 0.15 * Math.sin(t * 29 + q.ph * 2);
            q.sp.scale.set(q.s * 0.7 * f, q.s * 1.5 * f * k, 1); q.sp.position.set(q.x, q.s * 0.7 * f * k, q.z); q.sp.material.opacity = 0.85 * k;
          } else {
            const u = (t * 0.45 + q.ph) % 1;
            q.sp.position.set(q.x, u * 2.2, q.z); q.sp.scale.setScalar(q.s); q.sp.material.opacity = Math.sin(u * Math.PI) * 0.9 * k;
          }
        }
        if (v.light) v.light.l.intensity = (0.8 + Math.sin(t * 19) * 0.2 + Math.sin(t * 7) * 0.15) * k;
      }
      for (const [id, v] of areaV) if (!seenA.has(id)) { if (v.light) { v.light.used = false; v.light.l.intensity = 0; } scene.remove(v.root); areaV.delete(id); }
    }
    function burst(k, x, y, z) {                                   // garrafa quebrando: cacos e faísca
      for (let i = 0, n = Math.round(10 * fxK()) + 4; i < n; i++) fxSpark.emit(x, z + 0.2, -y, (Math.random() - 0.5) * 5, 1 + Math.random() * 3, (Math.random() - 0.5) * 5, 0.35 + Math.random() * 0.4, 1);
    }
    function clear() { for (const v of potV.values()) scene.remove(v); potV.clear(); for (const v of areaV.values()) scene.remove(v.root); areaV.clear(); for (const q of LT) { q.used = false; q.l.intensity = 0; } }
    function lightsOn(v) { for (const q of LT) q.l.visible = v; }   // fora da Infecção as 2 luzes ficam desligadas (cada luz pesa em todo vértice/pixel)
    return { sync, burst, clear, gsGeom, flameTex, worldModels, vmShade, warm, ensureLights, lightsOn };
  })();
  // ---------- modelos de fumaça e granada (grendata.js): peças com cor própria; a argola e o pino ficam num grupo separado ----------
  const GrenMdl = (() => {
    const cache = {};
    function parts(k) {                                            // geometrias montadas uma vez: { body: [[geo, cor]], ring: [[geo, cor]], rc: centro da argola }
      if (cache[k]) return cache[k];
      const body = [], ring = [], rc = new THREE.Vector3(); let n = 0;
      for (const q of GREN_MODELS[k]) if (q.r) for (let i = 0; i < q.p.length; i += 3) { rc.x += q.p[i]; rc.y += q.p[i + 1]; rc.z += q.p[i + 2]; n++; }
      rc.multiplyScalar(1 / (Math.max(1, n) * 10000));
      for (const q of GREN_MODELS[k]) {
        const a = new Float32Array(q.p.length);
        for (let i = 0; i < a.length; i += 3) { a[i] = q.p[i] / 10000 - (q.r ? rc.x : 0); a[i + 1] = q.p[i + 1] / 10000 - (q.r ? rc.y : 0); a[i + 2] = q.p[i + 2] / 10000 - (q.r ? rc.z : 0); }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3)); g.computeVertexNormals();
        (q.r ? ring : body).push([g, q.c]);
      }
      return (cache[k] = { body, ring, rc });
    }
    // mk(cor) -> material; devolve { g, ring } (ring = null quando sem argola)
    function make(k, mk, withRing) {
      const P = parts(k), g = new THREE.Group();
      for (const [geo, c] of P.body) g.add(new THREE.Mesh(geo, mk(c)));
      let ring = null;
      if (withRing) { ring = new THREE.Group(); ring.position.copy(P.rc); for (const [geo, c] of P.ring) ring.add(new THREE.Mesh(geo, mk(c))); g.add(ring); }
      return { g, ring };
    }
    return { make };
  })();
  // ---------- sala personalizada: fumaça e granada nas mãos padrão do Arena Zumbi (as mesmas das armas e da faca) ----------
  // G/H tira a granada na mão direita; o clique faz a mão esquerda puxar o pino e a direita arremessar.
  // models: grupos trocáveis (setModel) para quando houver modelos próprios de fumaça e granada.
  const GrenVM = (() => {
    let G = null, rh = null, lh = null, HM = null, lr = null, hold = null, ring = null, ringHome = null, models = {};
    let act = false, kind = "", phase = "", t = 0, released = false, onRel = null, want = false, grabbed = false, dbg = null;
    const DEPLOY = 0.32, PIN = 0.46, THROW = 0.52, REL = 0.24, GRAB = 0.2;
    // poses da mão direita no espaço do viewmodel: [x, y, z, rx, ry, rz]
    const K_HOLD = [0.14, -0.125, -0.34, 0.4, -0.2, 0.2];
    const K_PIN = [0.11, -0.11, -0.35, 0.45, -0.05, 0.15];
    const K_THROW = [[0, K_PIN], [0.15, [0.2, -0.07, -0.31, 0.95, -0.25, 0.35]], [0.28, [0.04, -0.04, -0.64, -0.8, -0.1, 0.1]], [THROW, [-0.02, -0.55, -0.5, -1.4, 0.0, 0.0]]];
    const LROT = [0.35, -1.1, -1.0]; let GROT = Math.PI;      // LROT: mão esquerda virada para a direita, de frente para a granada
    const sm = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
    const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
    function keys(K, tt) {
      for (let i = 1; i < K.length; i++) if (tt <= K[i][0]) return mix(K[i - 1][1], K[i][1], sm((tt - K[i - 1][0]) / (K[i][0] - K[i - 1][0])));
      return K[K.length - 1][1].slice();
    }
    // mão direita segurando como no manual do exército (FM 3-23.30): granada em pé, alavanca apoiada entre a 1ª e a 2ª junta do
    // polegar, os outros dedos em volta do corpo e a argola do lado oposto à palma, virada para a mão esquerda.
    // Ângulos em volta do eixo da granada: 0 = direita (+x), π/2 = trás (+z, onde fica a alavanca), π = esquerda, -π/2 = frente.
    // R(y): raio do corpo na altura y (centro do corpo = 0). Medidas em metros, como a mão das armas.
    function gripHand(M, R, ys, ty0, ty1) {
      const h = new THREE.Group(), fingers = [];
      const TH0 = -0.12, rks = [0.0094, 0.0097, 0.0091, 0.008], Ls = [0.074, 0.08, 0.075, 0.06];
      const at = (a, rr, y) => [rr * Math.cos(a), y, rr * Math.sin(a)];
      for (let i = 0; i < 4; i++) {                              // dedos: da palma (direita) pela frente até o lado esquerdo
        const y = ys[i], rk = rks[i], rho = R(y) + rk * 0.92, span = Math.min(2.4, Ls[i] / rho), seg = [0, 0.44, 0.74, 1];
        const pts = seg.map((u) => at(TH0 - span * u, rho, y - u * 0.004));
        fingers.push(HK.finger(h, M.glove, pts, [rk * 1.1, rk, rk * 0.95, rk * 0.86], new THREE.Vector3(0, 1, 0), [0.25, 0.6, 0.5]));
        const k = at(TH0 + 0.06, rho + rk * 0.5, y); HK.ball(h, M.pad, k[0], k[1], k[2], 0.0075, rk * 0.85, 0.0075);   // protetor do nó
      }
      // palma: no lado direito, encostada no corpo
      const R0 = R(-0.004), pa = 0.38, pr = R0 + 0.013, pg = new THREE.Group();
      pg.position.set(pr * Math.cos(pa), -0.006, pr * Math.sin(pa)); pg.rotation.y = -pa; h.add(pg);
      HK.ball(pg, M.glove, 0, 0, 0, 0.014, 0.043, 0.036);
      HK.ball(pg, M.glove, -0.003, -0.03, 0.014, 0.013, 0.02, 0.026);              // calcanhar da mão
      HK.ball(h, M.glove, ...at(0.95, R(-0.02) + 0.012, -0.022), 0.017, 0.022, 0.017);   // monte do polegar, atrás
      // polegar: em pé, deitado sobre a alavanca (atrás do corpo), da base até perto da espoleta
      const tR = (y) => R(Math.min(y, ty1 - 0.004)) + 0.0115;
      const thumb = HK.finger(h, M.glove, [at(1.05, tR(ty0), ty0), at(1.4, tR(ty0 + 0.022), ty0 + 0.022), at(1.55, tR(ty1 - 0.016), ty1 - 0.016), at(1.6, tR(ty1), ty1)],
        [0.0118, 0.0108, 0.0099, 0.009], new THREE.Vector3(1, 0, 0), [0.2, 0.4, 0.4]);
      // antebraço saindo do pulso, para baixo e para trás
      const arm = new THREE.Group(); arm.position.set(pr * Math.cos(pa) + 0.002, -0.048, pr * Math.sin(pa) + 0.004); arm.rotation.set(1.15, 0.75, 0); h.add(arm);
      HK.forearm(M, arm, 1);
      return { g: h, fingers, thumb };
    }
    // mão esquerda como na foto de referência (primeira pessoa): dorso para cima, braço vindo de baixo à esquerda,
    // polegar apontando para a direita; o indicador engancha na argola. Pulso na origem, mão para -z, dorso para +y, polegar em +x.
    const HOOK = new THREE.Vector3(0.027, -0.03, -0.14);
    function pinHand(M) {
      const h = new THREE.Group();
      HK.ball(h, M.glove, 0.0, 0.0, -0.045, 0.04, 0.014, 0.046);                    // dorso/palma
      HK.ball(h, M.glove, 0.03, -0.012, -0.03, 0.017, 0.015, 0.024);                // monte do polegar
      const kn = [[0.027, 0.0095], [0.008, 0.0098], [-0.011, 0.0092], [-0.028, 0.0082]];
      let index = null;
      kn.forEach(([x, rk], i) => {
        HK.ball(h, M.pad, x, 0.011, -0.083, 0.008, 0.0045, 0.008);                  // protetor do nó
        if (i === 0) index = HK.finger(h, M.glove, [[x, 0.002, -0.085], [x + 0.002, -0.004, -0.124], [x + 0.002, -0.02, -0.146], [HOOK.x, -0.036, -0.138]],
          [rk * 1.1, rk, rk * 0.95, rk * 0.86], new THREE.Vector3(1, 0, 0), [0.3, 0.6, 0.5]);
        else HK.finger(h, M.glove, [[x, 0.002, -0.085], [x, -0.008, -0.118], [x, -0.03, -0.122], [x, -0.04, -0.104]],
          [rk * 1.1, rk, rk * 0.95, rk * 0.86], new THREE.Vector3(1, 0, 0), [0.3, 0.6, 0.5]);
      });
      HK.finger(h, M.glove, [[0.036, -0.012, -0.026], [0.054, -0.015, -0.05], [0.066, -0.012, -0.074], [0.074, -0.008, -0.094]],
        [0.0118, 0.0108, 0.0099, 0.009], new THREE.Vector3(0, 1, 0), [0.2, 0.4, 0.4]);   // polegar para a direita
      const arm = new THREE.Group(); arm.position.set(0, -0.002, -0.004); h.add(arm); HK.forearm(M, arm, 1);
      return { g: h, index };
    }
    function buildModels() {
      const mats = {}, mk = (c) => mats[c] || (mats[c] = new THREE.MeshStandardMaterial({ color: Math.max(c, 0x262626) === c ? c : 0x262626, roughness: 0.72, metalness: 0.05, flatShading: true }));
      for (const k of ["smoke", "frag"]) {
        const o = GrenMdl.make(k, mk, true);
        o.g.position.y = k === "frag" ? -0.0035 : 0; o.g.rotation.y = GROT;   // centro do corpo na origem; alavanca contra a palma, argola para a mão esquerda
        // granada: esfera de 6,8 cm; fumaça: lata de 5 cm de diâmetro
        const hand = k === "frag" ? gripHand(HM, (y) => Math.sqrt(Math.max(0.00012, 0.034 * 0.034 - y * y)), [0.016, -0.002, -0.019, -0.031], -0.022, 0.03)
          : gripHand(HM, () => 0.025, [0.018, 0.0, -0.018, -0.034], -0.024, 0.052);
        models[k] = { g: o.g, ring: o.ring, hand, home: { p: o.ring.position.clone(), r: o.ring.rotation.clone() } };
        o.g.visible = false; hand.g.visible = false; hold.add(o.g); rh.add(hand.g);
      }
    }
    function ensure() {
      if (G) return;
      const M = HK.mats((o) => new THREE.MeshStandardMaterial(o));
      G = new THREE.Group(); G.visible = false; vmFov.add(G);
      rh = new THREE.Group(); G.add(rh);
      HM = M; hold = new THREE.Group(); rh.add(hold);
      lh = new THREE.Group(); G.add(lh);
      lr = pinHand(M); lh.add(lr.g);
      lh.visible = false;
      buildModels();
    }
    function showModel() { for (const k in models) { models[k].g.visible = k === kind; models[k].hand.g.visible = k === kind; } }
    function resetRing() {
      const m = models[kind]; if (!m) return;
      ring = m.ring; ringHome = m.home;
      if (ring.parent !== m.g) m.g.add(ring);
      ring.position.copy(ringHome.p); ring.rotation.copy(ringHome.r); ring.visible = true;
    }
    function start(k, release) {
      if (act) return false;
      ensure(); act = true; kind = k; phase = "deploy"; t = 0; released = false; onRel = release; want = false; grabbed = false;
      showModel(); resetRing(); hold.visible = true; lh.visible = false; G.visible = true;
      return true;
    }
    function fire() {
      if (!act || (phase !== "hold" && phase !== "deploy")) return false;
      if (phase === "deploy") { want = true; return true; }
      phase = "pullpin"; t = 0; return true;
    }
    const holding = () => act && (phase === "deploy" || phase === "hold");
    function stop() { act = false; want = false; dbg = null; if (G) G.visible = false; }
    const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();
    function place(o, P) { o.position.set(P[0], P[1], P[2]); o.rotation.set(P[3], P[4], P[5]); }
    function update(g, dt) {
      if (!act) return;
      if (!dbg && (!g.alive || g.team === "z" || (g.gm !== "pvp" && g.gm !== "dev") || (g.gm === "pvp" && (g.spec || !g.pv || g.pv.ph !== "play")))) { stop(); return; }
      if (dbg) { phase = dbg[0]; t = dbg[1]; }
      else t += dt;
      const bb = g.moving ? Math.sin(g.bob) : 0, sprint = g.sprinting ? 1 : 0;
      let P = K_HOLD.slice(), grip = 0, thumb = 0, L = null, lgrip = 0.35;
      if (phase === "deploy") {
        const e = sm(t / DEPLOY); P[1] -= (1 - e) * 0.36; P[3] -= (1 - e) * 0.9; P[5] += (1 - e) * 0.4;
        if (!dbg && t >= DEPLOY) { phase = "hold"; t = 0; if (want) { want = false; fire(); } }
      } else if (phase === "pullpin") {
        const e = sm(t / 0.16); P = mix(K_HOLD, K_PIN, e);
        if (!dbg && t >= PIN) { phase = "throw"; t = 0; }
      } else if (phase === "throw") {
        P = keys(K_THROW, t);
        if (t >= REL) { grip = -0.45; thumb = -0.3; }
        else grip = t * 0.25;
        if (!released && !dbg && t >= REL) { released = true; hold.visible = false; Snd.play("melee", 0.45, 1.25); if (onRel) onRel(kind); }
        if (!dbg && t >= THROW) { stop(); return; }
      }
      if (phase === "hold" || phase === "deploy") {              // balanço parado e andando (como a faca)
        P[0] += bb * 0.018 * (1 + sprint); P[1] += -Math.abs(bb) * 0.014 * (1 + sprint) + Math.sin(g.time * 1.3) * 0.003 - sprint * 0.04; P[3] -= sprint * 0.25;
      }
      place(rh, P);
      { const H = models[kind].hand; for (const f of H.fingers) f.set(grip); H.thumb.set(thumb); }
      // mão esquerda: sobe até a argola, pinça e puxa o pino para fora da tela
      if (phase === "pullpin") {
        rh.updateMatrix(); hold.updateMatrix(); models[kind].g.updateMatrix();
        _v.copy(ringHome.p).applyMatrix4(models[kind].g.matrix).applyMatrix4(hold.matrix).applyMatrix4(rh.matrix);
        // engancha o indicador na argola, gira um quarto de volta e puxa reto para fora (para a esquerda)
        const tw = sm((t - GRAB) / 0.07), out = sm((t - GRAB - 0.05) / (PIN - GRAB - 0.05));
        const rot = [LROT[0], LROT[1], LROT[2] + tw * 0.45];
        let tgt;
        if (t < GRAB) { const e = sm(t / GRAB); tgt = [_v.x - 0.16 * (1 - e), _v.y - 0.3 * (1 - e), _v.z + 0.06 * (1 - e)]; }
        else tgt = [_v.x - 0.2 * out, _v.y - 0.05 * out - out * out * 0.12, _v.z + 0.05 * out];
        lh.rotation.set(rot[0], rot[1], rot[2]); _q.setFromEuler(lh.rotation); _w.copy(HOOK).applyQuaternion(_q);
        L = [tgt[0] - _w.x, tgt[1] - _w.y, tgt[2] - _w.z].concat(rot);
        lgrip = t < GRAB - 0.05 ? -0.35 : 0.25;
        if (t >= GRAB && !grabbed) { grabbed = true; lh.add(ring); ring.position.copy(HOOK); ring.position.y -= 0.004; ring.rotation.set(0, 0, 1.2); if (!dbg) Snd.play("switch", 0.7, 1.6); }
        if (t < GRAB && grabbed) { grabbed = false; resetRing(); }
      }
      lh.visible = !!L;
      if (L) { place(lh, L); lr.index.set(lgrip); }
    }
    function setModel(k, obj) { ensure(); const m = models[k]; if (!m || !obj) return; hold.remove(m.g); m.g = obj.g || obj; if (obj.ring) { m.ring = obj.ring; m.home = { p: obj.ring.position.clone(), r: obj.ring.rotation.clone() }; } m.g.visible = false; hold.add(m.g); }
    return { start, fire, update, stop, busy: () => act, holding, kind: () => kind, prebuild: ensure, setModel, _K: { LROT, K_HOLD, K_PIN, K_THROW, models: () => models, setRot: (r) => { GROT = r; for (const k in models) models[k].g.rotation.y = r; } }, _dbg: (k, ph, tt) => { if (!act) start(k, null); dbg = [ph, tt]; } };
  })();
  // ---------- primeira pessoa: mãos acendendo e arremessando (molotov ou garrafa de cura) ----------
  const PotVM = (() => {
    let V = null, fovG = null, flame = null, healM = null, act = false, kind = "", phase = "", t = 0, released = false, onRel = null;
    const DEPLOY_END = 20 / 30, IGNITE = 16 / 50, WIND_FROM = 28 / 50;
    function build() {
      const J = POT_MODELS.v, { g, mats, keys } = PotFX.gsGeom(J, true);
      const mesh = new THREE.SkinnedMesh(g, mats);
      const bones = J.bones.map((b) => { const o = new THREE.Bone(); o.position.set(b[1], b[2], b[3]); o.quaternion.set(b[4], b[5], b[6], b[7]); return o; });
      J.bones.forEach((b, i) => { if (b[0] >= 0) bones[b[0]].add(bones[i]); else mesh.add(bones[i]); });
      mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.frustumCulled = false;
      const conv = new THREE.Group();                               // GoldSrc (x frente, y esquerda, z cima, polegadas) -> three
      conv.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0, 0, 0, 1)); conv.scale.setScalar(0.0254); conv.add(mesh);
      const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
      function pose(name, tt) {
        const A = J.anims[name], nf = A.f.length, ft = Math.max(0, tt * A.fps || 0);   // tempo negativo (Infecção antes de começar) quebrava a animação
        let f0 = Math.floor(ft), k = ft - f0; if (f0 >= nf - 1) { f0 = nf - 1; k = 0; }
        const f1 = Math.min(nf - 1, f0 + 1), a = A.f[f0], b = A.f[f1];
        for (let i = 0; i < bones.length; i++) {
          const o = i * 7, B = bones[i];
          B.position.set(a[o] + (b[o] - a[o]) * k, a[o + 1] + (b[o + 1] - a[o + 1]) * k, a[o + 2] + (b[o + 2] - a[o + 2]) * k);
          qa.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6]); qb.set(b[o + 3], b[o + 4], b[o + 5], b[o + 6]); B.quaternion.copy(qa).slerp(qb, k);
        }
      }
      const dur = (n) => J.anims[n].f.length / J.anims[n].fps;
      const mat = {}; keys.forEach((k, i) => { mat[k] = mats[i]; });
      return { root: conv, bones, pose, dur, mat, mats };
    }
    function ensure() {
      if (V) return;
      V = build(); fovG = new THREE.Group(); fovG.add(V.root); fovG.visible = false; camera.add(fovG);
      flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: PotFX.flameTex, transparent: true, depthWrite: false, opacity: 0.95 }));
      flame.scale.set(2.6, 4.4, 1); flame.position.set(0, 0, 1.6); V.bones[39].add(flame);          // ponta do pano
      const P = PotFX.gsGeom(POT_MODELS.p, false); healM = new THREE.Mesh(P.g, P.mats);
      healM.scale.setScalar(0.55); healM.rotation.x = Math.PI / 2; healM.position.set(0.4, 5.3, 1.0); V.bones[18].add(healM);   // garrafa de cura na mão
    }
    function show(parts) {                                         // 2 pano · 3 isqueiro · 4 garrafa · 5 rótulo
      const fire = kind === "fire";
      V.mat["2"].visible = fire && parts; V.mat["3"].visible = fire; V.mat["4"].visible = fire && parts; V.mat["5"].visible = fire && parts;
      healM.visible = kind === "heal" && parts;
    }
    // G/H só tira a poção; o arremesso é no clique (como granada do CS)
    function start(k, release) {
      if (act) return false;
      ensure(); act = true; kind = k; phase = "deploy"; t = 0; released = false; onRel = release; show(true); fovG.visible = true;
      return true;
    }
    function fire() {                                              // clique: acende (fogo) e arremessa
      if (!act || (phase !== "hold" && phase !== "deploy")) return false;
      if (phase === "deploy") { want = true; return true; }
      phase = "pullpin"; t = kind === "heal" ? WIND_FROM : 0;
      if (kind === "fire") Snd.play("molotov_light", 0.9, 1, 0, 0.1); 
      return true;
    }
    let want = false;
    const holding = () => act && (phase === "deploy" || phase === "hold");
    function stop() { act = false; want = false; if (fovG) fovG.visible = false; }
    function update(g, dt) {
      if (!act) return;
      if (!g.alive || g.team === "z" || (g.gm !== "infect" && g.gm !== "pvp" && g.gm !== "dev") || (g.gm === "pvp" && (g.spec || !g.pv || g.pv.ph !== "play"))) { stop(); return; }
      const k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((73.74 * Math.PI) / 360);   // modelo feito para FOV 90 (CS 1.6)
      fovG.scale.set(k, k, 1); PotFX.vmShade(V.mats);
      if (phase === "deploy") { t += dt * 1.5; if (t >= DEPLOY_END) { phase = "hold"; t = 0; if (want) { want = false; fire(); } } }
      else if (phase === "hold") t += dt;
      else if (phase === "pullpin") { t += dt; if (t >= V.dur("pullpin")) { phase = "throw"; t = 0; } }
      else if (phase === "throw") {
        if (!released) { released = true; show(false); if (onRel) onRel(kind); }
        t += dt; if (t >= V.dur("throw")) { stop(); return; }
      }
      if (phase === "hold") V.pose("idle", t % V.dur("idle")); else V.pose(phase, t);
      flame.visible = kind === "fire" && phase === "pullpin" && t > IGNITE;
      if (flame.visible) { const f = 0.8 + 0.3 * Math.sin(g.time * 33) + 0.1 * Math.sin(g.time * 71); flame.scale.set(2.6 * f, 4.4 * f, 1); }
    }
    const isG = (k) => k === "smoke" || k === "frag";
    return {
      start: (k, rel) => (isG(k) ? (act ? false : GrenVM.start(k, rel)) : (GrenVM.busy() ? false : start(k, rel))),
      fire: () => (GrenVM.busy() ? GrenVM.fire() : fire()),
      update: (g, dt) => { update(g, dt); GrenVM.update(g, dt); },
      stop: () => { stop(); GrenVM.stop(); },
      busy: () => act || GrenVM.busy(),
      holding: () => holding() || GrenVM.holding(),
      kind: () => (GrenVM.busy() ? GrenVM.kind() : kind),
      prebuild: () => { ensure(); GrenVM.prebuild(); },
    };
  })();
  // ---------- faca M9 Bayonet em primeira pessoa (modelo de CS 1.6) ----------
  const KnifeVM = (() => {
    let V = null, fovG = null, act = "", t = 0, spd = 1, side = 0, lastMel = 0, wasOn = false;
    function build() {
      const J = KNIFE_MODEL, { g, mats } = PotFX.gsGeom(J, true);
      const mesh = new THREE.SkinnedMesh(g, mats);
      const bones = J.bones.map((b) => { const o = new THREE.Bone(); o.position.set(b[1], b[2], b[3]); o.quaternion.set(b[4], b[5], b[6], b[7]); return o; });
      J.bones.forEach((b, i) => { if (b[0] >= 0) bones[b[0]].add(bones[i]); else mesh.add(bones[i]); });
      mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.frustumCulled = false;
      const conv = new THREE.Group();
      conv.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0, 0, 0, 1)); conv.scale.setScalar(0.0254); conv.add(mesh);
      const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
      function pose(name, tt) {
        const A = J.anims[name], nf = A.f.length, ft = Math.max(0, tt * A.fps || 0);   // tempo negativo (Infecção antes de começar) quebrava a animação
        let f0 = Math.floor(ft), k = ft - f0; if (f0 >= nf - 1) { f0 = nf - 1; k = 0; }
        const f1 = Math.min(nf - 1, f0 + 1), a = A.f[f0], b = A.f[f1];
        for (let i = 0; i < bones.length; i++) {
          const o = i * 7, B = bones[i];
          B.position.set(a[o] + (b[o] - a[o]) * k, a[o + 1] + (b[o + 1] - a[o + 1]) * k, a[o + 2] + (b[o + 2] - a[o + 2]) * k);
          qa.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6]); qb.set(b[o + 3], b[o + 4], b[o + 5], b[o + 6]); B.quaternion.copy(qa).slerp(qb, k);
        }
      }
      return { root: conv, pose, mats, dur: (n) => J.anims[n].f.length / J.anims[n].fps };
    }
    // devolve true quando a faca nova está na tela (aí a faca antiga fica escondida)
    function update(g, dt) {
      const on = !!g.knifeOut && g.alive && g.team !== "z" && wallet.melee === "knife";
      if (!on) { if (fovG) fovG.visible = false; wasOn = false; act = ""; lastMel = g.meleeT || 0; return false; }
      if (!V) { V = build(); fovG = new THREE.Group(); fovG.add(V.root); camera.add(fovG); }
      fovG.visible = true;
      const k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((73.74 * Math.PI) / 360);
      fovG.scale.set(k, k, 1); PotFX.vmShade(V.mats);
      if (!wasOn) { act = "draw"; t = 0; spd = V.dur("draw") / 0.5; }
      wasOn = true;
      if (g.meleeT > lastMel + 0.01) { act = side ? "midslash2" : "midslash1"; side ^= 1; t = 0; spd = V.dur(act) / Math.max(0.35, g.mel.cd); }   // golpe novo
      lastMel = g.meleeT;
      if (act) { t += dt * spd; if (t >= V.dur(act)) act = ""; else V.pose(act, t); }
      if (!act) V.pose("idle", (((g.time * 0.6) % V.dur("idle")) + V.dur("idle")) % V.dur("idle"));
      return true;
    }
    function prebuild() { if (!V) { V = build(); fovG = new THREE.Group(); fovG.add(V.root); fovG.visible = false; camera.add(fovG); } }
    return { update, prebuild };
  })();
  // deixa faca e poções prontas antes de usar: monta os modelos no menu e compila/sobe as texturas no começo da partida
  // (sem isso, a 1ª vez que puxa a faca, a cura ou o fogo trava a tela por alguns segundos em PC fraco e celular)
  const upTex = new WeakSet();
  function warmVM(gm) {
    try { PotFX.ensureLights(); PotFX.lightsOn(gm === "infect"); KnifeVM.prebuild(); PotVM.prebuild(); if (gm === "infect") PotFX.warm(); } catch (e) {}
    const tv = torch.visible, gv = gunRoot.visible;
    try { gunRoot.visible = true; for (const on of [false, true]) { torch.visible = on; renderer.compile(scene, camera); } } catch (e) {}
    torch.visible = tv; gunRoot.visible = gv;
    try {
      scene.traverse((o) => { const m = o.material; if (!m) return; for (const x of Array.isArray(m) ? m : [m]) if (x.map && !upTex.has(x.map)) { upTex.add(x.map); renderer.initTexture(x.map); } });
      if (PotFX.flameTex && !upTex.has(PotFX.flameTex)) { upTex.add(PotFX.flameTex); renderer.initTexture(PotFX.flameTex); }
    } catch (e) {}
  }

