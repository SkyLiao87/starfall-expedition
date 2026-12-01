import * as THREE from './vendor/three.module.js';

export const SCENERY_REVISION='sector-lairs-v1';
// Cosmetic seed is independent of combat RNG and stable on sector revisits.
export function buildScenery(state,heightAt,half,glowTexture,environment=null){
 const stage=state.stage||0,root=new THREE.Group();root.name='sector-scenery';
 let seed=2166136261;for(const c of `${stage}:${state.tile?.key||'0,0'}`)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const colors=[['#6d4940','#b29c78','#263a3b','#e4b975'],['#29545d','#568d91','#172f42','#83b6a9'],['#41465c','#7f8798','#232a40','#b5abc9'],['#53413f','#8a7770','#292b36','#e7aa69'],['#6e8f93','#cedad5','#364952','#6be0d5'],['#665243','#b28a52','#332e30','#e4b35d'],['#476953','#b2bc93','#273f35','#afe494']][stage];
 const mats=colors.map((color,i)=>new THREE.MeshStandardMaterial({color,envMap:environment,envMapIntensity:.35,roughness:i===1?.48:.82,metalness:stage<2?.28:.65,...(i===3?{emissive:color,emissiveIntensity:stage===3?.42:.12}:{})}));
 const geometries={box:new THREE.BoxGeometry(1,1,1),cylinder:new THREE.CylinderGeometry(1,1,1,12),cone:new THREE.ConeGeometry(1,1,10),rock:new THREE.IcosahedronGeometry(1,1),ring:new THREE.TorusGeometry(1,.12,6,20),arch:new THREE.TorusGeometry(1,.045,6,24,Math.PI)};
 const vents=[],fragmentBoxes=[];
 const batches=new Map(),dummy=new THREE.Object3D(),local=new THREE.Object3D(),matrix=new THREE.Matrix4();
 const add=(shape,material,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{
  const key=shape+material;if(!batches.has(key))batches.set(key,{shape,material,matrices:[]});
  local.position.set(x,y,z);local.rotation.set(rx,ry,rz);local.scale.set(sx,sy,sz);local.updateMatrix();matrix.multiplyMatrices(dummy.matrix,local.matrix);batches.get(key).matrices.push(matrix.clone());
 };
 const surface=(x,z)=>heightAt(x,z,stage)-Math.max(0,Math.max(Math.abs(x),Math.abs(z))-(half+1))*.48;
 const anchor=(x,z,yaw=0)=>{dummy.position.set(x,surface(x,z),z);dummy.rotation.set(0,yaw,0);dummy.scale.setScalar(1);dummy.updateMatrix();};
 // Dress the existing collision volumes; new solid-looking props never block an empty lane.
 for(const [index,o] of (state.obstacles||[]).entries()){
  anchor(o.x,o.z,o.yaw??random()*Math.PI*2);const r=o.r,h=o.h;
  add('rock',2,0,.10,0,r*.92,.16,r*.92);
  if(o.structure==='prism'){
   add('cylinder',2,0,.31,0,r*.88,.62,r*.88);
   for(const side of [-1,1]){
    add('box',1,side*r*.47,h*.50,0,.58,h*.89,1.55,0,0,side*.10);
    add('box',0,side*r*.54,h*.38,.73,.35,h*.61,.28);
    add('box',3,side*r*.46,h*.59,.82,.16,h*.42,.12,0,0,side*.10);
   }
   add('rock',3,0,h*.63,-.08,.79,h*.38,.66,0,.55,.11);
   add('ring',2,0,h*.48,0,1.52,1.52,.9,Math.PI/2);
   if(index%2===0)add('arch',0,0,h*.57,0,r*.61,h*.36,1.45);
  }else if(o.structure==='rail'){
   const lidY=h*.93,lidHeight=.18,lidWidth=r*1.48,lidDepth=r*1.31;
   add('box',2,0,.24,0,r*1.45,.5,r*1.29);
   add('box',0,0,h*.51,0,r*1.46,h*.83,r*1.28);
   for(const side of [-1,1])for(let i=0;i<7;i++){
    add('box',1,(i-3)*r*.2,h*.51,side*r*.65,.16,h*.85,.14);
    add('box',2,(i-3)*r*.2,h*.87,side*r*.62,.28,.16,.35);
   }
   add('box',1,0,lidY,0,lidWidth,lidHeight,lidDepth);
   fragmentBoxes.push({
    x:o.x,z:o.z,cos:Math.cos(dummy.rotation.y),sin:Math.sin(dummy.rotation.y),
    halfWidth:lidWidth*.5,halfDepth:lidDepth*.5,bottom:dummy.position.y,top:dummy.position.y+lidY+lidHeight*.5,
   });
   add('box',3,-r*.54,h*.87,r*.67,.36,.18,.08);
   if(index%2)for(const x of [-.67,.67])add('box',2,x,h*.987,0,.14,.085,r*1.29);
  }else if(o.structure==='hive'){
   add('cylinder',2,0,.42,0,r*.86,.84,r*.86);
   add('ring',1,0,.80,0,r*.85,r*.85,1.05,Math.PI/2);
   for(const angle of [0,Math.PI/2,Math.PI*.25,Math.PI*.75]){
    add('arch',1,0,.62,0,r*.87,h*.74,r*.87,0,angle,0);
    add('arch',0,0,.66,0,r*.80,h*.68,r*.80,0,angle,0);
   }
   add('rock',0,0,1.28,0,r*.78,1.15,r*.74);
   for(const side of [-1,1])add('cone',3,side*.5,1.82,side*.66,.36,1.49,.36,side*.43,0,side*.38);
   if(index%2===0)add('ring',0,0,h*.42,0,r*.67,r*.67,.7,Math.PI/2);
  }else if(stage===0&&index%3===1){
   const radius=Math.min(r*.45,h*.43);add('cylinder',0,0,h*.46,0,radius,r*1.45,radius,0,0,Math.PI/2);
   for(const sign of [-1,1])add('ring',1,sign*r*.69,h*.46,0,radius*1.04,radius*1.04,radius*.3,0,Math.PI/2);
  }else if(stage===0&&index%3===2){
   add('box',0,0,h*.30,0,r*1.40,h*.6,r*1.25);add('box',2,0,h*.62,0,r*1.45,.12,r*1.3);
   for(let i=0;i<4;i++)add('box',1,(i-1.5)*r*.33,h*.5,-r*.66,.055,h*.66,.08);
   add('box',3,0,h*.64,0,r*.85,.05,.13);
  }else if(stage===0){
   add('box',0,0,h*.32,0,r*1.25,h*.64,r*1.18,0,.12,0);
   add('box',1,0,h*.68,0,r*1.38,.13,r*1.22);
   for(const sign of [-1,1]){add('cylinder',2,sign*r*.30,h*.82,0,r*.22,h*.31,r*.22);add('ring',1,sign*r*.30,h*.86,0,r*.23,r*.23,r*.23,Math.PI/2);}
   for(const z of [-.33,0,.33])add('box',2,0,h*.44,z*r,r*1.28,.08,.055);
  }else if(stage===1){
   add('rock',0,0,h*.32,0,r*.9,h*.5,r*.78,0,.4,.2);
   for(let i=0;i<4;i++){const a=i*Math.PI/2,scale=.45+random()*.45;add('cone',i%2?1:3,Math.sin(a)*r*.45,h*.55,Math.cos(a)*r*.45,r*.20,h*scale,r*.20,.22*Math.cos(a),a,.22*Math.sin(a));}
   add('ring',2,0,h*.25,0,r*.7,r*.7,r*.7,Math.PI/2,.2);
  }else if(stage===2){
   add('box',2,0,h*.25,0,r*1.35,h*.5,r*1.15);
   add('box',1,0,h*.65,0,r*1.40,.16,r*1.1,0,.12,.20);
   for(const sign of [-1,1]){add('box',0,sign*r*.42,h*.35,0,.14,h*.7,r*1.2);add('box',3,sign*r*.42,h*.56,r*.61,.08,.09,r*.28);}
   add('ring',0,0,h*.72,-r*.25,Math.min(r*.38,h*.23),Math.min(r*.38,h*.23),Math.min(r*.38,h*.23),.5,.2);
  }else{
   add('cylinder',0,0,h*.45,0,r*.74,h*.9,r*.74);
   for(const y of [.12,.55,.9])add('ring',1,0,h*y,0,r*.76,r*.76,Math.min(r*.76,h*.4),Math.PI/2);
   for(const sign of [-1,1]){add('cylinder',2,sign*r*.48,h*.46,r*.32,r*.14,h*.83,r*.14);add('box',3,sign*r*.48,h*.87,r*.32,r*.25,.08,r*.25);}
  }
 }
 // Large silhouettes stay outside the playable square and off all four gate approaches.
 for(let i=0;i<8;i++){
  const a=(i+.5)*Math.PI/4,d=half+23,x=Math.sin(a)*d,z=Math.cos(a)*d;
  anchor(x,z,a);const h=9+random()*7;
  add('box',2,0,.4,0,9,.8,7);
  if(stage===0){
   for(const side of [-1,1]){add('box',0,side*2.6,h*.5,0,.7,h,.8);add('box',1,side*2.6,h*.38,0,.9,.45,1.1);}
   add('box',1,0,h,0,7,.7,1.1);add('box',0,0,h-2,0,.5,4,.5);add('ring',2,0,h-4,0,1,1,1);
   for(let k=0;k<3;k++)add('cylinder',0,(k-1)*2.1,1.7,2,1,3.4,1);
  }else if(stage===1){
   for(const side of [-1,1]){add('cylinder',0,side*2.6,h*.4,0,1.1,h*.8,1.1);add('box',1,side*2.6,h*.8,0,2.7,.8,2.7);}
   add('box',0,0,h*.8,0,6,.7,2);
   for(let k=0;k<6;k++){const b=k*Math.PI/3;add('cone',1,Math.sin(b)*4,2,Math.cos(b)*3,.8,4,.8,.25*Math.cos(b),b,.25*Math.sin(b));}
  }else if(stage===2){
   add('cylinder',0,0,h*.38,0,.6,h*.76,.6);
   add('cone',1,0,h*.8,0,4,1.5,4,.65,0,0);add('ring',2,0,h*.8,0,4,4,4,Math.PI/2+.65);
   add('box',2,0,h*.9,1.8,.12,5,.12,.65);for(const sign of [-1,1]){add('box',0,sign*4,h*.35,0,5,.16,3,0,0,sign*.20);for(let k=0;k<4;k++)add('box',1,sign*(2.1+k*1.2),h*.35+.1,0,.08,.04,3);}
  }else if(stage===3){
   for(const side of [-1,1]){add('cylinder',0,side*2.4,h*.5,0,1.6,h,1.6);for(const y of [.15,.5,.88])add('ring',1,side*2.4,h*y,0,1.7,1.7,1.7,Math.PI/2);add('cylinder',2,side*2.4,h+.6,0,1.2,1.2,1.2);}
   add('cylinder',1,0,h*.35,0,.6,5,.6,0,0,Math.PI/2);add('box',3,0,1.2,3,5,.22,.6);vents.push({x,z,y:surface(x,z)+h+1.5});
  }else if(stage===4){
   for(const side of [-1,1]){
    add('box',1,side*3.3,h*.48,0,1.4,h*.96,1.4,0,0,side*.14);
    add('box',3,side*2.8,h*.52,.81,.29,h*.55,.14,0,0,side*.14);
   }
   add('arch',1,0,h*.57,0,4.55,h*.47,2.6,0,0,0);
   add('rock',3,0,h*.85,.2,1.05,h*.26,.92);
  }else if(stage===5){
   for(const side of [-1,1]){
    add('box',0,side*4.2,h*.49,0,.9,h,.9,0,0,-side*.09);
    add('box',2,side*3.3,h*.68,0,.31,h*.61,.41,0,0,side*.64);
   }
   add('box',1,0,h,0,10.4,.82,1.45);
   add('box',2,1.5,h-.75,0,1.16,.89,1.3);
   add('box',3,0,h-.62,.79,8,.12,.12);
  }else{
   for(const dz of [-2,2])add('arch',1,0,.8,dz,5.7,h*.59,3.3);
   for(const side of [-1,0,1])add('box',0,side*4.2,side?h*.4:h*.63,0,.21,.17,5.6);
   for(let i=0;i<4;i++)add('cone',3,(i-1.5)*1.75,1.3,(i%2)*1.9,.61,3.4,.6,.21,0,.13);
  }
 }
 if(stage===5){
  for(const x of [-2.35,2.35])for(let z=-59;z<=59;z+=3.5){
   anchor(x,z);add('box',2,0,.106,0,.23,.045,3.42);add('box',1,0,.115,0,.087,.052,3.42);
  }
  for(let z=-58;z<=58;z+=3.5){anchor(0,z);add('box',0,0,.092,0,5.4,.035,.25);}
 }
 if(stage===6){anchor(0,-4);add('ring',0,0,.03,0,8.1,8.1,.075,Math.PI/2);}
 // Low ground inlays read as road dressing, not pick-ups or solid barricades.
 for(let d=-54;d<=54;d+=18)if(Math.abs(d)>9)for(const side of [-1,1])for(const axis of [0,1]){
  anchor(axis?d:side*6.4,axis?side*6.4:d,axis?Math.PI/2:0);
  add('box',2,0,.07,0,.65,.13,2.2);add('box',3,0,.145,0,.12,.025,1.4);
 }
 // Passable foliage and ground debris fill the open quadrants, keeping roads and POIs clear.
 for(let i=0;i<64;i++){
  const x=(random()-.5)*(half-7)*2,z=(random()-.5)*(half-7)*2;
  if(Math.abs(x)<7||Math.abs(z)<7||(state.pois||[]).some(p=>Math.hypot(p.x-x,p.z-z)<5)||(state.obstacles||[]).some(o=>Math.hypot(o.x-x,o.z-z)<o.r+2))continue;
  anchor(x,z,random()*Math.PI*2);
  for(let j=0;j<4;j++){
   const ox=(random()-.5)*2,oz=(random()-.5)*2;
   if(stage<2)add('cone',stage===0?0:1,ox,.18,oz,.05,.28+random()*.20,.09,.25,random(),.2);
   else add('box',j%2?0:2,ox,.06,oz,.18+random()*.25,.08,.45+random()*.65,0,random()*2,.03);
  }
 }
 const usedGeometry=new Set(),usedMaterials=new Set();let instances=0;
 for(const {shape,material,matrices}of batches.values()){
  const mesh=new THREE.InstancedMesh(geometries[shape],mats[material],matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  mesh.userData.ownedGeometry=!usedGeometry.has(shape);mesh.userData.ownedMaterial=!usedMaterials.has(material);usedGeometry.add(shape);usedMaterials.add(material);root.add(mesh);instances+=matrices.length;
 }
 for(const [shape,geometry]of Object.entries(geometries))if(!usedGeometry.has(shape))geometry.dispose();
 for(const [i,material]of mats.entries())if(!usedMaterials.has(i))material.dispose();
 // One dim point layer; no extra shadow lights, full-screen pass or combat-colored flashes.
 const positions=[];for(let i=0;i<100;i++)positions.push((random()-.5)*half*2,.7+random()*8,(random()-.5)*half*2);
 const dustGeometry=new THREE.BufferGeometry();dustGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 const dustMaterial=new THREE.PointsMaterial({map:glowTexture,color:stage===3?0xbfa78b:stage===1?0x9dbab7:0xc4c1b8,size:stage===1?.055:.04,transparent:true,opacity:.28,depthWrite:false});
 const dust=new THREE.Points(dustGeometry,dustMaterial);dust.userData.ownedGeometry=dust.userData.ownedMaterial=true;root.add(dust);
 // Soft, depth-tested ground light pools suggest local illumination without obscuring actors.
 const pools=new THREE.Group(),poolMaterial=new THREE.MeshBasicMaterial({color:colors[3],map:glowTexture,transparent:true,opacity:stage===3?.13:.08,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const poolGeometry=new THREE.PlaneGeometry(1,1);let first=true;
 for(const o of (state.obstacles||[]).filter((_,i)=>i%3===0)){
  const pool=new THREE.Mesh(poolGeometry,poolMaterial);pool.position.set(o.x,heightAt(o.x,o.z,stage)+.035,o.z);pool.rotation.x=-Math.PI/2;pool.scale.set(5+o.r,5+o.r,1);pool.userData.ownedGeometry=pool.userData.ownedMaterial=first;first=false;pools.add(pool);
 }
 if(first){poolGeometry.dispose();poolMaterial.dispose();}root.add(pools);
 let steam=null;
 if(vents.length){
  const positions=[];for(const v of vents)for(let j=0;j<5;j++)positions.push(v.x+(random()-.5)*2,v.y+j*1.4,v.z+(random()-.5)*2);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  const material=new THREE.PointsMaterial({map:glowTexture,color:0x9e9991,size:3.5,transparent:true,opacity:.14,depthWrite:false});
  steam=new THREE.Points(geometry,material);steam.userData.ownedGeometry=steam.userData.ownedMaterial=true;root.add(steam);
 }
 root.userData={revision:SCENERY_REVISION,dust,pools,steam,instances,batches:batches.size,seed,stage,fragmentBoxes};
 return root;
}

export function updateScenery(root,time,reducedMotion=false){
 if(!root)return;const {dust,stage}=root.userData,t=reducedMotion?0:time;
 dust.position.set(Math.sin(t*.025)*1.5,Math.sin(t*.12)*(stage===1?.45:.12),Math.cos(t*.018)*1.2);
 if(root.userData.steam)root.userData.steam.position.set(Math.sin(t*.1)*.5,t*.35%4,0);
}

const TERRAIN_MAPS=['assets/terrain/rust-dust.webp','assets/terrain/tidal-silt.webp','assets/terrain/lunar-rubble.webp','assets/terrain/furnace-slag.webp','assets/terrain/service-deck.webp'];
export function makeTerrainTexture(stage){
 const repeats=[14,15,13,12,14][stage],texture=new THREE.TextureLoader().load('./'+TERRAIN_MAPS[stage]);
 texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.repeat.set(stage===4?1:repeats,repeats);texture.anisotropy=4;return texture;
}
