  // ======================================================================
  //  MODO PRÉDIO: visão 3D do andar (paredes, portas, móveis, armários, escadas, elevador, terraço e helicóptero)
  //  Escuro de propósito: luzes de emergência, máquinas acesas, placas de saída e a sua lanterna.
  //  Usa o mesmo número de luzes da arena (trocar a quantidade de luzes recompila os shaders e trava).
  // ======================================================================
  const TowerView = (function () {
    const root = new THREE.Group(); root.visible = false; scene.add(root);
    const H = 3.0;                                                       // pé-direito
    let chunks = [], floorG = null, builtKey = "", spots = [], lights = [], lockers = [], items = [], heli = null, flyers = [], flareV = [], P = null, assignT = 0, tt = 0, winCam = null;
    const lam = (o) => new THREE.MeshLambertMaterial(o), bas = (o) => new THREE.MeshBasicMaterial(o);
    // luz calculada ponto a ponto: o facho da lanterna desenha a mancha de luz no meio da parede e do chão
    // (no Lambert a luz só é calculada nos cantos: parede grande com o facho no meio ficava toda preta)
    const ph = (o, sp, sh) => new THREE.MeshPhongMaterial(Object.assign({ specular: sp || 0x0b0b0b, shininess: sh || 6 }, o));
    let MT = null, dust = null;
    function ensureDust() {                                                  // poeira flutuando em volta da câmera (brilha no facho da lanterna)
      if (dust) return dust;
      const n = 900, pos = new Float32Array(n * 3), r = wdR(5); for (let i = 0; i < n * 3; i++) pos[i] = (r() - 0.5) * 9;
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xc8d2e0, size: 0.014, transparent: true, opacity: 0.6, depthWrite: false, sizeAttenuation: true }));
      dust.frustumCulled = false; root.add(dust); return dust;
    }
    // ---------- texturas (desenhadas em canvas, uma vez) ----------
    function grime(x, S, r, n, a) { for (let i = 0; i < n; i++) wdBlot(x, S, S, r() * S, r() * S, 8 + r() * S * 0.18, [20, 16, 12], a * (0.4 + r() * 0.6), true); }
    function tilesTex(S, n, base, line, seed, a) {
      const [c, x] = wdCv(S, S), r = wdR(seed); x.fillStyle = base; x.fillRect(0, 0, S, S);
      const t = S / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = (r() - 0.5) * 14; x.fillStyle = "rgba(" + (v > 0 ? "255,255,255," : "0,0,0,") + Math.abs(v) / 100 + ")"; x.fillRect(i * t, j * t, t, t); }
      x.strokeStyle = line; x.lineWidth = 2; for (let k = 0; k <= n; k++) { x.beginPath(); x.moveTo(k * t, 0); x.lineTo(k * t, S); x.stroke(); x.beginPath(); x.moveTo(0, k * t); x.lineTo(S, k * t); x.stroke(); }
      grime(x, S, r, 10, a || 0.18); return wdTex(c);
    }
    function carpetTex(seed, rgb) {
      const S = 256, [c, x] = wdCv(S, S), r = wdR(seed); x.fillStyle = wdRgba(rgb[0], rgb[1], rgb[2], 1); x.fillRect(0, 0, S, S);
      for (let i = 0; i < 9000; i++) { const v = (r() - 0.5) * 40; x.fillStyle = wdRgba(rgb[0] + v, rgb[1] + v, rgb[2] + v, 0.5); x.fillRect(r() * S, r() * S, 1.5, 1.5); }
      grime(x, S, r, 8, 0.22); return wdTex(c);
    }
    function plasterTex(seed, rgb) {                                       // parede pintada, rodapé escuro, sujeira escorrida e algum sangue
      const S = 256, [c, x] = wdCv(S, S), r = wdR(seed); x.fillStyle = wdRgba(rgb[0], rgb[1], rgb[2], 1); x.fillRect(0, 0, S, S);
      for (let i = 0; i < 3000; i++) { const v = (r() - 0.5) * 18; x.fillStyle = wdRgba(rgb[0] + v, rgb[1] + v, rgb[2] + v, 0.35); x.fillRect(r() * S, r() * S, 2, 2); }
      for (let i = 0; i < 26; i++) { const px = r() * S, l = 20 + r() * 120, g = x.createLinearGradient(0, S * 0.1, 0, S * 0.1 + l); g.addColorStop(0, "rgba(40,30,20,0.25)"); g.addColorStop(1, "rgba(40,30,20,0)"); x.fillStyle = g; x.fillRect(px, S * 0.1, 2 + r() * 4, l); }
      if (seed % 3 === 0) for (let i = 0; i < 18; i++) { x.fillStyle = "rgba(90,8,8," + (0.3 + r() * 0.4) + ")"; x.beginPath(); x.arc(S * 0.3 + r() * 60, S * 0.55 + r() * 50, 1 + r() * 7, 0, 6.3); x.fill(); }
      x.fillStyle = "#1d1b19"; x.fillRect(0, S - 10, S, 10);                 // rodapé (a textura vai de 0 a 3 m na altura)
      return wdTex(c);
    }
    // parede de prédio abandonado (estilo hospital): barra de baixo pintada escura, parte de cima clara e encardida,
    // tinta descascando (aparece o reboco), umidade escorrendo do teto, mofo perto do chão e dos cantos, rachaduras e marcas de mão.
    // 512 x 256 = 6 m x 3 m (repete pouco)
    function asylumTex(seed, up, low) {
      const W = 512, S = 256, [c, x] = wdCv(W, S), r = wdR(seed), band = S * 0.62;
      x.fillStyle = wdRgba(up[0], up[1], up[2], 1); x.fillRect(0, 0, W, band);
      x.fillStyle = wdRgba(low[0], low[1], low[2], 1); x.fillRect(0, band, W, S - band);
      x.fillStyle = "rgba(20,24,26,0.8)"; x.fillRect(0, band - 3, W, 4);                          // friso entre as duas cores
      for (let i = 0; i < 70; i++) wdBlot(x, W, S, r() * W, r() * S, 14 + r() * 60, r() < 0.6 ? [0, 0, 0] : [255, 255, 255], 0.03 + r() * 0.06, true);
      for (let i = 0; i < 9000; i++) { const v = (r() - 0.5) * 30; x.fillStyle = "rgba(" + (v > 0 ? "255,255,255," : "0,0,0,") + (Math.abs(v) / 120).toFixed(3) + ")"; x.fillRect(r() * W, r() * S, 1 + (r() < 0.2), 1); }
      // umidade escorrendo do teto (faixas marrons com marca de onde a água parou)
      for (let i = 0; i < 18; i++) {
        const px = r() * W, wd = 6 + r() * 26, l = 30 + r() * (S * 0.8), g = x.createLinearGradient(0, 0, 0, l);
        g.addColorStop(0, "rgba(58,46,30,0.55)"); g.addColorStop(0.7, "rgba(58,46,30,0.25)"); g.addColorStop(1, "rgba(58,46,30,0)");
        x.fillStyle = g; x.beginPath(); x.moveTo(px, 0); x.lineTo(px + wd, 0); x.lineTo(px + wd * 0.6 + (r() - 0.5) * 6, l); x.lineTo(px + wd * 0.3, l); x.fill();
        x.strokeStyle = "rgba(40,30,18,0.35)"; x.lineWidth = 1; x.beginPath(); x.ellipse(px + wd / 2, l * 0.7, wd * 0.6, 3, 0, 0, Math.PI); x.stroke();
      }
      // tinta descascando: manchas irregulares com o reboco por baixo, borda escura e lascas claras
      for (let i = 0; i < 24; i++) {
        const cx = r() * W, cy = r() < 0.5 ? r() * band * 0.9 : band + r() * (S - band) * 0.8, rad = 4 + r() * 18, n = 9 + Math.floor(r() * 6);
        x.beginPath();
        for (let k = 0; k <= n; k++) { const a = (k / n) * 6.283, rr = rad * (0.55 + r() * 0.6); k ? x.lineTo(cx + Math.cos(a) * rr * 1.3, cy + Math.sin(a) * rr * 0.8) : x.moveTo(cx + Math.cos(a) * rr * 1.3, cy + Math.sin(a) * rr * 0.8); }
        x.closePath(); x.fillStyle = "rgba(96,94,88,0.7)"; x.fill(); x.strokeStyle = "rgba(20,20,18,0.4)"; x.lineWidth = 1; x.stroke();
        for (let k = 0; k < 20; k++) { x.fillStyle = r() < 0.5 ? "rgba(70,66,60,0.45)" : "rgba(140,136,128,0.3)"; x.fillRect(cx + (r() - 0.5) * rad * 2.4, cy + (r() - 0.5) * rad * 1.4, 1.2, 1.2); }
        for (let k = 0; k < 3; k++) { x.fillStyle = wdRgba(up[0] + 14, up[1] + 14, up[2] + 12, 0.5); x.fillRect(cx + (r() - 0.5) * rad * 2.6, cy + (r() - 0.5) * rad * 1.6, 2 + r() * 4, 1 + r() * 2); }   // lascas soltas
      }
      // mofo: pontinhos escuros em cachos perto do chão e do teto
      for (let i = 0; i < 14; i++) { const cx = r() * W, cy = r() < 0.6 ? S - r() * 50 : r() * 40; for (let k = 0; k < 90; k++) { const a = r() * 6.28, d = r() * r() * 30; x.fillStyle = "rgba(18,24,16," + (0.2 + r() * 0.5).toFixed(2) + ")"; x.fillRect(cx + Math.cos(a) * d * 1.6, cy + Math.sin(a) * d, 1 + r() * 2, 1 + r() * 2); } }
      // sujeira mais forte perto do chão
      { const g = x.createLinearGradient(0, S * 0.75, 0, S); g.addColorStop(0, "rgba(10,10,8,0)"); g.addColorStop(1, "rgba(10,10,8,0.6)"); x.fillStyle = g; x.fillRect(0, S * 0.75, W, S * 0.25); }
      for (let i = 0; i < 7; i++) wdCrack(x, r, r() * W, r() * S, 40 + r() * 90, 0.6 + r() * 0.8, "rgba(12,12,12,0.6)");
      // arranhões finos
      for (let i = 0; i < 30; i++) { const px = r() * W, py = band * 0.3 + r() * S * 0.6, a = -1.2 + r() * 0.5; x.strokeStyle = "rgba(200,196,186,0.18)"; x.lineWidth = 0.8; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 18, py + Math.sin(a) * 18); x.stroke(); }
      // marcas de mão e arrastado de sangue (em parte das paredes)
      if (seed % 2 === 0) for (let i = 0; i < 3; i++) {
        const hx = r() * W, hy = band * 0.5 + r() * band * 0.6;
        x.fillStyle = "rgba(70,8,8,0.7)"; x.beginPath(); x.ellipse(hx, hy, 7, 9, 0, 0, 6.28); x.fill();
        for (let k = 0; k < 4; k++) { x.beginPath(); x.ellipse(hx - 7 + k * 4.6, hy - 14 - (k === 1 || k === 2 ? 3 : 0), 1.8, 5, 0, 0, 6.28); x.fill(); }
        x.beginPath(); x.ellipse(hx + 9, hy - 4, 1.8, 4.5, 0.8, 0, 6.28); x.fill();
        const g = x.createLinearGradient(0, hy, 0, hy + 60); g.addColorStop(0, "rgba(60,6,6,0.55)"); g.addColorStop(1, "rgba(60,6,6,0)"); x.fillStyle = g; x.fillRect(hx - 6, hy, 12, 60);   // escorrido
      }
      x.fillStyle = "#121212"; x.fillRect(0, S - 8, W, 8);                                    // rodapé
      return wdTex(c);
    }
    // chão de prédio abandonado: ladrilho ou concreto encardido, com poeira, entulho miúdo, manchas de água e sangue seco
    function dirtyFloorTex(seed, base, tiles) {
      const S = 512, [c, x] = wdCv(S, S), r = wdR(seed); x.fillStyle = base; x.fillRect(0, 0, S, S);
      if (tiles) { const t = S / tiles; for (let j = 0; j < tiles; j++) for (let i = 0; i < tiles; i++) { const v = (r() - 0.5) * 22, miss = r() < 0.05; x.fillStyle = miss ? "rgba(20,20,20,0.75)" : "rgba(" + (v > 0 ? "255,255,255," : "0,0,0,") + (Math.abs(v) / 100).toFixed(3) + ")"; x.fillRect(i * t, j * t, t, t); if (r() < 0.15) wdCrack(x, r, i * t + r() * t, j * t + r() * t, 20 + r() * 30, 0.8, "rgba(10,10,10,0.6)"); }
        x.strokeStyle = "rgba(16,16,15,0.7)"; x.lineWidth = 2; for (let k = 0; k <= tiles; k++) { x.beginPath(); x.moveTo(k * t, 0); x.lineTo(k * t, S); x.stroke(); x.beginPath(); x.moveTo(0, k * t); x.lineTo(S, k * t); x.stroke(); } }
      for (let i = 0; i < 60; i++) wdBlot(x, S, S, r() * S, r() * S, 20 + r() * 90, r() < 0.75 ? [12, 11, 9] : [120, 116, 104], 0.05 + r() * 0.12, true);   // encardido e poeira
      for (let i = 0; i < 9; i++) wdBlot(x, S, S, r() * S, r() * S, 30 + r() * 60, [40, 34, 22], 0.18, true);                                   // água parada que secou
      for (let i = 0; i < 2600; i++) { const v = 40 + r() * 90 | 0; x.fillStyle = wdRgba(v, v - 2, v - 6, 0.5 + r() * 0.5); const sz = r() < 0.08 ? 2 + r() * 3 : 1; x.fillRect(r() * S, r() * S, sz, sz); }   // entulho miúdo
      for (let i = 0; i < 6; i++) wdCrack(x, r, r() * S, r() * S, 60 + r() * 120, 1 + r(), "rgba(8,8,8,0.6)");
      if (seed % 3 === 0) for (let i = 0; i < 2; i++) wdBlot(x, S, S, r() * S, r() * S, 14 + r() * 30, [60, 6, 6], 0.55, true);
      return wdTex(c);
    }
    function rustTex(seed, rgb) {                                           // ferro pintado, descascado e enferrujado (camas, macas, cadeira de rodas)
      const S = 128, [c, x] = wdCv(S, S), r = wdR(seed); x.fillStyle = wdRgba(rgb[0], rgb[1], rgb[2], 1); x.fillRect(0, 0, S, S);
      for (let i = 0; i < 26; i++) wdBlot(x, S, S, r() * S, r() * S, 3 + r() * 16, r() < 0.7 ? [92, 46, 20] : [40, 26, 16], 0.4 + r() * 0.4, true);
      for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.5 ? "rgba(110,56,24,0.5)" : "rgba(20,16,12,0.35)"; x.fillRect(r() * S, r() * S, 1, 1); }
      return wdTex(c);
    }
    function mattressTex(seed) {                                            // colchão listrado, encardido, com manchas de urina, mofo e sangue
      const S = 256, [c, x] = wdCv(S, S), r = wdR(seed); x.fillStyle = "#8d8a7c"; x.fillRect(0, 0, S, S);
      for (let i = 0; i < S; i += 16) { x.fillStyle = "rgba(60,74,92,0.35)"; x.fillRect(i, 0, 5, S); }
      for (let i = 0; i < 14; i++) wdBlot(x, S, S, r() * S, r() * S, 14 + r() * 50, r() < 0.5 ? [96, 78, 36] : [30, 28, 22], 0.25 + r() * 0.3, true);
      for (let i = 0; i < 2; i++) wdBlot(x, S, S, r() * S, r() * S, 12 + r() * 30, [70, 8, 8], 0.6, true);
      for (let i = 0; i < 6; i++) wdCrack(x, r, r() * S, r() * S, 20 + r() * 40, 1.5, "rgba(30,26,20,0.7)");   // rasgos
      return wdTex(c);
    }
    function sheetTex(seed) {                                               // lençol encardido com sangue escorrido
      const S = 256, [c, x] = wdCv(S, S), r = wdR(seed); x.fillStyle = "#8c8a80"; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 18; i++) wdBlot(x, S, S, r() * S, r() * S, 20 + r() * 60, [60, 58, 50], 0.12 + r() * 0.15, true);
      for (let i = 0; i < 5; i++) wdBlot(x, S, S, S * 0.3 + r() * S * 0.4, S * 0.2 + r() * S * 0.6, 10 + r() * 34, [96, 10, 10], 0.55 + r() * 0.3, true);
      for (let i = 0; i < 30; i++) { x.strokeStyle = "rgba(80,78,70,0.25)"; x.lineWidth = 1; x.beginPath(); const y0 = r() * S; x.moveTo(0, y0); x.bezierCurveTo(S * 0.3, y0 + (r() - 0.5) * 30, S * 0.7, y0 + (r() - 0.5) * 30, S, y0); x.stroke(); }   // dobras
      return wdTex(c);
    }
    function cardTex(seed) {                                                // papelão com fita e umidade
      const S = 128, [c, x] = wdCv(S, S), r = wdR(seed); x.fillStyle = "#8a6c48"; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 600; i++) { const v = (r() - 0.5) * 30; x.fillStyle = wdRgba(138 + v, 108 + v, 72 + v, 0.5); x.fillRect(r() * S, r() * S, 2, 1); }
      x.fillStyle = "rgba(190,170,130,0.55)"; x.fillRect(S * 0.42, 0, S * 0.16, S);
      for (let i = 0; i < 5; i++) wdBlot(x, S, S, r() * S, S - r() * 40, 10 + r() * 30, [40, 30, 18], 0.4, true);
      x.strokeStyle = "rgba(30,22,12,0.5)"; x.lineWidth = 2; x.strokeRect(1, 1, S - 2, S - 2);
      return wdTex(c);
    }
    function ceilTex() {
      const S = 256, [c, x] = wdCv(S, S), r = wdR(41); x.fillStyle = "#3a3a37"; x.fillRect(0, 0, S, S);
      const n = 4, t = S / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const miss = r() < 0.22; x.fillStyle = miss ? "#060607" : wdRgba(92 + r() * 16, 91 + r() * 14, 86 + r() * 12, 1); x.fillRect(i * t + 2, j * t + 2, t - 4, t - 4); if (!miss) for (let k = 0; k < 40; k++) { x.fillStyle = "rgba(30,30,30,0.3)"; x.fillRect(i * t + r() * t, j * t + r() * t, 1.5, 1.5); } }
      for (let i = 0; i < 8; i++) wdBlot(x, S, S, r() * S, r() * S, 10 + r() * 30, [60, 44, 24], 0.4, true);   // infiltração
      grime(x, S, r, 8, 0.35); return wdTex(c);
    }
    function windowTex() {                                                  // janela de fora: cidade à noite (prédios com luzes acesas)
      const W = 512, Hh = 256, [c, x] = wdCv(W, Hh), r = wdR(77);
      const g = x.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, "#070b16"); g.addColorStop(0.6, "#1a1a2e"); g.addColorStop(1, "#3a2433"); x.fillStyle = g; x.fillRect(0, 0, W, Hh);
      for (let i = 0; i < 22; i++) { const bx = r() * W, bw = 20 + r() * 60, bh = 60 + r() * 170; x.fillStyle = "#06070b"; x.fillRect(bx, Hh - bh, bw, bh); for (let yy = Hh - bh + 6; yy < Hh - 4; yy += 9) for (let xx = bx + 4; xx < bx + bw - 4; xx += 8) if (r() < 0.16) { x.fillStyle = r() < 0.7 ? "rgba(255,200,130,0.85)" : "rgba(150,200,255,0.8)"; x.fillRect(xx, yy, 3, 4); } }
      x.fillStyle = "#1b1d22"; for (let i = 0; i <= 4; i++) x.fillRect(i * W / 4 - 6, 0, 12, Hh); x.fillRect(0, 0, W, 14); x.fillRect(0, Hh * 0.55, W, 8); x.fillRect(0, Hh - 14, W, 14);
      x.fillStyle = "rgba(160,190,230,0.06)"; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(i * W / 4 + 20, 14); x.lineTo(i * W / 4 + 60, 14); x.lineTo(i * W / 4 + 10, Hh - 14); x.lineTo(i * W / 4 - 10, Hh - 14); x.fill(); }   // reflexo no vidro
      const t = wdTex(c); t.wrapT = THREE.ClampToEdgeWrapping; return t;
    }
    function lockerTex() {                                                  // porta do armário: chapa pintada com frestas de ventilação
      const W = 128, Hh = 256, [c, x] = wdCv(W, Hh), r = wdR(9); x.fillStyle = "#4f5f58"; x.fillRect(0, 0, W, Hh);
      for (let i = 0; i < 1500; i++) { const v = (r() - 0.5) * 24; x.fillStyle = wdRgba(79 + v, 95 + v, 88 + v, 0.4); x.fillRect(r() * W, r() * Hh, 2, 2); }
      for (const y0 of [20, 200]) for (let k = 0; k < 5; k++) { x.fillStyle = "#0c0e0e"; x.fillRect(30, y0 + k * 7, 68, 3); }
      x.fillStyle = "#8d9594"; x.fillRect(96, 118, 8, 26);
      for (let i = 0; i < 20; i++) wdBlot(x, W, Hh, r() * W, r() * Hh, 4 + r() * 12, [110, 60, 25], 0.35, false);
      return wdTex(c);
    }
    function signTex(txt, col, bg) {
      const [c, x] = wdCv(256, 96); x.fillStyle = bg; x.fillRect(0, 0, 256, 96); x.strokeStyle = col; x.lineWidth = 6; x.strokeRect(5, 5, 246, 86);
      x.fillStyle = col; x.font = "700 52px 'Barlow Condensed','Arial Narrow',sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, 128, 52);
      const t = new THREE.CanvasTexture(c); return t;
    }
    function bloodTex() {                                                  // poça/rastro de sangue seco (decalque no chão)
      const [c, x] = wdCv(128, 128), r = wdR(66);
      for (let i = 0; i < 26; i++) { const px = 64 + (r() - 0.5) * 70, py = 64 + (r() - 0.5) * 70, rad = 4 + r() * 22; const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, "rgba(70,6,6,0.85)"); g.addColorStop(0.7, "rgba(60,4,4,0.55)"); g.addColorStop(1, "rgba(50,4,4,0)"); x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, 6.3); x.fill(); }
      return new THREE.CanvasTexture(c);
    }
    function glowTex(rgb) { const [c, x] = wdCv(64, 64), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, wdRgba(rgb[0], rgb[1], rgb[2], 1)); g.addColorStop(0.35, wdRgba(rgb[0], rgb[1], rgb[2], 0.35)); g.addColorStop(1, wdRgba(rgb[0], rgb[1], rgb[2], 0)); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
    function mats() {
      if (MT) return MT;
      const glow = (rgb, op) => new THREE.SpriteMaterial({ map: glowTex(rgb), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: op || 0.8 });
      MT = {
        vinyl: ph({ map: dirtyFloorTex(3, "#4a4d4b", 6) }), carpet: ph({ map: dirtyFloorTex(5, "#3a3f46", 0) }), carpetR: ph({ map: dirtyFloorTex(6, "#4a3a38", 0) }),
        white: ph({ map: dirtyFloorTex(4, "#7d817f", 12) }), conc: ph({ map: dirtyFloorTex(9, "#595a57", 0) }), roof: lam({ map: wdConcreteTex(32, 92) }),
        wall: [ph({ map: asylumTex(2, [128, 132, 126], [52, 72, 70]) }), ph({ map: asylumTex(3, [120, 124, 122], [58, 62, 72]) }), ph({ map: asylumTex(4, [126, 120, 108], [66, 60, 52]) })],
        ceil: ph({ map: ceilTex(), side: THREE.DoubleSide }), win: bas({ map: windowTex(), color: 0x9aa4b8 }),
        wood: ph({ map: wdWoodTex(91, 0), color: 0xb08a62 }), woodD: ph({ map: wdWoodTex(92, 1), color: 0x6a4a32 }), frame: lam({ color: 0x2a2622 }), doorM: ph({ map: wdWoodTex(93, 1), color: 0x8a6a4a }),
        metal: lam({ color: 0x6d7378 }), metalD: lam({ color: 0x32363a }), chrome: lam({ color: 0x9aa0a6 }), black: lam({ color: 0x141518 }), fabric: lam({ color: 0x3c4352 }), fabricR: lam({ color: 0x5a3a40 }),
        sofa: lam({ color: 0x4a3a5a }), white2: lam({ color: 0xc9ccd0 }), fridge: lam({ color: 0xd8dade }), pot: lam({ color: 0x5a3a2a }), leaf: lam({ color: 0x2f5a2c }), leafD: lam({ color: 0x1f3d1e }),
        boxC: ph({ map: wdWoodTex(94, 1), color: 0xc49a62 }), paper: ph({ color: 0x7e7a6e }), rack: lam({ color: 0x1a1f2a }), board: lam({ color: 0xe6e8ea }), glassT: lam({ color: 0x1c2a30, transparent: true, opacity: 0.55 }),
        locker: ph({ map: lockerTex() }, 0x222222, 18), lockerB: ph({ color: 0x3f4c46 }, 0x1a1a1a, 14), stall: lam({ color: 0x7d8f9a }), concD: ph({ map: wdConcreteTex(33, 70) }), rail: lam({ color: 0x8a8f94 }),
        screen: bas({ color: 0x5aa8ff }), screenOff: lam({ color: 0x0b0d10 }), vend: bas({ color: 0x8fd0ff }), vendR: bas({ color: 0xff5a4a }), led: bas({ color: 0x3dff8a }), ledR: bas({ color: 0xff3b30 }),
        lamp: bas({ color: 0xe8f0ff }), lampOff: lam({ color: 0x3a3c40 }), tv: bas({ color: 0x223040 }),
        exit: bas({ map: signTex("ESCADA ↑", "#3dff8a", "#06200f") }), elevS: bas({ map: signTex("ELEVADOR", "#ffd27a", "#201806") }), downS: bas({ map: signTex("↓ DESCE", "#ff6a5a", "#200806") }), inS: bas({ map: signTex("ENTRADA", "#9fd0ff", "#061420") }),
        solar: lam({ color: 0x1d3458 }), solarF: lam({ color: 0x9aa0a6 }), water: lam({ color: 0x3f6a80 }), sky: bas({ color: 0xa8d0e8, transparent: true, opacity: 0.5 }), plant: lam({ color: 0x3a6a34 }), soil: lam({ color: 0x3a2a1a }),
        steel: lam({ color: 0xa7adb3 }), hut: lam({ map: wdConcreteTex(34, 120) }), pad: lam({ color: 0xb8952e }), padW: lam({ color: 0x7c7a74 }),
        cone: new THREE.MeshBasicMaterial({ color: 0x9fb8e8, transparent: true, opacity: 0.055, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true }),
        coneG: new THREE.MeshBasicMaterial({ color: 0x3dff8a, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
        paperF: lam({ color: 0xa8a290, side: THREE.DoubleSide }), blood: lam({ map: bloodTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        cable: lam({ color: 0x0c0c0e }),
        rust: ph({ map: rustTex(71, [120, 122, 118]) }, 0x3a3a3a, 30), rustD: ph({ map: rustTex(72, [66, 72, 78]) }, 0x333333, 30), mattress: ph({ map: mattressTex(73) }), sheet: ph({ map: sheetTex(74), side: THREE.DoubleSide }),
        card: ph({ map: cardTex(75) }), cardD: ph({ map: cardTex(76), color: 0x9a8a78 }), rubble: ph({ map: wdConcreteTex(35, 72) }), wheel: lam({ color: 0x18181a }), seatV: lam({ color: 0x2a3036 }),
        bag: lam({ color: 0xc8c8b0, transparent: true, opacity: 0.6 }), bagL: lam({ color: 0x5a1010 }), deadLeaf: lam({ color: 0x4a3a22 }), deadLeafD: lam({ color: 0x2e2416 }),
        gl: { white: glow([220, 235, 255], 0.6), green: glow([60, 255, 140], 0.7), red: glow([255, 60, 40], 0.8), blue: glow([120, 190, 255], 0.6), amber: glow([255, 200, 110], 0.7), item: glow([255, 230, 150], 0.55) },
      };
      return MT;
    }
    // ---------- desenho por blocos: o andar vira blocos de 16 m (cada um com suas malhas) ----------
    // Juntar o andar inteiro numa malha por material deixava cada malha do tamanho do andar: sempre havia um pedaço na tela,
    // então o descarte por campo de visão nunca escondia nada. Em blocos, o que está fora da tela (ou além da névoa) não é desenhado.
    const CELL = 24, FAR = 25;
    const _bs = new THREE.Sphere();
    function ChunkBatch() { this.cells = new Map(); this.big = new WdBatch(); }
    ChunkBatch.prototype.add = function (mat, geo, mtx) {
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      _bs.copy(geo.boundingSphere).applyMatrix4(mtx);
      if (_bs.radius > CELL * 0.4) { this.big.add(mat, geo, mtx); return; }          // peça comprida: parede inteira, piso de sala grande, cano
      const k = Math.floor(_bs.center.x / CELL) + ":" + Math.floor(-_bs.center.z / CELL);
      let b = this.cells.get(k); if (!b) this.cells.set(k, (b = new WdBatch())); b.add(mat, geo, mtx);
    };
    ChunkBatch.prototype.build = function (parent, cast, recv) {
      const groups = [];
      const g0 = new THREE.Group(); parent.add(g0); this.big.build(g0, cast, recv); g0.userData.always = true; groups.push(g0);
      for (const [k, b] of this.cells) {
        const g = new THREE.Group(); parent.add(g); b.build(g, cast, recv);
        const [cx, cy] = k.split(":").map(Number); g.userData.box = [cx * CELL - 1, (cx + 1) * CELL + 1, cy * CELL - 1, (cy + 1) * CELL + 1];   // x0, x1, y0, y1 (com 1 m de folga)
        groups.push(g);
      }
      return groups;
    };
    // ---------- peças ----------
    const bx = (B, m, x, y, w, d, h, z0, cu) => B.add(m, wdBoxG(w, h, d, cu || 1), wdT(x, (z0 || 0) + h / 2, -y));
    const cyl = (B, m, x, y, r1, r2, h, z0, n) => B.add(m, new THREE.CylinderGeometry(r1, r2, h, n || 12), wdT(x, (z0 || 0) + h / 2, -y));
    function furniture(B, f, rr, deco) {
      const m = mats(), k = f.k, x = f.x, y = f.y, w = f.w, d = f.d, h = f.h;
      switch (k) {
        case "mesa": case "mesa_longa": case "mesinha":
          bx(B, k === "mesinha" ? m.woodD : m.wood, x, y, w, d, 0.05, h - 0.05);
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) bx(B, m.metalD, x + sx * (w / 2 - 0.06), y + sy * (d / 2 - 0.06), 0.05, 0.05, h - 0.05, 0);
          if (k === "mesa" && rr() < 0.5) bx(B, m.paper, x + (rr() - 0.5) * w * 0.5, y + (rr() - 0.5) * d * 0.4, 0.3, 0.22, 0.02, h);
          break;
        case "mesa_redonda": cyl(B, m.wood, x, y, w / 2, w / 2, 0.05, h - 0.05, 18); cyl(B, m.metalD, x, y, 0.05, 0.05, h - 0.05, 0, 8); cyl(B, m.metalD, x, y, 0.3, 0.3, 0.03, 0, 12); break;
        case "cadeira": {
          bx(B, m.fabric, x, y, 0.48, 0.48, 0.08, 0.45); cyl(B, m.metalD, x, y, 0.03, 0.03, 0.45, 0, 6); cyl(B, m.black, x, y, 0.25, 0.25, 0.04, 0, 10);
          const dir = rr() < 0.5 ? 1 : -1; bx(B, m.fabric, x, y + dir * 0.22, 0.46, 0.06, 0.5, 0.53);
          break;
        }
        case "monitor": { const on = rr() < 0.3; bx(B, m.black, x, y, w, 0.05, 0.36, 0.86); bx(B, on ? m.screen : m.screenOff, x, y - 0.03, w * 0.9, 0.01, 0.3, 0.89); bx(B, m.black, x, y + 0.08, 0.06, 0.06, 0.12, 0.76); if (on) deco.push(["blue", x, y - 0.3, 1.05, 0.7]); break; }
        case "gaveteiro": case "arquivo": bx(B, k === "arquivo" ? m.metal : m.metalD, x, y, w, d, h, 0); for (let i = 1; i < 4; i++) bx(B, m.chrome, x, y, w * 0.3, d + 0.02, 0.03, (h * i) / 4); break;
        case "estante": {
          bx(B, m.metalD, x, y, w, d, 0.04, h - 0.04); for (let i = 0; i < 4; i++) bx(B, m.metal, x, y, w, d, 0.03, 0.15 + i * (h - 0.2) / 4);
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) bx(B, m.metalD, x + sx * (w / 2 - 0.03), y + sy * (d / 2 - 0.03), 0.04, 0.04, h, 0);
          for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (rr() < 0.6) { const ww = 0.25 + rr() * 0.3; const along = w > d; bx(B, rr() < 0.4 ? m.card : rr() < 0.6 ? m.cardD : m.paper, x + (along ? (j - 1) * w / 3 : 0), y + (along ? 0 : (j - 1) * d / 3), along ? ww : d * 0.8, along ? d * 0.8 : ww, 0.25, 0.18 + i * (h - 0.2) / 4); }
          break;
        }
        case "rack": bx(B, m.rack, x, y, w, d, h, 0); for (let i = 0; i < 10; i++) { const sx = w > d ? (rr() - 0.5) * w * 0.8 : (d > w ? 0 : 0), sy = w > d ? 0 : (rr() - 0.5) * d * 0.8; bx(B, rr() < 0.75 ? m.led : m.ledR, x + sx + (w > d ? 0 : (rr() < 0.5 ? -1 : 1) * (w / 2 + 0.005)), y + sy + (w > d ? (rr() < 0.5 ? -1 : 1) * (d / 2 + 0.005) : 0), 0.03, 0.03, 0.02, 0.3 + rr() * 1.6); } deco.push(["green", x, y, 1.0, 0.25]); break;
        case "caixas": {                                                                                       // pilha de caixas de papelão, meio tortas
          let z = 0; const n = 1 + Math.floor(rr() * 3);
          for (let i = 0; i < n; i++) { const sw = w * (1 - i * 0.12) * (0.85 + rr() * 0.15), sd = d * (1 - i * 0.12) * (0.85 + rr() * 0.15), sh = 0.3 + rr() * 0.25; B.add(rr() < 0.5 ? m.card : m.cardD, wdBoxG(sw, sh, sd, 0.6), wdT(x + (rr() - 0.5) * 0.08, z + sh / 2, -(y + (rr() - 0.5) * 0.08), 0, (rr() - 0.5) * 0.35, 0)); z += sh; if (z > h) break; }
          if (rr() < 0.35) B.add(m.card, wdBoxG(w * 0.7, 0.32, d * 0.7, 0.6), wdT(x + w * 0.5, 0.16, -(y - d * 0.2), 0, rr(), 0.25));   // uma caída do lado
          break;
        }
        case "sofa": { bx(B, m.sofa, x, y, w, d, 0.42, 0); const along = w > d; bx(B, m.sofa, along ? x : x + (rr() < 0.5 ? -1 : 1) * (w / 2 - 0.1), along ? y + (rr() < 0.5 ? -1 : 1) * (d / 2 - 0.1) : y, along ? w : 0.2, along ? 0.2 : d, 0.45, 0.42); break; }
        case "tv": bx(B, m.black, x, y, w, d, 0.85, 0.55); bx(B, m.tv, x, y, w * 0.92, d + 0.01, 0.75, 0.6); break;
        case "balcao": bx(B, m.white2, x, y, w, d, h - 0.04, 0); bx(B, m.metalD, x, y, w, d, 0.04, h - 0.04); break;
        case "geladeira": bx(B, m.fridge, x, y, w, d, h, 0); bx(B, m.chrome, x + w * 0.35, y, 0.03, d + 0.03, 0.5, 1.0); break;
        case "box": bx(B, m.stall, x, y, w, d, h, 0.15, 2); break;
        case "pia": bx(B, m.white2, x, y, w, d, 0.15, 0.75); cyl(B, m.white2, x, y, 0.08, 0.1, 0.75, 0, 8); bx(B, m.chrome, x, y, 0.04, 0.04, 0.2, 0.9); break;
        case "planta": cyl(B, m.pot, x, y, 0.25, 0.2, 0.45, 0, 10); for (let i = 0; i < 4; i++) B.add(i % 2 ? m.deadLeaf : m.deadLeafD, new THREE.IcosahedronGeometry(0.14 + rr() * 0.08, 0), wdT(x + (rr() - 0.5) * 0.35, 0.45 + rr() * 0.35, -(y + (rr() - 0.5) * 0.35), rr() * 3, rr() * 3, 0, 1, 0.5, 1)); cyl(B, m.deadLeafD, x, y, 0.012, 0.018, 0.5, 0.45, 5); break;   // planta morta
        case "banco": bx(B, m.wood, x, y, w, d, 0.06, 0.4); for (const s of [-1, 1]) { const along = w > d; bx(B, m.metalD, along ? x + s * (w / 2 - 0.15) : x, along ? y : y + s * (d / 2 - 0.15), along ? 0.05 : d, along ? d : 0.05, 0.4, 0); } break;
        case "maquina": bx(B, m.vendR, x, y, w, d, h, 0); { const along = w > d, s = rr() < 0.5 ? -1 : 1; bx(B, m.vend, along ? x : x + s * (w / 2 + 0.005), along ? y + s * (d / 2 + 0.005) : y, along ? w * 0.7 : 0.01, along ? 0.01 : d * 0.7, h * 0.65, h * 0.25); } deco.push(["blue", x, y, 1.5, 0.9]); break;
        case "lixeira": cyl(B, m.metalD, x, y, 0.22, 0.18, h, 0, 10); break;
        case "quadro": bx(B, m.board, x, y, w, Math.max(0.03, d * 0.3), 1.0, 0.9); break;
        case "ar": bx(B, m.steel, x, y, w, d, h, 0); cyl(B, m.metalD, x, y, w * 0.38, w * 0.38, 0.02, h, 16); break;
        case "caixa_dagua": cyl(B, m.water, x, y, w / 2, w / 2, h - 0.6, 0.6, 20); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(B, m.metalD, x + a * w * 0.3, y + b * w * 0.3, 0.1, 0.1, 0.6, 0); break;
        case "claraboia": bx(B, m.metalD, x, y, w, d, 0.3, 0); B.add(m.sky, new THREE.CylinderGeometry(0.01, Math.min(w, d) * 0.7, 0.35, 4, 1), wdT(x, 0.47, -y, 0, Math.PI / 4, 0, w / Math.min(w, d), 1, d / Math.min(w, d))); break;
        case "antena": cyl(B, m.steel, x, y, 0.06, 0.12, h, 0, 8); for (let i = 1; i < 4; i++) bx(B, m.steel, x, y, 1.2 - i * 0.25, 0.04, 0.04, h * i / 4); deco.push(["red", x, y, h + 0.1, 0.9, "blink"]); break;
        case "jardineira": bx(B, m.hut, x, y, w, d, 0.55, 0); bx(B, m.soil, x, y, w - 0.1, d - 0.1, 0.02, 0.55); for (let i = 0; i < 3; i++) B.add(m.plant, new THREE.IcosahedronGeometry(0.28, 0), wdT(x + (w > d ? (i - 1) * w / 3 : 0), 0.75, -(y + (w > d ? 0 : (i - 1) * d / 3)), rr() * 3, rr() * 3, 0)); break;
        case "solar": { const g = new THREE.BoxGeometry(w, 0.06, d); B.add(m.solar, g, wdT(x, 0.7, -y, -0.35, 0, 0)); bx(B, m.solarF, x, y + d * 0.35, 0.06, 0.06, 0.5, 0); bx(B, m.solarF, x, y - d * 0.35, 0.06, 0.06, 0.9, 0); break; }
        case "cama": case "maca": {
          // ao longo do lado maior; u = comprimento, v = largura
          const ay = d > w, L = ay ? d : w, Wd = ay ? w : d, gur = k === "maca";
          const P2 = (u, v) => (ay ? [x + v, y + u] : [x + u, y + v]);
          const bl = (mt, u, v, lu, lv, hh, z0) => { const q = P2(u, v); bx(B, mt, q[0], q[1], ay ? lv : lu, ay ? lu : lv, hh, z0); };
          const top = gur ? 0.82 : 0.52, fr = gur ? m.rustD : m.rust;
          for (const su of [-1, 1]) for (const sv of [-1, 1]) {
            bl(fr, su * (L / 2 - 0.05), sv * (Wd / 2 - 0.04), 0.035, 0.035, top, gur ? 0.1 : 0);
            if (gur) { const q = P2(su * (L / 2 - 0.05), sv * (Wd / 2 - 0.04)); cyl(B, m.wheel, q[0], q[1], 0.05, 0.05, 0.05, 0.03, 8); }
          }
          for (const sv of [-1, 1]) bl(fr, 0, sv * (Wd / 2 - 0.04), L - 0.06, 0.03, 0.03, top - 0.03);           // longarinas
          if (!gur) {
            for (const [su, hh] of [[-1, 1.05], [1, 0.82]]) {                                                // cabeceira e pé de grade
              const u = su * (L / 2 - 0.05);
              for (const sv of [-1, 1]) bl(fr, u, sv * (Wd / 2 - 0.04), 0.04, 0.04, hh, 0);
              bl(fr, u, 0, 0.035, Wd - 0.04, 0.035, hh - 0.035); bl(fr, u, 0, 0.03, Wd - 0.04, 0.03, top + 0.06);
              for (let i = 1; i < 6; i++) bl(fr, u, -Wd / 2 + (Wd * i) / 6, 0.018, 0.018, hh - top - 0.1, top + 0.08);
            }
          } else for (const sv of [-1, 1]) { bl(fr, 0, sv * (Wd / 2 + 0.02), L * 0.6, 0.025, 0.025, top + 0.22); for (const u of [-0.3, 0.3]) bl(fr, u * L, sv * (Wd / 2 + 0.02), 0.02, 0.02, 0.22, top); }   // grades laterais da maca
          bl(fr, 0, 0, L - 0.1, Wd - 0.08, 0.04, top - 0.08);                                                // estrado
          const roll = rr();
          if (gur || roll < 0.65) {                                                                           // colchão (às vezes torto e caído para o lado)
            const tilt = !gur && roll < 0.15, q = P2((rr() - 0.5) * 0.15, tilt ? Wd * 0.3 : 0);
            B.add(m.mattress, wdBoxG(ay ? Wd - 0.1 : L - 0.12, gur ? 0.07 : 0.15, ay ? L - 0.12 : Wd - 0.1, 0.9), wdT(q[0], top + 0.04, -q[1], ay ? 0 : (tilt ? 0.35 : 0), 0, ay ? (tilt ? -0.35 : 0) : 0));
            if (!gur && rr() < 0.5) { const pq = P2(-L / 2 + 0.3, 0); bx(B, m.sheet, pq[0], pq[1], ay ? Wd * 0.55 : 0.3, ay ? 0.3 : Wd * 0.55, 0.1, top + 0.15); }   // travesseiro
          } else for (let i = 0; i < 9; i++) bl(fr, -L / 2 + 0.15 + (i * (L - 0.3)) / 8, 0, 0.015, Wd - 0.12, 0.012, top - 0.02);   // só as molas
          if (rr() < (gur ? 0.45 : 0.18)) {                                                                   // corpo coberto pelo lençol
            const zt = top + (gur ? 0.07 : 0.15);
            const blob = (u, v, a, b, c2) => { const q = P2(u, v); B.add(m.sheet, new THREE.SphereGeometry(1, 10, 7), wdT(q[0], zt + c2 * 0.5, -q[1], 0, ay ? 0 : Math.PI / 2, 0, b, c2, a)); };
            blob(-L * 0.36, 0, 0.12, 0.1, 0.1); blob(-L * 0.08, 0, 0.36, 0.2, 0.12); blob(L * 0.24, 0.07, 0.3, 0.09, 0.07); blob(L * 0.24, -0.07, 0.3, 0.09, 0.07); blob(L * 0.42, 0, 0.07, 0.17, 0.1);
            const q = P2(0, 0); B.add(m.sheet, wdPlaneG(ay ? Wd + 0.1 : L * 0.95, ay ? L * 0.95 : Wd + 0.1, 1, 1), wdT(q[0], zt + 0.06, -q[1], -Math.PI / 2, 0, 0));
            for (const sv of [-1, 1]) { const q2 = P2(0, sv * (Wd / 2 + 0.05)); B.add(m.sheet, wdPlaneG(L * 0.9, 0.3, 1, 1), wdT(q2[0], zt - 0.1, -q2[1], 0, ay ? Math.PI / 2 : 0, 0)); }   // lençol caindo dos lados
          }
          break;
        }
        case "cadeira_rodas": {
          const ay = rr() < 0.5, f = rr() < 0.5 ? 1 : -1;                                                     // para que lado está virada
          const P2 = (u, v) => (ay ? [x + v, y + u * f] : [x + u * f, y + v]);
          const bl = (mt, u, v, lu, lv, hh, z0) => { const q = P2(u, v); bx(B, mt, q[0], q[1], ay ? lv : lu, ay ? lu : lv, hh, z0); };
          bl(m.seatV, 0, 0, 0.44, 0.44, 0.05, 0.48); bl(m.seatV, -0.24, 0, 0.04, 0.44, 0.42, 0.55);              // assento e encosto
          for (const sv of [-1, 1]) {
            const q = P2(-0.08, sv * 0.27); B.add(m.wheel, new THREE.TorusGeometry(0.29, 0.025, 6, 22), wdT(q[0], 0.31, -q[1], 0, ay ? Math.PI / 2 : 0, 0));   // rodas grandes
            B.add(m.rustD, new THREE.TorusGeometry(0.25, 0.008, 4, 20), wdT(q[0], 0.31, -q[1], 0, ay ? Math.PI / 2 : 0, 0));
            bl(m.rustD, 0.2, sv * 0.2, 0.03, 0.03, 0.4, 0.08); const c2 = P2(0.22, sv * 0.2); cyl(B, m.wheel, c2[0], c2[1], 0.05, 0.05, 0.04, 0.02, 8);   // rodinha da frente
            bl(m.rustD, 0, sv * 0.24, 0.4, 0.03, 0.03, 0.72); bl(m.rustD, -0.24, sv * 0.22, 0.03, 0.03, 0.55, 0.5);  // braço e pegador
          }
          break;
        }
        case "soro": {
          bx(B, m.rustD, x, y, 0.5, 0.04, 0.04, 0.05); bx(B, m.rustD, x, y, 0.04, 0.5, 0.04, 0.05); cyl(B, m.rust, x, y, 0.014, 0.014, 1.9, 0.05, 6);
          bx(B, m.rust, x, y, 0.3, 0.015, 0.015, 1.9);
          bx(B, rr() < 0.5 ? m.bag : m.bagL, x + 0.12, y, 0.1, 0.04, 0.18, 1.66); bx(B, m.cable, x + 0.12, y, 0.008, 0.008, 0.9, 0.78);   // bolsa e mangueira
          break;
        }
        case "entulho": {                                                                                       // monte de concreto quebrado e ferragem
          const n = 7 + Math.floor(rr() * 6);
          for (let i = 0; i < n; i++) { const rad = 0.08 + rr() * 0.18; B.add(m.rubble, new THREE.DodecahedronGeometry(rad, 0), wdT(x + (rr() - 0.5) * w * 0.8, rad * 0.6, -(y + (rr() - 0.5) * d * 0.8), rr() * 3, rr() * 3, rr() * 3, 1, 0.6 + rr() * 0.5, 1)); }
          for (let i = 0; i < 3; i++) B.add(m.rust, new THREE.CylinderGeometry(0.008, 0.008, 0.6 + rr() * 0.6, 5), wdT(x + (rr() - 0.5) * w * 0.6, 0.25, -(y + (rr() - 0.5) * d * 0.6), (rr() - 0.5) * 2.4, 0, (rr() - 0.5) * 2.4));
          B.add(m.ceil, new THREE.BoxGeometry(0.6, 0.02, 0.6), wdT(x, 0.18, -y, (rr() - 0.5) * 0.9, rr() * 3, (rr() - 0.5) * 0.9));   // placa do forro caída
          break;
        }
        case "cadeira_caida": {                                                                                // cadeira tombada de lado
          const a = rr() * 6.28;
          B.add(m.fabric, new THREE.BoxGeometry(0.46, 0.06, 0.46), wdT(x, 0.25, -y, 0, a, Math.PI / 2));
          B.add(m.fabric, new THREE.BoxGeometry(0.06, 0.48, 0.46), wdT(x + Math.cos(a) * 0.25, 0.04, -(y - Math.sin(a) * 0.25), 0, a, Math.PI / 2));
          B.add(m.metalD, new THREE.CylinderGeometry(0.025, 0.025, 0.45, 6), wdT(x - Math.cos(a) * 0.2, 0.25, -(y + Math.sin(a) * 0.2), 0, a, 0));
          break;
        }
        default: bx(B, m.metalD, x, y, w, d, h, 0);
      }
    }
    // ---------- armário grande (dá para entrar) ----------
    function lockerView(g, l, f) {
      const m = mats(), grp = new THREE.Group(); grp.position.set(l.x, 0, -l.y); grp.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][l.face] + Math.PI; g.add(grp);
      // no grupo: frente para +z local (depois da rotação, aponta para FACE[l.face])
      const W = 1.4, D = 0.7, Hh = 2.1;
      // corpo: o modelo 3D "armario" (src/propmdl.js) se existir, esticado para a mesma caixa; senão a caixa feita por código.
      // As portas continuam por código (abrem e fecham); o modelo do armário deve vir sem portas (cortadas no Blender).
      const mdl = window.PROPMDL && PROPMDL.mesh("armario", { w: W, h: Hh, d: D });
      if (mdl) grp.add(mdl); else { const body = new THREE.Mesh(new THREE.BoxGeometry(W, Hh, D), m.lockerB); body.position.y = Hh / 2; grp.add(body); }
      const doors = [];
      for (const s of [-1, 1]) {
        const piv = new THREE.Group(); piv.position.set(s * W / 2, 0, D / 2 + 0.01); grp.add(piv);
        const door = new THREE.Mesh(new THREE.BoxGeometry(W / 2 - 0.02, Hh - 0.08, 0.03), m.locker); door.position.set(-s * (W / 4), Hh / 2, 0.015); if (s > 0) door.scale.x = -1; piv.add(door);
        doors.push({ piv, s });
      }
      void f;
      return { grp, doors, open: 0, want: 0, shut: 0 };
    }
    // ---------- monta o andar ----------
    function build(Pl) {
      if (floorG) { root.remove(floorG); floorG.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
      P = Pl; floorG = new THREE.Group(); root.add(floorG); spots = []; lockers = []; items = []; flyers.forEach((f) => root.remove(f.m)); flyers = []; flareV.forEach((f) => root.remove(f.g)); flareV = []; heli = null; winCam = null;
      const m = mats(), B = new ChunkBatch(), rr = wdR(P.level * 1000 + P.floor * 17 + 5), deco = [], A = P.A;
      // chão por sala
      const floorMat = (g) => g.kind === "terrace" ? m.roof : g.kind === "hall" ? m.vinyl : g.type === "acesso" ? m.conc : ({ escritorio: m.carpet, reuniao: m.carpetR, estar: m.carpetR, copa: m.white, banheiro: m.white, deposito: m.conc, servidores: m.conc, arquivo: m.vinyl })[g.type] || m.vinyl;
      for (const g of P.regs) { if (P.roof && g.kind !== "terrace") continue; const w = g.x1 - g.x0, d = g.y1 - g.y0, cu = floorMat(g) === m.roof ? 3 : 4; B.add(floorMat(g), wdPlaneG(w, d, w / cu, d / cu), wdT((g.x0 + g.x1) / 2, 0.001, -(g.y0 + g.y1) / 2, -Math.PI / 2, 0, 0)); }
      if (!P.roof) {
        B.add(m.ceil, wdPlaneG(2 * A, 2 * A, A / 1.2, A / 1.2), wdT(0, H, 0, Math.PI / 2, 0, 0));
        // janelas em toda a volta (a cidade lá fora)
        for (const [x, y, ry] of [[0, A - 0.02, 0], [0, -A + 0.02, Math.PI], [A - 0.02, 0, -Math.PI / 2], [-A + 0.02, 0, Math.PI / 2]]) B.add(m.win, wdPlaneG(2 * A, H, (2 * A) / 6, 1), wdT(x, H / 2, -y, 0, ry + Math.PI, 0));
      } else {
        // terraço: piso da casinha, mureta, heliponto
        const hut = P.regs.find((g) => g.type === "acesso");
        B.add(m.conc, wdPlaneG(hut.x1 - hut.x0, hut.y1 - hut.y0, 2, 2), wdT((hut.x0 + hut.x1) / 2, 0.003, -(hut.y0 + hut.y1) / 2, -Math.PI / 2, 0, 0));
        bx(B, m.hut, (hut.x0 + hut.x1) / 2, (hut.y0 + hut.y1) / 2, hut.x1 - hut.x0 + 0.3, hut.y1 - hut.y0 + 0.3, 0.25, 3.2, 3);
        for (const w of P.parapet) { const x0 = Math.min(w[0], w[2]), x1 = Math.max(w[0], w[2]), y0 = Math.min(w[1], w[3]), y1 = Math.max(w[1], w[3]); bx(B, m.hut, (x0 + x1) / 2, (y0 + y1) / 2, Math.max(0.35, x1 - x0 + 0.35), Math.max(0.35, y1 - y0 + 0.35), 1.1, 0, 3); }
        const e = P.exit;
        B.add(m.padW, new THREE.CircleGeometry(e.r + 0.4, 40), wdT(e.x, 0.006, -e.y, -Math.PI / 2, 0, 0));
        B.add(m.pad, new THREE.RingGeometry(e.r * 0.78, e.r * 0.86, 48), wdT(e.x, 0.01, -e.y, -Math.PI / 2, 0, 0));
        const Hs = [[-1.3, 0, 0.6, 3.6], [1.3, 0, 0.6, 3.6], [0, 0, 2.0, 0.6]];
        for (const q of Hs) B.add(m.padW, wdPlaneG(q[2], q[3], 1, 1), wdT(e.x + q[0], 0.012, -(e.y + q[1]), -Math.PI / 2, 0, 0));
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; cyl(B, m.vend, e.x + Math.cos(a) * (e.r + 0.15), e.y + Math.sin(a) * (e.r + 0.15), 0.08, 0.1, 0.06, 0, 8); if (i % 3 === 0) deco.push(["amber", e.x + Math.cos(a) * (e.r + 0.15), e.y + Math.sin(a) * (e.r + 0.15), 0.25, 0.45]); }
        spots.push({ x: e.x, y: e.y, h: 2.5, c: 0xffc070, i: 0.9, r: 14 });
        const dd = P.doors[0]; spots.push({ x: dd.x, y: dd.y, h: 2.6, c: 0xffb060, i: 1.4, r: 9 });
        // helicóptero de resgate
        if (typeof Helicopter !== "undefined") { heli = Helicopter.make({ lights: false }); heli.group.position.set(P.heli.x, 0, -P.heli.y); heli.group.rotation.y = -P.heli.yaw; heli.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); floorG.add(heli.group); }
        // cidade em volta (prédios baixos lá embaixo, com janelas acesas)
        const cr = wdR(900 + P.level);
        for (let i = 0; i < 46; i++) { const a = cr() * 6.283, dist = 62 + cr() * 46, hh = 8 + cr() * 34, ww = 8 + cr() * 14; B.add(cr() < 0.5 ? WD.bldgDark || m.metalD : WD.bldgDark2 || m.metalD, wdBoxG(ww, hh, ww, 6), wdT(Math.cos(a) * dist, -P.floor * 3.2 - 6 + hh, -Math.sin(a) * dist)); }
      }
      // paredes (e o pedaço acima das portas)
      const wallM = P.roof ? m.hut : m.wall[(P.floor + P.level) % 3], WH = P.roof ? 3.2 : H;
      for (const w of P.walls) {
        const x0 = Math.min(w[0], w[2]), x1 = Math.max(w[0], w[2]), y0 = Math.min(w[1], w[3]), y1 = Math.max(w[1], w[3]), vert = x0 === x1;
        B.add(wallM, wdBoxG(vert ? 0.2 : x1 - x0 + 0.2, WH, vert ? y1 - y0 + 0.2 : 0.2, P.roof ? 3 : 6, WH), wdT((x0 + x1) / 2, WH / 2, -(y0 + y1) / 2));
      }
      for (const d of P.doors) {
        const vert = d.axis === "x", hd = d.w / 2;
        B.add(wallM, wdBoxG(vert ? 0.2 : d.w, WH - 2.2, vert ? d.w : 0.2, P.roof ? 3 : 6, WH), wdT(d.x, 2.2 + (WH - 2.2) / 2, -d.y));          // verga
        for (const s of [-1, 1]) bx(B, m.frame, vert ? d.x : d.x + s * hd, vert ? d.y + s * hd : d.y, vert ? 0.24 : 0.06, vert ? 0.06 : 0.24, 2.2, 0);
        bx(B, m.frame, d.x, d.y, vert ? 0.24 : d.w, vert ? d.w : 0.24, 0.06, 2.17);
        // folha aberta, encostada na parede (para o lado da sala "b")
        const leaf = Math.min(1.2, d.w - 0.1), side = rr() < 0.5 ? -1 : 1;
        if (vert) bx(B, m.doorM, d.x + side * leaf / 2 * 0.98, d.y - hd + 0.05, leaf, 0.04, 2.12, 0.02); else bx(B, m.doorM, d.x - hd + 0.05, d.y + side * leaf / 2 * 0.98, 0.04, leaf, 2.12, 0.02);
      }
      // móveis
      for (const f of P.furn) if (!f.locker) furniture(B, f, rr, deco);
      // luzes do teto: algumas funcionando (piscando), a maioria apagada
      if (!P.roof) for (const g of P.regs) {
        if (g.area < 10) continue;
        const n = g.kind === "hall" ? Math.max(1, Math.floor(Math.max(g.x1 - g.x0, g.y1 - g.y0) / 8)) : g.area > 90 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const along = g.x1 - g.x0 > g.y1 - g.y0, u = (i + 0.5) / n, x = along ? g.x0 + (g.x1 - g.x0) * u : g.cx, y = along ? g.cy : g.y0 + (g.y1 - g.y0) * u;
          const on = rr() < (g.kind === "hall" ? 0.2 : 0.1);                 // prédio abandonado: quase tudo apagado
          bx(B, on ? m.lamp : m.lampOff, x, y, along ? 1.2 : 0.3, along ? 0.3 : 1.2, 0.04, H - 0.05);
          if (on) { spots.push({ x, y, h: H - 0.25, c: 0xa8bce8, i: 0.7, r: 8, flick: rr() < 0.75 ? rr() * 10 : -1 }); deco.push(["white", x, y, H - 0.12, 1.4]); B.add(m.cone, new THREE.ConeGeometry(1.5, H - 0.1, 18, 1, true), wdT(x, (H - 0.1) / 2, -y)); }
        }
        if (g.kind === "hall" && rr() < 0.3) spots.push({ x: g.cx, y: g.cy, h: 2.6, c: 0xff3a24, i: 0.5, r: 8, pulse: rr() * 6 }), deco.push(["red", g.cx, g.cy, 2.75, 0.5]);
      }
      // bagunça: papéis no chão, manchas de sangue, cabos pendurados do forro
      if (!P.roof) for (const g of P.regs) {
        const n = Math.round(g.area / 14);
        for (let i = 0; i < n; i++) { const x = g.x0 + 0.5 + rr() * (g.x1 - g.x0 - 1), y = g.y0 + 0.5 + rr() * (g.y1 - g.y0 - 1); B.add(m.paperF, new THREE.PlaneGeometry(0.22, 0.3), wdT(x, 0.006 + i * 0.0003, -y, -Math.PI / 2, 0, rr() * 6.28)); }
        if (rr() < 0.35) { const x = g.cx + (rr() - 0.5) * (g.x1 - g.x0) * 0.6, y = g.cy + (rr() - 0.5) * (g.y1 - g.y0) * 0.6, sz = 1 + rr() * 1.6; B.add(m.blood, new THREE.PlaneGeometry(sz, sz * (0.6 + rr())), wdT(x, 0.012, -y, -Math.PI / 2, 0, rr() * 6.28)); }
        // entulho miúdo e placas do forro caídas (só enfeite, não atrapalha o passo)
        for (let i = 0, k = Math.round(g.area / 14); i < k; i++) { const rad = 0.025 + rr() * 0.06; B.add(m.rubble, new THREE.DodecahedronGeometry(rad, 0), wdT(g.x0 + 0.3 + rr() * (g.x1 - g.x0 - 0.6), rad * 0.5, -(g.y0 + 0.3 + rr() * (g.y1 - g.y0 - 0.6)), rr() * 3, rr() * 3, rr() * 3, 1, 0.6, 1)); }
        for (let i = 0, k = Math.round(g.area / 45); i < k; i++) B.add(m.ceil, new THREE.BoxGeometry(0.6, 0.015, 0.6), wdT(g.x0 + 0.5 + rr() * (g.x1 - g.x0 - 1), 0.02 + rr() * 0.03, -(g.y0 + 0.5 + rr() * (g.y1 - g.y0 - 1)), (rr() - 0.5) * 0.12, rr() * 3, (rr() - 0.5) * 0.12));
        // canos enferrujados correndo pelo teto dos corredores
        if (g.kind === "hall") {
          const along = g.x1 - g.x0 > g.y1 - g.y0, len = along ? g.x1 - g.x0 : g.y1 - g.y0;
          for (const [off, rad, zz] of [[0.35, 0.06, H - 0.16], [0.6, 0.035, H - 0.12]]) {
            const cx = along ? g.cx : g.x0 + off, cy = along ? g.y0 + off : g.cy;
            B.add(m.rust, new THREE.CylinderGeometry(rad, rad, len, 8), wdT(cx, zz, -cy, along ? 0 : Math.PI / 2, 0, along ? Math.PI / 2 : 0));
            for (let u = 1; u < len; u += 2.4) { const bxp = along ? g.x0 + u : cx, byp = along ? cy : g.y0 + u; bx(B, m.rustD, bxp, byp, along ? 0.04 : 0.04, 0.04, H - zz, zz); }
          }
        }
        if (rr() < 0.3) { const x = g.cx + (rr() - 0.5) * 3, y = g.cy + (rr() - 0.5) * 3, len = 0.5 + rr() * 1.3; B.add(m.cable, new THREE.BoxGeometry(0.025, len, 0.025), wdT(x, H - len / 2, -y, (rr() - 0.5) * 0.3, 0, (rr() - 0.5) * 0.3)); B.add(m.lampOff, new THREE.BoxGeometry(0.6, 0.02, 0.6), wdT(x + 0.2, H - 0.25, -y, 0.5, rr(), 0.3)); }
      }
      // escada para cima: lance de degraus subindo até um vão no teto + placa verde
      const flight = (p, up) => {
        const g = P.regs.find((q) => p.x >= q.x0 && p.x <= q.x1 && p.y >= q.y0 && p.y <= q.y1) || P.regs[0];
        const sx = p.x - g.x0 < g.x1 - p.x ? -1 : 1;                           // o topo fica do lado da parede mais perto (em x)
        const n = 10, L = 3.0, W = 1.2;
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n, x = p.x - sx * L / 2 + sx * L * u, top = up ? (H * (i + 1)) / n : -(H * i) / n;
          if (up) bx(B, m.concD, x, p.y, L / n + 0.01, W, top, 0); else bx(B, m.black, x, p.y, L / n + 0.01, W, 0.02, 0.005 + 0.0005 * i);
        }
        for (const s of [-1, 1]) {
          if (up) { const len = Math.hypot(L, H), ang = Math.atan2(H, L) * sx; B.add(m.rail, new THREE.BoxGeometry(len, 0.05, 0.05), wdT(p.x, H / 2 + 0.95, -(p.y + s * (W / 2 + 0.05)), 0, 0, ang)); for (let i = 0; i <= 3; i++) bx(B, m.rail, p.x - sx * L / 2 + sx * (L * i) / 3, p.y + s * (W / 2 + 0.05), 0.04, 0.04, 0.95, (H * i) / 3); }
          else { bx(B, m.rail, p.x, p.y + s * (W / 2 + 0.05), L, 0.05, 0.05, 1.0); for (let i = 0; i <= 3; i++) bx(B, m.rail, p.x - sx * L / 2 + sx * (L * i) / 3, p.y + s * (W / 2 + 0.05), 0.04, 0.04, 1.0, 0); }
        }
        if (!up) bx(B, m.rail, p.x - sx * (L / 2 + 0.05), p.y, 0.05, W + 0.1, 0.05, 1.0);
        if (up) B.add(m.black, wdPlaneG(L, W, 1, 1), wdT(p.x, H - 0.01, -p.y, Math.PI / 2, 0, 0));
        const sign = up ? m.exit : m.downS;
        B.add(sign, new THREE.PlaneGeometry(0.9, 0.34), wdT(p.x - sx * (L / 2 + 0.1), 2.35, -p.y, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0));
        B.add(sign, new THREE.PlaneGeometry(0.9, 0.34), wdT(p.x - sx * (L / 2 + 0.1), 2.35, -p.y, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 0));
        spots.push({ x: p.x - sx * (L / 2 + 0.3), y: p.y, h: 2.4, c: up ? 0x3dff8a : 0xff5a4a, i: up ? 1.3 : 0.7, r: up ? 9 : 6, key: up });
        deco.push([up ? "green" : "red", p.x - sx * (L / 2 + 0.12), p.y, 2.35, 1.1]);
        if (up) B.add(m.coneG, new THREE.ConeGeometry(1.4, 2.3, 16, 1, true), wdT(p.x - sx * (L / 2 + 0.3), 1.2, -p.y));
      };
      if (P.up) flight(P.up, true);
      if (P.floor > 0 && !P.roof) flight(P.arrive, false);
      if (P.floor === 0) { const a = P.arrive; B.add(m.inS, new THREE.PlaneGeometry(1.4, 0.5), wdT(a.x, 2.5, -(a.y - 1.9), 0, 0, 0)); spots.push({ x: a.x, y: a.y, h: 2.4, c: 0x9fd0ff, i: 0.9, r: 8 }); }
      // elevador: portas de aço na parede mais perto, painel aceso
      if (P.elev) {
        const e = P.elev, g = P.regs.find((q) => e.x >= q.x0 && e.x <= q.x1 && e.y >= q.y0 && e.y <= q.y1) || P.regs[0];
        const dl = [[e.x - g.x0, -1, 0], [g.x1 - e.x, 1, 0], [e.y - g.y0, 0, -1], [g.y1 - e.y, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        const wx = dl[1] ? (dl[1] < 0 ? g.x0 + 0.12 : g.x1 - 0.12) : e.x, wy = dl[2] ? (dl[2] < 0 ? g.y0 + 0.12 : g.y1 - 0.12) : e.y, ry = Math.atan2(-dl[1], dl[2]);   // virado para dentro da sala
        B.add(m.steel, new THREE.BoxGeometry(1.6, 2.2, 0.06), wdT(wx, 1.1, -wy, 0, ry, 0));
        B.add(m.metalD, new THREE.BoxGeometry(0.02, 2.2, 0.08), wdT(wx, 1.1, -wy, 0, ry, 0));
        B.add(m.elevS, new THREE.PlaneGeometry(1.2, 0.42), wdT(wx - (dl[1] || 0) * 0.05, 2.55, -(wy - (dl[2] || 0) * 0.05), 0, ry, 0));
        spots.push({ x: wx - (dl[1] || 0) * 1, y: wy - (dl[2] || 0) * 1, h: 2.5, c: 0xffd27a, i: 1.0, r: 7, key: true });
        deco.push(["amber", wx - (dl[1] || 0) * 0.12, wy - (dl[2] || 0) * 0.12, 1.25, 0.35]);
      }
      chunks = B.build(floorG, true, true);
      // brilhos (sprites) e pontos de luz das máquinas e telas
      for (const q of deco) {
        const sp = new THREE.Sprite(m.gl[q[0]]); sp.position.set(q[1], q[3], -q[2]); sp.scale.setScalar(q[4]); floorG.add(sp);
        if (q[5] === "blink") sp.userData.blink = true;
        if (q[0] === "blue" && q[4] > 1.2) spots.push({ x: q[1], y: q[2], h: 1.4, c: 0x7ab8ff, i: 0.6, r: 5 });
      }
      // armários
      for (const l of P.lockers) lockers.push(lockerView(floorG, l));
      // itens
      for (const it of (game.tw ? game.tw.items : [])) items.push(itemView(it));
      builtKey = P.level + ":" + P.floor; rayB = rayBoxes(P);
    }
    function itemView(it) {
      const m = mats(), g = new THREE.Group(); g.position.set(it.x, 0.12, -it.y); floorG.add(g);
      const k = it.kind;
      const add = (geo, mm, x, y, z, rx) => { const o = new THREE.Mesh(geo, mm); o.position.set(x || 0, y || 0, z || 0); if (rx) o.rotation.x = rx; g.add(o); return o; };
      if (k === "bateria") { add(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 12), lam({ color: 0xffc81a, emissive: 0x332200 }), 0, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), m.chrome, 0, 0, -0.11, Math.PI / 2); }
      else if (k === "bandagem") add(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 14), lam({ color: 0xf0ece0, emissive: 0x222018 }));
      else if (k === "kit") { add(new THREE.BoxGeometry(0.34, 0.16, 0.24), lam({ color: 0xd8302a, emissive: 0x200404 })); add(new THREE.BoxGeometry(0.12, 0.17, 0.04), lam({ color: 0xffffff, emissive: 0x333333 })); add(new THREE.BoxGeometry(0.04, 0.17, 0.12), lam({ color: 0xffffff, emissive: 0x333333 })); }
      else if (k === "garrafa") { add(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 10), lam({ color: 0x2f6a3a, transparent: true, opacity: 0.85, emissive: 0x061208 }), 0, 0.04); add(new THREE.CylinderGeometry(0.02, 0.03, 0.08, 8), lam({ color: 0x2f6a3a }), 0, 0.2); }
      else add(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 10), lam({ color: 0xd8302a, emissive: 0x300404 }), 0, 0, 0, Math.PI / 2);
      const sp = new THREE.Sprite(m.gl.item); sp.scale.setScalar(0.9); g.add(sp);
      return { it, g };
    }
    // ---------- luzes: as N fontes vão para os pontos mais perto do jogador ----------
    function ensureLights(n) { while (lights.length < n) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.castShadow = false; root.add(l); lights.push(l); } return lights; }
    function assign(px, py) {
      const T = game.tw, dyn = (T ? T.flares : []).map((f) => ({ x: f.x, y: f.y, h: 0.4, c: 0xff4422, i: 2.6, r: 15, flare: true }));
      const all = dyn.concat(spots).map((s) => ({ s, k: Math.hypot(s.x - px, s.y - py) / (s.key || s.flare ? 2 : 1) - s.r * 0.3 })).sort((a, b) => a.k - b.k);
      const res = P && !P.roof ? 1 : 0;                                        // dentro do prédio a luz 0 é a luz rebatida da lanterna
      lights.forEach((l, i) => { if (i < res) { l.userData.s = null; l.userData.bounce = true; return; } l.userData.bounce = false; const q = all[i - res]; l.userData.s = q ? q.s : null; if (q) { l.position.set(q.s.x, q.s.h, -q.s.y); l.color.setHex(q.s.c); l.distance = q.s.r; } });
    }
    // ---------- por quadro ----------
    function frame(dt) {
      if (!root.visible || !game || !game.tw) return;
      const T = game.tw; tt += dt;
      if (!T.P) return;
      if (builtKey !== T.P.level + ":" + T.P.floor) build(T.P);
      assignT -= dt; if (assignT <= 0) { assignT = 0.3; assign(game.px, game.py); }
      torchFrame(dt);
      { const cx = camera.position.x, cy = -camera.position.z, far = P.roof ? 1e9 : FAR;              // terraço: névoa fraca, desenha tudo
        for (const g of chunks) { if (g.userData.always) continue; const b = g.userData.box, dx = Math.max(b[0] - cx, 0, cx - b[1]), dy = Math.max(b[2] - cy, 0, cy - b[3]); g.visible = dx * dx + dy * dy < far * far; } }
      for (const l of lights) {
        if (l.userData.bounce) continue;
        const s = l.userData.s; let want = 0;
        if (s) { want = s.i; if (s.flick >= 0 && s.flick !== undefined) want *= Math.sin(tt * 13 + s.flick) > 0.92 || Math.sin(tt * 2.3 + s.flick) > 0.97 ? 0.1 : 1; if (s.pulse !== undefined) want *= 0.55 + 0.45 * Math.sin(tt * 3 + s.pulse); if (s.flare) want *= 0.8 + Math.random() * 0.4; }
        l.intensity += (want - l.intensity) * Math.min(1, dt * 8);
      }
      floorG.children.forEach((o) => { if (o.userData.blink) o.visible = tt % 1.4 < 0.15; });
      { const d = ensureDust(); d.visible = !P.roof; if (d.visible) { const c = camera.position, a = d.geometry.attributes.position, A = a.array; for (let i = 0; i < A.length; i += 3) { A[i + 1] -= dt * 0.03; A[i] += Math.sin(tt * 0.3 + i) * dt * 0.02; let dx = A[i] - c.x, dy = A[i + 1] - c.y, dz = A[i + 2] - c.z; if (dx > 4.5) A[i] -= 9; else if (dx < -4.5) A[i] += 9; if (dy > 4.5) A[i + 1] -= 9; else if (dy < -4.5) A[i + 1] += 9; if (dz > 4.5) A[i + 2] -= 9; else if (dz < -4.5) A[i + 2] += 9; } a.needsUpdate = true; } }
      for (const v of items) { v.g.visible = v.it.on; if (v.it.on) { v.g.rotation.y += dt * 1.5; v.g.position.y = 0.14 + Math.sin(tt * 2 + v.it.id) * 0.03; } }
      for (const L of lockers) { L.open += (L.want - L.open) * Math.min(1, dt * 7); if (L.shut > 0) { L.shut -= dt; if (L.shut <= 0) L.want = 0; } for (const d of L.doors) d.piv.rotation.y = d.s * L.open * 1.6; }
      // garrafas/sinalizadores voando e sinalizadores no chão
      const m = mats();
      for (const o of T.throws) { let f = flyers.find((q) => q.o === o); if (!f) { const mm = new THREE.Mesh(o.kind === "garrafa" ? new THREE.CylinderGeometry(0.05, 0.06, 0.26, 8) : new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), o.kind === "garrafa" ? lam({ color: 0x2f6a3a }) : m.vendR); root.add(mm); f = { o, m: mm }; flyers.push(f); } f.m.position.set(o.x, o.h, -o.y); f.m.rotation.x += dt * 12; }
      flyers = flyers.filter((f) => { if (T.throws.includes(f.o)) return true; root.remove(f.m); return false; });
      for (const fl of T.flares) { let v = flareV.find((q) => q.f === fl); if (!v) { const g = new THREE.Group(); g.position.set(fl.x, 0.05, -fl.y); const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), m.vendR); stick.rotation.z = Math.PI / 2; g.add(stick); const sp = new THREE.Sprite(m.gl.red); sp.scale.setScalar(2.2); g.add(sp); root.add(g); v = { f: fl, g, sp }; flareV.push(v); } v.sp.scale.setScalar(1.8 + Math.random() * 0.8); }
      flareV = flareV.filter((v) => { if (T.flares.includes(v.f)) return true; root.remove(v.g); return false; });
      // helicóptero: rotor parado; na fuga ele gira, sobe e a câmera acompanha de fora
      if (heli) {
        if (T.won) {
          const k = T.winT || 0; heli.setSpin(Math.min(1.6, k * 0.5)); heli.update(dt);
          const up = Math.max(0, k - 2.6); heli.group.position.y = up * up * 0.9; heli.group.rotation.z = Math.sin(k * 1.3) * 0.03 * Math.min(1, up);
          const hx = P.heli.x, hy = P.heli.y, a = -P.heli.yaw + 0.9 + k * 0.08, r = 14 + k * 1.2;
          camera.position.set(hx + Math.sin(a) * r, 3 + k * 0.9, -hy + Math.cos(a) * r); camera.lookAt(hx, 1.8 + heli.group.position.y * 0.8, -hy);
        } else { heli.setSpin(0); heli.update(dt); }
      }
    }
    // ---------- lanterna: luz rebatida onde ela bate e sombra sempre ligada ----------
    let rayB = [], saved = null, look = false;
    function rayBoxes(Pl) {                                                  // paredes, móveis e armários do andar: [x0, x1, y0, y1, altura]
      const b = [];
      for (const w of Pl.walls) { const x0 = Math.min(w[0], w[2]), x1 = Math.max(w[0], w[2]), y0 = Math.min(w[1], w[3]), y1 = Math.max(w[1], w[3]); b.push([x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1, H]); }
      for (const f of Pl.furn) if (f.k !== "quadro") b.push([f.x - f.w / 2, f.x + f.w / 2, f.y - f.d / 2, f.y + f.d / 2, f.h]);
      return b;
    }
    function torchHit(ox, oy, oz, dx, dy, dz) {                              // distância até onde o facho bate (parede, móvel, chão ou teto)
      let best = 16;
      if (dz < -1e-4) best = Math.min(best, -oz / dz); else if (dz > 1e-4) best = Math.min(best, (H - oz) / dz);
      for (const q of rayB) {
        let t0 = 0, t1 = best;
        if (Math.abs(dx) < 1e-6) { if (ox < q[0] || ox > q[1]) continue; } else { let a = (q[0] - ox) / dx, c = (q[1] - ox) / dx; if (a > c) { const s2 = a; a = c; c = s2; } t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) continue; }
        if (Math.abs(dy) < 1e-6) { if (oy < q[2] || oy > q[3]) continue; } else { let a = (q[2] - oy) / dy, c = (q[3] - oy) / dy; if (a > c) { const s2 = a; a = c; c = s2; } t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) continue; }
        if (Math.abs(dz) < 1e-6) { if (oz < 0 || oz > q[4]) continue; } else { let a = (0 - oz) / dz, c = (q[4] - oz) / dz; if (a > c) { const s2 = a; a = c; c = s2; } t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) continue; }
        if (t0 > 0.02 && t0 < best) best = t0;
      }
      return best;
    }
    function lookOn(v) {                                                     // entra/sai do Prédio: lanterna fria e mais fechada, sombra ligada
      if (v === look) return; look = v; towerLook = v;
      if (v) { saved = { c: torch.color.getHex(), i: torch.intensity, a: torch.angle, p: torch.penumbra, d: torch.distance, de: torch.decay }; torch.color.setHex(0xe2eaff); torch.intensity = 1.55; torch.angle = 0.46; torch.penumbra = 0.65; torch.distance = 24; torch.decay = 1.0; }
      else if (saved) { torch.color.setHex(saved.c); torch.intensity = saved.i; torch.angle = saved.a; torch.penumbra = saved.p; torch.distance = saved.d; torch.decay = saved.de; }
      applyQuality();
    }
    const _tv = new THREE.Vector3(), _td = new THREE.Vector3();
    function torchFrame(dt) {
      const T = game.tw, inside = !P.roof, onT = inside && torch.visible && T && T.torch && !T.won;
      const L0 = lights[0]; if (!L0 || !inside) return;
      let want = 0;
      if (onT) {
        camera.getWorldPosition(_tv); camera.getWorldDirection(_td);
        const d = torchHit(_tv.x, -_tv.z, _tv.y, _td.x, -_td.z, _td.y);
        const k = d * 0.55;                                                  // no meio do caminho: espalha pela sala em vez de fazer uma mancha na parede
        L0.position.set(_tv.x + _td.x * k, _tv.y + _td.y * k, _tv.z + _td.z * k);
        L0.color.setHex(0x8494b0); L0.distance = 5 + d * 0.6;
        want = 0.32 * Math.max(0, 1 - d / 14);                               // parede perto: a sala clareia um pouco; fundo do corredor: quase nada
      }
      L0.intensity += (want - L0.intensity) * Math.min(1, dt * 12);
    }
    function lockerEv(i, open) { const L = lockers[i]; if (!L) return; L.want = 1; L.shut = open ? 0.6 : 0.45; }
    function setVisible(v) { root.visible = v; lookOn(v); }
    return { FAR, build, frame, setVisible, ensureLights, lockerEv, chunks: () => chunks, get root() { return root; }, get lights() { return lights; } };
  })();

  // ======================================================================
  //  MODO PRÉDIO: HUD, sons, menu (escolha do nível) e tela de vitória
  // ======================================================================
  const TowerUI = (function () {
    const ENV_IN = { fog: 0x252d37, dens: 0.075, hemi: [0x44546e, 0x0a0b0d, 0.38], moon: [0x8fa4d8, 0.0], lamp: 1 };   // névoa cinza-azulada (lembra Silent Hill, mais escura): o fundo some na névoa, não no preto
    const ENV_TOP = { fog: 0x0b1222, dens: 0.016, hemi: [0x5a6aa0, 0x15110e, 0.55], moon: [0xa8b8e8, 0.55], lamp: 1 };
    const KN = { bateria: "BATERIA", bandagem: "BANDAGEM", kit: "KIT MÉDICO", garrafa: "GARRAFA", sinalizador: "SINALIZADOR" };
    let last = "", lockEl = null;
    const on = () => !!(game && game.gm === "predio" && game.tw);
    function env() { return game && game.tw && game.tw.P && game.tw.P.roof ? ENV_TOP : ENV_IN; }
    // granulado de filmagem e cantos escurecidos (por cima do jogo, embaixo do HUD; só CSS, quase não pesa)
    let fxEl = null;
    function filmFx(v) {
      if (v && !fxEl) {
        const [c, x] = wdCv(160, 160), r = wdR(17), im = x.createImageData(160, 160);
        for (let i = 0; i < im.data.length; i += 4) { const g = r() * 255 | 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = g; im.data[i + 3] = 255; }
        x.putImageData(im, 0, 0);
        const css = document.createElement("style");
        css.textContent = "#twFx{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:1;background:radial-gradient(ellipse at 50% 46%,rgba(0,0,0,0) 42%,rgba(0,0,0,.42) 78%,rgba(0,0,0,.82) 100%),rgba(28,40,62,.04)}" +
          "#twFx::after{content:'';position:absolute;inset:-160px;background:url(" + c.toDataURL() + ");opacity:.075;mix-blend-mode:normal;animation:twGrain .45s steps(5) infinite}" +
          "@keyframes twGrain{0%{transform:translate(0,0)}20%{transform:translate(-61px,37px)}40%{transform:translate(43px,-79px)}60%{transform:translate(-97px,-23px)}80%{transform:translate(71px,89px)}100%{transform:translate(0,0)}}";
        document.head.appendChild(css);
        fxEl = document.createElement("div"); fxEl.id = "twFx"; const h = $("hud"); h.parentNode.insertBefore(fxEl, h);
      }
      if (fxEl) fxEl.hidden = !v;
    }
    function start() {
      if (!on()) return;
      TowerView.setVisible(true); applyEnv(); last = ""; filmFx(true);
      torchEnabled = true;
    }
    // HUD: andar, bateria da lanterna, mochila, o que dá para fazer aqui
    function hud(g) {
      const T = g.tw, P = T.P, n = TOWER.LEVELS[T.level].floors;
      setText(el.wave, "wave", P.roof ? "TERRAÇO" : "ANDAR " + (T.floor + 1) + "/" + n);
      const box = $("twHud"); if (box.hidden) box.hidden = false;
      const bat = Math.round(T.bat), torchK = torchEnabled && T.bat > 0;
      const act = T.act ? (T.act.k === "hide" ? "ESCONDER NO ARMÁRIO" : T.act.k === "leave" ? "SAIR DO ARMÁRIO" : T.act.k === "stairs" ? "SUBIR A ESCADA" : "PEGAR O ELEVADOR") : "";
      const key = bat + "|" + JSON.stringify(T.bag) + "|" + T.throwK + "|" + act + "|" + torchK + "|" + KB.use;
      if (key !== last) {
        last = key;
        $("twBat").style.transform = "scaleX(" + (bat / 100).toFixed(3) + ")"; $("twBat").style.background = bat > 30 ? "#ffd23a" : bat > 10 ? "#ff9f43" : "#ff3b30";
        $("twBatN").textContent = bat + "%" + (T.bag.bateria ? " · +" + T.bag.bateria : "");
        $("twBag").innerHTML = ["bandagem", "kit", "garrafa", "sinalizador"].map((k) => '<span class="' + (T.bag[k] ? "" : "z") + (T.throwK === k ? " sel" : "") + '">' + KN[k] + " ×" + T.bag[k] + "</span>").join("");
        $("twKeys").textContent = keyName(KB.potHeal) + " CURA · " + keyName(KB.potFire) + " JOGA · " + keyName(KB.potCycle) + " TROCA";
        const pr = $("twAct"); pr.hidden = !act; if (act) pr.textContent = (touchOn() ? "" : "[" + keyName(KB.use) + "] ") + act;
        const ub = touchEl.querySelector('[data-act="use"]'); if (ub) ub.hidden = !act;
        const pf = touchEl.querySelector('[data-act="potfire"]'), ph = touchEl.querySelector('[data-act="potheal"]');
        if (pf) { pf.hidden = false; pf.firstChild.nodeValue = "JOGAR"; pf.querySelector("i").textContent = String(T.bag[T.throwK] || 0); }
        if (ph) { ph.hidden = false; ph.firstChild.nodeValue = "CURA"; ph.querySelector("i").textContent = String(T.bag.bandagem + T.bag.kit); }
      }
      $("hud").classList.toggle("twcine", !!T.won);
      if (!lockEl) lockEl = $("twLocker");
      lockEl.hidden = T.hide === null;
    }
    function off() { filmFx(false); $("hud").classList.remove("twcine"); $("twHud").hidden = true; $("twLocker").hidden = true; const ub = touchEl.querySelector('[data-act="use"]'); if (ub) ub.hidden = true; const pf = touchEl.querySelector('[data-act="potfire"]'), ph = touchEl.querySelector('[data-act="potheal"]'); if (pf) { pf.firstChild.nodeValue = "FOGO"; pf.hidden = true; } if (ph) { ph.firstChild.nodeValue = "CURA"; ph.hidden = true; } hudLast.pots = "x"; last = ""; }
    // eventos do jogo -> sons e avisos
    function event(ev) {
      const g = game;
      switch (ev[0]) {
        case "tw_floor": last = ""; applyEnv(); TowerView.build(g.tw.P); Snd.play("step", 0.6, 0.7, 0, 0.3); break;
        case "tw_stairs": Snd.play("step", 0.9, 0.8, 0, 0.4); setTimeout(() => Snd.play("step", 0.8, 0.85, 0, 0.4), 160); break;
        case "tw_elev": Snd.play("buy", 0.6, 0.6, 0, 0.5); feedLine("ELEVADOR: SUBIU 1 ANDAR", false); break;
        case "tw_pick": Snd.play("pickup", 0.7, ev[1] === "bateria" ? 1.3 : 1, 0, 0.1); feedLine("+1 " + KN[ev[1]], false); break;
        case "tw_full": Snd.play("deny", 0.5); feedLine("MOCHILA CHEIA", false); break;
        case "tw_battery": Snd.play("switch", 0.7, 1.3, 0, 0.1); feedLine("BATERIA TROCADA", false); break;
        case "tw_heal": Snd.play("revive", 0.5, 1.4, 0, 0.1); feedLine(ev[1] === "kit" ? "KIT MÉDICO +60" : "BANDAGEM +25", false); break;
        case "tw_cycle": Snd.play("switch", 0.5, 1.1, 0, 0.05); feedLine("JOGAR: " + KN[ev[1]], false); break;
        case "tw_throw": Snd.play("melee", 0.5, 1.3, 0, 0.05); break;
        case "tw_glass": spatial("hit", ev[1], ev[2], 1, 1.8, 0.4, 40); spatial("casing", ev[1], ev[2], 1, 0.7, 0.4, 40); break;
        case "tw_flare": spatial("burn", ev[1], ev[2], 0.7, 1.2, 0.3, 30); break;
        case "tw_locker": TowerView.lockerEv(ev[1], ev[2]); Snd.play("bolt", 0.5, 0.6, 0, 0.2); break;
        case "tw_open": { TowerView.lockerEv(ev[1], 1); const l = g.tw.P.lockers[ev[1]]; if (l) spatial("bolt", l.x, l.y, 0.8, 0.55, 0.3, 25); break; }
        case "tw_caught": Snd.play("scream", 0.8, 1, 0, 0.2); feedLine("ACHARAM VOCÊ!", true); break;
        case "tw_spot": { const z = g.zombies.find((q) => q.id === ev[1]); if (z) spatial("groan", z.x, z.y, 0.9, 1.25, 0.3, 26); break; }
        case "tw_ambush": { const z = g.zombies.find((q) => q.id === ev[1]); if (z) spatial("roar", z.x, z.y, 1, 1.2, 0.2, 20); buzz(60); break; }
        case "tw_hear": break;
        case "tw_win": Snd.play("horn", 0.7, 1, 0, 0.4); try { document.exitPointerLock(); } catch (e) {} break;
        case "tw_end": break;
      }
    }
    // menu: modo de jogo e nível do prédio
    function renderMenu() {
      const lv = Math.min(S.twLevel | 0, S.twUnlocked | 0);
      // Modo Prédio: só no app de desenvolvedor (Zumbi Developer), enquanto está sendo feito; no jogo normal o seletor some
      const dev = typeof DevMode !== "undefined" && DevMode.ON, sec = $("optMode").closest(".sec");
      if (sec) sec.hidden = !dev;
      $("optMode").innerHTML = dev ? optBtn("mode", "arena", "Laboratório", "Mapa livre para invocar e testar zumbis.", S.mode !== "predio") + optBtn("mode", "predio", "Prédio", "Suba andar por andar no escuro, só com a lanterna, até o helicóptero no terraço.", S.mode === "predio") : "";
      const box = $("optTw"); box.parentNode.hidden = !dev || S.mode !== "predio";
      if (dev) { const pb = $("btnPlay"); if (pb) pb.textContent = S.mode === "predio" ? "Entrar no prédio" : "Entrar no laboratório"; }
      box.innerHTML = TOWER.LEVELS.map((L, i) => {
        const lock = i > (S.twUnlocked | 0), sub = lock ? "Bloqueado · vença o nível " + i : L.floors + " andares · " + TOWER.AI[L.ai].name;
        return lock ? '<button type="button" class="opt" disabled><b>' + L.name + "</b><span>" + sub + "</span></button>" : optBtn("twLevel", String(i), L.name, sub, lv === i);
      }).join("");
    }
    function won() { return on() && game.tw.won; }
    function finish(g) {                                                   // fim da partida: libera o próximo nível
      if (!g.tw) return;
      if (g.tw.won) { S.twUnlocked = Math.max(S.twUnlocked | 0, Math.min(4, g.tw.level + 1)); saveSettings(); }
    }
    return { start, hud, off, event, renderMenu, env, won, finish, on };
  })();
