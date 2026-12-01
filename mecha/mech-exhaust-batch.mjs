import * as THREE from './vendor/three.module.js';

// Keep the real animated nodes as pose sources; batch only additive, non-writing flames.
export function createExhaustBatch(root){
 const plumes=[...root.userData.exhaust||[],...(root.userData.controlExhaust||[]).map(j=>j.plume)],sources=[],groups=new Map();
 for(const plume of plumes)plume.traverse(o=>{if(o.isMesh&&o.material.blending===THREE.AdditiveBlending&&!o.material.depthWrite){
  sources.push({object:o,visible:o.visible});const key=[o.geometry.uuid,o.material.uuid,o.castShadow,o.receiveShadow,o.renderOrder,o.layers.mask].join(':');
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);
 }});
 const batches=[];
 for(const objects of groups.values()){
  const first=objects[0],mesh=new THREE.InstancedMesh(first.geometry,first.material,objects.length);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.count=0;
  mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;mesh.renderOrder=first.renderOrder;mesh.layers.mask=first.layers.mask;root.add(mesh);batches.push({mesh,objects});
 }
 root.userData.exhaustBatch={plumes,sources,batches,inverse:new THREE.Matrix4(),matrix:new THREE.Matrix4(),hidden:false};
 return root.userData.exhaustBatch;
}
export function beginExhaustBatch(root){
 const r=root.userData.exhaustBatch;if(!r)return;
 if(!r.plumes.some(p=>p.visible)){for(const {mesh} of r.batches){mesh.count=0;mesh.visible=false;}return;}
 root.updateWorldMatrix(true,true);r.inverse.copy(root.matrixWorld).invert();
 // Resolve every inherited visibility before hiding any source parent.
 for(const {mesh,objects} of r.batches){let count=0;
  for(const object of objects){let visible=true;for(let o=object;o;o=o.parent)if(!o.visible){visible=false;break;}
   if(visible){r.matrix.multiplyMatrices(r.inverse,object.matrixWorld);mesh.setMatrixAt(count++,r.matrix);}
  }
  mesh.count=count;mesh.visible=count>0;if(count){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();}
 }
 for(const source of r.sources){source.visible=source.object.visible;source.object.visible=false;}r.hidden=true;
}
export function endExhaustBatch(root){
 const r=root.userData.exhaustBatch;if(!r?.hidden)return;
 for(const source of r.sources)source.object.visible=source.visible;r.hidden=false;
}
