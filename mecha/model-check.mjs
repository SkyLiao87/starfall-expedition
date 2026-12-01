import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from './vendor/three.module.js';
import {clone} from './vendor/SkeletonUtils.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {createCampaign,normalizeCampaign,assignCrew} from './campaign.mjs';
const chassis=['lancer','bulwark'].includes(process.argv[2])?process.argv[2]:'weissritter';
const buffer=fs.readFileSync(new URL(`./assets/${chassis==='weissritter'?'weissritter-forged':chassis}.glb`,import.meta.url));
const gltf=await new GLTFLoader().parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),'');
assert.deepEqual(gltf.animations.map(a=>a.name).sort(),['Attack','Brake','Dash','Guard','Idle','Run','Ultimate']);
let revision;gltf.scene.traverse(o=>{if(o.userData.artRevision)revision=o.userData.artRevision;});assert.equal(revision,chassis==='weissritter'?'weissritter-forged-9':'propulsion-v9');
const meshes=[];gltf.scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});for(const prefix of ['01_','02_','04_','05_','11_','14_'])assert.ok(meshes.some(m=>m.material.name.startsWith(prefix)),`missing surface class ${prefix}`);assert.equal(meshes[0].skeleton.bones.length,chassis==='lancer'?47:48);let triangles=0;for(const mesh of meshes){const weights=mesh.geometry.attributes.skinWeight;for(let i=0;i<weights.count;i++)assert.ok(Math.abs(Math.max(weights.getX(i),weights.getY(i),weights.getZ(i),weights.getW(i))-1)<1e-5,'armor stays rigid at joints');triangles+=(mesh.geometry.index?.count||mesh.geometry.attributes.position.count)/3;}
const surface=prefix=>meshes.find(m=>m.material.name.startsWith(prefix)).material;
assert.ok(surface('05_').metalness>.80&&surface('01_').metalness<.10,'machined steel and painted armor have distinct metallic response');
assert.ok(surface('01_').roughness-surface('05_').roughness>.12&&surface('15_').roughness>.70,'satin paint, machined metal and flexible seals retain different highlight widths');
if(chassis==='weissritter'){
 const ceramic=surface('01_Pearl_ceramic');
 assert.ok(ceramic.roughness>=.64&&(ceramic.clearcoat??0)<=.03,'the white armor exports with a matte ceramic finish');
 const enamel=meshes.find(m=>m.material.name.startsWith('02_Cobalt_enamel')).geometry.attributes.color;
 assert.ok(enamel?.count>0,'wear must be present in the exported color attribute');
 const blueTones=new Set();
 for(let i=0;i<enamel.count;i++){
  const red=enamel.getX(i),blue=enamel.getZ(i);
  assert.ok(blue>red*6,'the painted bevels must stay blue after export');
  blueTones.add(blue);
 }
 assert.ok(blueTones.size>=6,'the bevels retain spatial color variation');
}
gltf.scene.updateMatrixWorld(true);const muzzle=gltf.scene.getObjectByName('Rifle_muzzle'),breech=gltf.scene.getObjectByName('Rifle_breech');const weaponCarrier=chassis==='weissritter'?'rifleR':'handR';assert.equal(muzzle?.parent.name,weaponCarrier);assert.equal(breech?.parent.name,weaponCarrier);if(chassis==='weissritter')assert.equal(muzzle.parent.parent.name,'handR');for(let i=0;i<4;i++)assert.equal(gltf.scene.getObjectByName('Thruster_'+i)?.parent.name,'backpack');const rifleLength=muzzle.getWorldPosition(new THREE.Vector3()).distanceTo(breech.getWorldPosition(new THREE.Vector3()));assert.ok(rifleLength>1.5&&rifleLength<3);
for(const side of ['R','L'])for(const joint of ['knee','elbow']){
 const ram=gltf.scene.getObjectByName(`${joint}_ram${side}`),rod=gltf.scene.getObjectByName(`${joint}_rod${side}`);
 assert.ok(ram?.isBone&&rod?.isBone,'telescoping joint has two independently weighted components');
 assert.equal(ram.parent.name,(joint==='knee'?'thigh':'upperarm')+side);assert.equal(rod.parent.name,(joint==='knee'?'shin':'forearm')+side);
 assert.equal(gltf.scene.getObjectByName(`Joint_stator_${joint}_${side}`)?.parent.name,(joint==='knee'?'thigh':'upperarm')+side);
 assert.equal(gltf.scene.getObjectByName(`Joint_rotor_${joint}_${side}`)?.parent.name,(joint==='knee'?'shin':'forearm')+side);
}
const armorDepth={};for(const name of ['spine','shoulderR','shinR']){
 const box=new THREE.Box3();for(const mesh of meshes){mesh.skeleton.update();const a=mesh.geometry.attributes,indices=a.skinIndex;for(let i=0;i<a.position.count;i++){
  if(mesh.skeleton.bones[indices.getX(i)]?.name!==name)continue;
  const point=new THREE.Vector3().fromBufferAttribute(a.position,i);mesh.applyBoneTransform(i,point);box.expandByPoint(point.applyMatrix4(mesh.matrixWorld));
 }}armorDepth[name]=+box.getSize(new THREE.Vector3()).z.toFixed(3);
 assert.ok(armorDepth[name]>(name==='spine'?1.15:.85),`${name} needs wrapped side and rear volume`);
}
const proportions={hip:gltf.scene.getObjectByName('pelvis').getWorldPosition(new THREE.Vector3()).y,head:gltf.scene.getObjectByName('head').getWorldPosition(new THREE.Vector3()).y};proportions.legToHead=proportions.hip/proportions.head;assert.ok(proportions.legToHead>(chassis==='bulwark'?.61:.63),'longer leg proportion is present in the exported bind frame');
proportions.headAboveShoulder=proportions.head-gltf.scene.getObjectByName('upperarmR').getWorldPosition(new THREE.Vector3()).y;assert.ok(proportions.headAboveShoulder>.30&&proportions.headAboveShoulder<.48,'helmet sits lower between the shoulder castings');
if(chassis==='weissritter'){
 let highest=-Infinity;for(const mesh of meshes){mesh.skeleton.update();const a=mesh.geometry.attributes;for(let i=0;i<a.position.count;i++){if(!mesh.skeleton.bones[a.skinIndex.getX(i)].name.startsWith('wing_upper'))continue;const p=new THREE.Vector3().fromBufferAttribute(a.position,i);mesh.applyBoneTransform(i,p);highest=Math.max(highest,p.applyMatrix4(mesh.matrixWorld).y);}}
 proportions.upperWingTip=highest;assert.ok(highest-proportions.head>1.6,'upper wing tips rise above the crown rather than stretching horizontally');
}
const duplicate=clone(gltf.scene);const duplicateMesh=duplicate.getObjectByProperty('isSkinnedMesh',true);assert.notEqual(duplicateMesh.skeleton.bones[0],meshes[0].skeleton.bones[0]);
const duplicateMixer=new THREE.AnimationMixer(duplicate);duplicateMixer.clipAction(gltf.animations.find(c=>c.name==='Run')).play();duplicateMixer.update(.23);assert.notDeepEqual(duplicate.getObjectByName('thighR').quaternion.toArray(),gltf.scene.getObjectByName('thighR').quaternion.toArray(),'each crew member owns its animation skeleton');
const mixer=new THREE.AnimationMixer(gltf.scene),v=new THREE.Vector3();
const pelvis=gltf.scene.getObjectByName('pelvis');
const hipPanels=[];
for(const side of ['R','L'])for(const prefix of ['skirt','hip_side','hip_rear']){
 const panel=gltf.scene.getObjectByName(prefix+side);assert.ok(panel?.isBone,`missing independent ${prefix} hinge`);assert.equal(panel.parent,pelvis);
 let weighted=0;for(const mesh of meshes){const a=mesh.geometry.attributes;for(let i=0;i<a.position.count;i++)if(mesh.skeleton.bones[a.skinIndex.getX(i)]===panel)weighted++;}
 assert.ok(weighted>150,`${prefix} must carry real armor geometry`);
 hipPanels.push({panel,hinge:pelvis.worldToLocal(panel.getWorldPosition(new THREE.Vector3())),rotations:[]});
}
const idle=mixer.clipAction(gltf.animations.find(c=>c.name==='Idle')).play();mixer.setTime(0);const restingWing=gltf.scene.getObjectByName('wing_upperR').quaternion.clone();idle.stop();
const dash=mixer.clipAction(gltf.animations.find(c=>c.name==='Dash')).play();mixer.setTime(.2);assert.ok(gltf.scene.getObjectByName('wing_upperR').quaternion.angleTo(restingWing)>.1,'wing hinge folds during boost');dash.stop();
const attack=mixer.clipAction(gltf.animations.find(c=>c.name==='Attack')).play();
if(chassis==='bulwark')for(const phase of [.35,.5,.65]){
 mixer.setTime(attack.getClip().duration*phase);gltf.scene.updateMatrixWorld(true);
 const heel=gltf.scene.getObjectByName('Heel_contact_L').getWorldPosition(new THREE.Vector3()).y,toe=gltf.scene.getObjectByName('Toe_contact_L').getWorldPosition(new THREE.Vector3()).y;
 assert.ok(toe>0&&toe<.07&&heel-toe>.06,'rear forefoot remains planted while the heel releases during the sword cut');
}
const weaponAxis=()=>muzzle.getWorldPosition(new THREE.Vector3()).sub(breech.getWorldPosition(new THREE.Vector3())).normalize();
mixer.setTime(0);gltf.scene.updateMatrixWorld(true);const loweredAxis=weaponAxis();
mixer.setTime(attack.getClip().duration*.35);gltf.scene.updateMatrixWorld(true);const raisedAxis=weaponAxis();
assert.ok(loweredAxis.angleTo(raisedAxis)>.9,'weapon rotates with the wrist during attack, not only the arm position');
if(chassis!=='bulwark')assert.ok(Math.abs(raisedAxis.y)<.25,'rifle aims horizontally during its firing hold');
const thoraxAxis=gltf.scene.getObjectByName('neck').getWorldPosition(new THREE.Vector3()).sub(gltf.scene.getObjectByName('spine').getWorldPosition(new THREE.Vector3())).normalize();
assert.ok(thoraxAxis.y>.9,'waist turns around the vertical axis instead of tipping sideways');attack.stop();
const brake=mixer.clipAction(gltf.animations.find(c=>c.name==='Brake')).play();mixer.setTime(0);gltf.scene.updateMatrixWorld(true);const compressedPelvis=pelvis.getWorldPosition(new THREE.Vector3());mixer.setTime(brake.getClip().duration*.99);gltf.scene.updateMatrixWorld(true);const recoveredPelvis=pelvis.getWorldPosition(new THREE.Vector3());assert.ok(recoveredPelvis.y-compressedPelvis.y>.20,'braking squat moves vertically');assert.ok(Math.abs(recoveredPelvis.z-compressedPelvis.z)<.01,'braking squat must not slide the hip forward');brake.stop();
const run=mixer.clipAction(gltf.animations.find(c=>c.name==='Run')).play(),stanceHeights=[];
for(const phase of [0,.1,.2,.3,.4,.48]){mixer.setTime(run.getClip().duration*phase);gltf.scene.updateMatrixWorld(true);stanceHeights.push(gltf.scene.getObjectByName('Heel_contact_R').getWorldPosition(new THREE.Vector3()).y);}
assert.ok(Math.max(...stanceHeights)-Math.min(...stanceHeights)<.015,'planted heel maintains ground contact');assert.ok(Math.min(...stanceHeights)>0&&Math.max(...stanceHeights)<.07);
const toeOff=[];for(const phase of [.50,.54,.58,.599]){mixer.setTime(run.getClip().duration*phase);gltf.scene.updateMatrixWorld(true);const heel=gltf.scene.getObjectByName('Heel_contact_R').getWorldPosition(new THREE.Vector3()).y,toe=gltf.scene.getObjectByName('Toe_contact_R').getWorldPosition(new THREE.Vector3()).y;assert.ok(toe>.015&&toe<.075,'toe remains planted through push-off');toeOff.push(heel-toe);}assert.ok(toeOff.at(-1)>.15,'late stance heel visibly releases');run.stop();
const ram=gltf.scene.getObjectByName('knee_ramR'),ramRest=ram.quaternion.clone();run.play();mixer.setTime(run.getClip().duration*.78);assert.ok(ram.quaternion.angleTo(ramRest)>.01,'hydraulic housing actually follows knee travel');run.stop();
mixer.stopAllAction();mixer.setTime(0);gltf.scene.updateMatrixWorld(true);const armLengths=new Map();for(const side of ['R','L'])for(const [a,b] of [['upperarm','forearm'],['forearm','hand']]){const p=gltf.scene.getObjectByName(a+side),q=gltf.scene.getObjectByName(b+side);armLengths.set(a+side,[p,q,p.getWorldPosition(new THREE.Vector3()).distanceTo(q.getWorldPosition(new THREE.Vector3()))]);}
if(chassis==='bulwark'){const shield=gltf.scene.getObjectByName('shieldL');assert.ok(shield?.isBone);assert.equal(shield.parent.name,'forearmL');const guard=mixer.clipAction(gltf.animations.find(c=>c.name==='Guard')).play();for(const phase of [0,.25,.5,.75]){mixer.setTime(guard.getClip().duration*phase);gltf.scene.updateMatrixWorld(true);const up=new THREE.Vector3(0,1,0).applyQuaternion(shield.getWorldQuaternion(new THREE.Quaternion()));assert.ok(up.y>.9,'tower shield stays upright as the forearm raises');}guard.stop();}
const summaries=[];
for(const clip of gltf.animations){
 const action=mixer.clipAction(clip);action.play();const bounds=[];
 for(let i=0;i<=40;i++){
  mixer.setTime(clip.duration*i/40*.999);gltf.scene.updateMatrixWorld(true);
  for(const [name,[p,q,length]] of armLengths){const measured=p.getWorldPosition(new THREE.Vector3()).distanceTo(q.getWorldPosition(new THREE.Vector3()));assert.ok(Math.abs(measured-length)<.035,`${clip.name} at ${i}/40: ${name} joint length changed`);}
  for(const item of hipPanels){const position=pelvis.worldToLocal(item.panel.getWorldPosition(new THREE.Vector3()));assert.ok(position.distanceTo(item.hinge)<.002,`${clip.name}: ${item.panel.name} detached from its hinge`);if(clip.name===(item.panel.name.startsWith('hip_side')?'Attack':'Run'))item.rotations.push(item.panel.quaternion.clone());}
  for(const side of ['R','L'])for(const joint of ['knee','elbow']){const a=gltf.scene.getObjectByName(`Joint_stator_${joint}_${side}`),b=gltf.scene.getObjectByName(`Joint_rotor_${joint}_${side}`);assert.ok(a.getWorldPosition(new THREE.Vector3()).distanceTo(b.getWorldPosition(new THREE.Vector3()))<.035,`${clip.name}: ${joint} bearing halves separate`);}
 }
 for(const phase of [0,.25,.5,.75]){
  mixer.setTime(clip.duration*phase);gltf.scene.updateMatrixWorld(true);
  assert.ok(Math.abs(muzzle.getWorldPosition(new THREE.Vector3()).distanceTo(breech.getWorldPosition(new THREE.Vector3()))-rifleLength)<1e-5,'rigid gun anchor distance');
  if(chassis!=='bulwark'&&clip.name==='Run')assert.ok(muzzle.getWorldPosition(new THREE.Vector3()).y>proportions.hip*.5,'running rifle stays clear of the legs and ground');
  const box=new THREE.Box3();for(const mesh of meshes){mesh.skeleton.update();const position=mesh.geometry.attributes.position;for(let i=0;i<position.count;i++){v.fromBufferAttribute(position,i);mesh.applyBoneTransform(i,v);v.applyMatrix4(mesh.matrixWorld);assert.ok(Number.isFinite(v.length()));box.expandByPoint(v);}}
  for(const [name,[p,q,length]] of armLengths){const measured=p.getWorldPosition(new THREE.Vector3()).distanceTo(q.getWorldPosition(new THREE.Vector3()));assert.ok(Math.abs(measured-length)<.035,`${clip.name}: ${name} must not stretch to reach its hand`);}
  const size=box.getSize(new THREE.Vector3());assert.ok(size.x<12&&size.y<11&&size.z<10,`unbounded ${clip.name}`);bounds.push(size.toArray().map(n=>+n.toFixed(2)));
 }
 summaries.push({clip:clip.name,seconds:clip.duration,bounds});action.stop();
}
for(const {panel,rotations} of hipPanels){const travel=Math.max(...rotations.map(q=>q.angleTo(rotations[0])));assert.ok(travel>(panel.name.startsWith('skirt')?.15:.015),`${panel.name} must articulate with the stride`);}
const old={version:2,resources:87,owned:['lancer','bulwark'],team:[{pilot:'ace',chassis:'bulwark'},null,null],fragments:{wisp:7}};
const c=normalizeCampaign(old);assert.ok(c.owned.includes('weissritter'));assert.equal(c.resources,87);assert.equal(c.fragments.wisp,7);assert.equal(c.team[0].chassis,'bulwark');assert.deepEqual(normalizeCampaign(c),c);assert.ok(assignCrew(c,0,'ace','weissritter'));assert.equal(createCampaign().team[0].chassis,'weissritter');
console.log(JSON.stringify({result:'PASS',chassis,triangles,bones:meshes[0].skeleton.bones.length,armorDepth,proportions,plantedHeelRange:[Math.min(...stanceHeights),Math.max(...stanceHeights)],toeOffHeelRise:toeOff,animations:summaries,weaponAnchorLength:rifleLength,anchors:'weapon and 4 thrusters attached to animated bones',saveMigration:'preserves team, resources, fragments; grant is idempotent'},null,2));
