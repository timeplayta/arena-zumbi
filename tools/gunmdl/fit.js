// desenha cada arma de lado no referencial do jogo (u para a frente, v para cima, em metros) e marca:
// mão antiga (círculo laranja + direção da empunhadura), gatilho antigo (ponto vermelho), mão de apoio antiga (círculo azul),
// mira antiga (linha verde), cano antigo (traço verde); mira e cano novos (linhas tracejadas roxas)
const fs=require('fs'); const { chromium } = require('playwright');
const S=process.argv[2]; delete require.cache[require.resolve('./cfg.js')]; const CFG=require('./cfg.js');
const G=JSON.parse(fs.readFileSync(S+'/all.json')), ISL=JSON.parse(fs.readFileSync(S+'/isl.json'));
const only=process.argv[3]?process.argv[3].split(','):Object.keys(CFG);
function xf(id){
  const c=CFG[id], d=G[c.model], P=d.pos, isl=ISL[c.model];
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9; for(let i=0;i<P.length;i+=3){ x0=Math.min(x0,P[i]); x1=Math.max(x1,P[i]); z0=Math.min(z0,P[i+2]); z1=Math.max(z1,P[i+2]); }
  const s=c.L/(x1-x0), zc=(z0+z1)/2;
  const tb=isl[c.trig].bb, tx=(tb[0]+tb[3])/2, ty=(tb[1]+tb[4])/2;
  const anchor=c.anchor||c.old.trig||[c.old.fist[0]+0.07,c.old.fist[1]+0.03];
  const du=anchor[0]-s*tx+(c.du||0), dv=anchor[1]-s*ty+(c.dv||0);
  const T=(x,y,z)=>[s*x+du, s*y+dv, s*(z-zc)];
  const bbT=b=>({u0:s*b[0]+du,u1:s*b[3]+du,v0:s*b[1]+dv,v1:s*b[4]+dv});
  const out={s,du,dv,zc,len:c.L,muzzleU:s*x1+du};
  if(c.sight!=null) out.sightTop=bbT(isl[c.sight].bb).v1;
  if(c.guard!=null) out.guard=bbT(isl[c.guard].bb);
  out.trigNew=[s*tx+du,s*ty+dv];
  return {T,out,d,isl,c};
}
module.exports={xf};
if(require.main===module) (async()=>{
  const br=await chromium.launch();
  for(const id of only){
    const {T,out,d,isl,c}=xf(id);
    const P=d.pos, I=d.idx;
    const triMat=new Array(I.length/3); for(const g of d.gr) for(let t=g.s;t<g.s+g.n;t+=3) triMat[t/3]=g.c;
    const partOf=new Int8Array(I.length/3); let k=1;
    for(const name in c.parts){ const sel=c.parts[name]; const ids=typeof sel==='string'? isl.filter(o=>o.bb[1]>=+sel.split('>=')[1]).map(o=>o.i):sel; for(const i of ids) for(const t of isl[i].tris) partOf[t/3]=k; k++; }
    const tris=[]; for(let t=0;t<I.length;t+=3){ const a=T(P[3*I[t]],P[3*I[t]+1],P[3*I[t]+2]), b=T(P[3*I[t+1]],P[3*I[t+1]+1],P[3*I[t+1]+2]), e=T(P[3*I[t+2]],P[3*I[t+2]+1],P[3*I[t+2]+2]); tris.push([a[0],a[1],b[0],b[1],e[0],e[1],(a[2]+b[2]+e[2])/3,triMat[t/3],partOf[t/3]]); }
    tris.sort((p,q)=>p[6]-q[6]);
    const p=await br.newPage({viewport:{width:1400,height:700}});
    await p.setContent('<canvas id=c width=1400 height=700></canvas>');
    await p.evaluate(([tris,old,out,id,model])=>{
      const cv=document.getElementById('c'),x=cv.getContext('2d'); const W=1400,H=700;
      const L=out.len, uMin=-0.5*L, uMax=out.muzzleU+0.05, span=Math.max(uMax-uMin, 0.5), sc=(W-80)/span, ox=40, vMid=0.0;
      const X=u=>ox+(u-uMin)*sc, Y=v=>H/2-(v-vMid)*sc;
      x.fillStyle='#fff'; x.fillRect(0,0,W,H);
      x.strokeStyle='#eee'; x.lineWidth=1; for(let u=Math.ceil(uMin*20)/20;u<uMax;u+=0.05){ x.beginPath(); x.moveTo(X(u),0); x.lineTo(X(u),H); x.stroke(); }
      for(let v=-0.3;v<=0.3;v+=0.05){ x.beginPath(); x.moveTo(0,Y(v)); x.lineTo(W,Y(v)); x.stroke(); }
      x.strokeStyle='#bbb'; x.beginPath(); x.moveTo(X(0),0); x.lineTo(X(0),H); x.moveTo(0,Y(0)); x.lineTo(W,Y(0)); x.stroke();
      const lin=h=>{ const c=parseInt(h.slice(1),16), f=v=>{ v/=255; v=v<=0.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-0.055; return Math.round(v*255); }; return [f(c>>16),f((c>>8)&255),f(c&255)]; };
      for(const t of tris){ let [r,g,b]=lin(t[7]); if(t[8]===1){r=220;g=60;b=60;} if(t[8]===2){r=60;g=100;b=230;} if(t[8]===3){r=60;g=170;b=60;}
        x.fillStyle=`rgb(${r},${g},${b})`; x.strokeStyle=x.fillStyle; x.beginPath(); x.moveTo(X(t[0]),Y(t[1])); x.lineTo(X(t[2]),Y(t[3])); x.lineTo(X(t[4]),Y(t[5])); x.closePath(); x.fill(); x.stroke(); }
      const dot=(u,v,r,c,f)=>{ x.beginPath(); x.arc(X(u),Y(v),r,0,7); if(f){x.fillStyle=c;x.fill();} else {x.strokeStyle=c;x.lineWidth=2;x.stroke();} };
      // mão antiga: origem e direção da empunhadura (para baixo e para trás, ângulo ang)
      const f=old.fist; dot(f[0],f[1],7,'orange'); x.strokeStyle='orange'; x.lineWidth=3; x.beginPath(); x.moveTo(X(f[0]),Y(f[1])); x.lineTo(X(f[0]-Math.sin(f[2])*0.06),Y(f[1]-Math.cos(f[2])*0.06)); x.stroke();
      if(old.trig) dot(old.trig[0],old.trig[1],4,'red',1);
      dot(out.trigNew[0],out.trigNew[1],3,'#800',1);
      const s=old.sup; x.strokeStyle='blue'; x.lineWidth=2; x.beginPath(); x.arc(X(s[0]),Y(s[1]),s[2]*sc,0,7); x.stroke();
      x.strokeStyle='green'; x.lineWidth=1; x.beginPath(); x.moveTo(0,Y(old.sightTop)); x.lineTo(W,Y(old.sightTop)); x.stroke();
      x.beginPath(); x.moveTo(X(old.muzzle[1]),Y(old.muzzle[0])-20); x.lineTo(X(old.muzzle[1]),Y(old.muzzle[0])+20); x.stroke();
      x.setLineDash([6,4]); x.strokeStyle='purple';
      if(out.sightTop!=null){ x.beginPath(); x.moveTo(0,Y(out.sightTop)); x.lineTo(W,Y(out.sightTop)); x.stroke(); }
      x.beginPath(); x.moveTo(X(out.muzzleU),0); x.lineTo(X(out.muzzleU),H); x.stroke();
      if(out.guard){ x.strokeRect(X(out.guard.u0),Y(out.guard.v1),(out.guard.u1-out.guard.u0)*sc,(out.guard.v1-out.guard.v0)*sc); }
      x.setLineDash([]); x.fillStyle='#000'; x.font='16px sans-serif'; x.fillText(id+' ← '+model+'   grade 5 cm   s='+out.s.toFixed(5),10,20);
    },[tris,c.old||{fist:c.fist,trig:c.anchor,sup:[c.lh[1],c.lh[2]||0,c.lh[3]||0.02],sightTop:0,muzzle:[0,0]},out,id,c.model]);
    await p.screenshot({path:S+'/fit_'+id+'.png'}); await p.close();
    console.log(id, JSON.stringify({sightTop:out.sightTop&&+out.sightTop.toFixed(4), muzzleU:+out.muzzleU.toFixed(3), guard:out.guard&&Object.fromEntries(Object.entries(out.guard).map(([k,v])=>[k,+v.toFixed(3)]))}));
  }
  await br.close();
})();
