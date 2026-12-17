  // =====================================================================================================
  //  CO-OP ONLINE — cliente: sala, mensagens, aliados na cena e lobby.
  //  O anfitrião roda o mundo (Game com enableCoop("host")); convidados mandam posição/tiros e recebem snapshots.
  // =====================================================================================================
  const SHIRTS = [0xd8412f, 0x2f7bd8, 0x39b35a, 0xe8b82a];                // vermelha, azul, verde, amarela
  const TEAMC = [0x2f7bd8, 0xf07b1f, 0x39b35a, 0xe8b82a, 0x9b59d0, 0xf08a24, 0x1fb5a8, 0xe85a9c];   // times da sala personalizada (1 azul, 2 vermelho...)
  const colorHex = (n) => "#" + n.toString(16).padStart(6, "0");
  const allyViews = new Map();
  function allyTag(name) {
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
    const x = cv.getContext("2d"); x.font = "700 34px Teko, Arial Narrow, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
    x.lineWidth = 6; x.strokeStyle = "rgba(0,0,0,0.85)"; x.strokeText(name, 128, 34); x.fillStyle = "#d8ffe2"; x.fillText(name, 128, 34);
    const tex = new THREE.CanvasTexture(cv);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(1.5, 0.375, 1); sp.position.y = 2.1; sp.renderOrder = 10;
    return sp;
  }
  // Junta as peças fixas de cada parte do boneco numa malha só (cores por vértice): ~8 desenhos por aliado em vez de ~70.
  // Material Lambert (o mesmo tipo do cenário e dos zumbis), bem mais leve no celular que o PBR de antes e com a mesma cara.
  let allyMat = null;
  function bakeParts(parent, keep) {
    const list = parent.children.filter((o) => o.isMesh && !(keep && keep.includes(o)));
    if (list.length < 2) return;
    const pos = [], nor = [], col = [], idx = []; let off = 0;
    for (const m of list) {
      m.updateMatrix();
      const g = m.geometry.clone(); g.applyMatrix4(m.matrix);
      const P = g.attributes.position, N = g.attributes.normal, c = m.material.color || new THREE.Color(0);
      for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(c.r, c.g, c.b); }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off);
      else for (let i = 0; i < P.count; i++) idx.push(i + off);
      off += P.count; parent.remove(m); g.dispose(); m.geometry.dispose(); m.material.dispose();
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    G.setIndex(idx); G.computeBoundingSphere();
    if (!allyMat) allyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    parent.add(new THREE.Mesh(G, allyMat));
  }
  function makeAlly(shirt, name) {
    const col = new THREE.Color(shirt), dark = col.clone().multiplyScalar(0.62);
    const M = (c, r, m) => new THREE.MeshStandardMaterial({ color: c, roughness: r === undefined ? 0.85 : r, metalness: m || 0 });
    const mShirt = M(col), mShirtD = M(dark), mPants = M(0x3a3f47), mBoot = M(0x17181a, 0.9), mSkin = M(0xd0a07c, 0.9), mHair = M(0x2a1d14), mVest = M(0x2d3328), mVestD = M(0x22271e);
    const mHelm = M(0x3b4636, 0.6), mPack = M(0x4a4a34), mGun = M(0x15171a, 0.45, 0.4), mGunL = M(0x30343a, 0.5, 0.3), mEye = new THREE.MeshBasicMaterial({ color: 0x0b0b0b });
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const box = (w, h, d, m, x, y, z, p) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); (p || body).add(o); return o; };
    const cyl = (rt, rb, h, m, x, y, z, p, seg) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 10), m); o.position.set(x, y, z); (p || body).add(o); return o; };
    const sph = (r, m, x, y, z, p, sx, sy, sz) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.scale.set(sx || 1, sy || 1, sz || 1); (p || body).add(o); return o; };
    const limb = (a, b, r0, r1, m, p) => {                                  // cilindro entre dois pontos
      const A = new THREE.Vector3(a[0], a[1], a[2]), B = new THREE.Vector3(b[0], b[1], b[2]), d = B.clone().sub(A), L = d.length();
      const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, L, 9), m); o.position.copy(A.clone().add(B).multiplyScalar(0.5));
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); (p || body).add(o); return o;
    };
    // pernas: coxa (pivô no quadril) e canela (pivô no joelho), para andar e agachar dobrando o joelho
    const legs = [], knees = [];
    for (const sx of [-0.1, 0.1]) {
      const lg = new THREE.Group(); lg.position.set(sx, 0.9, 0); body.add(lg); legs.push(lg);
      cyl(0.085, 0.078, 0.44, mPants, 0, -0.2, 0, lg);                     // coxa
      const kn = new THREE.Group(); kn.position.set(0, -0.42, 0); lg.add(kn); knees.push(kn);
      sph(0.075, mPants, 0, 0, 0, kn);                                     // joelho
      cyl(0.078, 0.07, 0.4, mPants, 0, -0.19, 0, kn);                      // canela
      box(0.13, 0.1, 0.05, mVestD, 0, -0.06, -0.07, kn);                   // joelheira
      box(0.15, 0.14, 0.27, mBoot, 0, -0.41, -0.04, kn);
      box(0.15, 0.04, 0.29, M(0x0d0d0e), 0, -0.48, -0.04, kn);
    }
    box(0.4, 0.09, 0.25, M(0x1a1a1a), 0, 0.93, 0);                         // cinto
    box(0.42, 0.1, 0.26, mPants, 0, 0.86, 0);
    // tronco: camisa colorida + colete tático
    box(0.44, 0.34, 0.25, mShirt, 0, 1.12, 0);
    box(0.4, 0.18, 0.24, mShirt, 0, 0.98, 0);
    box(0.46, 0.3, 0.29, mVest, 0, 1.17, 0);
    box(0.34, 0.07, 0.3, mVestD, 0, 1.34, 0);
    for (const px of [-0.12, 0, 0.12]) box(0.1, 0.12, 0.06, mVestD, px, 1.07, -0.16);   // bolsos
    box(0.3, 0.1, 0.05, mVestD, 0, 1.24, -0.16);
    box(0.34, 0.4, 0.14, mPack, 0, 1.17, 0.2); box(0.3, 0.1, 0.16, mVestD, 0, 1.4, 0.2);   // mochila
    // ombros e mangas (cor da camisa)
    sph(0.075, mShirt, -0.26, 1.34, 0); sph(0.075, mShirt, 0.26, 1.34, 0);
    // pescoço e cabeça
    cyl(0.055, 0.06, 0.1, mSkin, 0, 1.43, 0);
    const head = new THREE.Group(); head.position.set(0, 1.58, -0.01); body.add(head);
    sph(0.115, mSkin, 0, 0, 0, head, 0.95, 1.12, 1.0);
    box(0.03, 0.02, 0.01, mEye, -0.045, 0.02, -0.108, head); box(0.03, 0.02, 0.01, mEye, 0.045, 0.02, -0.108, head);
    box(0.04, 0.03, 0.02, M(0xc08e6c), 0, -0.01, -0.113, head);
    box(0.06, 0.012, 0.01, M(0x7a3b30), 0, -0.05, -0.108, head);
    const hair = sph(0.118, mHair, 0, 0.02, 0.03, head, 0.97, 1.0, 1.0);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mHelm); helm.position.set(0, 0.035, 0); head.add(helm);
    cyl(0.16, 0.16, 0.015, mHelm, 0, 0.055, -0.01, head, 18).scale.set(1, 1, 1.1);   // aba
    box(0.012, 0.09, 0.012, mVestD, -0.11, -0.04, -0.02, head); box(0.012, 0.09, 0.012, mVestD, 0.11, -0.04, -0.02, head);   // jugular
    // arma + braços (o grupo "aim" inclina com o olhar)
    const aim = new THREE.Group(); aim.position.set(0.02, 1.3, -0.12); body.add(aim);
    box(0.06, 0.1, 0.34, mGun, 0, 0, -0.18, aim);                          // receptor
    box(0.055, 0.07, 0.3, mGunL, 0, 0.005, -0.5, aim);                     // guarda-mão
    cyl(0.011, 0.011, 0.22, mGun, 0, 0.01, -0.76, aim, 8).rotation.x = Math.PI / 2;   // cano
    cyl(0.017, 0.017, 0.05, mGun, 0, 0.01, -0.88, aim, 8).rotation.x = Math.PI / 2;
    box(0.05, 0.06, 0.2, mGun, 0, -0.01, 0.1, aim);                        // coronha
    box(0.05, 0.14, 0.1, mGun, 0, -0.1, 0.0, aim).rotation.x = 0.35;       // empunhadura
    box(0.045, 0.17, 0.07, mGunL, 0, -0.14, -0.26, aim).rotation.x = -0.18; // carregador
    box(0.05, 0.05, 0.12, mGun, 0, 0.075, -0.2, aim);                      // mira
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd36a })); flash.position.set(0, 0.01, -0.95); flash.visible = false; aim.add(flash);
    // braço direito (no punho) e esquerdo (na guarda-mão)
    const sh = [[0.26, 1.34, 0], [-0.26, 1.34, 0]];
    limb(sh[0], [0.2, 1.17, -0.15], 0.062, 0.052, mShirt); limb([0.2, 1.17, -0.15], [0.05, 1.2, -0.3], 0.05, 0.042, mSkin); sph(0.045, mSkin, 0.05, 1.2, -0.3);
    limb(sh[1], [-0.22, 1.2, -0.2], 0.062, 0.052, mShirt); limb([-0.22, 1.2, -0.2], [-0.02, 1.3, -0.52], 0.05, 0.042, mSkin); sph(0.045, mSkin, -0.02, 1.3, -0.52);
    bakeParts(body); for (const lg of legs) bakeParts(lg); for (const kn of knees) bakeParts(kn); bakeParts(head); bakeParts(aim, [flash]);
    SkinBake.bake(root, { skip: [flash], local: () => false });      // e as partes juntas viram uma malha só com pele (1 desenho por aliado)
    const tag = allyTag(name || "Aliado"); tag.position.y = 2.0; root.add(tag);
    scene.add(root);
    return { root, body, head, legs, knees, aim, flash, tag, name, step: 0, cr: 0, kn: 0 };
  }
  function syncAllies(g, dt) {
    const seen = new Set();
    g.others.forEach((o, i) => {
      if (o.team === "z") return;
      seen.add(o.id);
      let v = allyViews.get(o.id);
      const nm = o.name || Coop.nameOf(o.id);
      const pvp = g.gm === "pvp", col = pvp ? TEAMC[((Number(o.team) || 1) - 1) % 8] : Coop.shirtOf(o.id);
      if (!v || v.name !== nm || v.col !== col) { if (v) { scene.remove(v.root); } v = makeAlly(col, nm); v.col = col; allyViews.set(o.id, v); }
      // direção em que anda (pela posição): andando para trás, o boneco vira e corre de frente
      const dx = o.x - (v.px === undefined ? o.x : v.px), dy = o.y - (v.py === undefined ? o.y : v.py); v.px = o.x; v.py = o.y;
      const sp = Math.hypot(dx, dy) / Math.max(dt, 1e-3);
      v.spd = (v.spd || 0) + (sp - (v.spd || 0)) * Math.min(1, dt * 8);
      if (sp > 0.6 && sp < 20) { const my = Math.atan2(-dx, dy); v.my = v.my === undefined ? my : v.my + wrapAngle(my - v.my) * Math.min(1, dt * 10); }
      const back = o.alive && v.spd > 0.8 && v.my !== undefined && Math.abs(wrapAngle(v.my - o.yaw)) > 1.75;
      const face = back ? v.my : o.yaw;
      v.face = v.face === undefined ? face : v.face + wrapAngle(face - v.face) * Math.min(1, dt * 12);
      v.root.position.set(o.x, o.gz || 0, -o.y); v.root.rotation.y = v.face; v.body.position.x = 0;
      v.aim.rotation.x = back ? 0 : clamp(o.pitch || 0, -1, 1);
      const down = !o.alive, moving = !!(o.mv && o.alive), k10 = Math.min(1, dt * 10);
      // Agachado parado: ajoelhado no joelho direito, pé esquerdo plantado na frente, pernas afastadas e tronco um pouco à frente.
      // Agachado andando: passo baixo com os joelhos dobrados. O corpo não amassa (proporções normais).
      v.cr += ((o.cr && !down ? 1 : 0) - v.cr) * k10; v.kn += ((o.cr && !down && !moving ? 1 : 0) - v.kn) * Math.min(1, dt * 7);
      const c = v.cr, kn = v.kn, cw8 = c * (1 - kn);                 // cw8 = peso do andar agachado
      v.step += (moving ? (c > 0.5 ? 6.5 : 8) : 0) * dt;
      const sw = moving ? Math.sin(v.step) : 0, cs = moving ? Math.cos(v.step) : 0;
      const lean = -(0.16 * kn + 0.26 * cw8);                         // tronco à frente (negativo = para a frente)
      // ângulos no mundo de cada perna: [quadril, joelho, abertura]; depois desconta a inclinação do tronco
      const stand = [sw * 0.6, -Math.max(0, cs) * 0.45, -sw * 0.6, -Math.max(0, -cs) * 0.45];
      const walkC = [0.6 + sw * 0.35, -1.0 - Math.max(0, cs) * 0.5, 0.6 - sw * 0.35, -1.0 - Math.max(0, -cs) * 0.5];
      const kneel = [1.5, -1.5, -0.12, -1.45];
      const lerp3 = (q) => stand[q] * (1 - c) + walkC[q] * cw8 + kneel[q] * kn;
      v.legs[0].rotation.set(lerp3(0) - lean, 0, -(0.1 * kn + 0.08 * cw8)); v.knees[0].rotation.x = lerp3(1);
      v.legs[1].rotation.set(lerp3(2) - lean, 0, 0.08 * kn + 0.08 * cw8); v.knees[1].rotation.x = lerp3(3);
      v.body.rotation.x += ((down ? -1.45 : lean) - v.body.rotation.x) * k10;
      v.body.position.y += ((down ? 0.16 : -(0.41 * kn + 0.17 * cw8)) - v.body.position.y) * k10;
      v.body.scale.y = 1;
      if (!down) { v.aim.rotation.x -= lean; v.head.rotation.x = -lean * 0.8; }   // arma e olhar continuam na mira
      v.flash.visible = (o.flash || 0) > 0;
      const watched = PvpUI.watchedId(g) === o.id; v.root.visible = !watched && !o.hid;   // o.hid: inimigo fora da vista (anti-wallhack)       // assistindo pelos olhos dele: o boneco some (a câmera fica dentro da cabeça)
      v.tag.visible = (g.gm !== "pvp" || o.team === g.team || !!g.spec) && !watched;   // PvP: nome só dos colegas (o nome atravessa parede)
      v.tag.material.opacity = down ? 0.5 : 1;
    });
    for (const [id, v] of allyViews) if (!seen.has(id)) { scene.remove(v.root); allyViews.delete(id); }
  }
  function clearAllies() { for (const v of allyViews.values()) scene.remove(v.root); allyViews.clear(); }

  function buildZArms(THREE, J, opts) {
    opts = opts || {};
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(J.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(J.nrm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(J.uv, 2));
    const n = J.pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { si[i * 4 + j] = J.si[i * 3 + j]; sw[i * 4 + j] = J.sw[i * 3 + j]; }
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    const keys = Object.keys(J.groups), idx = [];
    keys.forEach((k, m) => { g.addGroup(idx.length, J.groups[k].length, m); for (const v of J.groups[k]) idx.push(v); });
    g.setIndex(idx);
    const mats = keys.map((k) => new THREE.MeshStandardMaterial({ color: opts.colors ? opts.colors[k] : 0xa01c24, roughness: 0.55, skinning: true, side: THREE.DoubleSide }));
    const mesh = new THREE.SkinnedMesh(g, mats);
    const bones = J.bones.map((b) => { const o = new THREE.Bone(); o.position.set(b[1], b[2], b[3]); o.quaternion.set(b[4], b[5], b[6], b[7]); return o; });
    J.bones.forEach((b, i) => { if (b[0] >= 0) bones[b[0]].add(bones[i]); else mesh.add(bones[i]); });
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    mesh.frustumCulled = false;
    const conv = new THREE.Group();                 // Source (x frente, y esquerda, z cima, polegadas) -> three (−z frente, y cima, metros)
    const m4 = new THREE.Matrix4().set(0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0, 0, 0, 1);
    conv.quaternion.setFromRotationMatrix(m4); conv.scale.setScalar(0.0254); conv.add(mesh);
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    function pose(name, t, loop) {               // t em segundos
      const A = J.anims[name]; if (!A) return 0;
      const nf = A.f.length, ft = t * A.fps;
      let f0 = Math.floor(ft), k = ft - f0;
      if (loop) f0 = ((f0 % nf) + nf) % nf; else if (f0 >= nf - 1) { f0 = nf - 1; k = 0; }
      const f1 = loop ? (f0 + 1) % nf : Math.min(nf - 1, f0 + 1), a = A.f[f0], b = A.f[f1];
      for (let i = 0; i < bones.length; i++) {
        const o = i * 7, B = bones[i];
        B.position.set(a[o] + (b[o] - a[o]) * k, a[o + 1] + (b[o + 1] - a[o + 1]) * k, a[o + 2] + (b[o + 2] - a[o + 2]) * k);
        qa.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6]); qb.set(b[o + 3], b[o + 4], b[o + 5], b[o + 6]);
        B.quaternion.copy(qa).slerp(qb, k);
      }
      return nf / A.fps;
    }
    return { root: conv, mesh, pose, dur: (name) => J.anims[name] ? J.anims[name].f.length / J.anims[name].fps : 0 };
  }
  // ---------- braços de zumbi em primeira pessoa (modo Infecção) ----------
  const ZArms = (() => {
    let Z = null, act = "", actT = 0, side = 0, idleT = 0;
    let actSpd = 1;
    function swipe(heavy) {                    // golpe pesado: mesma animação, mais lenta e mais forte
      act = side ? "light_miss2" : "light_miss1"; side ^= 1; actT = 0; actSpd = heavy ? 0.75 : 1; return true;
    }
    function update(g, dt) {
      const on = g.team === "z" && g.alive;
      if (!Z) {
        if (!on) return;
        Z = buildZArms(THREE, ZARMS_DATA, { colors: { 0: 0x1e1416, 1: 0x9a1b22 } });
        Z.fov = new THREE.Group(); Z.fov.add(Z.root); camera.add(Z.fov);
      }
      Z.fov.visible = on; if (!on) return;
      // o modelo foi feito para FOV de arma ~54°; a câmera do jogo é mais aberta e mostrava o corte dos braços.
      // Comprime X/Y na proporção certa: a imagem fica igual à de uma câmera de 54°.
      const k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((54 * Math.PI) / 360);
      Z.fov.scale.set(k, k, 1);
      idleT += dt;
      if (act) { actT += dt * actSpd; if (actT >= Z.dur(act)) act = ""; else { Z.pose(act, actT, false); return; } }
      Z.pose("idle1", idleT, true);
      Z.root.position.y = g.moving ? Math.sin(g.bob * 0.9) * 0.006 : 0;
    }
    return { swipe, update };
  })();
  function redSkin(v) {                                     // zumbis-jogadores: pele vermelha
    for (const m of v.mats || []) { if (m.color) m.color.setRGB(1.4, 0.36, 0.36); if (m.emissive) { m.userData.base = 0x260406; m.emissive.setHex(0x260406); } }
  }

  const Coop = (() => {
    const st = { ws: null, id: null, host: false, code: "", status: "off", msg: "", players: [], stamp: "0", gm: "coop", gmSel: "coop", bots: false, local: false, started: false, diff: "normal", starting: false, over: false, name: "",
      pvp: null, spec: false, me: null, teams: null };              // sala personalizada (PvP): configuração, se eu assisto, meu lugar e os times da partida
    const lobby = {};                       // anfitrião: id -> { name, info, full }
    let seqTx = 0, acc = 0, sAcc = 0, sentZ = new Set(), sentP = new Set(), pingT = 0, game0 = null;
    const WORLD = /^(wave|giant|elite|kill|clear|wall|hit|rshot|ally_down|infected|claw|inf_end|zrespawn|boost$|tank_|sam_|wraith_|lum_|pkill|pv_|frag_)/;
    // ---------- ping e perda de pacotes: aparece embaixo do radar só quando a conexão está ruim (como no CS) ----------
    // A conexão do online nunca perde pacote de verdade (TCP): quando a internet falha, eles chegam atrasados e todos de uma vez.
    // "Perda" = pacotes que chegaram mais de 150 ms atrasados (já não servem) nos últimos 3 s; "sem sinal" = nada chegando.
    const NS = { rtt: 0, pgAt: 0, pgSent: 0, g: {}, peers: {}, badUntil: 0, key: "", el: null };
    function nsReset() { NS.rtt = 0; NS.pgSent = 0; NS.g = {}; NS.peers = {}; NS.badUntil = 0; NS.key = ""; }
    function nsArrive(b, sent, q) {                                   // chegou um pacote que saiu do outro lado em "sent" (ms no relógio de lá); q = número de sequência
      if (!Number.isFinite(sent)) return;
      const now = performance.now(), off = now - sent;
      if (Number.isFinite(q)) { if (b.q && q > b.q + 1) { const n = Math.min(20, q - b.q - 1); (b.rx || (b.rx = [])); for (let i = 0; i < n; i++) b.rx.push([now, 1]); } if (!b.q || q > b.q) b.q = q; }   // buraco na sequência = pacote perdido
      (b.offs || (b.offs = [])).push([now, off]); while (b.offs[0][0] < now - 2000) b.offs.shift();   // referência dos últimos 2 s (um ping que sobe e fica alto deixa de contar como perda)
      let base = Infinity; for (const o of b.offs) if (o[1] < base) base = o[1];
      (b.rx || (b.rx = [])).push([now, off - base > 150 ? 1 : 0]); while (b.rx[0][0] < now - 3000) b.rx.shift();
      b.last = now;
    }
    const nsLoss = (b) => (!b || !b.rx || b.rx.length < 6 ? 0 : b.rx.reduce((a, r) => a + r[1], 0) / b.rx.length);
    const nsPing = (ms) => { NS.rtt = NS.rtt ? NS.rtt * 0.5 + ms * 0.5 : ms; };
    function nsHud(show, ping, loss, stall) {
      if (!NS.el) {
        const box = document.querySelector("#hud .radar-box"); if (!box) return;
        const css = document.createElement("style");
        css.textContent = "#netWarn{display:flex;flex-direction:column;align-items:flex-end;gap:2px;margin-top:6px;font-family:var(--font-display);font-size:16px;letter-spacing:.06em;pointer-events:none;text-shadow:0 1px 3px #000}" +
          "#netWarn span{background:rgba(0,0,0,.55);padding:2px 8px;color:#e8e8e8;white-space:nowrap}#netWarn b{font-weight:500;margin-left:6px}#netWarn i{font-style:normal;color:#c8c8c8}" +
          "#netWarn .y b{color:#ffd23f}#netWarn .r b{color:#ff4b3a}#netWarn .s{color:#ff4b3a;animation:nsBlink .7s steps(2) infinite}@keyframes nsBlink{50%{opacity:.45}}";
        document.head.appendChild(css);
        NS.el = document.createElement("div"); NS.el.id = "netWarn"; NS.el.hidden = true; box.appendChild(NS.el);
      }
      if (!show) { if (!NS.el.hidden) { NS.el.hidden = true; NS.key = ""; } return; }
      const pc = Math.round(loss * 100), c1 = ping > 250 ? "r" : ping > 150 ? "y" : "", c2 = loss > 0.1 ? "r" : loss > 0.03 ? "y" : "";
      let h = '<span class="' + c1 + '"><i>PING</i><b translate="no">' + (ping ? Math.round(ping) + " ms" : "—") + "</b></span>";
      if (pc >= 1) h += '<span class="' + c2 + '"><i>PERDA</i><b translate="no">' + pc + "%</b></span>";
      if (stall > 400) h += '<span class="s"><i>SEM SINAL</i><b translate="no">' + (stall / 1000).toFixed(1) + " s</b></span>";
      if (h !== NS.key) { NS.key = h; NS.el.innerHTML = h; }
      NS.el.hidden = false;
    }
    function nsTick(g) {                                              // a cada quadro, durante a partida online
      const now = performance.now();
      if (now - NS.pgAt > 1000) { NS.pgAt = now;                      // ping: anfitrião mede até o servidor; convidado, até o anfitrião
        if (st.host) {
          const dir = Object.keys(lobby).filter((id) => lobby[id].full && P2P[id] && P2P[id].ok);
          if (dir.length) for (const id of dir) send({ t: "pg", c: Math.round(now) }, id);
          else if (st.ws) { NS.pgSent = now; try { st.ws.send("ping"); } catch (e) {} }
          const r = dir.map((id) => NS.peers[id] && NS.peers[id].rtt).filter((v) => v > 0);
          if (r.length) NS.rtt = r.reduce((a, v) => a + v, 0) / r.length;    // ping médio até os convidados (quem joga com o anfitrião sente isso)
        }
        else send({ t: "pg", c: Math.round(now) });
      }
      let loss = 0, stall = 0;
      if (st.host) {
        const ids = Object.keys(lobby).filter((id) => lobby[id].full && NS.peers[id]);
        if (ids.length) { loss = Math.min(...ids.map((id) => nsLoss(NS.peers[id]))); stall = now - Math.max(...ids.map((id) => NS.peers[id].last || now)); }   // se TODOS atrasam, o problema é a minha conexão
      } else { loss = nsLoss(NS.g); stall = NS.g.last ? now - NS.g.last : 0; }
      if (ended() || (g && g.over)) { nsHud(false); return; }
      if (NS.rtt > 150 || loss > 0.03 || stall > 400) NS.badUntil = now + 3000;   // apareceu problema: mostra; some 3 s depois de normalizar
      nsHud(now < NS.badUntil, NS.rtt, loss, stall);
    }
    const setMsg = (m, cls) => { st.msg = m; const e = $("coopStatus"); if (e) { e.textContent = m; e.className = "coop-status " + (cls || ""); } };
    const DEFAULT_SERVER = "arena-zumbi.playes.workers.dev";       // servidor online (salas co-op); o jogo pode ficar em outro endereço
    function serverHost() {
      if (/^https?:$/.test(location.protocol) && /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname)) return location.host;   // teste local (online/dev-server.js)
      return DEFAULT_SERVER;
    }
    const roomKey = (n) => String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
    async function hashPw(pw) {
      if (!pw) return "";
      try { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("arena-zumbi:" + pw)); return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 32); }
      catch (e) { let h = 5381; for (const c of "arena-zumbi:" + pw) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return "x" + h.toString(16); }
    }
    function wsSend(o, to) { if (!st.ws || st.ws.readyState !== 1) return; if (to) o.to = to; try { st.ws.send(JSON.stringify(o)); } catch (e) {} }
    // ---------- conexão direta entre os jogadores (WebRTC) ----------
    // O servidor da sala fica nos EUA (a Cloudflare não cria salas na América do Sul): passando por ele, cada mensagem
    // entre dois jogadores no Brasil cruza o continente duas vezes (~300 ms de ida e volta). O servidor agora só apresenta
    // os dois (troca de "rtc") e, quando a ligação direta abre, tudo vai direto de um aparelho para o outro.
    // Se a ligação direta não abrir (alguns 4G e redes de empresa bloqueiam), o jogo continua pelo servidor como antes.
    const RTC_ICE = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
    const P2P = {};                                                      // id do outro lado -> { pc, u (rápido, sem reenvio), r (garantido), ok }
    const FAST = { s: 1, snap: 1, pg: 1, po: 1 };                          // posição, estado do mundo e ping: se perder, o próximo substitui
    const rtcOK = () => typeof RTCPeerConnection !== "undefined" && !window.AZ_NOP2P;
    function p2pClose(id) { const P = P2P[id]; if (!P) return; delete P2P[id]; clearTimeout(P.timer); try { P.pc.close(); } catch (e) {} }
    function p2pCloseAll() { for (const id in P2P) p2pClose(id); }
    const sdp = (d) => ({ type: d.type, sdp: d.sdp });
    function p2pNew(id, initiator) {
      p2pClose(id);
      let pc; try { pc = new RTCPeerConnection({ iceServers: RTC_ICE }); } catch (e) { return null; }
      const P = (P2P[id] = { pc, u: null, r: null, ok: false, q: [] });
      const to = st.host ? id : null;
      const upd = () => { const was = P.ok; P.ok = P2P[id] === P && !!(P.u && P.r && P.u.readyState === "open" && P.r.readyState === "open"); if (P.ok && !was) clearTimeout(P.timer); };
      const bind = (ch) => { if (ch.label === "u") P.u = ch; else P.r = ch; ch.onopen = upd; ch.onclose = upd; ch.onerror = upd; ch.onmessage = (ev) => p2pRx(id, ev.data); };
      pc.onicecandidate = (e) => { if (e.candidate) wsSend({ t: "rtc", k: "ice", d: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }, to); };
      pc.onconnectionstatechange = () => { if (pc.connectionState === "failed" || pc.connectionState === "closed") { P.ok = false; if (P2P[id] === P) p2pClose(id); } };
      if (initiator) {
        bind(pc.createDataChannel("u", { ordered: true, maxRetransmits: 0 }));
        bind(pc.createDataChannel("r", { ordered: true }));
        pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => wsSend({ t: "rtc", k: "offer", d: sdp(pc.localDescription) }, to)).catch(() => p2pClose(id));
      } else pc.ondatachannel = (e) => bind(e.channel);
      P.timer = setTimeout(() => { if (!P.ok && P2P[id] === P) p2pClose(id); }, 12000);   // não abriu: segue pelo servidor
      return P;
    }
    function p2pRemote(P, d) { return P.pc.setRemoteDescription(d).then(() => { for (const c of P.q) P.pc.addIceCandidate(c).catch(() => {}); P.q.length = 0; }); }
    function onRtc(m) {
      if (!rtcOK()) return;
      const id = st.host ? m.from : "p1"; if (!id) return;
      let P = P2P[id];
      if (m.k === "offer" && !st.host) {
        P = p2pNew(id, false); if (!P) return;
        p2pRemote(P, m.d).then(() => P.pc.createAnswer()).then((a) => P.pc.setLocalDescription(a)).then(() => wsSend({ t: "rtc", k: "answer", d: sdp(P.pc.localDescription) })).catch(() => p2pClose(id));
      } else if (m.k === "answer" && st.host && P) p2pRemote(P, m.d).catch(() => p2pClose(id));
      else if (m.k === "ice" && P && m.d) { if (P.pc.remoteDescription) P.pc.addIceCandidate(m.d).catch(() => {}); else P.q.push(m.d); }
    }
    const SERVER_ONLY = { welcome: 1, error: 1, closed: 1, join: 1, leave: 1, rtc: 1 };
    function p2pRx(id, data) {
      if (typeof data !== "string" || data.length > 262144) return;
      let m; try { m = JSON.parse(data); } catch (e) { return; }
      if (!m || typeof m !== "object" || SERVER_ONLY[m.t]) return;           // essas só valem vindas do servidor
      if (st.host) { m.from = id; delete m.to; }                              // quem mandou é quem está do outro lado da ligação (não dá para fingir ser outro)
      onMsg(m);
    }
    function dcSendStr(id, t, str) {                                          // true = foi pela conexão direta
      const P = P2P[id]; if (!P || !P.ok) return false;
      const ch = FAST[t] && str.length < 16000 ? P.u : P.r;
      try {
        if (ch === P.u && ch.bufferedAmount > 65536) return true;              // rede engasgada: esse pacote rápido já ficaria velho, o próximo vai
        if (ch === P.r && ch.bufferedAmount > 4194304) return false;
        ch.send(str); return true;
      } catch (e) { return false; }
    }
    function send(o, to) {
      if (st.host) {
        if (to) { if (!dcSendStr(to, o.t, JSON.stringify(o))) wsSend(o, to); return; }
        const ids = Object.keys(lobby);                                     // para todos: direto só se todos estão ligados direto
        if (ids.length && ids.every((id) => P2P[id] && P2P[id].ok)) { const str = JSON.stringify(o); if (ids.every((id) => dcSendStr(id, o.t, str))) return; }
        wsSend(o); return;
      }
      if (!dcSendStr("p1", o.t, JSON.stringify(o))) wsSend(o);
    }
    const p2pState = () => { const ids = st.host ? Object.keys(lobby) : ["p1"]; const n = ids.filter((id) => P2P[id] && P2P[id].ok).length; return { direct: n, total: ids.length }; };
    const connected = () => !!(st.ws || st.local) && st.status === "on";
    function nameOf(id) { const p = st.players.find((q) => q.id === id); return p ? p.name : id === "p1" ? "Anfitrião" : "Jogador"; }
    // ---------- sala personalizada: times e lugares ----------
    function pvTeams() { const c = st.pvp; if (!c) return [1, 1]; const size = c.mode === "squad" ? 4 : c.mode === "duo" ? 2 : 1; return [Math.max(2, Math.round(c.max / size)), size]; }
    function pvSeats() {                                                    // quem está em cada lugar (anfitrião + convidados)
      const a = []; if (st.me && !st.me.spec) a.push({ id: "p1", team: st.me.team, slot: st.me.slot });
      for (const id in lobby) if (!lobby[id].spec && lobby[id].team) a.push({ id, team: lobby[id].team, slot: lobby[id].slot });
      return a;
    }
    function pvFree() {                                                    // próximo lugar livre, enchendo os times por igual
      const [nt, size] = pvTeams(), used = new Set(pvSeats().map((q) => q.team + ":" + q.slot));
      for (let j = 1; j <= size; j++) for (let t = 1; t <= nt; t++) if (!used.has(t + ":" + j)) return { team: t, slot: j };
      return null;
    }
    function pvSpecN() { let n = st.me && st.me.spec ? 1 : 0; for (const id in lobby) if (lobby[id].spec) n++; return n; }   // o dono também pode assistir
    function pvPlace(id, want) {                                           // anfitrião: põe alguém num lugar (ou na torcida)
      const L = id === "p1" ? st.me : lobby[id]; if (!L) return;
      const [nt, size] = pvTeams();
      if (want === "spec") { if (L.spec || pvSpecN() < st.pvp.spec) { L.spec = true; L.team = 0; L.slot = 0; } return; }
      if (want && want.team >= 1 && want.team <= nt && want.slot >= 1 && want.slot <= size && !pvSeats().some((q) => q.id !== id && q.team === want.team && q.slot === want.slot)) { L.spec = false; L.team = want.team; L.slot = want.slot; return; }
      if (!want) { const f = pvFree(); if (f) { L.spec = false; L.team = f.team; L.slot = f.slot; } else if (id !== "p1" && pvSpecN() < st.pvp.spec) { L.spec = true; L.team = 0; L.slot = 0; } else L.full = false; }
    }
    function pvReseat() {                                                  // mudou o modo ou o número de jogadores: refaz os lugares
      const ids = ["p1"].concat(Object.keys(lobby).filter((id) => !lobby[id].spec));
      st.me.team = 0; st.me.slot = 0; for (const id in lobby) if (!lobby[id].spec) { lobby[id].team = 0; lobby[id].slot = 0; }
      for (const id of ids) pvPlace(id, null);
    }
    function shirtOf(id) {                                                  // cada jogador tem uma das 4 cores; a ordem é sorteada por sala
      if (st.gm === "pvp") { const p = st.players.find((q) => q.id === id); return TEAMC[(((p && p.team) || 1) - 1) % 8]; }
      let h = 2166136261; for (const c of st.code + "|" + st.stamp) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
      const p = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
      return SHIRTS[p[(Number(String(id).slice(1)) - 1 || 0) % 4]];
    }
    function slotOf(id) { const i = st.players.findIndex((q) => q.id === id); return i < 0 ? Number(String(id).slice(1)) - 1 || 0 : i; }
    function renderLobby() {
      const e = $("coopPlayers"); if (!e) return;
      const on = connected();
      if (typeof PvpUI !== "undefined") PvpUI.room(on && st.gm === "pvp");
      $("coopOff").hidden = on; $("coopOn").hidden = !on; $("coopModes").hidden = on;
      if (on) {
        $("coopRoom").textContent = st.label || st.code;
        $("coopMode").textContent = st.local ? "Infecção offline · você + 11 bots" : st.gm === "infect" ? "Infecção · até 12 jogadores" + (st.bots ? " · bots completam a sala" : "") : "Co-op · até 4 jogadores";
        e.innerHTML = st.players.map((p, i) => '<div class="coop-p"><i style="background:' + colorHex(shirtOf(p.id)) + '"></i><b>' + p.name.replace(/[<>&]/g, "") + "</b>" + (p.id === "p1" ? "<span>anfitrião</span>" : "") + (p.id === st.id ? "<span>você</span>" : "") + "</div>").join("");
        $("coopHint").textContent = st.host ? (st.started ? "Partida em andamento. Quem entrar agora cai direto no jogo." : "Quando todos entrarem, clique em Jogar (embaixo) para começar.") : (st.started ? "Partida em andamento." : "Aguardando o anfitrião iniciar a partida.");
      }
      const dev = !!window.AZ_DEV, twSel = dev && S.mode === "predio";      // Zumbi Developer: o botão segue o modo escolhido (Laboratório / Prédio)
      const pb = $("btnPlay"); if (pb) pb.textContent = twSel ? "Entrar no prédio" : on && !st.host ? "Aguardando anfitrião" : on ? (st.gm === "infect" ? "Iniciar infecção" : "Jogar em co-op") : dev ? "Entrar no laboratório" : "Jogar";
    }
    function lobbyList() { return Object.keys(lobby).map((id) => ({ id, name: lobby[id].name, team: lobby[id].team || 0, slot: lobby[id].slot || 0, spec: lobby[id].spec ? 1 : 0, bot: lobby[id].bot ? 1 : 0 })); }
    function pvPublic() { if (!st.pvp) return null; const c = Object.assign({}, st.pvp); c.pw = c.pw ? 1 : 0; return c; }
    function hostLobby() {
      st.players = [{ id: "p1", name: st.name || "Anfitrião", team: st.me ? st.me.team : 0, slot: st.me ? st.me.slot : 0, spec: st.me && st.me.spec ? 1 : 0 }].concat(lobbyList());
      send({ t: "lobby", players: st.players, started: st.started, diff: st.diff, stamp: st.stamp, gm: st.gm, pvp: st.gm === "pvp" ? pvPublic() : null }); renderLobby();
    }
    // versão do app: "web" (site), "apk"/"exe" (apps atuais) ou "old" (apps de antes da mudança de serviço: sem online)
    function appShell() {
      try {
        if (window.AZ_DEV) return "dev";                                     // Zumbi Developer: nunca entra no online
        if (window.AZ && window.AZ.openUrl) return (window.AZ.appBuild && Number(window.AZ.appBuild()) >= 5) ? "apk" : "old";
        if (/Electron\//.test(navigator.userAgent)) return (Number(new URLSearchParams(location.search).get("appv")) || 0) >= 2 ? "exe" : "old";
      } catch (e) {}
      return "web";
    }
    let pendPvp = null;                                                    // configuração da sala personalizada que está sendo criada
    async function open(role, label, pass) {
      leave(true);
      if (role === "host" && st.gmSel === "pvp") st.pvp = pendPvp; else if (role === "host" && st.gmSel !== "pvp") st.pvp = null;
      const shell = appShell();
      if (shell === "old") { setMsg("O online só funciona na versão nova do jogo. Baixe em machine-gamesdev.itch.io/arena-zumbi", "err"); return; }
      if (window.__azOutdated) { setMsg("Atualize o jogo para jogar online: feche e abra o jogo (no site, recarregue a página).", "err"); return; }
      const code = roomKey(label);
      if (code.length < 3) { setMsg("O nome da sala precisa de pelo menos 3 letras ou números.", "err"); return; }
      const h = serverHost(), pw = await hashPw(pass);
      st.name = (S.name || "Sobrevivente").slice(0, 14); st.code = code; st.label = String(label).trim().slice(0, 16); st.host = role === "host"; if (st.host) st.gm = st.gmSel; st.status = "connecting"; setMsg("Conectando...");
      const local = /^(localhost|127\.|192\.168\.|10\.)/.test(h);
      let ws; try { ws = new WebSocket((local ? "ws://" : "wss://") + h + "/ws/" + code + "?role=" + role + "&app=" + shell + "&cv=" + (typeof GAME_VERSION === "undefined" ? 0 : GAME_VERSION) + (pw ? "&pw=" + pw : "") + (role === "host" ? "&max=" + (st.gmSel === "pvp" && st.pvp ? Math.min(12, st.pvp.max + st.pvp.spec) : st.gmSel === "infect" ? 12 : 4) : "")); } catch (e) { setMsg("Não consegui conectar ao servidor.", "err"); st.status = "off"; return; }
      st.ws = ws;
      ws.onopen = () => { pingT = performance.now(); };
      ws.onmessage = (ev) => { if (ws !== st.ws) return; if (ev.data === "pong") { if (st.host && NS.pgSent) { nsPing(performance.now() - NS.pgSent); NS.pgSent = 0; } return; } let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
      ws.onclose = () => { if (ws !== st.ws) return; const was = st.status; st.ws = null; st.status = "off"; st.started = false; st.players = []; for (const k in lobby) delete lobby[k];
        if (was === "on") setMsg("Conexão encerrada.", "err"); else if (was === "connecting" && !st.msg.startsWith("Sala") && !st.msg.startsWith("Essa") ) setMsg("Não consegui conectar ao servidor.", "err");
        renderLobby(); };
      ws.onerror = () => {};
    }
    function leave(silent) {
      p2pCloseAll(); nsReset(); if (NS.el) NS.el.hidden = true;
      if (st.host && st.gm === "pvp") st.gm = "coop";
      st.pvp = st.host ? st.pvp : null; st.me = null; st.spec = false; st.teams = null;
      const ws = st.ws; st.ws = null; st.local = false; st.status = "off"; st.started = false; st.players = []; st.over = false; for (const k in lobby) delete lobby[k];
      if (ws) { try { ws.close(); } catch (e) {} }
      if (!silent) setMsg("");
      renderLobby();
    }
    // ---------------- mensagens ----------------
    function onMsg(m) {
      switch (m.t) {
        case "welcome":
          st.id = m.id; st.status = "on"; setMsg(st.host ? "Sala criada. Passe o nome (e a senha) aos amigos." : "Você entrou na sala.", "ok");
          if (st.host) { st.started = false; st.stamp = Math.random().toString(36).slice(2, 8); if (st.gm === "pvp") { st.me = { team: 0, slot: 0, spec: false }; pvPlace("p1", null); } hostLobby(); } else { send({ t: "hello", name: st.name }); renderLobby(); }
          break;
        case "error": setMsg(m.m || "Erro.", "err"); st.status = "error"; break;
        case "closed": setMsg("O anfitrião saiu da sala.", "err"); endMatchForGuest(); leave(true); break;
        // --- anfitrião ---
        case "join": break;
        case "hello": if (!st.host) break; lobby[m.from] = Object.assign(lobby[m.from] || {}, { name: String(m.name || "Jogador").slice(0, 14) });
          if (st.gm === "pvp") { if (st.started) { lobby[m.from].spec = true; lobby[m.from].team = 0; } else pvPlace(m.from, null); }   // partida rolando: entra assistindo
          hostLobby();
          if (rtcOK() && (!P2P[m.from] || !P2P[m.from].ok)) p2pNew(m.from, true);   // tenta a ligação direta com quem acabou de entrar
          if (st.started) send(startMsg(m.from), m.from); break;
        case "pslot": if (!st.host || st.gm !== "pvp" || st.started || !lobby[m.from]) break; pvPlace(m.from, m.spec ? "spec" : { team: m.team | 0, slot: m.slot | 0 }); hostLobby(); break;
        case "info": if (!st.host || !lobby[m.from]) break; lobby[m.from].info = m.info; lobby[m.from].full = true; if (game && game.coop) hostAddRemote(m.from); break;
        case "leave": if (!st.host) break; p2pClose(m.id); delete lobby[m.id]; if (game && game.coop) game.removeRemote(m.id); hostLobby();
          if (game && game.coop) feedLine("JOGADOR SAIU", false, "dim"); break;
        case "gone": if (st.host) { if (lobby[m.from]) lobby[m.from].full = false; if (game && game.coop) game.removeRemote(m.from); } break;
        case "s": if (st.host && game && game.coop) { game.setRemote(m.from, m); nsArrive(NS.peers[m.from] || (NS.peers[m.from] = {}), Number(m.c), Number(m.nq)); } break;
        case "rtc": onRtc(m); break;
        case "pg": if (st.host) send({ t: "po", c: m.c }, m.from); else send({ t: "po", c: m.c }); break;   // ping do outro lado: devolve na hora
        case "po": if (!st.host) nsPing(performance.now() - Number(m.c)); else if (m.from) { const b = NS.peers[m.from] || (NS.peers[m.from] = {}), ms = performance.now() - Number(m.c); if (ms >= 0 && ms < 10000) b.rtt = b.rtt ? b.rtt * 0.5 + ms * 0.5 : ms; } break;
        case "shot": if (st.host && game && game.coop) game.remoteShot(m.from, m); break;
        case "melee": if (st.host && game && game.coop) game.remoteMelee(m.from); break;
        case "rev": if (st.host && game && game.coop) game.reviveRemote(m.from, m.x, m.y); break;
        case "claw": if (st.host && game && game.coop) game.claw(m.from, !!m.h); break;
        case "pot": if (st.host && game && game.coop && Array.isArray(m.o) && Array.isArray(m.d)) game.throwPotion(m.from, String(m.k), m.o.slice(0, 3).map(Number), m.d.slice(0, 3).map(Number)); break;
        // --- convidado ---
        case "lobby": st.players = m.players || []; st.stamp = m.stamp || st.stamp; st.gm = m.gm || "coop"; st.started = !!m.started; st.diff = m.diff || st.diff; st.pvp = m.pvp || null;
          { const me = st.players.find((q) => q.id === st.id); st.spec = !!(me && me.spec); st.me = me || null; }
          renderLobby(); break;
        case "start": st.diff = m.diff || "normal"; st.gm = m.gm || st.gm; st.started = true; st.over = false;
          if (m.pvp) { st.pvp = m.pvp; st.teams = m.teams || {}; st.spec = !st.teams[st.id]; }
          if (state === "menu" || state === "dead") { st.starting = true; try { startGame(); } finally { st.starting = false; } }
          renderLobby(); break;
        case "snap": if (game && game.coop && game.coop.role === "guest") { if (Number.isFinite(m.nq) && NS.g.q && m.nq < NS.g.q) break; game.applySnapshot(m, 0); nsArrive(NS.g, Number(m.ns), Number(m.nq)); } break;
        case "ev": if (game && game.coop && game.coop.role === "guest") for (const e of m.e) game.events.push(e); break;
        case "fx": if (game && game.coop && game.coop.role === "guest") for (const e of m.e) game.applyFx(e); break;
        case "over": st.over = true; break;
      }
    }
    function endMatchForGuest() { if (state === "run" || state === "pause") { st.over = true; } }
    const BOT_NAMES = ["Marco", "Giulia", "Luca", "Sofia", "Matteo", "Chiara", "Paolo", "Elena", "Franco", "Rosa", "Dario", "Bianca"];
    const MAX_INF = 12;
    function fillBots(g) {                                                    // completa a sala de infecção com bots
      let n = 1 + g.others.length, k = 0;
      while (n < MAX_INF) { k++; const id = "b" + k; if (g.remote(id)) continue; g.addBot(id, BOT_NAMES[(k - 1) % BOT_NAMES.length] + " (bot)"); n++; }
    }
    function hostAddRemote(id) {
      const L = lobby[id]; if (!L || !game || !game.coop) return;
      if (L.bot) { const a = game.addBot(id, L.name); a.team = String((st.teams && st.teams[id]) || L.team); if (game.gm === "pvp") game.pvJoin(a); return; }   // sala offline: bot
      if (game.gm === "pvp" && (L.spec || !st.teams || !st.teams[id])) { L.needFull = true; return; }   // quem assiste não entra no mapa
      if (game.gm === "pvp") { const a = game.addRemote(id, L.name, L.info || {}); a.team = st.teams[id]; game.pvJoin(a); L.needFull = true; return; }
      if (game.gm === "infect" && 1 + game.others.length >= MAX_INF) {            // jogador de verdade entrou: sai um bot
        const b = game.others.filter((o) => o.bot && o.id !== id).sort((a, c) => (a.team === "h") - (c.team === "h"))[0];
        if (b) game.removeRemote(b.id);
      }
      game.addRemote(id, L.name, L.info || {}); L.needFull = true;
      if (game.gm === "infect" && game.inf) game.infectJoin(id);   // colete na preparação; no meio da rodada já chega zumbi
    }
    // ---------------- ligação com o jogo ----------------
    function startMsg() { return st.gm === "pvp" ? { t: "start", diff: st.diff, gm: st.gm, pvp: pvPublic(), teams: st.teams || {} } : { t: "start", diff: st.diff, gm: st.gm }; }
    function hostStartBroadcast() {
      st.started = true; st.over = false; st.diff = S.diff;
      if (st.gm === "pvp") { st.teams = {}; for (const q of pvSeats()) st.teams[q.id] = String(q.team); st.spec = !!(st.me && st.me.spec); }
      send(startMsg()); hostLobby();
    }
    function attach(g) {
      nsReset();                                                    // medidor de conexão zerado a cada partida
      if (!connected()) { game0 = null; return; }
      g.enableCoop(st.host ? "host" : "guest", st.id); game0 = g; acc = sAcc = 0; sentZ = new Set(); sentP = new Set(); st.over = false;
      if (st.host && st.gm === "infect") g.infectStart(); else if (!st.host) g.gm = st.gm === "infect" ? "infect" : st.gm === "pvp" ? "pvp" : "";
      if (st.host) { for (const id in lobby) if (lobby[id].info) hostAddRemote(id); }
      if (st.gm === "pvp") {                                               // sala personalizada: sem zumbis, times e rodadas
        g.spec = !!st.spec; if (g.spec) g.alive = false;          // dono ou convidado que escolheu assistir
        g.between = false; g.bannerT = 0; g.banner = ""; g.bannerSub = "";      // sem o aviso de ondas
        if (st.host) g.pvpStart(st.pvp, st.teams || {});
        if (typeof pvpEnv !== "undefined") pvpEnv = "tarde";                    // sala personalizada: sempre de dia
      }
      if (st.host && st.gm === "infect" && (st.bots || st.local)) fillBots(g);   // bots só na Infecção (online: se ativado; offline: sempre)
    }
    const active = () => connected() && !!game && !!game.coop;
    function ended() { return !active() || (st.host ? !!game.over : st.over); }
    function guestInfo(ro) {
      const p = ro.perks || {};
      return { loadout: loadoutSel(), perks: { hp: p.hp, armor: p.armor, dmg: p.dmg, vest: p.vest }, melee: ro.melee };
    }
    function sendInfo(ro) { if (connected() && !st.host) send({ t: "info", info: guestInfo(ro) }); }
    // chamado a cada quadro, depois de game.update e antes de processEvents
    function afterUpdate(g, dt) {
      if (!active()) return;
      if (st.host) hostRelay(g, dt); else guestSend(g, dt);
      if (!st.host && st.ws && performance.now() - pingT > 15000) { pingT = performance.now(); try { st.ws.send("ping"); } catch (e) {} }   // mantém a conexão viva (o anfitrião já pinga a cada 1 s)
      nsTick(g);
    }
    function guestSend(g, dt) {
      if (g.shotQ && g.shotQ.length) { for (const s of g.shotQ) send({ t: "shot", s: s.s, o: s.o, d: s.d, vt: s.vt }); g.shotQ.length = 0; }
      for (const e of g.events) if (e[0] === "melee_swing") send({ t: "melee" });
      if (g.revPending) { send({ t: "rev", x: g.revPending[0], y: g.revPending[1] }); g.revPending = null; }
      acc += dt; if (acc >= 0.05) { acc = 0; send({ t: "s", c: Math.round(performance.now()), nq: ++seqTx, x: +g.px.toFixed(2), y: +g.py.toFixed(2), z: +(g.gz || 0).toFixed(2), yaw: +g.yaw.toFixed(3), pitch: +g.pitch.toFixed(3), cr: g.crouchT > 0.5 ? 1 : 0, w: g.w().cfg.id }); }
    }
    function hostRelay(g, dt) {
      const ids = Object.keys(lobby).filter((id) => lobby[id].full);
      if (g.over && !st.overSent) { st.overSent = true; send({ t: "over" }); }
      if (!g.over) st.overSent = false;
      const fx = g.popOut();
      if (!ids.length || !st.ws) return;
      // efeitos para cada convidado
      const list = [];
      for (const e of g.events) {
        if (e.drop) continue;
        const k = e[0];
        if (k === "shot") list.push(Object.assign(["rshot", st.id, e[1], g.px - Math.sin(g.yaw) * 0.7, g.py + Math.cos(g.yaw) * 0.7, g.eyeH() - 0.2, e[2], e[3], e[4], !!e[5]], { src: "host" }));
        else if (WORLD.test(k)) list.push(e);
      }
      if (list.length) for (const id of ids) {
        const mine = list.filter((e) => e.src !== id && !(e[0] === "rshot" && e[1] === id));
        if (mine.length) send({ t: "ev", e: mine }, id);
      }
      const per = {}; for (const f of fx) (per[f[0]] = per[f[0]] || []).push(f[1]);
      for (const id in per) if (lobby[id]) send({ t: "fx", e: per[id] }, id);        // bots não recebem mensagens
      // estado do mundo ~15 vezes por segundo
      sAcc += dt; if (sAcc < 1 / 15) return; sAcc = 0;
      const nz = [], np = [];
      for (const q of g.zombies) if (!sentZ.has(q.id)) { sentZ.add(q.id); nz.push(g.staticZombie(q)); }
      for (const p of g.pickups) if (!sentP.has(p.id)) { sentP.add(p.id); np.push(g.staticPickup(p)); }
      if (sentZ.size > 400) { const live = new Set(g.zombies.map((q) => q.id)); sentZ = new Set([...sentZ].filter((i) => live.has(i))); }
      if (sentP.size > 400) { const live = new Set(g.pickups.map((q) => q.id)); sentP = new Set([...sentP].filter((i) => live.has(i))); }
      const snap = g.makeSnapshot(nz, np); snap.t = "snap"; snap.ns = Math.round(performance.now()); snap.nq = ++seqTx;   // ns: hora da saída (para medir atraso); "w" já é a onda
      // itens pessoais (Infecção): cada jogador só recebe os seus
      const own = g.pickups.map((k) => k.own || ""), pessoal = own.some((o) => o);
      const VM = g.gm === "pvp" ? g.pvVisMap() : null;                  // anti-wallhack: cada convidado só recebe os inimigos que enxerga
      const forId = (S, id) => {
        let R = pessoal ? Object.assign({}, S, { p: S.p.filter((_, i) => !own[i] || own[i] === id), pn: S.pn && S.pn.filter((r) => !r.ow || r.ow === id) }) : S;
        if (VM) R = Object.assign({}, R, { pl: g.pvFilterPl(R.pl, id, VM, !!(lobby[id] && lobby[id].spec)) });
        return R;
      };
      const fullIds = ids.filter((id) => lobby[id].needFull), rest = ids.filter((id) => !lobby[id].needFull);
      if (rest.length) {
        const s0 = pessoal || VM ? "" : JSON.stringify(snap);
        for (const id of rest) { const s = s0 || JSON.stringify(forId(snap, id)); if (!dcSendStr(id, "snap", s)) try { st.ws.send(JSON.stringify({ t: "snap", to: id }).slice(0, -1) + "," + s.slice(1)); } catch (e) {} }
      }
      for (const id of fullIds) {
        const full = g.makeSnapshot(g.zombies.map((q) => g.staticZombie(q)), g.pickups.map((p) => g.staticPickup(p))); full.t = "snap"; full.ns = Math.round(performance.now()); full.nq = seqTx; send(forId(full, id), id); lobby[id].needFull = false;
      }
    }
    let clawCd = 0;
    function claw(g, heavy) {                                                     // jogador zumbi ataca com as garras
      if (g.team !== "z" || !g.alive) return;
      const now = performance.now(); if (now < clawCd) return; clawCd = now + (heavy ? 1150 : 1000);
      if (st.host) g.claw(st.id, heavy); else send({ t: "claw", h: heavy ? 1 : 0 });
      ZArms.swipe(heavy); Snd.play("melee", heavy ? 1 : 0.8, heavy ? rand(0.5, 0.6) : rand(0.7, 0.85)); g.shake = Math.max(g.shake, heavy ? 0.45 : 0.25);
    }
    function throwPot(g, T) {                                              // poção arremessável: anfitrião cria, convidado pede
      if (!connected() && !st.local) return false;
      if (st.host) return g.throwPotion(st.id, T.k, T.o, T.d);
      send({ t: "pot", k: T.k, o: T.o, d: T.d }); return true;
    }
    function onToMenu() {
      if (!connected()) return;
      if (st.host && st.started) { st.started = false; send({ t: "over" }); hostLobby(); }
      else if (!st.host) send({ t: "gone" });
      clearAllies();
    }
    // ---------------- HUD do time ----------------
    let teamKey = "", infKey = "", rsKey = 0;
    function infHud(g) {
      const e = $("inf"); if (!e) return;
      const on = g.gm === "infect" && !!g.inf;
      $("hud").classList.toggle("infmode", on);
      let t = "", cd = 0;
      if (on) {
        const I = g.inf, mm = Math.floor(Math.max(0, I.t) / 60), ss = String(Math.max(0, Math.ceil(I.t)) % 60).padStart(2, "0");
        t = I.ph === "play" ? "HUMANOS " + I.hu + " · ZUMBIS " + I.zo + " · " + mm + ":" + ss : I.ph === "end" ? (I.win === "h" ? "HUMANOS VENCERAM" : "ZUMBIS VENCERAM") : "PREPARE-SE";
        if (g.team === "z") t = "VOCÊ É ZUMBI · " + t;
        if (g.team === "z" && !g.alive && I.ph === "play") {           // infectado abatido: contagem grande no centro
          if (!g._zDownAt) g._zDownAt = g.time;
          cd = Math.max(1, Math.ceil(Logic.C.ZOMBIE_RESPAWN - (g.time - g._zDownAt)));
        } else g._zDownAt = 0;
        if (g.boostT > 0) t += " · VELOCIDADE " + Math.ceil(g.boostT) + " s";
      }
      if (t !== infKey) { infKey = t; e.textContent = t; e.hidden = !t; e.classList.toggle("z", g.team === "z"); }
      const down = !on && g.gm !== "pvp" && !!g.coop && !g.alive && active() && !ended();   // co-op: caído até a próxima onda
      const rk = cd || (down ? "onda" : 0);
      if (rk !== rsKey) {
        rsKey = rk; const r = $("respawn"), n = $("respawnN"), k = $("respawnK");
        if (r) {
          r.hidden = !rk;
          if (rk) {
            k.textContent = cd ? "VOCÊ VOLTA EM" : "VOCÊ VOLTA";
            n.textContent = cd ? String(cd) : "NA PRÓXIMA ONDA"; n.classList.toggle("txt", !cd);
            n.classList.remove("pop"); void n.offsetWidth; n.classList.add("pop");
          }
        }
      }
    }
    function hud(g) {
      const e = $("team"); if (!e) return;
      if (!active()) { infHud(g); if (teamKey) { teamKey = ""; e.innerHTML = ""; } return; }
      if (!g.others.length) { infHud(g); if (teamKey) { teamKey = ""; e.innerHTML = ""; } return; }
      infHud(g);
      const rows = g.others.filter((o) => g.gm !== "pvp" || o.team === g.team).map((o) => { const L = g.lifeOf(o.id, o); return [(o.name || nameOf(o.id)) + (o.team === "z" ? " (zumbi)" : ""), Math.max(0, Math.round(L[0])), L[1], o.alive && L[0] > 0, slotOf(o.id), o.id, o.team === "z" ? 1 : 0]; });
      const k = JSON.stringify(rows); if (k === teamKey) return; teamKey = k;
      e.innerHTML = rows.map((r) => '<div class="tm' + (r[3] ? "" : " down") + '"><i style="background:' + colorHex(shirtOf(r[5])) + '"></i><b>' + String(r[0]).replace(/[<>&]/g, "") + '</b><u><s style="width:' + Math.round(100 * clamp(r[1] / r[2], 0, 1)) + '%' + (r[6] ? ';background:#c0392b' : '') + '"></s></u></div>').join("");
    }
    // ---------------- UI do lobby ----------------
    function bindUI() {
      const nm = $("coopName"); if (!nm) return;
      try { nm.value = localStorage.getItem("arena-zumbi-room") || ""; } catch (e) {}
      const modes = document.querySelectorAll("[data-gm]");
      const bt = $("coopBots");
      const paintBots = () => { bt.classList.toggle("on", st.bots); bt.textContent = "Completar com bots: " + (st.bots ? "ativado" : "desativado"); };
      const paint = () => {
        modes.forEach((b) => b.classList.toggle("on", b.getAttribute("data-gm") === st.gmSel));
        const inf = st.gmSel === "infect"; bt.hidden = !inf; $("btnCoopOffline").hidden = !inf;   // bots só existem na Infecção
      };
      bt.addEventListener("click", () => { st.bots = !st.bots; paintBots(); });
      paintBots();
      modes.forEach((b) => b.addEventListener("click", () => { st.gmSel = b.getAttribute("data-gm"); paint(); }));
      paint();
      const go = (role) => { if (st.gmSel === "pvp") { st.gmSel = "coop"; paint(); } try { localStorage.setItem("arena-zumbi-room", nm.value.trim()); } catch (e) {} open(role, nm.value, $("coopPass").value); };
      $("btnCoopCreate").addEventListener("click", () => go("host"));
      $("btnCoopOffline").addEventListener("click", () => {                      // infecção sem internet: você contra/ao lado de 11 bots
        leave(true); st.local = true; st.status = "on"; st.host = true; st.id = "p1"; st.gm = "infect"; st.code = "OFFLINE"; st.label = "Offline";
        st.name = (S.name || "Sobrevivente").slice(0, 14); st.players = [{ id: "p1", name: st.name }]; st.started = false; setMsg("Sala offline com bots.", "ok"); renderLobby();
        startGame();
      });
      $("btnCoopJoin").addEventListener("click", () => go("guest"));
      $("btnCoopLeave").addEventListener("click", () => { onToMenu(); leave(); });
      for (const id of ["coopName", "coopPass"]) $(id).addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") go("guest"); });
      renderLobby();
    }
    // ---------- sala personalizada: criar, mudar de lugar, configurar ----------
    function pvpCreate(cfg) {                                              // só a conta dev1 vê o botão (app4b: isDev1)
      st.gmSel = "pvp"; st.pvp = pendPvp = cfg; const id = String(1000000 + Math.floor(Math.random() * 8999999)); cfg.id = id;
      return open("host", id, cfg.pw || "");
    }
    // sala personalizada OFFLINE (só no Zumbi Developer): o próprio aparelho é o anfitrião e os outros lugares são bots
    function pvpOffline(cfg) {
      if (!window.AZ_DEV) return;                                            // só no app de desenvolvedor
      leave(true);
      st.local = true; st.status = "on"; st.host = true; st.id = "p1"; st.gm = st.gmSel = "pvp"; st.code = st.label = "OFFLINE";
      st.pvp = cfg; cfg.id = "OFFLINE"; cfg.pw = ""; cfg.spec = 0; st.name = (S.name || "Desenvolvedor").slice(0, 14);
      st.started = false; st.stamp = Math.random().toString(36).slice(2, 8); st.me = { team: 0, slot: 0, spec: false }; pvPlace("p1", null);
      setMsg("Sala offline: coloque bots nos lugares vazios.", "ok"); hostLobby();
    }
    function pvpBot(team, slot) {                                            // + bot num lugar vazio
      if (!window.AZ_DEV || !st.local || st.gm !== "pvp" || st.started) return;
      if (pvSeats().some((q) => q.team === team && q.slot === slot)) return;
      let k = 1; while (lobby["b" + k]) k++;
      lobby["b" + k] = { name: BOT_NAMES[(k - 1) % BOT_NAMES.length] + " (bot)", team, slot, spec: false, info: {}, bot: true };
      hostLobby();
    }
    function pvpUnbot(id) { if (!st.local || st.started || !lobby[id] || !lobby[id].bot) return; delete lobby[id]; hostLobby(); }
    function pvpSeat(team, slot) { if (st.started) return; if (st.host) { pvPlace("p1", { team, slot }); hostLobby(); } else send({ t: "pslot", team, slot }); }
    function pvpSpec() { if (st.started) return; if (st.host) { pvPlace("p1", "spec"); hostLobby(); } else send({ t: "pslot", spec: 1 }); }
    function pvpConfig(cfg) { if (!st.host || st.started) return; const pw = st.pvp.pw; st.pvp = Object.assign(st.pvp, cfg, { pw }); pvReseat(); hostLobby(); }
    function pvpCanStart() { const t = new Set(pvSeats().map((q) => q.team)); return t.size >= 2; }
    return { st, active, ended, attach, afterUpdate, hostStartBroadcast, sendInfo, hud, onToMenu, bindUI, p2pState, netStat: () => Object.assign({ rtt: Math.round(NS.rtt) }, p2pState()), nameOf, slotOf, shirtOf, claw, throwPot, connected, leave, isHost: () => st.host, inRoom: () => connected(), toast: (m) => setMsg(m, "err"), lobby,
      pvpCreate, pvpOffline, pvpBot, pvpUnbot, pvpSeat, pvpSpec, pvpConfig, pvpCanStart, pvTeams, teamColor: (t) => colorHex(TEAMC[((Number(t) || 1) - 1) % 8]), setMsg };
  })();
