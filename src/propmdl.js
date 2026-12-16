// ==PROPMDL-START==
// Modelos 3D de objetos e personagens (gerados por IA e preparados no Blender), convertidos de .glb por
// tools/glbmdl/glb2jogo.py. Não edite à mão: rode o conversor de novo.
// Vazio por enquanto: sem modelo, o jogo usa as peças feitas por código.
window.PROPMDL = (function () {
  const DATA = {};

  const b64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  const geoCache = {}, matCache = {};
  // BufferGeometry do modelo, em metros, com a origem no chão (centro do pé) e a frente para +Z
  function geo(id) {
    if (geoCache[id]) return geoCache[id];
    const d = DATA[id]; if (!d) return null;
    const q = new Uint16Array(b64(d.p)), n = q.length / 3, b = d.b, pos = new Float32Array(q.length);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[3 * i + k] = b[k] + (q[3 * i + k] / 65535) * (b[k + 3] - b[k]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(d.w === 4 ? new Uint32Array(b64(d.i)) : new Uint16Array(b64(d.i)), 1));
    if (d.c) g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(b64(d.c)), 3, true));
    if (d.u) {
      const qu = new Uint16Array(b64(d.u)), ub = d.ub, uv = new Float32Array(qu.length);
      for (let i = 0; i < qu.length; i += 2) { uv[i] = ub[0] + (qu[i] / 65535) * (ub[2] - ub[0]); uv[i + 1] = ub[1] + (qu[i + 1] / 65535) * (ub[3] - ub[1]); }
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    }
    g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
    return (geoCache[id] = g);
  }
  // material Lambert (leve no celular); a textura vem embutida como JPEG
  function mat(id) {
    if (matCache[id]) return matCache[id];
    const d = DATA[id]; if (!d) return null;
    const o = { vertexColors: !!d.c };
    if (d.t) { const img = new Image(); const t = new THREE.Texture(img); img.onload = () => { t.needsUpdate = true; }; img.src = "data:image/jpeg;base64," + d.t; t.flipY = false; o.map = t; }
    return (matCache[id] = new THREE.MeshLambertMaterial(o));
  }
  // Mesh pronto. caixa = {w, h, d} em metros: estica para caber nela (mesma caixa da colisão do jogo).
  // Sem caixa, fica no tamanho do arquivo. Sempre devolve null se a peça não existir: o jogo usa o modelo antigo.
  function mesh(id, caixa, material) {
    const g = geo(id); if (!g) return null;
    const m = new THREE.Mesh(g, material || mat(id));
    if (caixa) { const s = new THREE.Vector3(); g.boundingBox.getSize(s); m.scale.set(caixa.w / s.x, caixa.h / s.y, caixa.d / s.z); }
    return m;
  }
  return { has: (id) => !!DATA[id], ids: () => Object.keys(DATA), info: (id) => DATA[id] && { b: DATA[id].b }, geo, mat, mesh };
})();
// ==PROPMDL-END==
