// FBX (Quaternius) -> JSON simples: posições, normais, índices e grupos por material (cor linear)
const fs=require('fs'),path=require('path');
global.THREE=require('three');
global.fflate=require('three/examples/js/libs/fflate.min.js');
global.self=global;
(0,eval)(fs.readFileSync('node_modules/three/examples/js/loaders/FBXLoader.js','utf8'));
const dir=process.argv[2], out=process.argv[3], files=process.argv.slice(4);
const res={};
for(const f of files){
  const buf=fs.readFileSync(path.join(dir,f)); const ab=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
  const g=new THREE.FBXLoader().parse(ab,''); g.updateMatrixWorld(true);
  let mesh=null; g.traverse(o=>{ if(o.isMesh&&!mesh) mesh=o; });
  let geo=mesh.geometry.clone(); geo.applyMatrix4(mesh.matrixWorld);
  const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  const pos=geo.attributes.position.array, nor=geo.attributes.normal.array;
  const groups=(geo.groups&&geo.groups.length?geo.groups:[{start:0,count:geo.index?geo.index.count:pos.length/3,materialIndex:0}]);
  const idx=geo.index?Array.from(geo.index.array):[...Array(pos.length/3).keys()];
  const gr=groups.map(q=>({m:mats[q.materialIndex].name,c:'#'+mats[q.materialIndex].color.getHexString(),s:q.start,n:q.count}));
  res[f.replace(/\.fbx$/,'')]={pos:Array.from(pos,v=>+v.toFixed(2)),nor:Array.from(nor,v=>+v.toFixed(3)),idx,gr};
}
fs.writeFileSync(out,JSON.stringify(res));
console.log('ok',Object.keys(res).length, (fs.statSync(out).size/1024|0)+'KB');
