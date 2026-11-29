// gera src/gunmdl.js: modelos da Quaternius (CC0) já no referencial de cada arma do jogo, compactados em base64
// referencial do jogo: x = direita, y = cima, z = -u (para a frente é -z); metros
const fs=require('fs');
const S=process.argv[2], OUT=process.argv[3];
delete require.cache[require.resolve('./cfg.js')]; const CFG=require('./cfg.js');
const G=Object.assign(JSON.parse(fs.readFileSync(S+'/all.json')),JSON.parse(fs.readFileSync(S+'/acc.json')));
const ISL=JSON.parse(fs.readFileSync(S+'/isl.json'));
const MATS=['Metal','LightMetal','DarkMetal','Black','Black2','Grey','Wood','DarkWood','Main','MainDark','MainLight','Green','Glass','LightMetal2'];
const Q=20000; // 1/20000 m por unidade (int16 cobre ±1,6 m)
const r4=v=>Math.round(v*1e4)/1e4;

function islandsOf(name){ // ilhas por solda de posição (mesmo critério do islands.js)
  if(ISL[name]) return ISL[name];
  return [];
}
// empacota uma lista de triângulos já transformados: [[x,y,z]x3, mat, part]
function pack(tris){
  const key=new Map(), P=[], I=[], T=[];
  const vid=(p)=>{ const q=p.map(v=>Math.round(v*Q)); for(const v of q) if(Math.abs(v)>32767) throw new Error('fora do int16 '+v); const k=q.join(','); if(!key.has(k)){ key.set(k,P.length/3); P.push(...q); } return key.get(k); };
  for(const t of tris){ I.push(vid(t[0]),vid(t[1]),vid(t[2])); T.push((t[3]&15)|((t[4]&15)<<4)); }
  if(P.length/3>65535) throw new Error('muitos vértices');
  return { p:Buffer.from(new Int16Array(P).buffer).toString('base64'), i:Buffer.from(new Uint16Array(I).buffer).toString('base64'), t:Buffer.from(new Uint8Array(T)).toString('base64') };
}
function matIdx(d,t){ for(const g of d.gr) if(t>=g.s&&t<g.s+g.n){ const k=MATS.indexOf(g.m); if(k<0) throw new Error('material '+g.m); return k; } return 0; }

const DATA={}, META={};
for(const id in CFG){
  const c=CFG[id], d=G[c.model], P=d.pos, I=d.idx, isl=ISL[c.model];
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9; for(let i=0;i<P.length;i+=3){ x0=Math.min(x0,P[i]); x1=Math.max(x1,P[i]); z0=Math.min(z0,P[i+2]); z1=Math.max(z1,P[i+2]); }
  const s=c.L/(x1-x0), zc=(z0+z1)/2;
  const tb=isl[c.trig].bb, tx=(tb[0]+tb[3])/2, ty=(tb[1]+tb[4])/2;
  const du=c.anchor[0]-s*tx, dv=c.anchor[1]-s*ty;
  const U=x=>s*x+du, V=y=>s*y+dv;
  const T=(i)=>[s*(P[3*i+2]-zc), V(P[3*i+1]), -U(P[3*i])];       // modelo (x frente, y cima, z lado) -> jogo
  // peças
  const partNames=Object.keys(c.parts), triPart=new Uint8Array(I.length/3);
  partNames.forEach((name,k)=>{ const sel=c.parts[name]; const ids=typeof sel==='string'? isl.filter(o=>o.bb[1]>=+sel.split('>=')[1]).map(o=>o.i):sel; for(const i of ids) for(const t of isl[i].tris) triPart[t/3]=k+1; });
  const tris=[]; for(let t=0;t<I.length;t+=3) tris.push([T(I[t]),T(I[t+1]),T(I[t+2]),matIdx(d,t),triPart[t/3]]);
  // medidas pela superfície: cada triângulo em (u, v) cortado por uma linha vertical em u
  const T2=tris.map(t=>({p:[0,1,2].map(k=>({u:-t[k][2],v:t[k][1]})),part:t[4],isl:-1}));
  { const owner=new Int32Array(I.length/3).fill(-1); isl.forEach(o=>{ for(const t of o.tris) owner[t/3]=o.i; }); T2.forEach((t,i)=>t.isl=owner[i]); }
  const spanAt=(u,f)=>{ let lo=1e9,hi=-1e9; for(const t of T2){ if(f&&!f(t)) continue; const p=t.p; for(let k=0;k<3;k++){ const a=p[k],b=p[(k+1)%3]; if((a.u-u)*(b.u-u)>0) continue; if(a.u===b.u){ if(a.u===u){ lo=Math.min(lo,a.v,b.v); hi=Math.max(hi,a.v,b.v);} continue; } const v=a.v+(u-a.u)/(b.u-a.u)*(b.v-a.v); lo=Math.min(lo,v); hi=Math.max(hi,v); } } return [lo,hi]; };
  const topAt=(u,f)=>spanAt(u,f)[1];
  const botAt=(u,f)=>spanAt(u,f)[0];
  const verts=[]; for(const t of T2) for(const q of t.p) verts.push({u:q.u,v:q.v,part:t.part});
  const muzU=Math.max(...verts.map(p=>p.u)), mzS=spanAt(muzU-0.003), mzV=(mzS[0]+mzS[1])/2, mzR=(mzS[1]-mzS[0])/2;
  const isV=(i)=>verts.filter((_,k)=>T2[(k/3)|0].isl===i);
  const islSpan=(i,u)=>spanAt(u,t=>t.isl===i);
  let sightTop;
  if(c.sight!=null) sightTop=Math.max(...isV(c.sight).map(p=>p.v));
  else if(c.scope!=null){ const vs=isV(c.scope), u0=Math.min(...vs.map(p=>p.u)), e=vs.filter(p=>p.u<u0+0.015); sightTop=(Math.max(...e.map(p=>p.v))+Math.min(...e.map(p=>p.v)))/2; }
  else sightTop=Math.max(...verts.map(p=>p.v));
  const trigU=c.anchor[0];
  const m={ L:c.L, s:r4(s), sightTop:r4(sightTop), muzzle:[0,r4(mzV),r4(-muzU)], eject:[0.028,r4(topAt(trigU+0.04)-0.02),r4(-(trigU+0.04))],
    sil:[r4(muzU),r4(mzV),r4(Math.min(0.024,Math.max(0.014,mzR+0.004)))], parts:partNames, camo:c.camo, fist:c.fist };
  if(c.optic!=null) m.optic=[c.optic, r4(topAt(c.optic))];
  if(c.hip) m.hip=c.hip;
  if(c.addIrons){ const [ur,uf]=c.addIrons; m.addIrons=[ur,uf,r4(topAt(ur)),r4(topAt(uf))]; m.sightTop=r4(Math.max(m.addIrons[2],m.addIrons[3])+0.02); }
  if(c.parts.mag){ const mv=verts.filter(p=>p.part===partNames.indexOf('mag')+1); m.magTop=r4(Math.max(...mv.map(p=>p.v))); }
  // mão esquerda
  const lh=c.lh;
  if(lh[0]==='support'){
    let [_,u,v,r,o]=lh;
    if(v==null){ const [b,a]=islSpan(c.guard,u); v=(a+b)/2; r=(a-b)/2; }
    m.lh=['support',r4(u),r4(v),r4(r),o]; if(c.lhRot) m.lhRot=c.lhRot;
  } else if(lh[0]==='vgrip'){
    const vs=isV(lh[1]); const u=(Math.max(...vs.map(p=>p.u))+Math.min(...vs.map(p=>p.u)))/2, top=Math.max(...vs.map(p=>p.v)), bot=Math.min(...vs.map(p=>p.v));
    m.lh=['fist',r4(u),r4(top-(top-bot)*0.35),0.05,{wd:0.032,armX:0.8,armY:0.55}];
  }
  // acessório do encaixe "grip": empunhadura vertical, bipé ou choke
  if(c.acc==='Grip'){ const u=m.lh[1]; const bot=botAt(u,t=>!t.part); m.vgrip=[r4(u),r4(bot)]; m.vgripFist=['fist',r4(u),r4(bot-0.04),0.05,{wd:0.03,armX:0.8,armY:0.55}]; }
  if(c.acc==='Bipod'){ const u=muzU-(id==='falcao'?0.3:0.12); m.bipod=[r4(u),r4(botAt(u))]; }
  if(c.acc==='choke') m.choke=1;
  DATA[id]=pack(tris); META[id]=m;
}
// acessórios na escala de cada arma (centralizados no ponto de encaixe: topo no zero)
function packAcc(name, s, topY){ const d=G[name], P=d.pos, I=d.idx; let z0=1e9,z1=-1e9,x0=1e9,x1=-1e9; for(let i=0;i<P.length;i+=3){ z0=Math.min(z0,P[i+2]); z1=Math.max(z1,P[i+2]); x0=Math.min(x0,P[i]); x1=Math.max(x1,P[i]); }
  const zc=(z0+z1)/2, xc=(x0+x1)/2; const T=i=>[s*(P[3*i+2]-zc), s*(P[3*i+1]-topY), -s*(P[3*i]-xc)];
  const tris=[]; for(let t=0;t<I.length;t+=3) tris.push([T(I[t]),T(I[t+1]),T(I[t+2]),matIdx(d,t),0]); return pack(tris); }
const ACC={};
for(const id in META){ if(META[id].vgrip) ACC[id+':grip']=packAcc('Accessories/Grip',META[id].s,42); if(META[id].bipod) ACC[id+':bipod']=packAcc('Accessories/Bipod',META[id].s,9); }
// faca: baioneta (cabo atrás, ponta para -z), 0,33 m
{ const d=G['Accessories/Bayonet_2'], P=d.pos, I=d.idx, s=0.33/116; const T=i=>[s*(P[3*i+2]), s*(P[3*i+1]+2), 0.1-s*(P[3*i]+21)];
  const tris=[]; for(let t=0;t<I.length;t+=3) tris.push([T(I[t]),T(I[t+1]),T(I[t+2]),matIdx(d,t),0]); DATA.knife=pack(tris); }
const js=`// ==GUNMDL-START==
// Modelos de armas: "Ultimate Gun Pack" da Quaternius (quaternius.com), licença CC0 (domínio público).
// Gerado por ferramenta a partir dos FBX: posições em int16 (1/${Q} m), índices uint16, e por triângulo material|peça<<4.
window.GUNMDL = (function () {
  const MATS = ${JSON.stringify(MATS)};
  const DATA = ${JSON.stringify(DATA)};
  const ACC = ${JSON.stringify(ACC)};
  const META = ${JSON.stringify(META)};
  const b64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  const cache = {};
  // devolve { parte: { material: BufferGeometry } } com normais retas (estilo low poly) e UV plano para as texturas
  function geos(key, src) {
    if (cache[key]) return cache[key];
    const d = src[key]; if (!d) return null;
    const P = new Int16Array(b64(d.p)), I = new Uint16Array(b64(d.i)), T = new Uint8Array(b64(d.t));
    const buck = {};
    for (let t = 0; t < T.length; t++) {
      const mat = T[t] & 15, part = T[t] >> 4, k = part + ":" + mat;
      const a = buck[k] || (buck[k] = []);
      for (let j = 0; j < 3; j++) { const v = I[3 * t + j]; a.push(P[3 * v] / ${Q}, P[3 * v + 1] / ${Q}, P[3 * v + 2] / ${Q}); }
    }
    const out = {};
    for (const k in buck) {
      const [part, mat] = k.split(":").map(Number), pos = buck[k], uv = new Float32Array(pos.length / 3 * 2);
      for (let i = 0, j = 0; i < pos.length; i += 3, j += 2) { uv[j] = -pos[i + 2] * 14 + pos[i] * 6; uv[j + 1] = pos[i + 1] * 14; }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      g.computeVertexNormals();
      (out[part] || (out[part] = {}))[MATS[mat]] = g;
    }
    return (cache[key] = out);
  }
  return {
    has: (id) => !!DATA[id] && !!(id === "knife" || META[id]),
    meta: (id) => META[id],
    geos: (id) => geos(id, DATA),
    acc: (key) => geos(key, ACC),
  };
})();
// ==GUNMDL-END==
`;
fs.writeFileSync(OUT,js);
console.log('ok',(js.length/1024|0)+'KB');
for(const id in META) console.log(id,JSON.stringify(META[id]));
