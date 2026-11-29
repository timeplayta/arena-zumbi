// separa cada modelo em ilhas (componentes conectados por posição) e desenha cada ilha com uma cor e um número
const fs=require('fs');
const G=Object.assign(JSON.parse(fs.readFileSync(process.argv[2])),JSON.parse(fs.readFileSync(process.argv[3])));
const names=process.argv[5].split(',');
const out={};
for(const n of names){
  const d=G[n], P=d.pos, I=d.idx, nv=P.length/3;
  // solda por posição
  const key=i=>Math.round(P[3*i]*10)+','+Math.round(P[3*i+1]*10)+','+Math.round(P[3*i+2]*10);
  const id=new Map(), w=new Int32Array(nv); for(let i=0;i<nv;i++){ const k=key(i); if(!id.has(k)) id.set(k,id.size); w[i]=id.get(k); }
  const par=[...Array(id.size).keys()], f=x=>{ while(par[x]!==x){ par[x]=par[par[x]]; x=par[x]; } return x; };
  for(let t=0;t<I.length;t+=3){ const a=f(w[I[t]]),b=f(w[I[t+1]]),c=f(w[I[t+2]]); par[b]=a; par[f(c)]=a; }
  const isl=new Map();
  const matOf=t=>{ for(const g of d.gr) if(t>=g.s&&t<g.s+g.n) return g.m; return '?'; };
  for(let t=0;t<I.length;t+=3){ const r=f(w[I[t]]); if(!isl.has(r)) isl.set(r,{tris:[],mats:new Set(),bb:[1e9,1e9,1e9,-1e9,-1e9,-1e9]}); const o=isl.get(r); o.tris.push(t); o.mats.add(matOf(t));
    for(const k of [I[t],I[t+1],I[t+2]]) for(let a=0;a<3;a++){ o.bb[a]=Math.min(o.bb[a],P[3*k+a]); o.bb[a+3]=Math.max(o.bb[a+3],P[3*k+a]); } }
  const arr=[...isl.values()].sort((a,b)=>a.bb[0]-b.bb[0]);
  out[n]=arr.map((o,i)=>({i,n:o.tris.length,m:[...o.mats].join('/'),bb:o.bb.map(v=>Math.round(v)),tris:o.tris}));
  console.log(n,'ilhas',arr.length); arr.forEach((o,i)=>console.log('  ',i,o.tris.length,[...o.mats].join('/'),'x',Math.round(o.bb[0]),Math.round(o.bb[3]),'y',Math.round(o.bb[1]),Math.round(o.bb[4]),'z',Math.round(o.bb[2]),Math.round(o.bb[5])));
}
fs.writeFileSync(process.argv[4],JSON.stringify(out));
