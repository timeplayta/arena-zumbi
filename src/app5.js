
  // ======================================================================
  //  JOGO: estado, entrada, animação, HUD e laço principal
  // ======================================================================
  let game = new Game({ loadout: loadoutSel(), diff: S.diff });
  let menuGame = null;
  const zviews = new Map(), pviews = new Map(), keys = new Set();
  let mouseDown = false, adsHeld = false, lockHeld = false, torchEnabled = true;
  let adsT = 0, sprintBlend = 0, lagX = 0, lagY = 0, camRoll = 0, lastInp = {}, menuAng = 0, last = performance.now(), flickerT = 0, dmgT = 0;
  const tmpV = new THREE.Vector3();
  const lerp = (a, b, t) => a + (b - a) * t;
  let runUsed = [], burnFlash = 0;
  let zPrevFire = false, zPrevAds = false, potPrevFire = false;

  // ---------------- efeitos dos zumbis especiais ----------------
  const shocks = [], crackViews = new Map();
  const ringGeo = new THREE.RingGeometry(0.8, 1, 56);
  // onda de choque no chão (coordenadas lógicas)
  function shockwave(x, y, R, col, dur, op) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op || 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.07, -y); m.scale.setScalar(0.3); scene.add(m);
    shocks.push({ m, t: 0, dur: dur || 0.7, R, op: op || 0.8 });
    while (shocks.length > 8) { const o = shocks.shift(); scene.remove(o.m); o.m.material.dispose(); }
  }
  function updateShocks(dt) {
    for (let i = shocks.length - 1; i >= 0; i--) {
      const s = shocks[i]; s.t += dt; const u = s.t / s.dur;
      if (u >= 1) { scene.remove(s.m); s.m.material.dispose(); shocks.splice(i, 1); continue; }
      s.m.scale.setScalar(0.3 + s.R * (1 - Math.pow(1 - u, 2.2)));
      s.m.material.opacity = s.op * Math.pow(1 - u, 1.6);
    }
  }
  // nuvem de poeira em volta de um ponto
  function dust(x, y, n, spread, size) {
    n = Math.max(2, Math.round(n * fxK()));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = Math.random() * spread;
      fxSmoke.emit(x + Math.cos(a) * r, 0.12, -(y + Math.sin(a) * r), (size || 0.9) * (0.7 + Math.random() * 0.6), 1.1 + Math.random() * 0.7, 0.38, Math.cos(a) * 1.3, 0.5 + Math.random() * 0.5, -Math.sin(a) * 1.3);
    }
  }
  // rachaduras da espada do Espectro: desenhadas num canvas por rachadura, somem em 10 s
  function makeCrackView(c) {
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (const ln of c.lines) for (const p of ln) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
    const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, size = Math.max(maxx - minx, maxy - miny) + 3;
    const N = 512, k = N / size, cv = document.createElement("canvas"); cv.width = cv.height = N;
    const g = cv.getContext("2d"), X = (x) => (x - cx) * k + N / 2, Y = (y) => N / 2 - (y - cy) * k;
    const hole = g.createRadialGradient(X(c.x), Y(c.y), 2, X(c.x), Y(c.y), c.r * k);
    hole.addColorStop(0, "rgba(0,4,6,0.96)"); hole.addColorStop(0.7, "rgba(2,14,18,0.85)"); hole.addColorStop(1, "rgba(10,60,72,0)");
    g.fillStyle = hole; g.beginPath(); g.arc(X(c.x), Y(c.y), c.r * k, 0, 6.2832); g.fill();
    g.lineCap = "round"; g.lineJoin = "round";
    for (const [w, col] of [[15, "rgba(40,200,240,0.16)"], [8, "rgba(110,235,255,0.5)"], [3.4, "#01090c"]]) {
      g.lineWidth = w; g.strokeStyle = col;
      for (const ln of c.lines) { g.beginPath(); ln.forEach((p, i) => { if (i) g.lineTo(X(p[0]), Y(p[1])); else g.moveTo(X(p[0]), Y(p[1])); }); g.stroke(); }
    }
    g.lineWidth = 3; g.strokeStyle = "rgba(150,245,255,0.7)"; g.beginPath(); g.arc(X(c.x), Y(c.y), c.r * k * 0.92, 0, 6.2832); g.stroke();
    const tex = new THREE.CanvasTexture(cv);
    const mt = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mt); m.rotation.x = -Math.PI / 2; m.position.set(cx, 0.04, -cy); scene.add(m);
    return { m, mt, tex, size, cx, cy };
  }
  function syncCracks(g) {
    const seen = new Set();
    for (const c of g.cracks) {
      seen.add(c.id);
      let v = crackViews.get(c.id); if (!v) { v = makeCrackView(c); crackViews.set(c.id, v); }
      const open = Math.min(1, c.t / 0.35), left = c.ttl - c.t;
      v.m.scale.setScalar(0.35 + 0.65 * (1 - Math.pow(1 - open, 3)));
      v.mt.opacity = Math.min(1, open * 1.2) * Math.min(1, left / 2.5) * (left > 2.5 ? 0.9 + 0.1 * Math.sin(c.t * 7) : 1);
    }
    for (const [id, v] of crackViews) if (!seen.has(id)) { scene.remove(v.m); v.m.geometry.dispose(); v.mt.dispose(); v.tex.dispose(); crackViews.delete(id); }
  }
  // ---------------- marcas permanentes no cenário (rachaduras, crateras e cortes feitos pelos chefes) ----------------
  const Scars = (function () {
    const list = [], cuts = [], texs = {};
    function tex(kind, v) {
      const key = kind + v; if (texs[key]) return texs[key];
      const cv = document.createElement("canvas"); cv.width = cv.height = 256; const c = cv.getContext("2d");
      let sd = v * 977 + (kind === "hole" ? 31 : 7); const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd & 0xffff) / 65536; };
      c.lineCap = "round"; c.lineJoin = "round";
      const branch = (x, y, a, len, w) => {
        const pts = [[x, y]]; let px = x, py = y, n = Math.max(3, Math.round(len / 14));
        for (let i = 0; i < n; i++) { a += (rnd() - 0.5) * 0.9; px += Math.cos(a) * len / n; py += Math.sin(a) * len / n; pts.push([px, py]); if (w > 2.2 && rnd() < 0.45) branch(px, py, a + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.7), len * (0.25 + rnd() * 0.3), w * 0.5); }
        for (const [col, k] of [["rgba(170,160,140,0.22)", 2.6], ["rgba(20,16,12,0.85)", 1.5], ["rgba(0,0,0,1)", 0.7]]) {
          for (let i = 1; i < pts.length; i++) { c.strokeStyle = col; c.lineWidth = Math.max(0.6, w * k * (1 - (i - 1) / pts.length * 0.75)); c.beginPath(); c.moveTo(pts[i - 1][0], pts[i - 1][1]); c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }
        }
      };
      if (kind === "crack") { branch(40, 128, 0, 190, 7); branch(40, 128, Math.PI, 26, 4); branch(70, 128, 1.2, 50, 3); branch(70, 128, -1.2, 50, 3); }
      else {
        const g = c.createRadialGradient(128, 128, 6, 128, 128, 74); g.addColorStop(0, "rgba(0,0,0,0.96)"); g.addColorStop(0.55, "rgba(12,10,8,0.85)"); g.addColorStop(0.8, "rgba(40,34,28,0.5)"); g.addColorStop(1, "rgba(60,52,44,0)");
        c.fillStyle = g; c.beginPath(); for (let i = 0; i <= 22; i++) { const a = (i / 22) * 6.2832, r = 58 + rnd() * 18; c[i ? "lineTo" : "moveTo"](128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } c.fill();
        for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832 + rnd() * 0.5; branch(128 + Math.cos(a) * 50, 128 + Math.sin(a) * 50, a, 34 + rnd() * 38, 3.4); }
        for (let i = 0; i < 26; i++) { const a = rnd() * 6.2832, r = 60 + rnd() * 50; c.fillStyle = "rgba(" + (rnd() < 0.5 ? "25,20,16" : "120,110,95") + "," + (0.35 + rnd() * 0.4) + ")"; c.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 1.5 + rnd() * 4, 1.5 + rnd() * 3); }
      }
      return (texs[key] = new THREE.CanvasTexture(cv));
    }
    // x,y: posição no jogo · yaw: direção da rachadura · kind: "crack" | "hole" · size em metros
    function add(x, y, yaw, kind, size) {
      const mt = new THREE.MeshBasicMaterial({ map: tex(kind, list.length % 3), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mt);
      const fx = -Math.sin(yaw), fy = Math.cos(yaw);
      m.rotation.set(-Math.PI / 2, 0, Math.atan2(fy, fx)); m.position.set(x + (kind === "crack" ? fx * size * 0.34 : 0), 0.03 + (list.length % 20) * 0.0006, -(y + (kind === "crack" ? fy * size * 0.34 : 0)));
      m.renderOrder = 2; scene.add(m); list.push(m);
      if (list.length > 60) { const o = list.shift(); scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    }
    // corte de machado num container perto de (x,y): rasgo escuro com as bordas do metal dobradas
    function cut(x, y, r, vertical) {
      let hit = 0;
      for (const o of L.OBSTACLES) {
        if (o[5] !== "container") continue;
        const x0 = o[0] - o[2] / 2, x1 = o[0] + o[2] / 2, y0 = o[1] - o[3] / 2, y1 = o[1] + o[3] / 2;
        let qx = clamp(x, x0, x1), qy = clamp(y, y0, y1), nx = 0, ny = 0;
        if (Math.hypot(x - qx, y - qy) > r) continue;
        if (qx > x0 && qx < x1 && qy > y0 && qy < y1) { const d = [qx - x0, x1 - qx, qy - y0, y1 - qy], i = d.indexOf(Math.min(...d)); if (i === 0) qx = x0; else if (i === 1) qx = x1; else if (i === 2) qy = y0; else qy = y1; }
        if (qx <= x0 + 1e-6) nx = -1; else if (qx >= x1 - 1e-6) nx = 1; else if (qy <= y0 + 1e-6) ny = -1; else ny = 1;
        const tx = -ny, ty = nx, half = (nx ? o[3] : o[2]) / 2, len = vertical ? 1.5 : Math.min(2.4, half * 1.6), ctr = nx ? o[1] : o[0];
        let along = nx ? qy : qx; if (!vertical) along = clamp(along, ctr - half + len / 2 + 0.1, ctr + half - len / 2 - 0.1);
        const px = nx ? qx : along, py = nx ? along : qy;
        const g = new THREE.Group(), N = new THREE.Vector3(nx, 0, -ny), T = new THREE.Vector3(tx, 0, -ty);
        g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(T, new THREE.Vector3(0, 1, 0), N));
        g.position.set(px + nx * 0.04, vertical ? o[4] - 0.75 : 1.45 + Math.random() * 0.25, -(py + ny * 0.04));
        g.rotateZ(vertical ? 1.42 + (Math.random() - 0.5) * 0.2 : (Math.random() - 0.5) * 0.22);
        const mk = (w, h, d, col, yy, zz, rz) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: col })); b.position.set(0, yy, zz); b.rotation.x = rz || 0; g.add(b); };
        mk(len, 0.1, 0.05, 0x030303, 0, 0, 0); mk(len * 0.96, 0.05, 0.09, 0x6e737a, 0.07, 0.03, -0.7); mk(len * 0.9, 0.05, 0.08, 0x565b62, -0.07, 0.03, 0.7); mk(len * 0.6, 0.16, 0.03, 0x000000, 0, -0.01, 0);
        scene.add(g); cuts.push(g); hit++;
        if (cuts.length > 14) { const q = cuts.shift(); scene.remove(q); q.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); }
        for (let i = 0, n = Math.round(14 * fxK()); i < n; i++) fxSpark.emit(g.position.x, g.position.y, g.position.z, nx * rand(1, 4) + rand(-1.5, 1.5), rand(0, 3), -ny * rand(1, 4) + rand(-1.5, 1.5), 0.5, 1.4);
        spatial("clang", px, py, 1, 0.55, 0.3, 50);
      }
      return hit;
    }
    function clear() {
      for (const o of list) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } list.length = 0;
      for (const q of cuts) { scene.remove(q); q.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); } cuts.length = 0;
    }
    return { add, cut, clear };
  })();

  // ---------------- Segunda chance: mapa para escolher onde reviver ----------------
  const Rev = (function () {
    let on = false, sel = null, lastT = 0;
    const cv = $("revMap"), c = cv.getContext("2d");
    const span = () => L.C.ARENA * 2.12, toPx = (x, y) => [(x / span() + 0.5) * cv.width, (0.5 - y / span()) * cv.height];
    function show() {
      on = true; sel = null; lastT = 0; $("revive").hidden = false; mouseDown = false; adsHeld = false;
      $("revQuit").textContent = Coop.active() ? "Não reviver agora" : "Sair da partida";
      try { document.exitPointerLock(); } catch (e) {}
    }
    function hide() { on = false; $("revive").hidden = true; }
    function draw() {
      const g = game, W = cv.width, A = L.C.ARENA, k = W / span();
      c.clearRect(0, 0, W, W);
      c.fillStyle = "#14171c"; c.fillRect(0, 0, W, W);
      const a = toPx(-A, A); c.fillStyle = "#23272e"; c.fillRect(a[0], a[1], 2 * A * k, 2 * A * k);
      c.strokeStyle = "#5b6470"; c.lineWidth = 3; c.strokeRect(a[0], a[1], 2 * A * k, 2 * A * k);
      c.strokeStyle = "rgba(255,255,255,0.05)"; c.lineWidth = 1;
      for (let i = -A + 4; i < A; i += 4) { let p = toPx(i, A), q = toPx(i, -A); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); p = toPx(-A, i); q = toPx(A, i); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); }
      for (const o of L.OBSTACLES) { const p = toPx(o[0] - o[2] / 2, o[1] + o[3] / 2); c.fillStyle = o[5] === "container" ? "#6b7480" : o[5] === "lamp" ? "#9a8a4a" : "#4b525b"; c.fillRect(p[0], p[1], Math.max(3, o[2] * k), Math.max(3, o[3] * k)); }
      const dot = (x, y, r, col, ring) => { const p = toPx(x, y); c.beginPath(); c.arc(p[0], p[1], r, 0, 6.2832); if (ring) { c.strokeStyle = col; c.lineWidth = 3; c.stroke(); } else { c.fillStyle = col; c.fill(); } };
      for (const z of g.zombies) if (z.state !== "dead" && !(z.wraith && z.vis < 0.3)) { dot(z.x, z.y, z.heavy ? 11 : 6, "#ff3b30"); if (z.heavy) dot(z.x, z.y, 15, "rgba(255,59,48,0.6)", true); }
      for (const o of g.others) if (o.alive) dot(o.x, o.y, 6, "#4aa3ff");
      { const p = toPx(g.px, g.py); c.strokeStyle = "#ffffff"; c.lineWidth = 3; c.beginPath(); c.moveTo(p[0] - 7, p[1] - 7); c.lineTo(p[0] + 7, p[1] + 7); c.moveTo(p[0] + 7, p[1] - 7); c.lineTo(p[0] - 7, p[1] + 7); c.stroke(); }
      if (sel) { const pulse = 12 + 3 * Math.sin(performance.now() / 160); dot(sel[0], sel[1], pulse, "#3ddc84", true); dot(sel[0], sel[1], 4, "#3ddc84"); }
    }
    cv.addEventListener("pointerdown", (e) => {
      if (!on) return; e.preventDefault();
      const r = cv.getBoundingClientRect(), A = L.C.ARENA - 1;
      const x = clamp(((e.clientX - r.left) / r.width - 0.5) * span(), -A, A), y = clamp((0.5 - (e.clientY - r.top) / r.height) * span(), -A, A);
      const now = e.timeStamp || performance.now(), dbl = sel && now - lastT < 600 && Math.hypot(x - sel[0], y - sel[1]) < 2.2;
      if (dbl) {
        const at = sel; hide();
        if (game.reviveAt(at[0], at[1]) && !touchOn()) { try { canvas.requestPointerLock(); } catch (er) {} }
        return;
      }
      const p = L.pushOut(x, y, 0.55); sel = [p[0], p[1]]; lastT = now;
    });
    $("revQuit").addEventListener("click", () => { if (!on) return; hide(); game.declineRevive(); });
    return { show, hide, draw, open: () => on };
  })();

  function clearSpecialFx() {
    Scars.clear(); Gore.stop(); Rev.hide();
    for (const s of shocks) { scene.remove(s.m); s.m.material.dispose(); }
    shocks.length = 0;
    for (const [, v] of crackViews) { scene.remove(v.m); v.m.geometry.dispose(); v.mt.dispose(); v.tex.dispose(); }
    crackViews.clear();
  }

  function makeMenuGame() {
    const g = new Game({}), n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + Math.random(), r = 6 + Math.random() * 7;
      const p = L.pushOut(Math.cos(a) * r, Math.sin(a) * r, 0.5);
      const z = new L.Zombie(p[0], p[1], 100, 1, i % 5 === 0 ? "brute" : i % 3 === 0 ? "runner" : "walker", i % 3, g, 1);
      z.yaw = Math.random() * 6.28; g.zombies.push(z);
    }
    return g;
  }
  function syncZombies(g) {
    const seen = new Set(), twFar = g.gm === "predio" && g.tw && g.tw.P && !g.tw.P.roof ? TowerView.FAR + 1 : 0;
    for (const z of g.zombies) {
      if (z.puppet && z.puppet === Coop.st.id) continue;                 // infecção: o próprio zumbi não aparece na câmera
      seen.add(z.id);
      let v = zviews.get(z.id);
      if (!v) { v = z.lumber ? new LumberView(z) : z.tank ? new TankView(z) : z.samurai ? new SamuraiView(z) : z.wraith ? new WraithView(z) : new ZombieView(z); if (z.puppet) redSkin(v); zviews.set(z.id, v); }
      if (twFar) {                                                   // prédio: zumbi além da névoa não é desenhado (nem animado)
        const far = Math.hypot(camera.position.x - z.x, camera.position.z + z.y) > twFar;
        v.root.visible = !far; if (v.shadow) v.shadow.visible = !far;
        if (far) continue;
      }
      v.update(z);
      if (v.pickLod) v.pickLod();                                    // nível de detalhe pela distância (zumbis e chefes)
      if (DevMode.ON) DevMode.pose(v, z);
      if (z.gz && v.root) { v.root.position.y += z.gz; if (v.shadow) v.shadow.position.y += z.gz; }   // morros e escadas (vila da Infecção)
    }
    for (const [id, v] of zviews) if (!seen.has(id)) { v.destroy(); zviews.delete(id); }
  }
  function syncPickups(g) {
    const seen = new Set();
    for (const p of g.pickups) {
      if (!g.mine(p)) continue;                                   // item de outro jogador: invisível
      seen.add(p);
      let v = pviews.get(p);
      if (!v) { v = new PickupView(p.kind); pviews.set(p, v); }
      v.update(p, g.time);
      if (p.gz === undefined) p.gz = Logic.groundAt(p.x, p.y, 99);
      v.root.position.y = p.gz;
    }
    for (const [p, v] of pviews) if (!seen.has(p)) { v.destroy(); pviews.delete(p); }
  }
  function clearViews() {
    SmokeFX.clear();
    for (const [, v] of zviews) v.destroy();
    zviews.clear();
    for (const [, v] of pviews) v.destroy();
    pviews.clear();
    clearSpecialFx();
  }

  // ---------------- fluxo ----------------
  let lockFailed = false;
  function lockPointer() {
    canvas.style.cursor = "none";
    setTimeout(() => { lockFailed = state === "run" && document.pointerLockElement !== canvas; }, 600);
    try {
      const p = canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => { try { canvas.requestPointerLock(); } catch (e) {} });
    } catch (e) { try { canvas.requestPointerLock(); } catch (e2) {} }
  }
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) lockHeld = true;
    else if (lockHeld) { lockHeld = false; if (state === "run" && !Rev.open() && !Gore.busy() && !TowerUI.won() && !DevMode.open() && !DevMode.inspecting()) pause(); }
  });
  let runId = 0;
  function startGame() {
    runId++;
    if (Coop.inRoom() && !Coop.st.starting) {
      if (!Coop.isHost()) { Coop.toast("Só o anfitrião inicia a partida."); return; }
      Coop.hostStartBroadcast();
    }
    Snd.init(); applySound();
    clearViews(); resetFx(); clearDropped();
    sanitizeOwned();
    payRun(game, runUsed);
    const ro = runOpts(); runUsed = ro.used; burnFlash = 0;
    game = new Game({ loadout: loadoutSel(), diff: Coop.inRoom() && !Coop.isHost() ? Coop.st.diff : S.diff, perks: ro.perks, melee: ro.melee });
    clearAllies(); Coop.attach(game); Coop.sendInfo(ro);
    const twMode = DevMode.ON && S.mode === "predio" && !Coop.inRoom() && game.gm !== "infect";   // Modo Prédio só no app de desenvolvedor
    useMap(game.gm === "infect" ? "italia" : game.gm === "pvp" ? "porto" : twMode ? "predio" : game.diff.big ? "grande" : "arena");   // Infecção: vila italiana; Prédio: andares; Extremo/Apocalipse: mapa grande; resto: arena
    if (twMode) { game.towerStart(Math.min(S.twLevel | 0, S.twUnlocked | 0), 0); TowerUI.start(); } else TowerUI.off();
    if (DevMode.ON && !twMode && !Coop.inRoom()) DevMode.start();   // sala offline do Developer: partida normal, sem o laboratório
    setMeleeModel(wallet.melee); updateWho();
    vmKey = ""; setViewGun(game.w());
    adsT = 0; sprintBlend = 0; hfov = S.fov; dmgT = 0; $("feed").innerHTML = "";
    for (const k of ro.used) feedLine(k === "revive" ? "SEGUNDA CHANCE ATIVA" : k === "ammoPack" ? "MOCHILA DUPLA ATIVA" : "COLETE EXTRA ATIVO", false);
    $("menu").hidden = true; $("hud").hidden = false; $("pause").hidden = true; $("dead").hidden = true;
    $("hud").querySelector(".radar-box").hidden = !S.radar || twMode;          // prédio: sem radar (o susto é parte do jogo)
    applyCrosshair();
    state = "run"; applyEnv(); PvpUI.room(false);
    cullLamps(game.px, -game.py);                                  // luzes dos postes já no número final antes de compilar
    warmVM(game.gm);                                                // faca/poções prontas: não trava na 1ª vez que puxa
    last = performance.now(); mouseDown = false; adsHeld = false;
    resetTouch(); applyTouchUI();
    $("hint").textContent = touchOn() ? TOUCH_HINT : keyHint();
    if (touchOn()) goFullscreen(); else lockPointer();
  }
  function pause() {
    if (state !== "run") return;
    state = "pause"; mouseDown = false; adsHeld = false; keys.clear();
    try { document.exitPointerLock(); } catch (e) {}
    canvas.style.cursor = ""; lockFailed = false;
    $("pause").hidden = false;
    resetTouch(); applyTouchUI();
  }
  function resume() {
    $("pause").hidden = true; state = "run"; last = performance.now(); applyTouchUI();
    if (!touchOn()) lockPointer();
  }
  function toMenu() {
    try { document.exitPointerLock(); } catch (e) {}
    canvas.style.cursor = ""; state = "menu"; Coop.onToMenu(); payRun(game, runUsed); TowerUI.off(); if (DevMode.ON) DevMode.stopUi(); useMap("arena"); clearViews(); resetFx(); menuGame = makeMenuGame(); hfov = 70;
    $("menu").hidden = false; $("hud").hidden = true; $("pause").hidden = true; $("dead").hidden = true; $("scope").style.opacity = "0";
    $("view").classList.remove("low"); $("fx-low").style.opacity = "0"; $("fx-hurt").style.opacity = "0";
    applyEnv(); renderAll(); showTab(ui.tab); resetTouch(); applyTouchUI();
    PvpUI.room(Coop.connected() && Coop.st.gm === "pvp");              // sala personalizada: volta para a tela da sala
  }
  function onDeath() {
    state = "dead"; mouseDown = false; adsHeld = false; canvas.style.cursor = "";
    resetTouch(); applyTouchUI();
    try { document.exitPointerLock(); } catch (e) {}
    const g = game, acc = g.shots ? Math.round((100 * g.hits) / g.shots) : 0;
    if (g.gm === "pvp" && g.pv) {                               // sala personalizada: placar final
      const P = g.pv, m = P.m && P.m !== "-" ? P.m : "";
      $("deadKick").textContent = "Sala personalizada · Porto";
      $("deadTitle").textContent = !m ? "EMPATE" : m === g.team ? "VITÓRIA" : (PvpUI.teamName(m) + " venceu").toUpperCase();
      $("deadTitle").classList.toggle("hwin", !!m && m === g.team);
    } else {                                                     // Infecção: o título mostra quem venceu
      const inf = g.gm === "infect" && !!g.inf, w = inf ? g.inf.win : "", tw = g.gm === "predio" && g.tw, hw = w === "h" || (tw && tw.won);
      $("deadKick").textContent = inf ? "Fim da Infecção" : tw ? "Modo Prédio · " + TOWER.LEVELS[tw.level].name : "Fim de jogo";
      $("deadTitle").textContent = inf ? (w === "h" ? "HUMANOS VENCERAM" : w === "z" ? "ZUMBIS VENCERAM" : "PARTIDA ENCERRADA") : tw && tw.won ? "VOCÊ ESCAPOU!" : "Você morreu";
      $("deadTitle").classList.toggle("hwin", !!hw);
      if (tw) TowerUI.finish(g);
    }
    $("fWave").textContent = g.wave; $("fScore").textContent = g.score; $("fKills").textContent = g.kills;
    $("fHead").textContent = g.headshots; $("fAcc").textContent = acc + "%"; $("fTime").textContent = fmtTime(g.time);
    const top = g.score > 0 ? saveScore({ name: S.name || "Sobrevivente", score: g.score, wave: g.wave, kills: g.kills, diff: DIFF[S.diff].name, date: Date.now() }) : false;
    $("newrec").hidden = !top;
    const earned = payRun(g, runUsed);
    $("fCoins").textContent = String(earned);
    $("fCoinsNote").textContent = "Você ganhou " + earned + " moedas. Na carteira: " + (window.AZ_DEV ? "∞" : wallet.coins) + ". Gaste na Loja do menu.";
    const pvp = g.gm === "pvp";                                  // sala personalizada: sem onda, pontos nem moedas
    for (const id of ["fWave", "fScore", "fCoins"]) $(id).parentNode.hidden = pvp;
    $("fCoinsNote").hidden = pvp; $("newrec").hidden = pvp || !top;
    $("dead").querySelector(".lead").hidden = pvp;
    $("btnRestart").textContent = pvp ? "Voltar à sala" : "Jogar de novo";
    $("btnToMenu2").hidden = pvp;
    setTimeout(() => { if (state === "dead") { $("dead").hidden = false; PvpUI.hud(game); } }, 900);
  }
  $("btnPlay").addEventListener("click", () => {
    // Zumbi Developer com o Prédio escolhido: uma sala aberta (ex.: Infecção offline que ficou aberta ao voltar ao menu)
    // fazia o botão começar uma partida normal da sala em vez do prédio
    if (DevMode.ON && S.mode === "predio" && Coop.inRoom()) {
      if (Coop.st.local) Coop.leave(true);                                   // sala offline com bots: fecha e entra no prédio
      else { showTab("online"); Coop.toast("O Prédio é para um jogador: saia da sala para entrar no prédio."); return; }
    }
    startGame();
  });
  $("btnResume").addEventListener("click", resume);
  $("btnRestart").addEventListener("click", () => (game && game.gm === "pvp" ? toMenu() : startGame()));
  $("btnToMenu1").addEventListener("click", toMenu);
  $("btnToMenu2").addEventListener("click", toMenu);

  // ---------------- teclas configuráveis (Controles > Teclado) ----------------
  const BIND_DEF = { use: "KeyE", fwd: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", sprint: "ShiftLeft", crouch: "KeyC", reload: "KeyR", slot1: "Digit1", slot2: "Digit2", swap: "KeyQ", melee: "Digit3", mode: "KeyB", torch: "KeyF", mute: "KeyM", pause: "KeyP", potFire: "KeyG", potHeal: "KeyH", potCycle: "Digit4" };
  const BIND_LABEL = { use: "Usar (armário, escada, elevador · Prédio)", fwd: "Andar para frente", back: "Andar para trás", left: "Andar para a esquerda", right: "Andar para a direita", sprint: "Correr / prender a respiração", crouch: "Agachar",
    reload: "Recarregar", slot1: "Arma 1", slot2: "Arma 2", swap: "Trocar de arma", melee: "Pegar / guardar a faca", mode: "Modo de tiro (auto / semi / rajada)", torch: "Lanterna", mute: "Som liga/desliga", pause: "Pausar (Esc sempre pausa)", potFire: "Poção de fogo (Infecção)", potHeal: "Poção de cura (Infecção)", potCycle: "Alternar poções (Infecção)" };
  function loadBinds() { let b = {}; try { b = JSON.parse(S.binds || "{}") || {}; } catch (e) {} const o = Object.assign({}, BIND_DEF); for (const k in o) if (typeof b[k] === "string" && b[k]) o[k] = b[k]; return o; }
  let KB = loadBinds(), bindWait = null;
  function keyName(c) {
    if (!c) return "—";
    if (/^Key[A-Z]$/.test(c)) return c.slice(3);
    if (/^Digit\d$/.test(c)) return c.slice(5);
    if (/^Numpad\d$/.test(c)) return "Num " + c.slice(6);
    const N = { ShiftLeft: "Shift", ShiftRight: "Shift dir.", ControlLeft: "Ctrl", ControlRight: "Ctrl dir.", AltLeft: "Alt", AltRight: "Alt Gr", Space: "Espaço", Tab: "Tab", CapsLock: "Caps Lock",
      Enter: "Enter", Backspace: "Backspace", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Backquote: "'", Minus: "-", Equal: "=", BracketLeft: "´", BracketRight: "[", Semicolon: "Ç", Quote: "~", Backslash: "]", Comma: ",", Period: ".", Slash: ";", IntlBackslash: "\\" };
    return N[c] || c;
  }
  function keyHint() {
    return keyName(KB.fwd) + keyName(KB.left) + keyName(KB.back) + keyName(KB.right) + " mover · Mouse mirar · Clique atirar · Botão direito mirar · " + keyName(KB.reload) + " recarregar · " + keyName(KB.slot1) + "/" + keyName(KB.slot2) +
      " ou roda trocar arma · " + keyName(KB.crouch) + " agachar · " + keyName(KB.melee) + " pegar faca · " + keyName(KB.mode) + " modo de tiro · " + keyName(KB.sprint) + " correr · " + keyName(KB.torch) + " lanterna · Esc pausar";
  }
  function renderBinds() {
    const box = $("bindList"); if (!box) return;
    box.innerHTML = Object.keys(BIND_DEF).map((k) => '<div class="bind"><span>' + BIND_LABEL[k] + '</span><button type="button" class="bkey' + (bindWait === k ? " wait" : "") + '" data-bind="' + k + '">' + (bindWait === k ? "Aperte uma tecla…" : keyName(KB[k])) + "</button></div>").join("");
  }
  function saveBinds() {
    const o = {}; for (const k in KB) if (KB[k] !== BIND_DEF[k]) o[k] = KB[k];
    S.binds = Object.keys(o).length ? JSON.stringify(o) : ""; saveSettings(); renderBinds();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-bind]");
    if (b) { bindWait = bindWait === b.getAttribute("data-bind") ? null : b.getAttribute("data-bind"); renderBinds(); return; }
    if (e.target.id === "btnBindReset") { KB = Object.assign({}, BIND_DEF); bindWait = null; saveBinds(); }
  });
  window.addEventListener("keydown", (e) => {                                     // esperando a nova tecla: pega antes do jogo
    if (!bindWait) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const c = e.code, k = bindWait; bindWait = null;
    if (c && c !== "Escape") {
      const other = Object.keys(KB).find((q) => q !== k && KB[q] === c);
      if (other) KB[other] = KB[k];                                                  // tecla já usada: as duas trocam de lugar
      KB[k] = c;
    }
    saveBinds();
  }, true);

  // ---------------- entrada ----------------
  window.addEventListener("keydown", (e) => {
    if (e.target && e.target.tagName === "INPUT") return;
    const c = e.code;
    if (state !== "menu" && ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].indexOf(c) >= 0) e.preventDefault();
    if (e.repeat) return;
    keys.add(c);
    if (state === "run") {
      if (c === "Escape" || c === KB.pause) pause();
      else if (c === KB.reload) game.startReload();
      else if (c === KB.slot1) { if (PotVM.holding()) PotVM.stop(); game.switchWeapon(0); }
      else if (c === KB.slot2) { if (PotVM.holding()) PotVM.stop(); game.switchWeapon(1); }
      else if (c === KB.swap) { if (PotVM.holding()) PotVM.stop(); game.switchWeapon(1 - game.cur); }
      else if (c === KB.melee) { if (PotVM.busy()) PotVM.stop(); game.toggleKnife(); }
      else if (c === KB.mode) game.toggleFireMode();
      else if (c === KB.torch) { torchEnabled = !torchEnabled; }
      else if (game.gm === "predio" && c === KB.use) game.towerUse();
      else if (game.gm === "predio" && c === KB.potCycle) game.towerCycle();
      else if (game.gm === "predio" && c === KB.potFire) { if (!game.towerThrow()) { feedLine("NADA PARA JOGAR", false); Snd.play("deny", 0.5); } }
      else if (game.gm === "predio" && c === KB.potHeal) { if (!game.towerHeal()) { feedLine(game.hp >= game.maxHp ? "VIDA CHEIA" : "SEM CURATIVOS NA MOCHILA", false); Snd.play("deny", 0.5); } }
      else if (c === KB.potCycle) cyclePot();
      else if (c === KB.potFire && (game.gm === "pvp" || game.gm === "dev")) throwSmoke();
      else if (c === KB.potHeal && (game.gm === "pvp" || game.gm === "dev")) throwGren("frag");
      else if (c === KB.potFire) throwPot("fire");
      else if (c === KB.potHeal) throwPot("heal");
      else if (c === KB.mute) { S.muted = Snd.toggleMute(); saveSettings(); }
    } else if (state === "dead" && (c === KB.reload || c === "Space")) { if (game.gm === "pvp") toMenu(); else startGame(); }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => { keys.clear(); mouseDown = false; adsHeld = false; if (state === "run") pause(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && state === "run") pause(); });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", () => { if (state === "run" && game.gm === "pvp" && (!game.alive || game.spec)) PvpUI.nextSpec(); });   // assistindo: troca de jogador
  canvas.addEventListener("mousedown", (e) => { if (state !== "run") return; if (e.button === 0) mouseDown = true; else if (e.button === 2) adsHeld = true; });
  window.addEventListener("mouseup", (e) => { if (e.button === 0) mouseDown = false; else if (e.button === 2) adsHeld = false; });
  window.addEventListener("mousemove", (e) => {
    if (state !== "run" || (document.pointerLockElement !== canvas && !lockFailed) || !game.alive) return;
    const ratio = adsHeld ? adsRatio() : 1;
    const k = (S.sens / 12) * 0.0022 * ratio;
    game.look(-e.movementX * k, -e.movementY * k * (S.invertY ? -1 : 1));
    lagX = clamp(lagX - e.movementX * 0.00018, -0.03, 0.03); lagY = clamp(lagY + e.movementY * 0.00018, -0.03, 0.03);
  });
  window.addEventListener("wheel", (e) => { if (state !== "run") return; e.preventDefault(); if (PotVM.holding()) PotVM.stop(); game.switchWeapon(1 - game.cur); }, { passive: false });

  // ---------------- toque (celular) ----------------
  const TOUCH_HINT = "Esquerda: arraste para andar (empurre até o fim para correr) · Direita: arraste para olhar · ● atirar · ◎ mirar";
  const adsRatio = () => (Math.tan((hfov * Math.PI) / 360) / Math.tan((S.fov * Math.PI) / 360)) * (S.adsSens / 70);
  const TS = { ptr: new Map(), move: null, mx: 0, my: 0, fire: false, ads: false, crouch: false, sprint: false, alt: false };
  const touchEl = $("touch"), stickEl = $("stick"), knobEl = $("knob");
  function buzz(ms) { if (S.vibrate && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }
  function resetTouch() {
    TS.ptr.clear(); TS.move = null; TS.mx = TS.my = 0; TS.fire = false; TS.sprint = false;
    if (state !== "pause") { TS.ads = false; TS.crouch = false; }
    stickEl.classList.remove("show", "run"); knobEl.style.transform = "";
    touchEl.querySelectorAll(".press").forEach((b) => b.classList.remove("press"));
  }
  function syncTouchBtns() {
    const set = (act, on) => { const b = touchEl.querySelector('[data-act="' + act + '"]'); if (b) b.classList.toggle("on", on); };
    set("ads", TS.ads); set("crouch", TS.crouch); set("torch", torchEnabled); set("autofire", !!S.autoFire); set("melee", !!game.knifeOut);
    const md = touchEl.querySelector('[data-act="mode"]');
    if (md) md.hidden = !(game.w().cfg.modes && game.w().cfg.modes.length > 1);
  }
  function applyTouchUI() {
    const on = touchOn();
    $("stage").classList.toggle("touchmode", on);
    touchEl.hidden = !(on && state === "run");
    touchEl.style.setProperty("--bs", String(S.btnSize / 100));
    touchEl.style.setProperty("--ba", String(S.btnAlpha / 100));
    $("stage").style.setProperty("--hs", String(clamp(S.hudSize || 100, 50, 120) / 100));
    $("tzone").hidden = !(state === "run" && game.time < 12);
    syncTouchBtns();
    if (tEdit) { touchEl.hidden = false; $("tzone").hidden = false; }
    if (!touchEl.hidden) applyTouchPos();
  }
  // ---------------- editor: posição de cada botão de toque (Ajustes > Posicionar botões) ----------------
  let tEdit = null;
  const TPOS_ACTS = ["fire", "ads", "reload", "swap", "melee", "crouch", "mode", "potfire", "potheal"];
  function tposGet() { try { return JSON.parse(S.tpos || "{}") || {}; } catch (e) { return {}; } }
  function applyTouchPos() {
    const P = tposGet(), r = touchEl.getBoundingClientRect();
    for (const a of TPOS_ACTS) {
      const b = touchEl.querySelector('.tb[data-act="' + a + '"]'); if (!b) continue;
      const p = P[a];
      if (p && r.width) { b.style.left = p[0] * r.width - b.offsetWidth / 2 + "px"; b.style.top = p[1] * r.height - b.offsetHeight / 2 + "px"; b.style.right = "auto"; b.style.bottom = "auto"; }
      else b.style.left = b.style.top = b.style.right = b.style.bottom = "";
    }
  }
  function openTouchEdit() {
    tEdit = { drag: null }; $("menu").hidden = true; $("tedit").hidden = false;
    touchEl.classList.add("editing"); applyTouchUI();
  }
  function closeTouchEdit() {
    tEdit = null; touchEl.classList.remove("editing"); $("tedit").hidden = true; $("menu").hidden = false; applyTouchUI();
  }
  touchEl.addEventListener("pointerdown", (e) => {
    if (!tEdit) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const b = e.target.closest && e.target.closest(".tb[data-act]"); if (!b || b.closest(".ttop")) return;
    try { touchEl.setPointerCapture(e.pointerId); } catch (err) {}
    const br = b.getBoundingClientRect();
    tEdit.drag = { id: e.pointerId, b, dx: e.clientX - (br.left + br.width / 2), dy: e.clientY - (br.top + br.height / 2) };
    b.classList.add("press");
  }, true);
  touchEl.addEventListener("pointermove", (e) => {
    if (!tEdit) return; e.stopImmediatePropagation();
    const d = tEdit.drag; if (!d || d.id !== e.pointerId) return;
    const r = touchEl.getBoundingClientRect(), w = d.b.offsetWidth, h = d.b.offsetHeight;
    const cx = clamp(e.clientX - d.dx - r.left, w / 2, r.width - w / 2), cy = clamp(e.clientY - d.dy - r.top, h / 2, r.height - h / 2);
    d.b.style.left = cx - w / 2 + "px"; d.b.style.top = cy - h / 2 + "px"; d.b.style.right = "auto"; d.b.style.bottom = "auto"; d.cx = cx / r.width; d.cy = cy / r.height;
  }, true);
  const tEditUp = (e) => {
    if (!tEdit) return; e.stopImmediatePropagation();
    const d = tEdit.drag; if (!d || d.id !== e.pointerId) return;
    d.b.classList.remove("press"); tEdit.drag = null;
    if (d.cx !== undefined) { const P = tposGet(); P[d.b.getAttribute("data-act")] = [+d.cx.toFixed(4), +d.cy.toFixed(4)]; S.tpos = JSON.stringify(P); saveSettings(); }
  };
  touchEl.addEventListener("pointerup", tEditUp, true); touchEl.addEventListener("pointercancel", tEditUp, true);
  $("btnTouchEdit").addEventListener("click", openTouchEdit);
  $("btnTeditDone").addEventListener("click", closeTouchEdit);
  $("btnTeditReset").addEventListener("click", () => { S.tpos = ""; saveSettings(); applyTouchPos(); });
  window.addEventListener("resize", () => { if (!touchEl.hidden) applyTouchPos(); });
  function goFullscreen() {
    if (!S.fullscreen) return;
    const d = document.documentElement, fn = d.requestFullscreen || d.webkitRequestFullscreen;
    if (fn && !document.fullscreenElement) { try { const r = fn.call(d, { navigationUI: "hide" }); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
    try { const r = screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape"); if (r && r.catch) r.catch(() => {}); } catch (e) {}
  }
  // poções arremessáveis (teste): só humanos no modo Infecção; gasta da mochila comprada na loja
  function throwPot(k) {
    if (game.gm !== "infect" || game.team === "z" || !game.alive || !Coop.active()) return;
    if (!(potBag(game)[k] > 0)) { feedLine("SEM POÇÃO DE " + (k === "fire" ? "FOGO" : "CURA") + " · ACABOU NESTA PARTIDA", false); Snd.play("deny", 0.6); return; }
    if (PotVM.busy()) { if (PotVM.holding()) { const same = PotVM.kind() === k; PotVM.stop(); if (same) return; } else return; }   // mesma tecla guarda; outra troca
    if (game.potCd > 0) return;
    if (game.knifeOut) game.knifeOut = false;                     // poção na mão guarda a faca
    lastPot = k;
    feedLine(k === "fire" ? "MOLOTOV NA MÃO · CLIQUE PARA ACENDER E ARREMESSAR" : "CURA NA MÃO · CLIQUE PARA ARREMESSAR", false);
    PotVM.start(k, (kk) => {                                     // a garrafa sai da mão no começo do arremesso
      const T = game.myThrow(kk); if (!T) return;
      if (Coop.throwPot(game, T)) { potBag(game)[kk]--; game.shake = Math.max(game.shake, 0.12); buzz(20); }
    });
  }
  let lastPot = "fire";
  function throwGren(k) {                                         // sala personalizada: 1 fumaça (G) e 1 granada (H) por rodada
    const dev = game.gm === "dev";                                  // Zumbi Developer: laboratório, à vontade e sem precisar de sala online
    if ((game.gm !== "pvp" && !dev) || !game.alive || game.spec) return;
    if (!dev && (!game.pv || game.pv.ph !== "play")) { feedLine("ESPERE A RODADA COMEÇAR", false); Snd.play("deny", 0.5); return; }
    const left = k === "frag" ? "fragLeft" : "smokeLeft";
    if (dev) game[left] = 9;
    if (PotVM.busy()) { if (PotVM.holding()) { const same = PotVM.kind() === k; PotVM.stop(); if (same) return; } else return; }   // mesma tecla guarda; outra troca
    if (!(game[left] > 0)) { feedLine(k === "frag" ? "SEM GRANADA NESTA RODADA" : "SEM FUMAÇA NESTA RODADA", false); Snd.play("deny", 0.6); return; }
    if (game.knifeOut) game.knifeOut = false;
    feedLine(k === "frag" ? "GRANADA NA MÃO · CLIQUE PARA ARREMESSAR" : "FUMAÇA NA MÃO · CLIQUE PARA ARREMESSAR", false);
    PotVM.start(k, (kk) => {                                     // o próprio jogador puxa o pino e arremessa: a granada sai da mão no começo do arremesso
      if (!(game[left] > 0)) return;
      const T = game.myThrow(kk); if (!T) return;
      if (dev ? game.throwPotion("me", T.k, T.o, T.d) : Coop.throwPot(game, T)) { game[left]--; game.shake = Math.max(game.shake, 0.12); buzz(20); }
    });
  }
  const throwSmoke = () => throwGren("smoke");
  // poções da partida: toda partida de Infecção começa com 2 de cada (+1 por nível da "Bolsa de poções", até 5)
  function potBag(g) {
    if (!g.potLeft) { const n = Math.min(5, 2 + (wallet.perks.pots || 0)); g.potLeft = { fire: n, heal: n }; }
    return g.potLeft;
  }
  function cyclePot() {                                          // tecla 3: pega uma poção e, apertando de novo, alterna fogo <-> cura
    if (game.gm !== "infect" || game.team === "z" || !game.alive) return;
    const has = ["fire", "heal"].filter((k) => potBag(game)[k] > 0);
    if (!has.length) { feedLine("SEM POÇÕES NESTA PARTIDA", false); Snd.play("deny", 0.6); return; }
    if (PotVM.busy()) { if (!PotVM.holding()) return; const nxt = has.find((k) => k !== PotVM.kind()); if (nxt) throwPot(nxt); return; }
    throwPot(has.indexOf(lastPot) >= 0 ? lastPot : has[0]);
  }
  function potsHud(g) {
    const pf0 = touchEl.querySelector('[data-act="potfire"]'), ph0 = touchEl.querySelector('[data-act="potheal"]');
    if (g.gm === "pvp") {                                         // sala personalizada: só a fumaça
      const on = g.alive && !g.spec, n = on ? g.smokeLeft | 0 : 0, m = on ? g.fragLeft | 0 : 0, key = "pvp" + n + m + KB.potFire + KB.potHeal;
      if (hudLast.pots === key) return; hudLast.pots = key;
      const e = $("pots"); e.hidden = false;
      e.innerHTML = '<span class="s' + (n ? "" : " z") + '">' + keyName(KB.potFire) + " FUMAÇA ×" + n + '</span><span class="g' + (m ? "" : " z") + '">' + keyName(KB.potHeal) + " GRANADA ×" + m + "</span>";
      if (pf0) { pf0.hidden = false; pf0.firstChild.nodeValue = "FUMAÇA"; pf0.classList.add("smk"); pf0.querySelector("i").textContent = String(n); }
      if (ph0) { ph0.hidden = false; ph0.firstChild.nodeValue = "GRANADA"; ph0.classList.add("frg"); ph0.querySelector("i").textContent = String(m); }
      return;
    }
    if (pf0 && pf0.classList.contains("smk")) { pf0.classList.remove("smk"); pf0.firstChild.nodeValue = "FOGO"; hudLast.pots = ""; }
    if (ph0 && ph0.classList.contains("frg")) { ph0.classList.remove("frg"); ph0.firstChild.nodeValue = "CURA"; hudLast.pots = ""; }
    const on = g.gm === "infect" && g.team !== "z", nf = potBag(g).fire, nh = potBag(g).heal;
    const key = on ? nf + "/" + nh + "/" + KB.potFire + KB.potHeal + KB.potCycle : "";
    if (hudLast.pots === key) return; hudLast.pots = key;
    const e = $("pots"); e.hidden = !on;
    if (on) e.innerHTML = '<span>' + keyName(KB.potCycle) + ' ALTERNA</span><span class="f' + (nf ? "" : " z") + '">' + keyName(KB.potFire) + " FOGO ×" + nf + '</span><span class="h' + (nh ? "" : " z") + '">' + keyName(KB.potHeal) + " CURA ×" + nh + "</span>";
    const pf = touchEl.querySelector('[data-act="potfire"]'), ph = touchEl.querySelector('[data-act="potheal"]');
    if (pf) { pf.hidden = !on && !tEdit; pf.querySelector("i").textContent = String(nf); }
    if (ph) { ph.hidden = !on && !tEdit; ph.querySelector("i").textContent = String(nh); }
  }
  function pressAct(act, down) {
    if (act === "fire") { TS.fire = down; return; }
    if (!down) return;
    if (act === "ads" && game.team === "z") { Coop.claw(game, true); return; }   // infectado: botão de mira = golpe pesado
    if (act === "ads") TS.ads = !TS.ads;
    else if (act === "reload") game.startReload();
    else if (act === "swap") { if (PotVM.holding()) PotVM.stop(); game.switchWeapon(1 - game.cur); }
    else if (act === "melee") { if (PotVM.busy()) PotVM.stop(); game.toggleKnife(); }
    else if (act === "crouch") TS.crouch = !TS.crouch;
    else if (act === "mode") game.toggleFireMode();
    else if (act === "torch") torchEnabled = !torchEnabled;
    else if (act === "use" && game.gm === "predio") game.towerUse();
    else if (act === "potfire" && game.gm === "predio") { if (!game.towerThrow()) Snd.play("deny", 0.5); }
    else if (act === "potheal" && game.gm === "predio") { if (!game.towerHeal()) Snd.play("deny", 0.5); }
    else if (act === "potfire" && (game.gm === "pvp" || game.gm === "dev")) throwSmoke();
    else if (act === "potheal" && (game.gm === "pvp" || game.gm === "dev")) throwGren("frag");
    else if (act === "potfire") throwPot("fire");
    else if (act === "potheal") throwPot("heal");
    else if (act === "autofire") { S.autoFire = !S.autoFire; saveSettings(); feedLine(S.autoFire ? "TIRO AUTOMÁTICO LIGADO" : "TIRO AUTOMÁTICO DESLIGADO", false); }   // só existe no HUD de toque
    else if (act === "pause") { pause(); return; }
    syncTouchBtns();
  }
  touchEl.addEventListener("pointerdown", (e) => {
    if (state !== "run") return;
    e.preventDefault();
    try { touchEl.setPointerCapture(e.pointerId); } catch (err) {}
    Snd.init();
    const b = e.target.closest && e.target.closest("[data-act]");
    if (b) {
      const act = b.getAttribute("data-act");
      TS.ptr.set(e.pointerId, { role: act, x: e.clientX, y: e.clientY, el: b });
      b.classList.add("press");
      pressAct(act, true);
      return;
    }
    const r = touchEl.getBoundingClientRect();
    if (e.clientX - r.left < r.width * 0.45 && !TS.move) {
      TS.move = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
      TS.ptr.set(e.pointerId, { role: "move" });
      stickEl.style.left = e.clientX - r.left + "px"; stickEl.style.top = e.clientY - r.top + "px";
      stickEl.classList.add("show"); knobEl.style.transform = "";
      $("tzone").hidden = true;
    } else TS.ptr.set(e.pointerId, { role: "look", x: e.clientX, y: e.clientY });
  }, { passive: false });
  touchEl.addEventListener("pointermove", (e) => {
    const p = TS.ptr.get(e.pointerId);
    if (!p || state !== "run") return;
    e.preventDefault();
    if (p.role === "move") {
      const R = 62 * (S.btnSize / 100), m = TS.move;
      let dx = e.clientX - m.ox, dy = e.clientY - m.oy, len = Math.hypot(dx, dy);
      if (len > R * 1.7) {                      // o direcional acompanha o dedo
        const k = (len - R * 1.7) / len; m.ox += dx * k; m.oy += dy * k; dx = e.clientX - m.ox; dy = e.clientY - m.oy; len = Math.hypot(dx, dy);
        const r = touchEl.getBoundingClientRect(); stickEl.style.left = m.ox - r.left + "px"; stickEl.style.top = m.oy - r.top + "px";
      }
      const c = Math.min(1, R / Math.max(len, 1e-6));
      TS.mx = (dx * c) / R; TS.my = (dy * c) / R;
      knobEl.style.transform = "translate(" + (dx * c).toFixed(1) + "px," + (dy * c).toFixed(1) + "px)";
      TS.sprint = -TS.my > 0.9 && Math.abs(TS.mx) < 0.45 && len > R * 1.05;
      stickEl.classList.toggle("run", TS.sprint);
    } else if (p.role === "look" || p.role === "fire") {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (!game.alive) return;
      const k = (S.touchSens / 12) * 0.0045 * (game.ads ? adsRatio() : 1);
      game.look(-dx * k, -dy * k * (S.invertY ? -1 : 1));
      lagX = clamp(lagX - dx * 0.00012, -0.03, 0.03); lagY = clamp(lagY + dy * 0.00012, -0.03, 0.03);
    }
  }, { passive: false });
  function endPtr(e) {
    const p = TS.ptr.get(e.pointerId);
    if (!p) return;
    TS.ptr.delete(e.pointerId);
    if (p.role === "move") { TS.move = null; TS.mx = TS.my = 0; TS.sprint = false; stickEl.classList.remove("show", "run"); knobEl.style.transform = ""; }
    else if (p.el) { p.el.classList.remove("press"); pressAct(p.role, false); }
  }
  touchEl.addEventListener("pointerup", endPtr);
  touchEl.addEventListener("pointercancel", endPtr);
  touchEl.addEventListener("contextmenu", (e) => e.preventDefault());
  // entrada combinada (teclado/mouse + toque), com tiro automático opcional
  function touchInput(inp) {
    if (!touchOn()) return inp;
    inp.fwd = clamp(inp.fwd - TS.my, -1, 1); inp.strafe = clamp(inp.strafe + TS.mx, -1, 1);
    inp.sprint = inp.sprint || TS.sprint; inp.ads = inp.ads || TS.ads; inp.crouch = inp.crouch || TS.crouch;
    let want = TS.fire;
    if (!want && S.autoFire && game.alive && game.team !== "z" && !PotVM.busy() && game.switchT <= 0 && game.aimTarget(game.ads ? 60 : 35)) want = true;   // tiro automático: nunca para garra nem poção
    if (want) {
      TS.alt = !TS.alt;                          // armas semiautomáticas: "aperta e solta" sozinho
      inp.fire = inp.fire || (game.mode() === "auto" ? true : TS.alt);
    }
    return inp;
  }

  // ---------------- animação da arma e da câmera ----------------
  // carregadores jogados no chão
  const dropped = [];
  let magDropped = false, rackT = 0, shellBlend = 0;
  const RACK = 0.45;                                    // tempo de puxar e empurrar o pump no fim da recarga da doze
  const dropGeo = new THREE.BoxGeometry(0.03, 0.12, 0.05), dropMat = new THREE.MeshLambertMaterial({ color: 0x1a1b1e });
  function dropMag() {
    const m = new THREE.Mesh(dropGeo, dropMat);
    camera.updateMatrixWorld(true);
    if (vm.parts.mag) vm.parts.mag.getWorldPosition(tmpV); else vm.group.getWorldPosition(tmpV);
    m.position.set(tmpV.x, tmpV.y - 0.05, tmpV.z);
    const e = camera.matrixWorld.elements;
    scene.add(m);
    dropped.push({ m, vx: e[0] * 0.5 - e[8] * 0.1, vy: -0.3, vz: e[2] * 0.5 - e[10] * 0.1, sx: rand(-5, 5), sz: rand(-5, 5), age: 0 });
    if (dropped.length > 6) { const o = dropped.shift(); scene.remove(o.m); }
    setTimeout(() => { if (state === "run") Snd.play("magdrop", 0.35, 0.6, 0.2, 0.1); }, 330);
  }
  function updateDropped(dt) {
    for (let i = dropped.length - 1; i >= 0; i--) {
      const d = dropped[i]; d.age += dt;
      if (d.m.position.y > 0.03) { d.vy -= 9.8 * dt; d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt; d.m.rotation.x += d.sx * dt; d.m.rotation.z += d.sz * dt; }
      else { d.m.position.y = 0.03; d.m.rotation.x = 1.57; d.m.rotation.z = 0; }
      if (d.age > 12) { scene.remove(d.m); dropped.splice(i, 1); }
    }
  }
  function clearDropped() { while (dropped.length) scene.remove(dropped.pop().m); }

  function animateGun(dt, g) {
    const c = g.w().cfg, v = VM[c.id], P = vm.parts;
    adsT += ((g.ads ? 1 : 0) - adsT) * Math.min(1, dt * 11);
    sprintBlend += ((g.sprinting ? 1 : 0) - sprintBlend) * Math.min(1, dt * (g.runShoot ? 24 : 8));   // atirou correndo: a arma volta rápido para o centro
    const a = adsT, wa = 1 - a;
    let x = lerp(v.hip[0], 0, a), y = lerp(v.hip[1], -vm.sightTop, a), z = lerp(v.hip[2], v.adsZ, a);
    let rx = 0, ry = 0, rz = 0;
    const walk = g.moving ? (g.sprinting ? 1.7 : g.runShoot ? 1.35 : 1) : 0;
    if (S.bob) { x += Math.sin(g.bob) * 0.008 * walk * wa; y += Math.abs(Math.cos(g.bob)) * 0.01 * walk * wa; }
    y += Math.sin(g.time * 1.6) * 0.0015; x += Math.sin(g.time * 0.9) * 0.001;
    const dec = Math.exp(-8 * dt); lagX *= dec; lagY *= dec;
    x += lagX * wa; y += lagY * wa;
    const km = 0.45 + c.rec.v * 0.17;                    // o modelo da arma coice conforme o recuo dela
    z += g.kick * 0.05 * km; rx += g.kick * 0.08 * km * (1 - a * 0.5);
    y -= sprintBlend * 0.07; x -= sprintBlend * 0.03; rz += sprintBlend * 0.4; ry -= sprintBlend * 0.5;
    let magVis = true, magY = 0, lhX = 0, lhY = 0, lhZ = 0, lhRx = 0;
    const ss = (e0, e1, v) => { const t = clamp((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
    const lh = P.lhand, lb = lh && lh.userData.base;
    if (g.reloading) {
      const p = clamp(1 - g.reloadT / g.reloadTotal, 0, 1);
      if (c.shell) { rz += 0.95; rx += 0.15; y += 0.06; x -= 0.05; z += 0.04; x += Math.sin(g.time * 16) * 0.004; }   // doze virada: dá para ver a mão pondo o cartucho por baixo
      else {
        const dip = Math.sin(Math.PI * p);
        rz += dip * 0.35; rx -= dip * 0.25; y -= dip * 0.06; x -= dip * 0.03;
        // mão de apoio desce até o carregador, tira, pega outro e insere
        if (lb) { const m = Math.sin(Math.PI * clamp(p * 1.05, 0, 1)); lhY = -m * 0.1 + (p > 0.55 && p < 0.8 ? 0.03 : 0); lhX = m * 0.05; lhZ = m * (c.id === "p45" ? 0 : 0.14 + (c.id === "falcao" ? 0.03 : 0)); lhRx = m * 0.5; }
        if (P.mag) {
          if (p < 0.25) magY = -(p / 0.25) * 0.18;
          else if (p < 0.55) { magVis = false; if (!magDropped) { magDropped = true; dropMag(); } }
          else if (p < 0.8) magY = -(1 - (p - 0.55) / 0.25) * 0.18;
        }
      }
    } else magDropped = false;
    // ---- armar: pump da doze e ferrolho da sniper, com a mão fazendo o movimento ----
    let off = 0, boltOpen = -1, rhX = 0, rhY = 0, rhZ = 0, rhRx = 0, rhRz = 0, rhReach = 0;
    if (c.delay > 0.3 && g.cool > 0) off = Math.sin(Math.PI * clamp((1 - g.cool / c.delay - 0.3) / 0.4, 0, 1));
    if (rackT > 0) { rackT = Math.max(0, rackT - dt); if (rackT < RACK) off = Math.max(off, Math.sin(Math.PI * (1 - rackT / RACK))); }
    if (c.pump && lb) {
      shellBlend += ((g.reloading ? 1 : 0) - shellBlend) * Math.min(1, dt * 7);
      if (shellBlend > 0.001) {                         // recarga da doze: a mão sai do pump, pega o cartucho e empurra por baixo
        const sp = g.reloading ? clamp(1 - g.reloadT / g.reloadTotal, 0, 1) : 1;
        const fetch = Math.sin(Math.PI * clamp(sp / 0.55, 0, 1)), push = ss(0.55, 0.8, sp) * (1 - ss(0.86, 1, sp));
        lhZ += shellBlend * (-0.13 - lb[2] - push * 0.035);
        lhY += shellBlend * (-0.02 - lb[1] - fetch * 0.08 + push * 0.012);
        lhX += shellBlend * (-fetch * 0.05);
        lhRx += shellBlend * (0.35 + fetch * 0.35);
      }
      lhZ += off * 0.09;                                // a mão acompanha o pump
    }
    const rh = P.rhand, knob = P.bolt && P.bolt.userData.knob;
    if (c.bolt && rh && knob) {
      if (g.reloading) {                                // abre o ferrolho, troca o carregador e fecha
        const p = clamp(1 - g.reloadT / g.reloadTotal, 0, 1);
        rhReach = ss(0, 0.08, p) * (1 - ss(0.2, 0.28, p)) + ss(0.72, 0.8, p) * (1 - ss(0.93, 1, p));
        boltOpen = ss(0.07, 0.17, p) * (1 - ss(0.82, 0.92, p));
      } else if (g.cool > 0 && c.delay > 0.3) {        // depois do tiro: vai ao ferrolho, sobe, puxa, empurra e volta
        const t = 1 - g.cool / c.delay; rhReach = ss(0.1, 0.28, t) * (1 - ss(0.72, 0.9, t)); boltOpen = off;
      }
      if (rhReach > 0.001) {
        const o = Math.max(0, boltOpen), an = o * 0.6, ca = Math.cos(an), sa = Math.sin(an), b = rh.userData.base;
        const tx = knob[0] * ca - knob[1] * sa + 0.01, ty = knob[0] * sa + knob[1] * ca - 0.018, tz = knob[2] + o * 0.08 + 0.015;
        rhX = (tx - b[0]) * rhReach; rhY = (ty - b[1]) * rhReach; rhZ = (tz - b[2]) * rhReach; rhRx = 0.5 * rhReach; rhRz = -0.7 * rhReach;
      }
    }
    if (rh && rh.userData.base) { const b = rh.userData.base; rh.position.set(b[0] + rhX, b[1] + rhY, b[2] + rhZ); rh.rotation.set(b[3] + rhRx, 0, rhRz); }
    if (P.mag) { P.mag.visible = magVis; P.mag.position.y = magY; }
    if (lh && lb) lh.position.set(lb[0] + lhX, lb[1] + lhY, lb[2] + lhZ);
    if (lh && lb) lh.rotation.x = 0.3 + lhRx;
    const empty = g.w().mag === 0 && !g.reloading;
    if (P.pump) P.pump.position.z = off * 0.09;
    if (P.bolt) {
      if (c.delay > 0.3) { const o = boltOpen >= 0 ? boltOpen : off; P.bolt.position.z = o * 0.08; P.bolt.rotation.z = o * 0.6; }
      else { P.bolt.position.z = Math.min(1, g.kick * 1.4) * 0.035 + (empty ? 0.035 : 0); P.bolt.rotation.z = 0; }
    }
    if (P.slide) P.slide.position.z = Math.min(1, g.kick * 1.4) * 0.035 + (empty ? 0.04 : 0);
    if (g.switchT > 0) { const d = Math.sin(Math.PI * (1 - g.switchT / SWITCH_TIME)); y -= d * 0.3; rx -= d * 0.7; }
    const mt = g.meleeT > 0 ? 1 - g.meleeT / g.mel.cd : 1;
    if (g.meleeT > 0) { y -= Math.sin(Math.PI * Math.min(1, mt / 0.7)) * 0.25; rx -= 0.2; }
    // ---- animação das mãos: dedos no gatilho, aperto no recuo, abrir e fechar na recarga ----
    {
      const sm = (e0, e1, v) => { const t = clamp((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
      const kk = Math.min(1, g.kick * 1.5), idle = Math.sin(g.time * 1.3) * 0.025, breath = Math.sin(g.time * 0.9) * 0.012;
      const sw = g.switchT > 0 ? Math.sin(Math.PI * (1 - g.switchT / SWITCH_TIME)) : 0;
      const rest = 0.1 - sprintBlend * 0.12 + sw * 0.2;
      if (P.rrig) {
        const reloadingNow = g.reloading;
        const rg = rest + idle + kk * 0.22;              // pegando o ferrolho: a mão abre e fecha na alavanca
        HK.pose(P.rrig, { grip: rhReach > 0 ? lerp(rg, 0.38, rhReach) : rg, trig: reloadingNow || sprintBlend > 0.5 || rhReach > 0.2 ? -0.2 : 0.02 + kk * 0.85, thumb: kk * 0.18 - sprintBlend * 0.1 + rhReach * 0.25, rx: kk * 0.05 + breath });
      }
      if (P.lrig) {
        let lg = rest + idle * 0.8, lth = 0, lrx = 0;
        if (g.reloading && !c.shell) {
          const pr = clamp(1 - g.reloadT / g.reloadTotal, 0, 1);
          lg = -0.35 * sm(0, 0.15, pr) * (1 - sm(0.15, 0.22, pr)) + 0.5 * sm(0.18, 0.26, pr) * (1 - sm(0.78, 0.92, pr)) + rest * sm(0.9, 1, pr);
          lth = 0.3 * sm(0.2, 0.28, pr) * (1 - sm(0.8, 0.92, pr));
          lrx = 0.1 * Math.sin(Math.PI * pr);
        } else if (c.shell) lg = lerp(0.2 + 0.25 * off + idle * 0.5, 0.42, shellBlend);   // segurando o cartucho
        HK.pose(P.lrig, { grip: lg, thumb: lth, rx: lrx + breath });
      }
    }
    gunRoot.position.set(x, y, z); gunRoot.rotation.set(rx, ry, rz);
    vm.group.visible = !(c.scope && a > 0.85);
    if (g.meleeT > 0 && mt < 0.6) {
      const s = mt / 0.6, e = s * s * (3 - 2 * s);
      if (knifeRig) HK.pose(knifeRig, { grip: 0.1 + 0.35 * Math.sin(Math.PI * s), thumb: 0.25 * s, rz: -0.25 * e });
      knife.visible = true; knife.position.set(lerp(0.35, -0.2, e), lerp(-0.35, -0.15, e), lerp(-0.25, -0.55, e)); knife.rotation.set(-0.3, lerp(0.3, -0.5, e), lerp(1.0, -0.6, e));
    } else if (g.knifeOut) {                                     // faca na mão, parada (balança ao andar e correr)
      const sw = g.switchT > 0 ? Math.sin(Math.PI * Math.min(1, g.switchT / (SWITCH_TIME * 0.7))) : 0, bb = g.moving ? Math.sin(g.bob) : 0;
      if (knifeRig) HK.pose(knifeRig, { grip: 0.12, thumb: 0.05, rz: 0 });
      knife.visible = true;
      knife.position.set(0.16 + bb * 0.02 * (1 + sprintBlend), -0.14 - sw * 0.35 - Math.abs(bb) * 0.015 * (1 + sprintBlend) - sprintBlend * 0.04, -0.42);
      knife.rotation.set(-0.1 - sprintBlend * 0.25, 0.3, 0.7 + sprintBlend * 0.2);
    } else knife.visible = false;
    if (g.flashT > 0) {
      const s = c.flash * (0.8 + Math.random() * 0.6) * (1 - 0.6 * a);       // mirando: clarão menor para não tapar o alvo
      flashSprite.scale.set(s, s, 1); flashSprite.material.rotation = Math.random() * 6; flashSprite.visible = true; flashLight.intensity = 4 * (1 - 0.7 * a);
      if (vm) { vm.muzzle.getWorldPosition(flashLight.position); camera.worldToLocal(flashLight.position); }
    } else { flashSprite.visible = false; flashLight.intensity = 0; }
    $("scope").style.opacity = c.scope ? String(clamp((a - 0.8) * 5, 0, 1)) : "0";
    $("cross").classList.toggle("scoped", !!c.scope && a > 0.8);
  }

  function syncGame(dt) {
    const g = game, c = g.w().cfg;
    setViewGun(g.w());
    const zm = g.team === "z";
    const twK = g.gm === "predio" && g.tw;
    if (twK) { g.tw.torch = torchEnabled && g.tw.bat > 0; if (g.tw.bat <= 0) torchEnabled = false; }
    gunRoot.visible = !zm && !PotVM.busy() && !g.knifeOut && !(twK && (g.tw.hide !== null || g.tw.won)); torch.visible = twK ? g.tw.torch && !g.tw.won : torchEnabled;
    $("view").classList.toggle("zmode", zm); $("hud").classList.toggle("zhud", zm);
    const bobh = S.bob && g.moving ? Math.abs(Math.sin(g.bob)) * (g.sprinting ? 0.05 : g.runShoot ? 0.04 : 0.03) : 0;
    const sh = g.hurtT * 0.05 + g.shake * 0.03, sway = g.aimSway();
    camera.position.set(g.px, g.eyeH() + bobh, -g.py);
    const pvSpec = g.gm === "pvp" && (!g.alive || g.spec);
    camRoll += (-(lastInp.strafe || 0) * 0.012 - camRoll) * Math.min(1, dt * 8);
    camera.rotation.set(g.pitch + g.recoil + sway[1] + (sh ? (Math.random() - 0.5) * sh : 0), g.yaw + g.recoilYaw + sway[0] + (sh ? (Math.random() - 0.5) * sh : 0), camRoll);
    hfov += ((g.ads ? c.adsFov : S.fov) - hfov) * Math.min(1, dt * 12);
    camera.fov = vfovFor(hfov); camera.updateProjectionMatrix();
    animateGun(dt, g); if (zm) knife.visible = false; ZArms.update(g, dt); PotVM.update(g, dt);
    if (KnifeVM.update(g, dt)) knife.visible = false;               // faca padrão: modelo M9 com braços
    if (pvSpec) {                                                   // eliminado/assistindo: vê pelos olhos de quem joga, com a arma dele
      const o = PvpUI.specCam(g, camera, dt);
      if (o) {
        const cfg = L.WEAPONS[o.wi] || c, fl = o.flash || 0, pg = Object.create(g);
        pg.w = () => ({ cfg }); pg.ads = false; pg.reloading = false; pg.sprinting = false; pg.runShoot = false; pg.knifeOut = false; pg.switchT = 0; pg.meleeT = 0; pg.cool = 0;
        pg.moving = !!o.mv; pg.bob = g.time * 9; pg.kick = fl > 0 ? 0.8 : 0; pg.flashT = fl;
        setViewGun(pg.w()); animateGun(dt, pg); gunRoot.visible = true; knife.visible = false;
        camera.fov = vfovFor(S.fov); camera.updateProjectionMatrix();
      } else { gunRoot.visible = false; knife.visible = false; }
    }
    flickerT -= dt;
    if (flickerT <= 0) { flickerT = rand(0.04, 0.2); lampLights[2].intensity = env.lamp * (Math.random() < 0.25 ? rand(0, 0.5) : 1); }
    syncZombies(g); Gore.update(dt); if (Gore.busy()) Gore.camera(camera, dt);
    syncPickups(g); syncCracks(g); updateShocks(dt); syncAllies(g, dt); syncBoosts(g); PotFX.sync(g, g.time); SmokeFX.sync(g, dt);
    fxBlood.update(dt); fxSpark.update(dt); fxBrass.update(dt); fxShell.update(dt); fxSmoke.update(dt); fxTrace.update(dt); updatePools(dt); updateDropped(dt);
    if (twK) TowerView.frame(dt);
    if (DevMode.ON) { g.zts = DevMode.ts(); DevMode.frame(dt); }
  }

  // ---------------- eventos do jogo -> som e efeitos ----------------
  function feedLine(text, head, cls) {
    const d = document.createElement("div"); d.textContent = text; if (head) d.className = "head"; if (cls) d.className = cls;
    const f = $("feed"); f.appendChild(d);
    while (f.children.length > 4) f.removeChild(f.firstChild);
    setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 1900);
  }
  // som posicional simples: volume pela distância e pan pelo lado
  const distTo = (x, y) => Math.hypot(x - game.px, y - game.py);
  const panOf = (x, y) => { const d = distTo(x, y) || 1; return clamp(((x - game.px) * Math.cos(game.yaw) + (y - game.py) * Math.sin(game.yaw)) / d, -1, 1); };
  const volAt = (x, y, far) => Math.pow(clamp(1 - distTo(x, y) / (far || 30), 0, 1), 1.2);
  const spatial = (name, x, y, v, pitch, wet, far) => Snd.play(name, Math.max(0.05, volAt(x, y, far)) * v, pitch, panOf(x, y), wet === undefined ? 0.2 : wet);
  WraithView.onThud = (z, k) => {
    if (z.ix === undefined || state === "menu") return;
    spatial("sword_thud", z.ix, z.iy, 1.0, rand(0.9, 1.05), 0.3, 34);
    dust(z.ix, z.iy, 5, 1.8, 0.8); shockwave(z.ix, z.iy, 1.8 + k, 0x7ff0ff, 0.5, 0.45);
    game.shake = Math.max(game.shake, 0.3 * k + 0.1);
  };
  WraithView.onPull = (z) => { if (state !== "menu") spatial("sword_pull", z.x, z.y, 0.9, rand(0.9, 1.1), 0.3, 40); };
  const MODE_NAME = { auto: "AUTOMÁTICO", semi: "SEMIAUTOMÁTICO", burst: "RAJADA DE 3" };
  const SHOT_VOL = { p45: 0.85, smg: 0.75, ax4: 0.9, brutus: 1, falcao: 1, g18: 0.8, deagle: 1, pdw: 0.7, k74: 0.9, ak47: 0.95, bull: 0.9 };
  // com a gravação real: tom de cada arma (a Deagle usa a gravação da .45 mais grave) e recarga em etapas
  const SHOT_PITCH = { deagle: 0.86, titan: 0.97, pdw: 1.05 };
  const shotPitch = (id) => (Snd.has("shot_" + id) ? SHOT_PITCH[id] || 1 : 1) * rand(0.97, 1.03);
  const RL_KIND = { p45: "p", g18: "p", deagle: "p", smg: "smg", pdw: "smg", revolver: "rev", brutus: "shot", falcao: "bolt" };
  let rlSeq = 0, rlEmpty = false;
  function reloadSound(id, empty) {
    const k = RL_KIND[id] || "rifle", tok = ++rlSeq; rlEmpty = !!empty;
    const later = (frac, name, vol) => setTimeout(() => { if (state === "run" && game.reloading && rlSeq === tok) Snd.play(name, vol, rand(0.96, 1.04), 0, 0.04); }, Math.max(0, game.reloadTotal * frac * 1000));
    if (k === "shot") { Snd.play("shell", 0.7, 1, 0, 0.04); return; }
    if (k === "rev") { Snd.play("rev_dump", 0.6, 1, 0, 0.05); later(0.45, "shell", 0.6); later(0.65, "shell", 0.6); return; }
    Snd.play("mag_out", 0.65, rand(0.96, 1.04), 0, 0.04); later(k === "p" ? 0.45 : 0.5, "mag_in", 0.75);
  }
  function processEvents() {
    for (const ev of game.popEvents()) {
      if (ev.drop) continue;
      if (typeof ev[0] === "string" && ev[0].indexOf("tw_") === 0) { TowerUI.event(ev); continue; }
      switch (ev[0]) {
        case "rshot": {
          const wid = ev[2], o = game.others.find((q) => q.id === ev[1]);
          fxTrace.emit(ev[3], ev[5], -ev[4], ev[6], ev[8], -ev[7], ev[9]);
          SmokeFX.ray(ev[3], ev[5], -ev[4], ev[6], ev[8], -ev[7]);         // a bala abre um túnel na fumaça
          if (o) o.flash = 0.07;
          if (ev[9]) spatial("shot_sil", ev[3], ev[4], 0.8, 1, 0.05, 40);
          else spatial("shot_" + wid, ev[3], ev[4], SHOT_VOL[wid] || 0.9, shotPitch(wid), 0.3, 55);
          break;
        }
        case "infected": {
          const me = ev[1] === Coop.st.id, nm = me ? "VOCÊ" : (Coop.nameOf(ev[1]) || "ALGUÉM").toUpperCase();
          feedLine(ev[2] ? nm + (me ? " É O PRIMEIRO ZUMBI!" : " É O PRIMEIRO ZUMBI") : nm + (me ? " VIROU ZUMBI!" : " VIROU ZUMBI"), true);
          Snd.play("giantroar", me ? 0.9 : 0.5, 1.25, 0, 0.2); if (me) { buzz([80, 40, 160]); game.shake = Math.max(game.shake, 0.8); }
          break;
        }
        case "claw": spatial("melee", ev[1], ev[2], ev[3] ? 1 : 0.9, ev[3] ? rand(0.5, 0.6) : rand(0.65, 0.8), 0.1, 25); break;
        case "pot_throw": spatial("whoosh", ev[2], ev[3], 0.8, rand(0.9, 1.1), 0.1, 25); break;
        case "frag_boom": {                                         // granada explodindo: clarão, estilhaços, fumaça escura, tremor e buraco na fumaça
          const x = ev[1], y = ev[2], z = ev[3] || 0;
          SmokeFX.blast(x, z + 0.7, -y, 3.2);
          for (let i = 0, n = Math.round(26 * fxK()) + 8; i < n; i++) fxSpark.emit(x, z + 0.3, -y, (Math.random() - 0.5) * 14, 2 + Math.random() * 7, (Math.random() - 0.5) * 14, 0.4 + Math.random() * 0.5);
          for (let i = 0, n = Math.round(8 * fxK()) + 3; i < n; i++) fxSmoke.emit(x + (Math.random() - 0.5) * 1.2, z + 0.4 + Math.random() * 0.8, -y + (Math.random() - 0.5) * 1.2, 1.6 + Math.random(), 1.2 + Math.random() * 0.6, 0.55, (Math.random() - 0.5) * 1.2, 0.8 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2);
          spatial("tank_slam", x, y, 1.3, 0.75, 0.5, 80); spatial("shot_brutus", x, y, 1, 0.5, 0.4, 80);
          const d = Math.hypot(x - game.px, y - game.py); if (d < 16) { game.shake = Math.max(game.shake, 1.4 * (1 - d / 16)); buzz(d < 7 ? [60, 30, 90] : 40); }
          break;
        }
        case "pot_break":
          if (ev[1] === "smoke") { spatial("whoosh", ev[2], ev[3], 1, 0.45, 0.3, 45); spatial("burn", ev[2], ev[3], 0.8, 0.55, 0.3, 40); break; }   // fumaça: chiado
          SmokeFX.blast(ev[2], (ev[4] || 0) + 0.8, -ev[3], 2.6);           // explosão abre buraco na fumaça
          PotFX.burst(ev[1], ev[2], ev[3], ev[4]); spatial("glass", ev[2], ev[3], 1, rand(0.9, 1.1), 0.25, 40);
          if (ev[1] === "fire") spatial("flame", ev[2], ev[3], 1, 1, 0.3, 45); else spatial("revive", ev[2], ev[3], 0.5, 1.5, 0.3, 30);
          break;
        case "boost": spatial("pickup", ev[2], ev[3], 0.7, ev[1] === "speed" ? 1.4 : 1, 0.2, 30); break;
        case "boost_me": feedLine(ev[1] === "speed" ? "VELOCIDADE +40% POR 8 s" : "VIDA RECUPERADA", true, "hp"); Snd.play("pickup", 1, ev[1] === "speed" ? 1.5 : 1.1); buzz(30); break;
        case "zrespawn": if (ev[1] === Coop.st.id) feedLine("VOCÊ VOLTOU", false); break;
        case "inf_end": Snd.play("horn", 1, ev[1] === "h" ? 1.1 : 0.6, 0, 0); break;
        case "ally_down": if (game.gm === "pvp") break; feedLine((Coop.nameOf(ev[1]) || "ALIADO").toUpperCase() + " CAIU", true); break;
        case "shot": {
          const id = ev[1];
          camera.updateMatrixWorld(true); vm.muzzle.getWorldPosition(tmpV);
          fxTrace.emit(tmpV.x, tmpV.y, tmpV.z, ev[2], ev[4], -ev[3], ev[5]);
          SmokeFX.ray(camera.position.x, camera.position.y, camera.position.z, ev[2], ev[4], -ev[3]);   // túnel na fumaça a partir dos olhos
          if (ev[5]) { Snd.play("shot_sil", 0.8, id === "falcao" ? 0.7 : id === "brutus" ? 0.8 : 1, 0, 0.05); }
          else { Snd.play("shot_" + id, SHOT_VOL[id], shotPitch(id), 0, 0.3); if (Math.random() < fxK()) fxSmoke.emit(tmpV.x, tmpV.y, tmpV.z, 0.1, 0.9, 0.3, 0, 0.3, -0.1); }
          break;
        }
        case "eject": {
          const id = ev[1], delay = id === "brutus" ? 330 : id === "falcao" ? 520 : 0;
          const spawn = () => {
            if (state !== "run") return;
            camera.updateMatrixWorld(true); vm.eject.getWorldPosition(tmpV);
            const e = camera.matrixWorld.elements, s1 = rand(1.2, 2.2), s2 = rand(0.8, 1.8), s3 = rand(-0.3, 0.5);
            (id === "brutus" ? fxShell : fxBrass).emit(tmpV.x, tmpV.y, tmpV.z, e[0] * s1 + e[4] * s2 - e[8] * s3, e[1] * s1 + e[5] * s2 - e[9] * s3, e[2] * s1 + e[6] * s2 - e[10] * s3, 4, 1, rand(8, 18));
            setTimeout(() => Snd.play("casing", Snd.has("casing") ? 0.3 : 0.22, Snd.has("casing") ? (id === "brutus" ? rand(0.7, 0.8) : rand(0.95, 1.1)) : rand(0.9, 1.2), 0.3, 0.1), 380);
          };
          if (delay) setTimeout(spawn, delay); else spawn();
          break;
        }
        case "wall": {
          const tx = ev[1], ty = ev[3], tz = -ev[2], nx = ev[4], ny = ev[6], nz = -ev[5];
          bulletHole(tx, ty, tz, nx, ny, nz);
          if (S.gore) for (let i = 0, n = Math.round(4 * fxK()); i < n; i++) fxSpark.emit(tx, ty, tz, nx * 2 + rand(-1, 1), ny * 2 + rand(-0.5, 1.5), nz * 2 + rand(-1, 1), 0.3 + Math.random() * 0.3, 1);
          if (Math.random() < fxK()) fxSmoke.emit(tx + nx * 0.05, ty + ny * 0.05, tz + nz * 0.05, 0.12, 0.5, 0.18, nx * 0.2, ny * 0.2 + 0.1, nz * 0.2);
          break;
        }
        case "hit": bloodBurst(ev[1], ev[2], ev[3], ev[4] ? 9 : 6, 3.2, ev[4] ? 1.2 : 1); Snd.play("hit", 0.7, rand(0.9, 1.15), 0, 0.08); break;
        case "kill": {
          const kd = ev[8];
          if (kd === "wraith") {
            for (let i = 0, n = Math.round(14 * fxK()); i < n; i++) fxSpark.emit(ev[1], 1.0 + rand(-0.6, 0.8), -ev[2], rand(-2, 2), rand(0.5, 3), rand(-2, 2), 0.5 + Math.random() * 0.6, 1.2);
            shockwave(ev[1], ev[2], 3, 0x7ff0ff, 0.9, 0.6);
            spatial("wail", ev[1], ev[2], 0.9, 0.6, 0.5, 40);
          } else {
            bloodBurst(ev[1], ev[2], 1.0, ev[6] ? 22 : kd === "tank" ? 30 : 14, 3.5, 1.4);
            if (S.gore) bloodPool(ev[1], ev[2], ev[5] || kd === "tank");
            Snd.play("die", 0.8, ev[5] || kd === "tank" ? 0.6 : rand(0.9, 1.1), 0, 0.1);
            if (kd === "tank") { spatial("tankroar", ev[1], ev[2], 1, 0.6, 0.3, 40); dust(ev[1], ev[2], 8, 2.2, 1.2); }
          }
          const nm = kd === "tank" ? "COLOSSO " : kd === "samurai" ? "MESTRE " : kd === "wraith" ? "ESPECTRO " : ev[7] ? "GIGANTE " : ev[5] ? "BRUTO " : "";
          feedLine((ev[3] ? "HEADSHOT " : "") + nm + "ABATIDO +" + ev[4], ev[3] || !!kd);
          break;
        }
        case "hurt": buzz(45); dmgT = 1.2; $("dmgdir").style.transform = "rotate(" + ((-ev[1] * 180) / Math.PI).toFixed(1) + "deg)"; Snd.play("hurt", 1, rand(0.9, 1.1), 0, 0.05); break;
        case "groan": {
          const vol = Math.pow(clamp(1 - ev[1] / 26, 0, 1), 1.5) * 0.85, k = ev[2];
          if (k === "runner") Snd.play("scream", vol * 0.8, rand(0.9, 1.15), ev[3], 0.2);
          else if (k === "giant") Snd.play("giantroar", Math.min(1, vol * 1.3), rand(0.9, 1.05), ev[3], 0.25);
          else if (k === "brute") Snd.play("roar", vol, rand(0.9, 1.1), ev[3], 0.25);
          else if (k === "tank") Snd.play(Math.random() < 0.4 ? "tankroar" : "tankgrunt", Math.min(1, vol * 1.2), rand(0.9, 1.05), ev[3], 0.25);
          else if (k === "samurai") { if (Math.random() < 0.5) Snd.play("kiai", vol * 0.55, rand(0.8, 0.95), ev[3], 0.2); }
          else Snd.play("groan" + Math.floor(Math.random() * 3), vol, rand(0.85, 1.1), ev[3], 0.2);
          break;
        }
        case "step": Snd.play("step", 0.16 * ev[1] + 0.05, rand(0.85, 1.15), 0, 0.05); break;
        case "reload_start":
          if (Snd.has("mag_out")) reloadSound(ev[1], ev[2]);
          else Snd.play(ev[1] === "p45" ? "rl_pistol" : ev[1] === "falcao" ? "rl_bolt" : ev[1] === "brutus" ? "shell" : "rl_mag", 0.7, ev[1] === "smg" ? 1.1 : 1, 0, 0.04);
          break;
        case "shell_in": Snd.play("shell", 0.6, rand(0.9, 1.1), 0, 0.04); break;
        case "reload_done": {
          const k = RL_KIND[ev[1]] || "rifle";
          if (ev[1] === "brutus") { rackT = RACK + 0.2; setTimeout(() => { if (state === "run") Snd.play("pump", 0.7, 1, 0, 0.05); }, 200); }   // volta a mão ao pump e arma
          else if (Snd.has("mag_out")) {                  // fim da recarga: ferrolho / ferrolho do slide / tambor fechando
            if (k === "rev") Snd.play("rev_close", 0.7, 1, 0, 0.05);
            else if (k === "bolt") Snd.play("bolt", 0.7, 1, 0, 0.05);
            else if (rlEmpty) Snd.play(k === "p" ? "charge_p" : k === "smg" ? "charge_smg" : "charge_r", 0.7, rand(0.97, 1.03), 0, 0.05);
          }
          break;
        }
        case "pump": Snd.play("pump", 0.8, rand(0.95, 1.05), 0, 0.1); break;
        case "bolt": Snd.play("bolt", 0.8, 1, 0, 0.1); break;
        case "empty": Snd.play("empty", 0.8); break;
        case "switch": Snd.play("switch", Snd.has("switch") ? 0.5 : 0.6); setTimeout(syncTouchBtns, 0); break;
        case "mode": if (Snd.has("mode")) Snd.play("mode", 0.7); else Snd.play("switch", 0.5, 1.6); feedLine("MODO: " + MODE_NAME[game.mode()], false); break;
        case "melee_swing": Snd.play("melee", 0.6, rand(0.9, 1.1)); break;
        case "melee_hit": Snd.play("melee_hit", 0.9, rand(0.9, 1.1)); break;
        case "heart": Snd.play("heart", 0.8, 1, 0, 0); break;
        case "winded": Snd.play("winded", 0.5, 1, 0, 0); break;
        case "pickup":
          if (ev[1] === "ammo" && Snd.has("ammo")) { Snd.play("ammo", 0.7, rand(0.95, 1.05), 0, 0.05); Snd.play("pickup", 0.35); }   // balas sendo pegas
          else Snd.play("pickup", 0.8);
          feedLine(ev[1] === "health" ? "+" + ev[2] + " VIDA" : "+" + ev[2] + " MUNIÇÃO", false, ev[1] === "health" ? "hp" : "am");
          if (ev[1] === "health") { $("fx-hurt").style.opacity = "0"; }
          buzz(15);
          break;
        case "pickup_full": feedLine("VIDA CHEIA", false, "dim"); break;
        case "wave": Snd.play("horn", 0.9); break;
        case "giant": Snd.play("giantroar", 1, 0.9, 0, 0); Snd.play("horn", 0.7, 0.6, 0, 0); buzz([60, 40, 90]); break;
        case "stomp": Snd.play("stomp", Math.pow(clamp(1 - ev[1] / 28, 0, 1), 1.2) * (ev[2] ? 1.2 : 0.9), ev[2] ? rand(0.65, 0.8) : rand(0.9, 1.1), 0, 0.05); break;
        // ---- zumbis especiais ----
        case "elite": {
          const k = ev[1];
          Snd.play("horn", 0.8, 0.55, 0, 0);
          if (k === "lumber") Snd.play("lum_roar", 1.1, 1, 0, 0.4); else if (k === "tank") Snd.play("tankroar", 0.9, 0.9, 0, 0.3); else if (k === "samurai") Snd.play("kiai", 0.8, 0.9, 0, 0.3); else Snd.play("wail", 0.8, 0.8, 0, 0.5);
          buzz([60, 40, 120]); break;
        }
        case "block": {
          const tx = ev[1], ty = ev[3], tz = -ev[2];
          for (let i = 0, n = Math.round(8 * fxK()); i < n; i++) fxSpark.emit(tx, ty, tz, rand(-2.5, 2.5), rand(0, 3), rand(-2.5, 2.5), 0.25 + Math.random() * 0.3, 1.4);
          spatial("clang", ev[1], ev[2], 0.9, rand(0.85, 1.2), 0.3, 60); break;
        }
        case "armor": Snd.play("armor", 0.8, rand(0.9, 1.1), 0, 0.1); if (ev[1]) feedLine("ARMADURA DESTRUÍDA", false, "dim"); break;
        case "revive": Snd.play("revive", 1, 1, 0, 0.4); buzz([80, 40, 80, 40, 160]); feedLine("SEGUNDA CHANCE", true); break;
        case "burn": burnFlash = 0.35; Snd.play("burn", 0.45, rand(0.9, 1.1), 0, 0.05); buzz(25); break;
        // ---- Lenhador ----
        case "lum_roar": spatial("lum_roar", ev[1], ev[2], 1.1, 1, 0.3, 60); spatial("axe_whoosh", ev[1], ev[2], 0.7, 0.8, 0.1, 40); break;
        case "lum_stuck": {
          Scars.add(ev[1], ev[2], ev[3], "crack", 4.4); Scars.add(ev[1], ev[2], ev[3], "hole", 1.9);
          dust(ev[1], ev[2], 12, 2.6, 1.2); shockwave(ev[1], ev[2], 3.2, 0xd8c8a0, 0.5, 0.4);
          for (let i = 0, n = Math.round(12 * fxK()); i < n; i++) { const a = Math.random() * 6.283; fxSpark.emit(ev[1], 0.1, -ev[2], Math.cos(a) * 3, rand(1, 5), -Math.sin(a) * 3, 0.5, 1.5); }
          spatial("axe_ground", ev[1], ev[2], 1.4, 1, 0.3, 65); buzz([120, 40, 160]);
          Scars.cut(ev[1], ev[2], 1.5, true); break;
        }
        case "lum_pull": spatial("axe_strain", ev[1], ev[2], 1, ev[3] === 2 ? 0.8 : 1, 0.2, 40); spatial("lum_grunt", ev[1], ev[2], 1, ev[3] === 2 ? 0.85 : 1, 0.2, 45); spatial("sword_pull", ev[1], ev[2], 0.7, ev[3] === 2 ? 0.7 : 0.9, 0.3, 45); dust(ev[1], ev[2], ev[3] === 2 ? 8 : 3, 1, 0.8); if (ev[3] === 2) { spatial("clang", ev[1], ev[2], 0.8, 0.5, 0.3, 45); Scars.add(ev[1], ev[2], Math.random() * 6.28, "hole", 1.3); } break;
        case "lum_spin": spatial("axe_whoosh", ev[1], ev[2], 1.3, 0.85, 0.2, 55); spatial("lum_grunt", ev[1], ev[2], 1, 0.9, 0.2, 50); Scars.cut(ev[1], ev[2], 3.4, false); dust(ev[1], ev[2], 6, 2.6, 0.9); break;
        case "lum_throw": {
          spatial("katana_swish", ev[1], ev[2], 1, 0.6, 0.2, 50);
          const run = runId, ax = ev[3], ay = ev[4], yw = ev[5];
          setTimeout(() => { if (run !== runId || state === "menu") return; Scars.add(ax, ay, yw, "crack", 2.4); Scars.add(ax, ay, yw, "hole", 1.1); dust(ax, ay, 6, 1.2, 0.8); spatial("axe_ground", ax, ay, 1, 1.2, 0.3, 55); Scars.cut(ax, ay, 1.2, true); }, 800);
          break;
        }
        case "lum_fall": Scars.add(ev[1], ev[2], Math.random() * 6.28, "hole", 3.6); dust(ev[1], ev[2], 14, 3, 1.3); shockwave(ev[1], ev[2], 4, 0xd8c8a0, 0.6, 0.4); spatial("tank_slam", ev[1], ev[2], 1.3, 0.7, 0.3, 60); buzz([160, 60, 100]); break;
        case "lum_hit": Snd.play("axe_flesh", 1.2, 1, 0, 0.1); Snd.play("tank_slam", 0.7, 1.2, 0, 0.2); buzz([150, 50, 150]); break;
        case "lum_blow": Snd.play("tank_slam", 0.9, 1.5, 0, 0.2); Snd.play("katana_hit", 0.6, 0.5, 0, 0.1); buzz([140, 40, 100]); break;
        case "lum_whiff": spatial("katana_swish", ev[1], ev[2], 0.8, 0.5, 0.1, 35); break;
        case "lum_grab": spatial("sword_pull", ev[1], ev[2], 0.9, 1.1, 0.2, 40); break;
        case "lum_fin": {
          const me = game.coop ? game.coop.id : 0;
          if (ev[3] !== me) { spatial("katana_hit", ev[4], ev[5], 1, 0.6, 0.2, 50); break; }
          const z = game.zombies.find((q) => q.id === ev[1]); if (!z) break;
          Gore.start(z, ev[2], game.px, game.py, zviews.get(z.id), Coop.active() ? Coop.shirtOf(me) : 0x4a6a8a, {
            hit(c, k) { c.shake = k; Snd.play("axe_flesh", 1.3, 0.9, 0, 0.15); Snd.play("gore_gush", 1.1, 1, 0, 0.2); Snd.play("tank_slam", 0.7, 1.3, 0, 0.2); Snd.play("die", 0.9, 0.8, 0, 0.3); buzz([200, 60, 260]); },
            thud(c, k) { c.shake = k * 0.5; Snd.play("stomp", k, 0.75, 0, 0.1); },
            swish() { Snd.play("axe_whoosh", 1.3, 1.2, 0, 0.1); Snd.play("axe_flesh", 0.5, 1.5, 0, 0.1); },
          });
          break;
        }
        case "revive_wait": Snd.play("die", 0.8, 0.9, 0, 0.5); break;
        case "tank_wind": spatial("tankroar", ev[1], ev[2], 1, 0.85, 0.3, 46); break;
        case "tank_charge": spatial("tank_charge", ev[1], ev[2], 1, 1, 0.2, 46); break;
        case "tank_ram": spatial("tank_slam", ev[1], ev[2], 0.9, 1.2, 0.2, 40); dust(ev[1], ev[2], 6, 1.2); buzz([120, 50, 120]); break;
        case "tank_slam": {
          shockwave(ev[1], ev[2], 4.6, 0xffb24a, 0.65); shockwave(ev[1], ev[2], 3, 0xffe0a0, 0.45, 0.5);
          dust(ev[1], ev[2], 10, 3.2, 1.1);
          for (let i = 0, n = Math.round(10 * fxK()); i < n; i++) { const a = Math.random() * 6.283; fxSpark.emit(ev[1], 0.1, -ev[2], Math.cos(a) * 3, rand(1, 4), -Math.sin(a) * 3, 0.5, 1.5); }
          Scars.add(ev[1], ev[2], Math.random() * 6.28, "hole", 3.2);
          spatial("tank_slam", ev[1], ev[2], 1.2, 1, 0.3, 60); buzz([90, 40, 160]); break;
        }
        case "tank_tired": spatial("breath", ev[1], ev[2], 0.9, 0.6, 0.2, 30); break;
        case "tank_bash": spatial("clang", ev[1], ev[2], 1, 0.6, 0.2, 40); spatial("tankgrunt", ev[1], ev[2], 0.8, 0.9, 0.2, 40); break;
        case "sam_draw": spatial("katana_draw", ev[1], ev[2], 0.95, 1, 0.3, 50); break;
        case "sam_wind": spatial("katana_swish", ev[3], ev[4], 0.35, 0.7, 0.1, 30); break;
        case "sam_slash": spatial("katana_swish", ev[3], ev[4], 1.0, rand(0.9, 1.15), 0.15, 40); if (Math.random() < 0.4) spatial("kiai", ev[3], ev[4], 0.8, rand(0.9, 1.1), 0.2, 40); break;
        case "sam_hit": Snd.play("katana_hit", 1, rand(0.9, 1.1), 0, 0.1); break;
        case "sam_dodge": spatial("dodge", ev[1], ev[2], 0.8, rand(0.9, 1.2), 0.1, 30); dust(ev[1], ev[2], 4, 0.8, 0.6); break;
        case "wraith_appear": spatial("wail", ev[1], ev[2], 1, rand(0.85, 1), 0.5, 50); spatial("whisper", ev[1], ev[2], 0.8, 1, 0.5, 40); break;
        case "wraith_hold": spatial("wraith_hold", ev[1], ev[2], 1, 1, 0.4, 50); break;
        case "wraith_slam": {
          shockwave(ev[1], ev[2], 5.2, 0x7ff0ff, 0.8); shockwave(ev[1], ev[2], 3.4, 0xffffff, 0.5, 0.5);
          dust(ev[1], ev[2], 12, 3.6, 1.2);
          for (let i = 0, n = Math.round(14 * fxK()); i < n; i++) { const a = Math.random() * 6.283; fxSpark.emit(ev[1], 0.1, -ev[2], Math.cos(a) * 4, rand(1, 5), -Math.sin(a) * 4, 0.6, 1.5); }
          Scars.add(ev[1], ev[2], Math.random() * 6.28, "hole", 2.6);
          Snd.play("sword_slam", 1, rand(0.95, 1.05), panOf(ev[1], ev[2]) * 0.5, 0.4); buzz([100, 50, 200]); break;
        }
        case "wraith_vanish": spatial("whisper", ev[1], ev[2], 0.7, 1.3, 0.5, 40); break;
        case "dead": Snd.play("die", 1, 0.7); if (game.gm === "pvp") break; if (Coop.active() && !Coop.ended()) feedLine("VOCÊ CAIU - RENASCE NA PRÓXIMA ONDA", true); break;
        case "pkill": { const me = game.coop && game.coop.id, a = ev[1] === "giant" ? "O GIGANTE" : ev[1] === me ? "VOCÊ" : (Coop.nameOf(ev[1]) || "").toUpperCase(), b = ev[2] === me ? "VOCÊ" : (Coop.nameOf(ev[2]) || "").toUpperCase();
          feedLine(a + " ELIMINOU " + b + (ev[3] ? " ⦿" : ""), ev[1] === me || ev[2] === me, ev[2] === me ? "hp" : ""); if (ev[1] === me) { Snd.play("kill", 0.8, 1.1); buzz(25); } break; }
        case "pv_go": Snd.play("pickup", 0.9, 0.8); break;
        case "pv_giants": Snd.play("giantroar", 1, 0.85); game.shake = Math.max(game.shake, 0.6); buzz([80, 40, 80]); break;   // 3:00: gigantes soltos
        case "giant_die": spatial("giantroar", ev[1], ev[2], 0.9, 0.7, 0.3, 60); break;
        case "pv_end": Snd.play("pickup", 0.9, 0.6); break;
      }
    }
  }

  // ---------------- HUD ----------------
  const el = {
    wave: $("wave"), zleft: $("zleft"), score: $("score"), kills: $("kills"), hpnum: $("hpnum"), hpfill: $("hpfill"), stfill: $("stfill"),
    mag: $("mag"), reserve: $("reserve"), wname: $("wname"), wmode: $("wmode"), s0: $("s0"), s1: $("s1"), cross: $("cross"),
    banner: $("banner"), bigB: $("bannerBig"), subB: $("bannerSub"), msg: $("msg"), hint: $("hint"), hurt: $("fx-hurt"), low: $("fx-low"),
    radar: $("radar"), dir: $("dmgdir"), boss: $("boss"), bossfill: $("bossfill"), bossName: $("bossName"), arbar: $("arbar"), arfill: $("arfill"), coins: $("runCoins"),
  };
  const BOSS_NAME = { lumber: "O LENHADOR", tank: "COLOSSO BLINDADO", wraith: "O ESPECTRO", giant: "GIGANTE" };
  const rctx = el.radar.getContext("2d");
  function drawRadar() {
    const g = game, Sz = el.radar.width, h = Sz / 2, sc = (h - 8) / RADAR_RANGE;
    rctx.clearRect(0, 0, Sz, Sz);
    const fx = -Math.sin(g.yaw), fy = Math.cos(g.yaw), rx = Math.cos(g.yaw), ry = Math.sin(g.yaw);
    rctx.strokeStyle = "rgba(255,255,255,0.12)"; rctx.lineWidth = 2;
    rctx.beginPath(); rctx.arc(h, h, h - 8, 0, 6.283); rctx.stroke();
    rctx.beginPath(); rctx.arc(h, h, (h - 8) / 2, 0, 6.283); rctx.stroke();
    const dot = (x, y, col, r) => {
      const dx = x - g.px, dy = y - g.py, lx = (dx * rx + dy * ry) * sc, ly = (dx * fx + dy * fy) * sc;
      if (Math.abs(lx) < h - 6 && Math.abs(ly) < h - 6) { rctx.fillStyle = col; rctx.fillRect(h + lx - r, h - ly - r, r * 2, r * 2); }
    };
    for (const o of g.others) if (o.alive && o.team !== "z" && (g.gm !== "pvp" || o.team === g.team)) dot(o.x, o.y, "#6fe08a", 6);   // PvP: só os colegas
    for (const z of g.zombies) {
      if (z.state === "dead") continue;
      if (z.wraith) { rctx.globalAlpha = z.vis > 0.3 ? 1 : 0.25 + 0.2 * Math.sin(g.time * 9); dot(z.x, z.y, "#7ffcff", 7); rctx.globalAlpha = 1; }
      else dot(z.x, z.y, z.tank ? "#b9dc4a" : z.samurai ? "#4ac8ff" : z.giant ? "#ff2ec8" : z.brute ? "#ff8a2e" : "#ff3b2e", z.tank ? 11 : z.giant ? 10 : z.samurai ? 6 : z.brute ? 7 : 5);
    }
    for (const p of g.pickups) if (g.mine(p)) dot(p.x, p.y, p.kind === "health" ? "#4ddc84" : "#ffc020", 4);
    rctx.fillStyle = "#fff"; rctx.fillRect(h - 6, h - 6, 12, 12); rctx.fillRect(h - 2, h - 22, 4, 14);
  }
  const hudLast = {};
  const setText = (node, key, val) => { if (hudLast[key] !== val) { hudLast[key] = val; node.textContent = val; } };
  function updateHud(dt) {
    const g = game, s = g.w(), c = s.cfg;
    Coop.hud(g); PvpUI.hud(g); if (g.gm === "predio" && g.tw) TowerUI.hud(g); else potsHud(g);
    if (!(g.gm === "predio" && g.tw)) setText(el.wave, "wave", "ONDA " + Math.max(1, g.wave));
    setText(el.zleft, "zleft", String(g.aliveZombies().length + g.toSpawn));
    setText(el.score, "score", String(g.score)); setText(el.kills, "kills", String(g.kills));
    const [hpV, hpM] = g.coop ? g.lifeOf(g.coop.id, g) : [g.hp, g.maxHp];     // infectado: mostra a vida do zumbi
    setText(el.hpnum, "hp", String(Math.ceil(hpV)));
    el.hpfill.style.transform = "scaleX(" + clamp(hpV / hpM, 0, 1).toFixed(3) + ")";
    el.hpfill.style.background = hpV > hpM * 0.5 ? "var(--ok)" : hpV > hpM * 0.25 ? "var(--amber)" : "var(--danger)";
    el.arbar.classList.toggle("show", g.armorMax > 0);
    if (g.armorMax > 0) el.arfill.style.transform = "scaleX(" + clamp(g.armor / g.armorMax, 0, 1).toFixed(3) + ")";
    setText(el.coins, "coins", String(g.coins()));
    const scoped = c.scope && g.ads;
    el.stfill.style.transform = "scaleX(" + clamp(scoped ? g.breath / 4 : g.stamina / 100, 0, 1).toFixed(3) + ")";
    el.stfill.style.background = g.exhausted || g.breathLock ? "var(--danger)" : "#6fb7ff";
    setText(el.wname, "wname", g.knifeOut ? MELEE[wallet.melee].n.toUpperCase() : c.name.toUpperCase());
    if (g.knifeOut) setText(el.wmode, "wmode", "CORRE MAIS RÁPIDO · " + keyName(KB.melee) + " GUARDA"); else setText(el.wmode, "wmode", (c.pump ? "AÇÃO DE BOMBA" : c.bolt ? "FERROLHO" : { auto: "AUTOMÁTICA", semi: "SEMIAUTOMÁTICA", burst: "RAJADA 3" }[g.mode()]) + (c.modes && c.modes.length > 1 ? " [B]" : "") + (c.hasSil ? " · SILENC." : ""));
    if (g.knifeOut) { setText(el.mag, "mag", "—"); el.mag.style.color = ""; setText(el.reserve, "res", ""); }
    else { setText(el.mag, "mag", String(s.mag)); el.mag.style.color = s.mag > Math.ceil(c.magMax * 0.2) ? "" : "var(--danger)"; setText(el.reserve, "res", "/ " + s.reserve); }
    setText(el.s0, "s0", "1 " + g.slots[0].cfg.name); setText(el.s1, "s1", "2 " + g.slots[1].cfg.name);
    el.s0.classList.toggle("on", g.cur === 0); el.s1.classList.toggle("on", g.cur === 1);
    el.cross.style.setProperty("--gap", (5 + g.spread() * 650).toFixed(1) + "px");
    el.cross.style.setProperty("--c", g.hitmarkT > 0 ? (g.hitmarkHead ? "#ffe34a" : "#ff4a3d") : S.crossColor);
    burnFlash = Math.max(0, burnFlash - (dt || 0.016));
    el.hurt.style.opacity = String(Math.min(0.9, Math.max(g.hurtT * 1.6, burnFlash * 1.4)));
    const lowHp = g.alive && g.hp < g.maxHp * 0.3;
    el.low.style.opacity = lowHp ? String(0.55 + 0.3 * Math.sin(g.time * 6)) : "0";
    $("view").classList.toggle("low", lowHp);
    dmgT = Math.max(0, dmgT - (dt || 0.016)); el.dir.style.opacity = String(Math.min(1, dmgT));
    if (g.bannerT > 0) {
      setText(el.bigB, "bb", g.banner);
      setText(el.subB, "bs", g.between && g.alive ? (g.bannerSub ? g.bannerSub + " · " : "") + "próxima onda em " + Math.ceil(g.pauseT) : g.bannerSub);
      el.banner.style.opacity = String(Math.min(1, g.bannerT));
    } else el.banner.style.opacity = "0";
    let msg = "";
    if (g.reloading) msg = "RECARREGANDO...";
    else if (s.mag === 0 && s.reserve === 0 && g.alive) msg = "SEM MUNIÇÃO";
    else if (g.exhausted && g.moving) msg = "SEM FÔLEGO";
    setText(el.msg, "msg", msg);
    el.hint.style.opacity = S.hints && g.time < 14 ? String(Math.min(1, (14 - g.time) / 3)) : "0";
    let bz = null, bp = 0;
    for (const z of g.zombies) {
      if (z.state === "dead" || g.gm === "pvp") continue;            // PvP: gigante de vida infinita não tem barra de chefe
      const pr = z.lumber ? 4 : z.wraith ? 3 : z.tank ? 2 : z.giant ? 1 : 0;
      if (pr && (pr > bp || (pr === bp && z.hp > bz.hp))) { bz = z; bp = pr; }
    }
    if (bz) {
      if (el.boss.hidden) el.boss.hidden = false;
      const kd = bz.lumber ? "lumber" : bz.wraith ? "wraith" : bz.tank ? "tank" : "giant";
      if (el.boss.dataset.k !== kd) { el.boss.dataset.k = kd; el.bossName.textContent = BOSS_NAME[kd]; }
      el.bossfill.style.transform = "scaleX(" + clamp(bz.hp / bz.maxHp, 0, 1).toFixed(3) + ")";
    } else if (!el.boss.hidden) el.boss.hidden = true;
    if (S.radar) drawRadar();
  }

  // ---------------- laço principal ----------------
  function menuTick(dt) {
    menuAng += dt * 0.08;
    camera.position.set(Math.cos(menuAng) * 14, 5.2, Math.sin(menuAng) * 14);
    camera.lookAt(0, 1.3, 0);
    hfov += (70 - hfov) * Math.min(1, dt * 4);
    camera.fov = vfovFor(hfov); camera.updateProjectionMatrix();
    gunRoot.visible = false; knife.visible = false; torch.visible = false;
    for (const z of menuGame.zombies) z.phase += dt * 1.3;
    syncZombies(menuGame);
    updateWeather(dt);
  }
  let lastDraw = 0, fpsN = 0, fpsT = 0;
  // o mundo anda em passos de no máximo 0,05 s: com o jogo pesado (celular) o tempo não desacelera e a física continua estável
  function stepGame(dt, inp) { const n = Math.max(1, Math.ceil(dt / 0.05 - 1e-6)); for (let i = 0; i < n; i++) game.update(dt / n, inp); }
  function frame(now) {
    requestAnimationFrame(frame);
    const cap = Number(S.fpsCap) || 0;
    if (cap && now - lastDraw < 1000 / cap - 2) return;
    lastDraw = now;
    if (state === "run") AutoRes.feed(now - last);
    cullLamps(camera.position.x, camera.position.z);
    const dt = Math.min((now - last) / 1000, 0.1);                 // até 10 quadros/s o jogo segue em tempo real (antes, abaixo de 20 quadros/s tudo ficava em câmera lenta)
    last = now;
    if (S.showFps) { fpsN++; fpsT += dt; if (fpsT >= 0.5) { $("fps").textContent = Math.round(fpsN / fpsT) + " FPS"; fpsN = 0; fpsT = 0; } }
    if (state === "run") {
      const k = 1.9 * dt;
      if (keys.has("ArrowLeft")) game.look(k, 0);
      if (keys.has("ArrowRight")) game.look(-k, 0);
      if (keys.has("ArrowUp")) game.look(0, k);
      if (keys.has("ArrowDown")) game.look(0, -k);
      const shift = keys.has(KB.sprint) || (KB.sprint === "ShiftLeft" && keys.has("ShiftRight"));
      lastInp = {
        fwd: (keys.has(KB.fwd) ? 1 : 0) - (keys.has(KB.back) ? 1 : 0), strafe: (keys.has(KB.right) ? 1 : 0) - (keys.has(KB.left) ? 1 : 0),
        sprint: shift, hold: shift, fire: mouseDown, ads: adsHeld, crouch: keys.has(KB.crouch),
      };
      touchInput(lastInp);
      if (game.team === "z") {                                   // infectado: um golpe por clique (segurar não repete)
        const f = !!lastInp.fire, a = !!lastInp.ads;
        if (f && !zPrevFire) Coop.claw(game); else if (a && !zPrevAds) Coop.claw(game, true);
        zPrevFire = f; zPrevAds = a; lastInp.fire = false; lastInp.ads = false;
      }   // infecção: zumbi ataca com as garras
      else if (PotVM.busy()) {                                   // mãos ocupadas com a poção: clique arremessa
        const f = !!lastInp.fire; if (f && !potPrevFire) PotVM.fire(); potPrevFire = f;
        lastInp.fire = false; lastInp.ads = false; lastInp.reload = false;
      } else potPrevFire = !!lastInp.fire;
      if (game.time > 12 && !$("tzone").hidden) $("tzone").hidden = true;
      const waitRev = game.reviveWait && !Gore.busy();              // Segunda chance: mapa aberto (sozinho, o mundo para)
      if (waitRev && !Rev.open()) Rev.show(); else if (!waitRev && Rev.open()) Rev.hide();
      if (waitRev && !Coop.active()) { Rev.draw(); syncGame(0); }
      else { stepGame(dt, lastInp); Coop.afterUpdate(game, dt); processEvents(); syncGame(dt); updateHud(dt); updateWeather(dt); if (Rev.open()) Rev.draw(); }
      if (Gore.busy() || game.reviveWait) { /* finalização ou escolha no mapa: a tela de morte espera */ }
      else if (!game.alive && Coop.ended()) onDeath();
      else if (game.gm === "predio" && game.over) onDeath();
      else if (Coop.active() && Coop.ended()) onDeath();
    } else if (state === "pause" && Coop.active()) {
      stepGame(dt, {}); Coop.afterUpdate(game, dt); processEvents(); syncGame(dt); updateHud(dt); updateWeather(dt);
      if (Coop.ended()) onDeath();
    } else if (state === "dead") {
      stepGame(dt, {}); processEvents(); syncGame(dt); updateHud(dt); updateWeather(dt);
    } else if (state === "menu") menuTick(dt);
    {                                                            // braços/arma iguais aos de FOV 90 em 16:9 (0,5625 = tan(45°)/(16/9))
      const th = Math.tan((S.fov * Math.PI) / 360), T = th / camera.aspect;
      if (camera.aspect >= 16 / 9 - 1e-3) { const k = T / 0.5625; vmFov.matrix.set(k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); }
      else {                                                       // tela mais estreita (4:3, 5:4, 16:10, celular em pé)
        const k = Math.sqrt(th * T / 0.5625), cz = (T - 0.5625 * k) * (1 - adsT);   // tamanho entre "pela largura" e "pela altura"; sem mirar encosta embaixo, mirando fica centralizada (mira no meio da tela)
        vmFov.matrix.set(k, 0, 0, 0, 0, k, cz, 0, 0, 0, 1, 0, 0, 0, 0, 1);
      }
      vmFov.matrixWorldNeedsUpdate = true;
    }
    let hid = null;                                              // finalização em 3ª pessoa: esconde braços/arma presos à câmera
    if (Gore.busy()) { hid = []; for (const c of camera.children) if ((!c.isLight || c.isSpotLight) && c.visible) { c.visible = false; hid.push(c); } }
    $("stage").classList.toggle("cine", !!hid);
    renderer.render(scene, camera);
    if (hid) for (const c of hid) c.visible = true;
    if (state === "menu" && ui.tab === "arsenal" && pvRenderer) { pvPivot.rotation.y += dt * 0.7; pvRenderer.render(pvScene, pvCam); }
  }

  // co-op: aba em segundo plano não recebe quadros; um timer de Worker mantém o mundo do anfitrião rodando
  let bgLast = performance.now();
  function bgTick() {
    const now = performance.now(), dt = Math.min((now - bgLast) / 1000, 0.1); bgLast = now;
    if (!document.hidden || !Coop.active() || (state !== "run" && state !== "pause")) return;
    last = now; stepGame(dt, {}); Coop.afterUpdate(game, dt); processEvents();
    if (Coop.ended()) onDeath();
  }
  try {
    const bgw = new Worker(URL.createObjectURL(new Blob(["setInterval(function(){postMessage(0)},50)"], { type: "text/javascript" })));
    bgw.onmessage = bgTick;
  } catch (e) {}

  // ---------------- atualizações ----------------
  // Novidades: aparece uma vez quando a versão sobe (site, .exe e APK).
  // Com o jogo aberto, confere se saiu versão nova: avisa para atualizar e marca a versão como antiga (o online fica bloqueado até atualizar).
  const UPD_HOST = "https://arena-zumbi.playes.workers.dev/";
  (function () {
    if (typeof GAME_VERSION === "undefined") return;
    const KEY = "arena-zumbi-ver";
    let seen = 0; try { seen = Number(localStorage.getItem(KEY)) || 0; } catch (e) {}
    const show = (title, notes, btn, fn, hint) => {
      notes = (notes && notes[I18N.get()]) || notes;                       // novidades no idioma do jogador (CHANGELOG.en.md / .es.md)
      const o = $("upd"); if (!o) return;
      $("updTitle").textContent = title;
      $("updBody").innerHTML = "<b>" + String(notes.t || "").replace(/[<>&]/g, "") + "</b>" + (notes.b || []).map((l) => "<div>• " + String(l).replace(/[<>&`*]/g, "") + "</div>").join("");
      if (hint) { const h = document.createElement("p"); h.className = "upd-hint"; h.textContent = hint; $("updBody").appendChild(h); }
      $("updOk").textContent = btn; $("updOk").onclick = () => { o.hidden = true; if (fn) fn(); };
      o.hidden = false;
    };
    if (seen && GAME_VERSION > seen) setTimeout(() => show("Jogo atualizado!", GAME_NOTES || {}, "OK"), 900);
    try { localStorage.setItem(KEY, String(GAME_VERSION)); } catch (e) {}
    if (/^https?:$/.test(location.protocol) && /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname)) return;   // teste local
    const web = /^https?:$/.test(location.protocol);                      // site: recarrega; APK/.exe: baixam a versão nova ao abrir
    let warned = 0;
    const check = () => {
      fetch(UPD_HOST + "version.json?t=" + Date.now(), { cache: "no-store" }).then((r) => r.json()).then((j) => {
        if (!(j && j.v > GAME_VERSION)) return;
        window.__azOutdated = true;                                        // online bloqueado até atualizar (o servidor também recusa)
        if (state !== "menu" || warned === j.v) return;
        warned = j.v;
        if (web) show("Nova versão disponível", j.notes || {}, "Atualizar agora", () => location.reload());
        else show("Nova versão disponível", j.notes || {}, "OK", null, "Feche e abra o jogo para atualizar.");
      }).catch(() => {});
    };
    setTimeout(check, 4000); setInterval(check, 5 * 60 * 1000);
  })();

  // ---------------- início ----------------
  if (window.AZ_DEV) window.__arena = {   // atalho de depuração: só no app de desenvolvedor (no jogo publicado deixava mexer na partida pelo console)
    get game() { return game; }, get state() { return state; }, S, startGame, toMenu, TS, touchOn, get pvPivot() { return pvPivot; }, showTab, renderArsenal, ui, DevMode, camera, renderer };
  hfov = 70;
  Coop.bindUI(); renderBinds();
  menuGame = makeMenuGame();
  resize(); applyQuality(); applyEnv(); applySound(); applyTouchUI(); $("fps").hidden = !S.showFps; renderAll(); showTab("mission");
  requestAnimationFrame(frame);

  // ---------------- tela de carregamento ----------------
  // monta tudo e compila os gráficos antes do menu: nada trava na hora de puxar a faca, a cura, o fogo, a lanterna ou trocar de arma
  (async function bootPreload() {
    const boot = $("boot"); if (!boot) return;
    let done = false;
    const finish = () => { if (done) return; done = true; boot.classList.add("out"); setTimeout(() => { boot.hidden = true; }, 400); };
    setTimeout(finish, 45000);                                       // nunca prende o jogador no carregamento
    const steps = [
      ["Preparando as armas", () => { for (const id of WEAPON_ORDER) viewGun(L.buildSlot({ id, a: Object.assign({}, attOf(id)) }).cfg); setViewGun(L.buildSlot(loadoutSel()[0])); }],
      ["Preparando a faca e as poções", () => { PotFX.ensureLights(); KnifeVM.prebuild(); PotVM.prebuild(); }],
      ["Montando a vila italiana", () => { ensureItalia(); }],
      ["Compilando os gráficos", () => { useMap("italia"); warmVM("arena"); renderer.render(scene, camera); }],   // sem as luzes das poções: elas só acendem (e compilam) ao entrar na Infecção
      ["Montando o mapa grande", () => { useMap("grande"); renderer.render(scene, camera); }],
      ["Compilando os gráficos", () => { useMap("arena"); warmVM("arena"); renderer.render(scene, camera); }],
    ];
    const wait = () => new Promise((r) => setTimeout(r, 40));
    for (let i = 0; i < steps.length; i++) {
      const pc = Math.round((i / steps.length) * 100) + "%";
      $("bootMsg").textContent = steps[i][0] + "…"; $("bootPct").textContent = pc; $("bootBar").style.width = pc;
      await wait();
      try { steps[i][1](); } catch (e) { console.warn("preload", steps[i][0], e); }
    }
    $("bootPct").textContent = "100%"; $("bootBar").style.width = "100%"; $("bootMsg").textContent = "Pronto!";
    await wait(); finish();
  })();

  // ---------------- versão anterior do app: aviso de mudança no serviço + baixar a nova ----------------
  // APK novo expõe AZ.appBuild() (≥ 5, chave nova); .exe novo abre o jogo com ?appv=2. Os antigos não têm isso.
  (function appUpdate() {
    const NEW_URL = "https://machine-gamesdev.itch.io/arena-zumbi";          // página do jogo no itch.io (downloads de Android e Windows)
    let kind = null;
    try {
      if (window.AZ && window.AZ.openUrl) { const b = window.AZ.appBuild ? Number(window.AZ.appBuild()) : 0; if (!(b >= 5)) kind = "apk"; }
      else if (/Electron\//.test(navigator.userAgent)) { const v = Number(new URLSearchParams(location.search).get("appv")) || 0; if (v < 2) kind = "exe"; }
    } catch (e) {}
    const box = $("appUpd"); if (!kind || !box) return;
    if (kind === "apk") {
      $("auTxt").textContent = "O Arena Zumbi mudou de serviço. Baixe a nova versão do app para Android para continuar jogando com todas as novidades.";
      $("auTip").textContent = "Entre na sua conta antes de instalar para manter seu progresso. Se o celular pedir, remova este app antes de instalar o novo.";
    } else {
      $("auTxt").textContent = "O Arena Zumbi mudou de serviço. Baixe a nova versão para Windows para continuar jogando com todas as novidades.";
      $("auTip").textContent = "Seu progresso continua salvo: é só abrir a versão nova.";
    }
    const open = (u) => { try { if (window.AZ && window.AZ.openUrl) { window.AZ.openUrl(u); return; } } catch (e) {} try { window.open(u, "_blank", "noopener"); } catch (e) {} };
    $("auGo").onclick = () => open(NEW_URL);
    $("auLater").onclick = () => { box.hidden = true; };
    const show = () => { box.hidden = false; };
    const boot = $("boot");
    if (boot && !boot.hidden) { const mo = new MutationObserver(() => { if (boot.hidden) { mo.disconnect(); show(); } }); mo.observe(boot, { attributes: true, attributeFilter: ["hidden"] }); setTimeout(show, 47000); }
    else show();
  })();
})();
