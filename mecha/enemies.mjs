import * as THREE from './vendor/three.module.js';
import {loadModel} from './model-loader.mjs?v=guardian-art-6';
import {clone} from './vendor/SkeletonUtils.js';
import {crowdIndices} from './assets/enemies/crowd-lod.mjs?v=2';
import {createEliteArmor,sampleEliteArmor} from './elite-armor.mjs?v=2';
import {applyBossJointMotion} from './boss-motion.mjs?v=boss-cover-passage-1';

export const ENEMY_IDS=['grunt','fast','tank','ranged','rust','tide','orbit','furnace'];
const assetVersions={grunt:'sculpt-v6',fast:'sculpt-v3-2',ranged:'sculpt-v3-2',tank:'sculpt-v4',rust:'sculpt-v4-2',tide:'sculpt-v5',orbit:'sculpt-v5',furnace:'sculpt-v5'};
const guardianVariants={rust:'shockwave',tide:'water',orbit:'sweep',furnace:'meteor'};
export const enemyModelUrl=id=>`assets/enemies/${id}.glb${assetVersions[id]?'?v='+assetVersions[id]:''}`;
const assets=new Map(),poses=new Map();
export function applyEnemySurface(material){
 if(!['skin','shell'].includes(material.name))return;
 const skin=material.name==='skin';
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vCarapace;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvCarapace = transformed;');
  shader.fragmentShader='varying vec3 vCarapace;\nfloat chitinHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}\nfloat chitinNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mix(chitinHash(i),chitinHash(i+vec3(1,0,0)),f.x),mix(chitinHash(i+vec3(0,1,0)),chitinHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(chitinHash(i+vec3(0,0,1)),chitinHash(i+vec3(1,0,1)),f.x),mix(chitinHash(i+vec3(0,1,1)),chitinHash(i+vec3(1,1,1)),f.x),f.y),f.z);}\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>\nfloat grain=chitinNoise(vCarapace*${skin?'72.0':'50.0'});float scar=chitinNoise(vCarapace*${skin?'16.0':'11.0'});diffuseColor.rgb*=mix(${skin?'0.84':'0.80'},1.08,grain);diffuseColor.rgb*=mix(0.85,1.0,smoothstep(0.22,0.44,scar));`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+grain*0.10-0.03,0.25,0.93);');
 };
 material.customProgramCacheKey=()=>`chitin-v2-${skin?'skin':'cast'}`;
}
export const enemyLoaded=id=>assets.has(id);
export const enemyRevision=id=>assets.get(id)?.artRevision||'loading';
export function enemyPartKey(part){
 const geometry=part.source.geometry,position=geometry.attributes.position.array,index=geometry.index.array;
 if(!(position instanceof Float32Array))return '';
 const bits=new Uint32Array(position.buffer,position.byteOffset,position.length);
 let hash=2166136261;
 for(const value of bits)hash=Math.imul(hash^value,16777619);
 for(const value of index)hash=Math.imul(hash^value,16777619);
 return part.material.name+':'+(hash>>>0).toString(16);
}
function compactEnemyPart(part){
 const packed=crowdIndices[enemyPartKey(part)];
 if(!packed)return part;
 const source=part.geometry,data=atob(packed[1]),indices=new Uint16Array(packed[0]);
 const lookup=new Map(),vertices=[];
 let offset=0,vertex=0;
 for(let i=0;i<indices.length;i++){
  let delta=0,shift=0,byte;
  do{byte=data.charCodeAt(offset++);delta|=(byte&127)<<shift;shift+=7;}while(byte&128);
  vertex+=(delta>>>1)^-(delta&1);
  if(!lookup.has(vertex)){lookup.set(vertex,vertices.length);vertices.push(vertex);}
  indices[i]=lookup.get(vertex);
 }
 const copy=attribute=>{
  const stride=attribute.itemSize,values=new attribute.array.constructor(vertices.length*stride);
  for(let i=0;i<vertices.length;i++)for(let axis=0;axis<stride;axis++)values[i*stride+axis]=attribute.array[vertices[i]*stride+axis];
  return new THREE.BufferAttribute(values,stride,attribute.normalized);
 };
 const geometry=new THREE.BufferGeometry();geometry.setIndex(new THREE.BufferAttribute(indices,1));
 for(const [name,attribute] of Object.entries(source.attributes))geometry.setAttribute(name,copy(attribute));
 for(const [name,targets] of Object.entries(source.morphAttributes))geometry.morphAttributes[name]=targets.map(copy);
 return {geometry,material:part.material};
}
export async function loadEnemy(id,environment){
 const asset=await loadModel(enemyModelUrl(id));
 asset.scene.traverse(o=>{if(o.userData.artRevision){asset.artRevision=o.userData.artRevision;asset.gaitStride=o.userData.gaitStride||0;}});
 for(const name of ['Idle','Move','Attack','Hit'])if(!asset.animations.some(c=>c.name===name))throw new Error(`Missing ${id} ${name}`);
 asset.scene.traverse(o=>{if(o.isMesh){applyEnemySurface(o.material);o.material.envMap=environment;o.material.envMapIntensity=.48;o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
 if(ENEMY_IDS.indexOf(id)<4){
  const baked=bakeEnemyPoses(asset,id,environment),far=baked.parts.map(compactEnemyPart);
  baked.farParts=far.some((part,i)=>part!==baked.parts[i])?far:[];
  poses.set(id,baked);
 }
 assets.set(id,asset);return asset;
}

// Preserve the authored continuous skin. Native per-instance morph textures share
// sampled skeletal poses; hundreds of independent AnimationMixers are unnecessary.
export function bakeEnemyPoses(asset,eliteKind,environment){
 const model=clone(asset.scene),mixer=new THREE.AnimationMixer(model),parts=[];
 model.updateMatrixWorld(true);
 const elite=eliteKind?createEliteArmor(eliteKind,model,environment):null;
 model.traverse(o=>{if(o.isSkinnedMesh){
  const geometry=o.geometry.clone();geometry.applyMatrix4(o.matrixWorld);geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight');
  geometry.morphAttributes={position:[],normal:[]};geometry.morphTargetsRelative=false;
  parts.push({source:o,geometry,material:o.material});
 }});
 const ranges={};let count=0;const vector=new THREE.Vector3(),bounds=new THREE.Box3(),poseBounds=new THREE.Box3();
 for(const [name,samples,loop] of [['Idle',3,true],['Move',6,true],['Attack',5,false]]){
  const clip=asset.animations.find(c=>c.name===name),action=mixer.clipAction(clip);action.play();ranges[name]={offset:count,count:samples};
  for(let frame=0;frame<samples;frame++){
   mixer.setTime(clip.duration*(loop?frame/samples:frame/Math.max(1,samples-1)));model.updateMatrixWorld(true);
   for(const part of parts){
    const mesh=part.source;mesh.skeleton.update();const positions=mesh.geometry.attributes.position,attr=new THREE.Float32BufferAttribute(new Float32Array(positions.count*3),3);
    for(let i=0;i<positions.count;i++){vector.fromBufferAttribute(positions,i);mesh.applyBoneTransform(i,vector);vector.applyMatrix4(mesh.matrixWorld);attr.setXYZ(i,vector.x,vector.y,vector.z);}
    // Recompute deformed normals, including curved armor, from the actual posed surface.
    const surface=new THREE.BufferGeometry();surface.setAttribute('position',attr);surface.setIndex(part.geometry.index);surface.computeVertexNormals();
    bounds.union(poseBounds.setFromBufferAttribute(attr));
    part.geometry.morphAttributes.position.push(attr);part.geometry.morphAttributes.normal.push(surface.attributes.normal);surface.dispose();
   }
   if(elite)sampleEliteArmor(elite);
   count++;
  }
  action.stop();
 }
 mixer.stopAllAction();mixer.uncacheRoot(model);
 const eliteBox=elite?bounds.clone().union(elite.bounds):null;
 if(elite){for(const piece of elite.pieces)piece.geometry.dispose();elite.pieces.length=0;}
 // The boxes enclose all blended poses as well as the sampled endpoints.
 return {parts,ranges,count,elite,bounds:bounds.getBoundingSphere(new THREE.Sphere()),eliteBounds:eliteBox?.getBoundingSphere(new THREE.Sphere()),eliteHeight:eliteBox?.max.y||0,gaitStride:asset.gaitStride||1.15};
}
export function makeEnemyBatch(id,capacity=512){
 const posesForType=poses.get(id);if(!posesForType)return null;
 const build=parts=>parts.map(part=>{
  const mesh=new THREE.InstancedMesh(part.geometry,part.material,capacity);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.count=capacity;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.castShadow=false;
  // Allocate at full capacity before setting visible count, as setMorphAt sizes once.
  mesh.setMorphAt(0,{morphTargetInfluences:new Array(posesForType.count).fill(0)});mesh.count=0;return {mesh};
 });
 return {authored:true,batches:build(posesForType.parts),farBatches:build(posesForType.farParts),eliteBatches:build(posesForType.elite?[posesForType.elite]:[]),poses:posesForType,weights:new Array(posesForType.count).fill(0),actors:new Map()};
}
const color=new THREE.Color(),patina=new THREE.Color(),armorColor=new THREE.Color();
const patrolTones=[[.87,.86,.91],[1.13,1.09,.96],[1,1,1]];
export function setEnemyInstance(batch,index,enemy,matrix,t,far=false,eliteIndex=-1){
 let actor=batch.actors.get(enemy.id);
 if(!actor){actor={x:enemy.x,z:enemy.z,t,phase:(enemy.id*.61803398875)%1,cooldown:enemy.attackCooldown||0,contact:enemy.contactCooldown||0,attackAt:-10,speed:0};batch.actors.set(enemy.id,actor);}
 const dt=Math.max(0,t-actor.t),distance=Math.hypot(enemy.x-actor.x,enemy.z-actor.z),speed=dt>0?distance/dt:actor.speed;
 if((enemy.attackCooldown||0)>actor.cooldown+.2||(enemy.contactCooldown||0)>actor.contact+.2)actor.attackAt=t;
 if(dt>0)actor.phase=(actor.phase+dt*(speed>.15?Math.min(4.2,speed/batch.poses.gaitStride):.12))%1;
 actor.x=enemy.x;actor.z=enemy.z;actor.t=t;actor.speed=speed;actor.cooldown=enemy.attackCooldown||0;actor.contact=enemy.contactCooldown||0;
 if(index<0)return;
 actor.far=far;
 const attacking=t-actor.attackAt<.55,charging=enemy.type==='ranged'&&enemy.attackCooldown>0&&enemy.attackCooldown<.4,range=batch.poses.ranges[attacking||charging?'Attack':speed>.15?'Move':'Idle'];
 const frame=attacking?(.70+.30*Math.min(1,(t-actor.attackAt)/.55))*(range.count-1):charging?.70*(1-enemy.attackCooldown/.4)*(range.count-1):actor.phase*range.count;
 const a=Math.min(range.count-1,Math.floor(frame)),b=attacking||charging?Math.min(a+1,range.count-1):(a+1)%range.count,u=frame-Math.floor(frame);
 batch.weights.fill(0);batch.weights[range.offset+a]+=1-u;batch.weights[range.offset+b]+=u;
 color.setRGB(enemy.hit>0?1.65:enemy.elite?1.25:1,enemy.hit>0?1.25:enemy.elite?.90:1,enemy.hit>0?1.10:enemy.elite?.72:1);
 const patinated=!(enemy.hit>0)&&!enemy.elite&&(enemy.type==='fast'||enemy.type==='ranged');
 if(patinated)patina.setRGB(...patrolTones[enemy.id%patrolTones.length]);
 for(const {mesh} of (far?batch.farBatches:batch.batches)){mesh.setMatrixAt(index,matrix);mesh.setMorphAt(index,{morphTargetInfluences:batch.weights});mesh.setColorAt(index,patinated&&mesh.material.name==='shell'?patina:color);}
 if(eliteIndex>=0){
  const mesh=batch.eliteBatches[0].mesh;
  armorColor.setRGB(enemy.hit>0?1.55:1,enemy.hit>0?1.35:1,enemy.hit>0?1.18:1);
  mesh.setMatrixAt(eliteIndex,matrix);mesh.setMorphAt(eliteIndex,{morphTargetInfluences:batch.weights});mesh.setColorAt(eliteIndex,armorColor);
 }
}
export function finishEnemyBatch(batch,alive,visibleCount=alive.length,farCount=0,eliteCount=0){
 const ids=new Set(alive.map(e=>e.id));for(const id of batch.actors.keys())if(!ids.has(id))batch.actors.delete(id);
 const update=(list,count)=>{for(const {mesh} of list){mesh.count=count;if(count){mesh.instanceMatrix.needsUpdate=true;mesh.morphTexture.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}}};
 update(batch.batches,visibleCount);update(batch.farBatches,farCount);update(batch.eliteBatches,eliteCount);
}
export function makeEnemyModel(id){
 const asset=assets.get(id);if(!asset)return null;
 const group=new THREE.Group(),model=clone(asset.scene);group.add(model);model.updateMatrixWorld(true);
 const mixer=new THREE.AnimationMixer(model),actions=Object.fromEntries(asset.animations.map(c=>[c.name,mixer.clipAction(c)]));actions.Attack.setLoop(THREE.LoopOnce,1).clampWhenFinished=true;actions.Hit.setLoop(THREE.LoopOnce,1);
 const bounds=new THREE.Box3().setFromObject(model);group.userData={authored:true,kind:id,revision:asset.artRevision,gaitStride:asset.gaitStride,model,mixer,actions,active:null,height:bounds.max.y,frameBounds:bounds.clone(),pattern:null,attackUntil:0,previous:null};
 if(guardianVariants[id]){
  group.userData.joints=new Map();
  model.traverse(mesh=>{
  if(mesh.isBone)group.userData.joints.set(mesh.name,mesh);
  if(!['pressure','signal'].includes(mesh.material?.name))return;
  mesh.material=mesh.material.clone();
  mesh.userData.ownedMaterial=true;
  group.userData.attackLamp=mesh.material;
  });
 }
 return group;
}
export function animateEnemyModel(group,enemy,t,dt,effects=[],recovery=null,motion=null){
 const r=group.userData;if(dt<=0)return;
 for(const original of r.jointOverrides||[]){
  const [joint,position,rotation]=original;
  joint.position.copy(position);joint.quaternion.copy(rotation);
 }
 const own=effects.filter(f=>f.owner===enemy.id&&f.type==='telegraph');
 let attackPhase=null;
 if(r.attackLamp){
  const variant=guardianVariants[r.kind];
  const matches=f=>f.variant===variant||r.kind==='rust'&&f.bossMove==='slag';
  const warning=motion?.warning||own.find(f=>f.ultimateLead)||own.reduce((first,f)=>(matches(f)||f.bossBasic)&&(!first||f.life<first.life)?f:first,null);
  const impact=effects.findLast(f=>f.owner===enemy.id&&(f.type==='bossBurst'||f.type!=='telegraph'&&matches(f)));
  const charge=warning?THREE.MathUtils.clamp(1-warning.life/warning.maxLife,0,1):0;
  const release=motion?.release||impact;
  const age=release?Math.max(0,release.maxLife-release.life):Infinity;
  const pulse=age<.18?Math.sin(Math.PI*age/.18):0;
  const settled=recovery?THREE.MathUtils.smoothstep(recovery.age,0,recovery.hold):0;
  if(recovery&&recovery.age<recovery.hold)attackPhase=(recovery.move==='rustWave'?.96:.73)+(recovery.move==='rustWave'?.04:.27)*settled;
  else if(warning)attackPhase=.70*charge+pulse*.16;
  else if(!recovery&&age<.32)attackPhase=.70+.29*age/.32;
  const discharge=recovery?.move ? .66*(1-settled) : .65*Math.max(0,1-age/.32);
  r.attackLamp.emissiveIntensity=.16+(warning?(warning.ultimateLead?4:2.4)*charge:discharge);
 }
 if(own.length&&r.pattern!==enemy.pattern){r.pattern=enemy.pattern;r.attackUntil=t+Math.max(...own.map(f=>f.life))+.28;}
 const moved=r.previous?Math.hypot(enemy.x-r.previous.x,enemy.z-r.previous.z):0;r.previous={x:enemy.x,z:enemy.z};
 const attacking=r.attackLamp?attackPhase!==null:t<r.attackUntil;
 const next=attacking?'Attack':moved/dt>.12?'Move':'Idle';
 if(next!==r.active){const old=r.actions[r.active],action=r.actions[next];action.reset().setEffectiveWeight(1).setEffectiveTimeScale(next==='Attack'?action.getClip().duration/(Math.max(.15,r.attackUntil-t)):1).play();if(old)old.crossFadeTo(action,.14,false);r.active=next;}
 if(attackPhase!==null){
  const action=r.actions.Attack;
  action.paused=true;
  action.time=attackPhase*action.getClip().duration;
 }
 if(next==='Move'&&r.gaitStride>0)r.actions.Move.setEffectiveTimeScale(Math.max(.25,Math.min(2.5,r.actions.Move.getClip().duration*moved/dt/r.gaitStride)));
 r.mixer.update(dt);
 if(r.joints)applyBossJointMotion(r,motion);
}
