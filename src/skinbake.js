  // ======================================================================
  //  SkinBake: junta as peças de um boneco articulado (zumbi, mãos e arma, aliados) em poucas malhas com pele (SkinnedMesh).
  //  Cada peça continua presa ao seu osso (o grupo pai), então tudo mexe igual, mas o jogo faz 1 chamada de desenho
  //  por material em vez de 1 por peça: no celular é isso que mais pesa (um zumbi caía de ~37 para ~8 chamadas).
  //  o.skip: objetos cujo galho fica de fora (somem ou mexem sozinhos). o.local(m): material só deste boneco.
  // ======================================================================
  const SkinBake = (function () {
    const NOOP = THREE.Material.prototype.onBeforeCompile;
    const shared = new Map();                                     // material de vários bonecos -> cópia com pele (uma só)
    const inv = new THREE.Matrix4(), tM = new THREE.Matrix4(), tN = new THREE.Matrix3(), tV = new THREE.Vector3();
    let on = true;
    const ok = (mt) => !Array.isArray(mt) && !mt.skinning && mt.onBeforeCompile === NOOP && !mt.morphTargets &&
      (mt.isMeshLambertMaterial || mt.isMeshPhongMaterial || mt.isMeshStandardMaterial || mt.isMeshBasicMaterial);
    function bake(root, o) {
      o = o || {};
      if (!on) return null;
      const skip = o.skip || [];
      const blocked = (x) => { for (let p = x; p && p !== root; p = p.parent) if (skip.indexOf(p) >= 0 || !p.visible) return true; return false; };
      root.updateMatrixWorld(true);
      inv.copy(root.matrixWorld).invert();
      const groups = new Map(), take = new Set();
      root.traverse((m) => {
        if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || m.children.length || blocked(m)) return;
        const g = m.geometry;
        if (!ok(m.material) || !g || !g.isBufferGeometry || !g.attributes.position || !g.attributes.normal || g.morphAttributes.position) return;
        const k = m.material.uuid + "|" + m.renderOrder + "|" + (m.castShadow ? 1 : 0) + (m.receiveShadow ? 1 : 0);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(m);
      });
      for (const [k, l] of groups) { if (l.length < 2) groups.delete(k); else for (const m of l) take.add(m); }
      if (!groups.size) return null;
      // material usado também por uma peça que não vira pele: precisa de cópia; senão a própria peça ganha pele
      const usedOut = new Set();
      (o.scope || root).traverse((m) => { if (m.isMesh && !take.has(m)) usedOut.add(m.material); });
      const bones = [], bi = new Map(), made = [], mats = [];
      const boneOf = (b) => { if (!bi.has(b)) { bi.set(b, bones.length); bones.push(b); } return bi.get(b); };
      for (const l of groups.values()) {
        const mt = l[0].material, needUv = !!(mt.map || mt.bumpMap || mt.normalMap || mt.roughnessMap || mt.alphaMap || mt.aoMap), needC = !!mt.vertexColors;
        let nv = 0, ni = 0;
        for (const m of l) { const g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
        const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = needUv ? new Float32Array(nv * 2) : null, C = needC ? new Float32Array(nv * 3) : null;
        const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), SI = new Uint16Array(nv * 4), SW = new Float32Array(nv * 4);
        let vo = 0, io = 0;
        for (const m of l) {
          const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, b = boneOf(m.parent);
          tM.multiplyMatrices(inv, m.matrixWorld); tN.getNormalMatrix(tM);
          for (let i = 0; i < p.count; i++) {
            const q = vo + i;
            tV.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(tM); P[q * 3] = tV.x; P[q * 3 + 1] = tV.y; P[q * 3 + 2] = tV.z;
            tV.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(tN).normalize(); N[q * 3] = tV.x; N[q * 3 + 1] = tV.y; N[q * 3 + 2] = tV.z;
            if (U && u) { U[q * 2] = u.getX(i); U[q * 2 + 1] = u.getY(i); }
            if (C && c) { C[q * 3] = c.getX(i); C[q * 3 + 1] = c.getY(i); C[q * 3 + 2] = c.getZ(i); }   // sem cor: fica 0, como o WebGL já fazia
            SI[q * 4] = b; SW[q * 4] = 1;
          }
          const flip = tM.determinant() < 0, ix = g.index, cnt = ix ? ix.count : p.count;
          for (let i = 0; i < cnt; i += 3) {
            const a = ix ? ix.getX(i) : i, b1 = ix ? ix.getX(i + 1) : i + 1, c1 = ix ? ix.getX(i + 2) : i + 2;
            I[io + i] = a + vo; I[io + i + 1] = (flip ? c1 : b1) + vo; I[io + i + 2] = (flip ? b1 : c1) + vo;   // peça espelhada: vira o triângulo
          }
          vo += p.count; io += cnt;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(N, 3));
        if (U) geo.setAttribute("uv", new THREE.BufferAttribute(U, 2));
        if (C) geo.setAttribute("color", new THREE.BufferAttribute(C, 3));
        geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4)); geo.setAttribute("skinWeight", new THREE.BufferAttribute(SW, 4));
        geo.setIndex(new THREE.BufferAttribute(I, 1));
        geo.computeBoundingSphere(); geo.boundingSphere.radius *= o.pad || 1.4;     // braços e pernas saem da pose original
        let sm;
        if (!usedOut.has(mt) && o.local && o.local(mt)) { mt.skinning = true; mt.needsUpdate = true; sm = mt; }
        else if (o.local && o.local(mt)) { sm = mt.clone(); sm.skinning = true; mats.push(sm); }
        else { if (!shared.has(mt)) { const c2 = mt.clone(); c2.skinning = true; shared.set(mt, c2); } sm = shared.get(mt); }
        const mesh = new THREE.SkinnedMesh(geo, sm);
        mesh.castShadow = l[0].castShadow; mesh.receiveShadow = l[0].receiveShadow; mesh.renderOrder = l[0].renderOrder;
        mesh.frustumCulled = o.cull !== false; mesh.userData.ownGeo = true; mesh.userData.merged = true;
        made.push(mesh);
        for (const m of l) { m.parent.remove(m); if (o.drop) o.drop(m); }
      }
      for (const mesh of made) root.add(mesh);
      root.updateMatrixWorld(true);
      const sk = new THREE.Skeleton(bones);
      for (const mesh of made) mesh.bind(sk, mesh.matrixWorld);
      return { meshes: made, mats, bones };
    }
    // versão simplificada de uma malha (junta os vértices numa grade de `cell` metros, sem misturar ossos): para zumbis longe.
    // Mesmos atributos e material da original; o resultado fica guardado por malha (malhas compartilhadas simplificam uma vez só).
    const simp = new WeakMap();
    function simplify(g, cell) {
      let c = simp.get(g); if (!c) { c = {}; simp.set(g, c); }
      if (c[cell] !== undefined) return c[cell];
      const A = g.attributes, P = A.position, n = P ? P.count : 0, SI = A.skinIndex;
      let ok2 = n >= 300 && !(g.groups && g.groups.length) && !g.morphAttributes.position;
      for (const k in A) if (A[k].isInterleavedBufferAttribute) ok2 = false;
      if (!ok2) return (c[cell] = null);
      const map = new Map(), rep = new Int32Array(n), keep = [], iv = 1 / cell;
      for (let i = 0; i < n; i++) {
        let key = ((Math.floor(P.getX(i) * iv) + 512) * 1024 + (Math.floor(P.getY(i) * iv) + 512)) * 1024 + (Math.floor(P.getZ(i) * iv) + 512);
        if (SI) key = key * 64 + SI.getX(i);
        let r = map.get(key); if (r === undefined) { r = keep.length; map.set(key, r); keep.push(i); }
        rep[i] = r;
      }
      if (keep.length > n * 0.8) return (c[cell] = null);           // quase nada a ganhar
      const out = new THREE.BufferGeometry();
      for (const k in A) {
        const a = A[k], sz = a.itemSize, arr = new a.array.constructor(keep.length * sz);
        for (let j = 0; j < keep.length; j++) { const o = keep[j] * sz; for (let q = 0; q < sz; q++) arr[j * sz + q] = a.array[o + q]; }
        out.setAttribute(k, new THREE.BufferAttribute(arr, sz, a.normalized));
      }
      const ix = g.index, cnt = ix ? ix.count : n, I = [];
      for (let t = 0; t < cnt; t += 3) {
        const a = rep[ix ? ix.getX(t) : t], b = rep[ix ? ix.getX(t + 1) : t + 1], d = rep[ix ? ix.getX(t + 2) : t + 2];
        if (a !== b && b !== d && a !== d) I.push(a, b, d);
      }
      out.setIndex(I);
      if (!g.boundingSphere) g.computeBoundingSphere();
      out.boundingSphere = g.boundingSphere.clone();
      return (c[cell] = out);
    }
    return { bake, simplify, set: (v) => { on = !!v; }, get on() { return on; } };
  })();
