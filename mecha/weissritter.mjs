import * as THREE from './vendor/three.module.js';
import {armamentLoad} from './armament.mjs?v=boss-arsenal-2';
import {loadModel} from './model-loader.mjs';
import {clone} from './vendor/SkeletonUtils.js';
import {RoomEnvironment} from './vendor/RoomEnvironment.js';
import url from './weissritter-url.mjs';
import lancerUrl from './lancer-url.mjs';
import bulwarkUrl from './bulwark-url.mjs';

const assets=new Map();
const exhaustGeometry=new THREE.LatheGeometry([[0,-.5],[.12,-.5],[.145,-.32],[.105,.03],[0,.5]].map(([r,y])=>new THREE.Vector2(r,y)),12);
const exhaustMaterial=new THREE.MeshBasicMaterial({color:0x258dff,transparent:true,opacity:.49,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
const exhaustCoreMaterial=new THREE.MeshBasicMaterial({color:0xd5f6ff,transparent:true,opacity:.76,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
const shockGeometry=new THREE.OctahedronGeometry(.075);
function thrustPlume(){
 const plume=new THREE.Mesh(exhaustGeometry,exhaustMaterial),core=new THREE.Mesh(exhaustGeometry,exhaustCoreMaterial);core.scale.set(.52,.72,.52);core.position.y=-.14;plume.add(core);
 for(const y of [.05,.31]){const cell=new THREE.Mesh(shockGeometry,exhaustCoreMaterial);cell.position.y=y;cell.scale.set(.7,1.25,.7);plume.add(cell);}
 plume.visible=false;return plume;
}
function pressureCells(plume,amount,t){
 const pressure=Math.max(0,Math.min(1,(amount-.18)/.65));
 plume.children[0].scale.y=.62+pressure*.20;plume.children[0].position.y=-.5+plume.children[0].scale.y*.5;
 for(let i=1;i<plume.children.length;i++){const cell=plume.children[i];cell.visible=pressure>.08;const width=pressure*(.50+.10*Math.sin(t*24-i));cell.scale.set(width,1+pressure*.7,width);}
}
const controlRim=new THREE.TorusGeometry(.105,.027,8,12),controlHousing=new THREE.CylinderGeometry(.13,.13,.40,12),controlMetal=new THREE.MeshStandardMaterial({color:0x354659,metalness:.8,roughness:.32});
const breakerMaterials = new WeakMap();
const refractorMaterials = new WeakMap();
export function createWeissEnvironment(renderer){
 const room=new RoomEnvironment(),generator=new THREE.PMREMGenerator(renderer);const result=generator.fromScene(room,.04);room.dispose();generator.dispose();return result;
}
export function applyWeissMaterials(model,environment){model.traverse(o=>{if(o.isMesh&&environment){o.material.envMap=environment;o.material.envMapIntensity=o.material.name.startsWith('09_')?.45:.72;}});}
async function loadMech(chassis,modelUrl,environment){
 const asset=await loadModel(modelUrl);
 applyWeissMaterials(asset.scene,environment);
 const names=asset.animations.map(c=>c.name);
 for(const name of ['Idle','Run','Dash','Attack','Ultimate'])if(!names.includes(name))throw new Error(`Missing ${chassis} clip: ${name}`);
 const proof=clone(asset.scene),testMixer=new THREE.AnimationMixer(proof);testMixer.clipAction(asset.animations.find(c=>c.name==='Attack')).play();testMixer.setTime(.35);proof.updateMatrixWorld(true);
 const muzzle=proof.getObjectByName('Rifle_muzzle'),breech=proof.getObjectByName('Rifle_breech');if(!muzzle||!breech)throw new Error(`Missing ${chassis} weapon anchors`);
 const axis=muzzle.getWorldPosition(new THREE.Vector3()).sub(breech.getWorldPosition(new THREE.Vector3()));asset.aimCorrection=Math.atan2(axis.x,axis.z);testMixer.stopAllAction();testMixer.uncacheRoot(proof);
 assets.set(chassis,asset);return asset;
}
export const loadWeissritter=environment=>loadMech('weissritter',url,environment);
export const loadRefractor=environment=>loadMech('refractor','assets/weissritter.glb',environment);
export const loadLancer=environment=>loadMech('lancer',lancerUrl,environment);
export const loadBulwark=environment=>loadMech('bulwark',bulwarkUrl,environment);
export function addWeissExhaust(model){
 const exhaust=[];for(let i=0;i<4;i++){const anchor=model.getObjectByName('Thruster_'+i);if(!anchor)continue;const plume=thrustPlume();anchor.add(plume);exhaust.push(plume);}
 return exhaust;
}
const jetDirection=new THREE.Vector3(),jetUp=new THREE.Vector3(0,1,0),jetFrame=new THREE.Quaternion(),jetParent=new THREE.Quaternion();
function frameJetDirection(direction,parent,frame){if(frame)direction.applyQuaternion(frame.getWorldQuaternion(jetFrame)).applyQuaternion(parent.getWorldQuaternion(jetParent).invert());return direction.normalize();}
export function updateWeissExhaust(exhaust,boost,t,{forward=1,side=0,hover=0,brake=0,turn=0,frame=null}={}){for(let i=0;i<exhaust.length;i++){
 const plume=exhaust[i],sign=i<2?-1:1;
 // Rear engines vector down for lift and outwards for braking; never fire through the torso.
 const amount=boost*(1+sign*side*.18-sign*turn*.30),length=Math.min(1.25,amount)*(2.68+.12*Math.sin(t*31+i)),width=1.24+Math.min(1,amount)*.46;
 jetDirection.set(-side*.35+sign*brake*.8,-hover*.95-brake*.5,-Math.max(.04,forward*(1-brake)));frameJetDirection(jetDirection,plume.parent,frame);
 plume.visible=amount>.015;plume.quaternion.setFromUnitVectors(jetUp,jetDirection);plume.scale.set(width,length,width);plume.position.copy(jetDirection).multiplyScalar(length*.5);pressureCells(plume,amount,t+i);
}}
function addControlExhaust(model,chassis){
 const pelvis=model.getObjectByName('pelvis'),jets=[],width=chassis==='weissritter'?.86:chassis==='bulwark'?1.17:1.01;
 for(const sign of [-1,1])for(const side of [false,true]){
  const port=new THREE.Group();port.position.set(sign*(width+(side?.12:0)),.12,side?.12:.74);if(side)port.rotation.y=sign*Math.PI/2;pelvis.add(port);
  const housing=new THREE.Mesh(controlHousing,controlMetal);housing.rotation.x=Math.PI/2;port.add(housing);const rim=new THREE.Mesh(controlRim,controlMetal);rim.position.z=.20;port.add(rim);
  const plume=thrustPlume();plume.rotation.x=Math.PI/2;port.add(plume);jets.push({plume,side,sign,pressure:0});
 }
 return jets;
}
function updateControlExhaust(jets,r,t,dt,frame,recoil){
 for(const jet of jets){const {plume,side,sign}=jet;const force=side?Math.max(0,-sign*(r.controlSide+recoil.x)):Math.max(0,-r.forwardSpeed*.10)+r.flightBrake*.9+Math.max(0,sign*r.turnThrust)*.7+Math.max(0,-recoil.z);const target=Math.min(1,force)*r.flight;
  jet.pressure+=(target-jet.pressure)*(1-Math.exp(-dt*(target>jet.pressure?32:15)));const amount=jet.pressure;
  const length=amount*(2.14+.09*Math.sin(t*37+sign)),width=1.24+amount*.24;plume.visible=amount>.025;plume.scale.set(width,length,width);
  jetDirection.set(side?sign:0,0,side?0:1);frameJetDirection(jetDirection,plume.parent,frame);plume.quaternion.setFromUnitVectors(jetUp,jetDirection);plume.position.copy(jetDirection).multiplyScalar(length*.5);plume.position.z+=.21;pressureCells(plume,amount,t+sign);
 }
}
// Both ends belong to the adjoining limb frames, including layered aim and turn poses.
export function mechHydraulics(model){
 return ['R','L'].flatMap(side=>['knee','elbow'].map(joint=>({a:model.getObjectByName('Hydraulic_A_'+joint+'_'+side),b:model.getObjectByName('Hydraulic_B_'+joint+'_'+side),ram:model.getObjectByName(joint+'_ram'+side),rod:model.getObjectByName(joint+'_rod'+side)}))).filter(p=>p.a&&p.b&&p.ram&&p.rod);
}
const hydraulicA=new THREE.Vector3(),hydraulicB=new THREE.Vector3(),hydraulicDirection=new THREE.Vector3(),hydraulicAxis=new THREE.Vector3(0,1,0),hydraulicParent=new THREE.Quaternion(),hydraulicRotation=new THREE.Quaternion(),hydraulicInverse=new THREE.Matrix4();
export function updateMechHydraulics(model,pairs){
 if(!pairs.length)return;model.updateMatrixWorld(true);
 for(const p of pairs){
  p.a.getWorldPosition(hydraulicA);p.b.getWorldPosition(hydraulicB);
  for(const [bone,head,tail] of [[p.ram,hydraulicA,hydraulicB],[p.rod,hydraulicB,hydraulicA]]){
   hydraulicDirection.subVectors(tail,head).normalize();hydraulicRotation.setFromUnitVectors(hydraulicAxis,hydraulicDirection);
   bone.position.copy(head).applyMatrix4(hydraulicInverse.copy(bone.parent.matrixWorld).invert());
   bone.quaternion.copy(bone.parent.getWorldQuaternion(hydraulicParent).invert()).multiply(hydraulicRotation);bone.updateMatrixWorld(true);
  }
 }
}
function makeMech(chassis, base=chassis){
 const asset=assets.get(base);
 if(!asset)return null;
 const group=new THREE.Group(),model=clone(asset.scene);model.scale.setScalar(.61);group.add(model);
 model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
 const muzzle=model.getObjectByName('Rifle_muzzle');
 const exhaust=addWeissExhaust(model);
 const controlExhaust=addControlExhaust(model,chassis);
 const mixer=new THREE.AnimationMixer(model),actions=Object.fromEntries(asset.animations.map(c=>[c.name,mixer.clipAction(c)]));
 // A static flight carry pose, not a sped-up walk or repeating dash. Upper-body base matches Run.
 const lower=new Set(['pelvis',...['R','L'].flatMap(s=>['thigh','shin','ankle','foot','toe','skirt','hip_rear','hip_side'].map(n=>n+s))]);
 const idle=asset.animations.find(c=>c.name==='Idle');
 const flight=asset.animations.find(c=>c.name==='Run').clone();flight.name='Flight';flight.duration=1;
 flight.tracks=flight.tracks.map(track=>{const source=lower.has(track.name.split('.')[0])?idle.tracks.find(t=>t.name===track.name)||track:track;const value=Array.from(source.createInterpolant().evaluate(0));return new track.constructor(track.name,[0,1],[...value,...value]);});
 actions.Flight=mixer.clipAction(flight);
 const upperNames=new Set(['waist','spine','neck','head','shieldL',...['R','L'].flatMap(s=>['clavicle','shoulder','upperarm','forearm','hand','elbow_ram','elbow_rod'].map(n=>n+s))]);const shot=asset.animations.find(c=>c.name==='Attack').clone();shot.name='ShotUpper';shot.tracks=shot.tracks.filter(t=>upperNames.has(t.name.split('.')[0]));THREE.AnimationUtils.makeClipAdditive(shot,0,asset.animations.find(c=>c.name==='Run'));const shotAction=mixer.clipAction(shot).setLoop(THREE.LoopOnce,1);actions.ShotUpper=shotAction;
 const guard=asset.animations.find(c=>c.name==='Guard').clone();guard.name='GuardUpper';guard.tracks=guard.tracks.filter(t=>upperNames.has(t.name.split('.')[0]));THREE.AnimationUtils.makeClipAdditive(guard,0,asset.animations.find(c=>c.name==='Run'));actions.GuardUpper=mixer.clipAction(guard);
 for(const name of ['Attack','Brake','Ultimate'])if(actions[name]){actions[name].setLoop(THREE.LoopOnce,1);actions[name].clampWhenFinished=true;}
 group.userData={chassis,authored:true,revision:'legacy',model,mixer,actions,active:null,previous:null,weaponCooldown:0,muzzle,exhaust,controlExhaust,aimCorrection:base==='bulwark'?0:asset.aimCorrection,waist:model.getObjectByName('waist'),facing:null,moving:false,brakeUntil:0,attackUntil:0};
 model.traverse(o=>{if(o.userData.artRevision){group.userData.revision=o.userData.artRevision;group.userData.runGroundSpeed=o.userData.runGroundSpeed;}});
 group.userData.hydraulics=mechHydraulics(model);
 group.userData.spine=model.getObjectByName('spine');group.userData.head=model.getObjectByName('head');group.userData.bank=0;
 group.userData.skillWings=['R','L'].flatMap(side=>['upper','lower'].map(level=>({bone:model.getObjectByName('wing_'+level+side),sign:(side==='R'?-1:1)*(level==='upper'?1:-.7)}))).filter(w=>w.bone);
 group.userData.flightBones=['pelvis',...['R','L'].flatMap(s=>['thigh','shin','ankle','foot','toe','skirt','hip_rear','hip_side'].map(n=>n+s))].map(n=>model.getObjectByName(n)).filter(Boolean);
 group.userData.carryPose=[...upperNames].filter(n=>!n.includes('_ram')&&!n.includes('_rod')).map(n=>model.getObjectByName(n)).concat(group.userData.skillWings.map(w=>w.bone)).filter(Boolean).map(bone=>({bone,last:bone.quaternion.clone(),prior:bone.quaternion.clone(),departure:bone.quaternion.clone(),velocity:new THREE.Vector3()}));
 group.userData.proceduralPose=[...new Set([...group.userData.carryPose.map(p=>p.bone),...group.userData.flightBones,...['R','L'].map(s=>model.getObjectByName('launcher'+s))])].filter(Boolean).map(bone=>({bone,base:bone.quaternion.clone()}));
 group.userData.flight=0;group.userData.hoverLift=0;group.userData.sway={x:0,z:0,vx:0,vz:0};
 group.userData.triangles=0;model.traverse(o=>{if(o.isMesh)group.userData.triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;});
 return group;
}
export const makeWeissritter=()=>makeMech('weissritter');
export const makeLancer=()=>makeMech('lancer');
export const makeBulwark=()=>makeMech('bulwark');
const researchMaterials=new Map();
export function makeResearch(){
 const group=makeMech('research','lancer');
 if(!group)return null;
 group.userData.model.traverse(part=>{
  const base=part.material;
  if(!part.isMesh||!base?.color)return;
  if(!researchMaterials.has(base)){
   const material=base.clone(),{r,g,b}=base.color;
   material.color.set(Math.min(r,g,b)>.42?0xc1c8bf:b>r*1.15?0x32877e:0x3f4d4d);
   if(base.emissive?.getHex())material.emissive.set(0x3de3bf);
   researchMaterials.set(base,material);
  }
  part.material=researchMaterials.get(base);
 });
 return group;
}
export function makeRefractor(){
 const group=makeMech('refractor');
 if(!group)return null;
 const {model}=group.userData;
 model.traverse(part=>{
  const base=part.material;
  if(!part.isMesh||!base?.color)return;
  if(!refractorMaterials.has(base)){
   const material=base.clone(), {r,g,b}=base.color;
   material.color.set(Math.min(r,g,b)>.42?0xc0d6d4:b>r*1.18?0x197a73:0x31434f);
   if(base.emissive?.getHex())material.emissive.set(0x2ec7b7);
   refractorMaterials.set(base,material);
  }
  part.material=refractorMaterials.get(base);
 });
 for(const side of ['L','R']){
  const wing=model.getObjectByName('wing_upper'+side);
  if(!wing)continue;
  const lens=new THREE.Mesh(new THREE.OctahedronGeometry(.17),new THREE.MeshStandardMaterial({
   color:0xa3ffe8,emissive:0x4ceccb,emissiveIntensity:.9,metalness:.26,roughness:.18,
  }));
  lens.scale.set(1,2.1,1);lens.position.set(0,.16,.3);
  lens.userData.ownedGeometry=lens.userData.ownedMaterial=true;
  wing.add(lens);
 }
 return group;
}
export function makeBreaker() {
 const model=makeMech('breaker','bulwark');
 if(!model)return null;
 model.userData.model.traverse(part=>{
  if(!part.isMesh||!part.material.color)return;
  const original=part.material, {r,g,b}=original.color;
  if(Math.max(r,g,b)<.24||r<b*1.3)return;
  if(!breakerMaterials.has(original)){
   const material=original.clone();
   material.color.set(r>g*1.38&&r>b*1.9?0xb95530:0x50626a);
   breakerMaterials.set(original,material);
  }
  part.material=breakerMaterials.get(original);
 });
 const shield=model.getObjectByName('shieldL');
 if(!shield)return model;
 const colors=[0x272a39,0xe0703b,0x7bdde4];
 const plates=new THREE.Group();
 // The shield bones carry the rail stops and the two visible actuator covers.
 for(const side of [-1,1]){
  for(const [i,x,y,z,w,h,d] of [[0,.26,0,.11,.27,1.95,.22],[1,.37,0,.18,.10,1.52,.15],[2,.37,.48,.28,.07,.42,.04]]){
   const geometry=new THREE.BoxGeometry(w,h,d);
   const material=new THREE.MeshStandardMaterial({color:colors[i],roughness:.42,metalness:.48,emissive:i===2?colors[i]:0,emissiveIntensity:.55});
   const plate=new THREE.Mesh(geometry,material);
   plate.position.set(side*x,y,z);plate.castShadow=true;plates.add(plate);
   plate.userData.ownedGeometry=plate.userData.ownedMaterial=true;
  }
 }
 shield.add(plates);
 model.userData.breakerPlates=plates;
 return model;
}
export function animateWeissritter(group,p,t,dt,{menu=false,ultimate=0,reducedMotion=false}={}){
 const r=group.userData;
 if(dt<=0){if(r.facing!==null&&!menu)group.rotation.y=r.facing;return menu?0:r.hoverLift;}
 // AnimationMixer skips unchanged bindings: remove last frame's procedural layer first.
 for(const pose of r.proceduralPose)pose.bone.quaternion.copy(pose.base);
 const speed=r.previous&&!menu?Math.hypot(p.x-r.previous.x,p.z-r.previous.z)/Math.max(.001,dt):0;
 const dx=r.previous?p.x-r.previous.x:0,dz=r.previous?p.z-r.previous.z:0;
 const flightTarget=!menu&&(p.locomotion!=='ground'||(p.y||0)>.04||(p.dashTime||0)>0);
 // Critically damped lift retains vertical momentum across quick C press/release transitions.
 const omega=r.chassis==='bulwark'?9:12,offset=r.flight-Number(flightTarget),c=(r.liftVelocity||0)+omega*offset,decay=Math.exp(-omega*dt);
 r.flight=Math.max(0,Math.min(1,Number(flightTarget)+(offset+c*dt)*decay));r.liftVelocity=((r.liftVelocity||0)-omega*c*dt)*decay;r.flightTarget=flightTarget;
 const flying=!menu&&(flightTarget||r.flight>.12);
 r.previous={x:p.x,z:p.z};
 const mass=armamentLoad(r.armamentState);
 if(r.shieldFace)mass.shield=Math.max(.15,mass.shield);
 const attackRate=(r.chassis==='bulwark'?1.10:r.chassis==='weissritter'?1.30:1.20)/(1+mass.blade*.12);
 const brakeRate=r.chassis==='bulwark'?2:r.chassis==='weissritter'?3:2.6;
 const cast=!menu&&p.frameCast,breaker=cast?.chassis==='breaker',frameHeavy=cast?.chassis==='bulwark',frameCut=frameHeavy&&cast.elapsed>.10&&cast.elapsed<1.15;
 const cooldown=p.weapons?.[0]?.id==='missile'?0:p.weapons?.[0]?.cooldown??p.attackCooldown??0;
 const cue=p.shotCue,cued=cue&&cue!==r.lastShotCue;r.lastShotCue=cue;
 let startAttack=false;const shotEvent='shotCue' in p?cued&&(['bulwark','breaker'].includes(r.chassis)?cue.kind==='blade':['beam','nova','lance'].includes(cue.kind)):cooldown>.15&&cooldown>r.weaponCooldown+.08;
 const fired=!menu&&shotEvent&&ultimate<.05&&(p.dashTime||0)<=0;
 if(fired&&!cast){
  if(speed>.3||flying){r.actions.ShotUpper.reset().setEffectiveWeight(1).setEffectiveTimeScale(attackRate).play();r.actions.ShotUpper.time=.13;}
  else if(r.attackUntil<=t){startAttack=true;r.attackUntil=t+(r.actions.Attack.getClip().duration-.13)/attackRate;r.actions.ShotUpper.stop();}
 }
 r.weaponCooldown=cooldown;
 if(ultimate>.05||(p.dashTime||0)>0){r.actions.ShotUpper.stop();r.attackUntil=0;}
 const moving=speed>.3;if(moving)r.attackUntil=0;
 if(r.moving&&!moving&&!menu)r.brakeUntil=t+r.actions.Brake.getClip().duration/brakeRate;
 r.moving=moving;
 const next=ultimate>.05?'Ultimate':flying?'Flight':(p.dashTime||0)>0?'Dash':breaker?'Guard':moving?'Run':cast?(frameHeavy&&!frameCut?'Guard':'Attack'):r.brakeUntil>t?'Brake':r.attackUntil>t?'Attack':r.chassis==='bulwark'&&p.shieldTime>0?'Guard':'Idle';
 if(next!==r.active||next==='Attack'&&startAttack){const old=r.actions[r.active],action=r.actions[next];action.reset();action.setEffectiveTimeScale(next==='Ultimate'?1.6:next==='Brake'?brakeRate:next==='Attack'?attackRate:1).setEffectiveWeight(1).play();if(next==='Attack')action.time=.13;if(old&&old!==action){if((fired||cast)&&next==='Attack'&&r.chassis!=='bulwark')old.stop();else old.crossFadeTo(action,next==='Brake'?.07:next==='Dash'?.065:r.chassis==='bulwark'?.17:.13,false);}r.active=next;}
 if(next==='Run')r.actions.Run.setEffectiveTimeScale(Math.max(.55,Math.min(4,speed/(r.runGroundSpeed||1.59))));
 const frameLayer=cast&&(moving||flying)?r.actions[breaker||frameHeavy&&!frameCut?'GuardUpper':'ShotUpper']:flying&&r.chassis==='bulwark'&&p.shieldTime>0&&!r.actions.ShotUpper.isRunning()?r.actions.GuardUpper:null;
 if(frameLayer){frameLayer.enabled=true;frameLayer.setEffectiveWeight(1).play();}
 if(frameLayer!==r.actions.GuardUpper)r.actions.GuardUpper.stop();
 if(cast&&frameLayer!==r.actions.ShotUpper||r.frameCasting&&!cast&&!fired)r.actions.ShotUpper.stop();
 r.mixer.update(dt);
 if(cast){
  const recoil=cast.lastPulse>=0?Math.exp(-Math.max(0,cast.elapsed-cast.lastPulse)*18):0;
  const windup=frameHeavy?.55:cast.chassis==='refractor'?.64:cast.chassis==='weissritter'?.5:.26;
  const since=Math.max(0,cast.elapsed-cast.lastPulse),duration=frameHeavy?2.6:cast.chassis==='weissritter'?1:.85;
  const hold=cast.chassis==='weissritter'?.26:.16;
  const recovery=cast.pulses===(cast.chassis==='lancer'?3:1)?Math.max(0,Math.min(1,(since-hold)/Math.max(.10,duration-cast.lastPulse-hold))):0;
  const settle=recovery*recovery*(3-2*recovery);
  const phase=breaker?(cast.pulses?.32+.38*Math.min(1,since/.24):.10+.22*Math.min(1,cast.elapsed/.18)):frameHeavy?(frameCut?(cast.elapsed<=windup?.16+.30*Math.pow(Math.min(1,cast.elapsed/windup),2.6):.46+.48*(1-Math.exp(-(cast.elapsed-windup)*4))):.28):cast.pulses>0?.39+.56*settle:.14+.25*(1-Math.pow(1-Math.min(1,cast.elapsed/windup),2));
  r.skillPhase=phase;r.skillRecoil=recoil;
  const action=frameLayer||r.actions[next];action.time=action.getClip().duration*phase;r.mixer.update(0);
  if(frameHeavy&&(moving||flying)){
   const smooth=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);};
   const slashWeight=smooth((cast.elapsed-.08)/.10)*(1-smooth((cast.elapsed-1.02)/.20));
   // Blend the raised shield into the cut and back while the flight legs keep moving.
   for(const [action,weight,sample] of [[r.actions.GuardUpper,1-slashWeight,.28],[r.actions.ShotUpper,slashWeight,frameCut?phase:.94]]){
    action.enabled=true;action.play().setEffectiveWeight(weight);action.time=action.getClip().duration*sample;
   }
   r.guardSlashBlend=slashWeight;r.mixer.update(0);
  }else r.guardSlashBlend=0;
 }
 if(!cast&&cue&&cue.elapsed<.45&&r.chassis!=='bulwark'&&['beam','nova','lance'].includes(cue.kind)&&((p.dashTime||0)<=0)&&ultimate<.05){const action=moving||flying?r.actions.ShotUpper:r.actions.Attack;action.enabled=true;action.setEffectiveWeight(1).play();action.time=action.getClip().duration*(.39+Math.min(.25,cue.elapsed*.65));r.mixer.update(0);}
 if(!cast&&cue?.kind==='blade'&&cue.elapsed<.7&&['bulwark','breaker'].includes(r.chassis)&&(p.dashTime||0)<=0&&ultimate<.05){
  const action=moving||flying?r.actions.ShotUpper:r.actions.Attack,recovery=Math.min(1,cue.elapsed/(.48+mass.blade*.20));
  action.enabled=true;action.setEffectiveWeight(1).play();action.time=action.getClip().duration*(.46+.46*recovery*recovery*(3-2*recovery));r.mixer.update(0);
 }
 for(const pose of r.proceduralPose)pose.base.copy(pose.bone.quaternion);
 r.frameCasting=!!cast;
 // Legs face travel; the waist independently tracks the weapon target within its mechanical arc.
 if(!menu){
  const acceleration=(speed-(r.previousSpeed??speed))/Math.max(.001,dt);r.previousSpeed=speed;
  const loadTarget=Math.max(-.065,Math.min(.085,acceleration*(r.chassis==='bulwark'?.007:.004)));
  r.load=(r.load||0)+(loadTarget-(r.load||0))*(1-Math.exp(-dt*(r.chassis==='bulwark'?5:9)));
  r.spine?.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),r.load));
  if(!flying||moving||p.yaw!==r.previousActorYaw)r.skillHeading=null;
  if(cast)r.skillHeading=cast.yaw-r.aimCorrection;r.previousActorYaw=p.yaw;
  const desired=cast?r.skillHeading:flying&&r.aimUntil>t?r.aimYaw-r.aimCorrection:moving?Math.atan2(dx,dz):r.aimUntil>t?r.aimYaw-r.aimCorrection:flying?(r.skillHeading??p.yaw??0):(p.yaw||0);
  if(r.facing===null)r.facing=desired;
  const turn=Math.atan2(Math.sin(desired-r.facing),Math.cos(desired-r.facing)),before=r.facing;
  // Retain angular momentum when the target changes or a skill interrupts a turn.
  const yawOmega=(p.dashTime||0)>0?30:r.chassis==='bulwark'?15:r.chassis==='weissritter'?22:19;
  const oldYawVelocity=r.yawVelocity||0,yawC=oldYawVelocity-yawOmega*turn,yawDecay=Math.exp(-yawOmega*dt);
  const targetVelocity=(oldYawVelocity-yawOmega*yawC*dt)*yawDecay,maxChange=(r.chassis==='bulwark'?45:75)*dt;
  r.yawVelocity=oldYawVelocity+Math.max(-maxChange,Math.min(maxChange,targetVelocity-oldYawVelocity));
  r.facing+=Math.abs(targetVelocity-r.yawVelocity)>1e-6?(oldYawVelocity+r.yawVelocity)*dt*.5:turn+(-turn+yawC*dt)*yawDecay;group.rotation.y=r.facing;
  const torque=Math.max(-1,Math.min(1,(r.yawVelocity-oldYawVelocity)/dt*.035+r.yawVelocity*.08));
  r.turnThrust=(r.turnThrust||0)+(torque-(r.turnThrust||0))*(1-Math.exp(-dt*18));
  const yawThrust=Math.max(-1,Math.min(1,(r.facing-before)/dt/4));r.flightTurn=(r.flightTurn||0)+(yawThrust-(r.flightTurn||0))*(1-Math.exp(-dt*10));
  // The torso loads into a turn while the solved feet retain their ground contact.
  const bankTarget=moving?Math.max(-.15,Math.min(.15,-turn*speed*(r.chassis==='bulwark'?.022:.035))):0;r.bank+=(bankTarget-r.bank)*Math.min(1,dt*7);
  const groundBank=r.bank*(1-r.flight);r.spine?.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),groundBank));r.head?.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-groundBank*.65));
  if(r.waist&&r.aimUntil>t&&!cast&&(p.dashTime||0)<=0){
   const delta=Math.atan2(Math.sin(r.aimYaw-r.aimCorrection-r.facing),Math.cos(r.aimYaw-r.aimCorrection-r.facing));
   const amount=Math.max(-1.05,Math.min(1.05,delta));
   group.updateMatrixWorld(true);const parent=r.waist.parent.getWorldQuaternion(new THREE.Quaternion()).invert();const axis=new THREE.Vector3(0,1,0).applyQuaternion(parent);
   r.waist.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis,amount));
  }
  updateFlightPose(group,p,dx,dz,speed,t,dt);
 }
 // Each real pulse loads the torso, then settles; feet and the paired weapon grip stay solved.
 if(menu){r.skillPulses=[];r.skillSeen=0;r.skillElapsed=-1;}
 else{
  r.skillPulses=(r.skillPulses||[]).filter(pulse=>t-pulse.at<1.4);
  if(cast){
   const times=cast.pulseTimes||Array.from({length:cast.pulses},(_,i)=>cast.lastPulse-(cast.pulses-1-i)*.14);
   if((r.skillElapsed??-1)<0||cast.elapsed<r.skillElapsed-.0001||times.length<(r.skillSeen||0))r.skillSeen=0;
   for(const time of times.slice(r.skillSeen||0))if(time>=0)r.skillPulses.push({at:t-(cast.elapsed-time),yaw:cast.yaw??group.rotation.y});
   r.skillSeen=times.length;r.skillElapsed=cast.elapsed;
   r.skillPulses=r.skillPulses.slice(-3);
  }else{r.skillSeen=0;r.skillElapsed=-1;}
 }
 // Keep the released force and its counter-thrust in the same world direction.
 skillAxis.set(0,0,0);skillJet.set(0,0,0);let skillKick=0;
 for(const pulse of r.skillPulses||[]){const age=Math.max(0,t-pulse.at),yaw=pulse.yaw-group.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw),kick=(1-Math.exp(-age*95))*Math.exp(-age*(r.chassis==='bulwark'?7:11))*(Math.cos(age*23)-.28*Math.sin(age*23)),thrust=(r.chassis==='weissritter'?.70:r.chassis==='lancer'?.55:.20)*Math.exp(-age*18);skillKick+=kick;skillAxis.x+=c*kick;skillAxis.z-=s*kick;skillJet.x+=s*thrust;skillJet.z+=c*thrust;}
 skillAxis.multiplyScalar(r.chassis==='bulwark'?.060:r.chassis==='weissritter'?.090:.065);const skillForce=skillAxis.length();skillAxis.normalize();
 r.skillLoad=(r.chassis==='bulwark'?.060:r.chassis==='weissritter'?.090:.065)*skillKick;r.skillWingSpread=0;
 if(cast){
  const heavy=cast.chassis==='bulwark',knight=cast.chassis==='weissritter'||cast.chassis==='refractor',windup=heavy?.55:knight?.5:.26;
  const since=cast.lastPulse>=0?Math.max(0,cast.elapsed-cast.lastPulse):0;
  const envelope=Math.min(1,cast.elapsed/.12)*Math.max(0,Math.min(1,((heavy?2.6:knight?1:.85)-cast.elapsed)/.18));
  if(heavy){const twist=cast.lastPulse<0?-.10*Math.pow(Math.min(1,cast.elapsed/windup),2):-.10*Math.exp(-since*12)+.10*Math.sin(Math.min(1,since/.35)*Math.PI)*Math.exp(-since*4);r.waist?.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),twist*envelope));}
  if(knight){r.skillWingSpread=(.035+.14*Math.sin(Math.min(1,cast.elapsed/windup)*Math.PI/2)+.075*Math.max(0,skillKick))*envelope;for(const wing of r.skillWings)wing.bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),wing.sign*r.skillWingSpread));}
 }
 // Preload the chassis before release, carry recoil into the hips, then unload the knees.
 const braceWindup=r.chassis==='bulwark'?.55:r.chassis==='refractor'?.64:r.chassis==='weissritter'?.5:.26;
 const charge=cast?(cast.lastPulse<0?Math.min(1,cast.elapsed/braceWindup):Math.exp(-Math.max(0,cast.elapsed-cast.lastPulse)*12)):0;
 if(menu){r.skillBrace=0;r.skillBraceVelocity=0;}else dampMotion(r,'skillBrace',charge,r.chassis==='bulwark'?12:16,dt);
 if(!menu){const compress=r.flight*r.skillBrace*.10,rock=r.flight*r.skillBrace*.035;
  flightRotate(r.model.getObjectByName('pelvis'),flightX,rock,group);flightRotate(r.waist,flightX,-rock*.85,group);
  for(const side of ['R','L']){flightRotate(r.model.getObjectByName('thigh'+side),flightX,-compress*.5,group);flightRotate(r.model.getObjectByName('shin'+side),flightX,compress,group);flightRotate(r.model.getObjectByName('ankle'+side),flightX,-compress*.5,group);}
  r.hoverLift-=r.flight*r.skillBrace*.045;
 }
 // Small torso impulses keep planted feet and the active weapon pose intact.
 // The original left arm supports a rifle across the chest. An equipped offhand blade
 // needs its own outside lane before swinging, including when a physical shield is fitted.
 const offhandTarget=r.chassis!=='bulwark'&&mass.blade>0&&!cast&&ultimate<.05?1:0;
 dampMotion(r,'offhandReady',offhandTarget,18,dt);
 flightRotate(r.model.getObjectByName('upperarmL'),flightY,r.offhandReady*.65,group);
 // Resolved acceleration loads the arm mounts; aiming stiffens them without erasing momentum.
 const payload=Math.max(mass.gun,mass.blade,mass.shield),aiming=!!cast||cue&&cue.elapsed<.40||ultimate>.05;
 dampMotion(r,'weaponStability',aiming?.16:1,20,dt);
 const lagWeight=menu?0:r.flight*payload;
 // Carry the horizontal mount tilt in world space while the torso turns beneath it.
 const lagHeading=group.rotation.y-(r.weaponLagFacing??group.rotation.y),lc=Math.cos(lagHeading),ls=Math.sin(lagHeading);
 for(const suffix of ['', 'Velocity']){const pitch=r['weaponLagPitch'+suffix]||0,roll=r['weaponLagRoll'+suffix]||0;r['weaponLagPitch'+suffix]=pitch*lc-roll*ls;r['weaponLagRoll'+suffix]=roll*lc+pitch*ls;}
 r.weaponLagFacing=group.rotation.y;
 dampMotion(r,'weaponLagPitch',lagWeight*Math.max(-.065,Math.min(.065,-(r.flightAcceleration||0)*.0022)),10-payload*2,dt);
 dampMotion(r,'weaponLagRoll',lagWeight*Math.max(-.045,Math.min(.045,(r.flightLateral||0)*.0015)),10-payload*2,dt);
 dampMotion(r,'weaponLagYaw',lagWeight*Math.max(-.08,Math.min(.08,-(r.yawVelocity||0)*.013-(r.flightLateral||0)*.0018)),10-payload*2,dt);
 const lagPitch=r.weaponLagPitch*r.weaponStability,lagYaw=r.weaponLagYaw*r.weaponStability,lagRoll=r.weaponLagRoll*r.weaponStability;
 if(r.chassis!=='bulwark'){
  flightRotate(r.model.getObjectByName('upperarmR'),flightY,lagYaw*mass.gun,group);
  flightRotate(r.model.getObjectByName('forearmR'),flightX,lagPitch*mass.gun,group);
  flightRotate(r.model.getObjectByName('upperarmR'),flightZ,lagRoll*mass.gun*.5,group);
 }
 flightRotate(r.model.getObjectByName('upperarmL'),flightY,lagYaw*Math.max(mass.blade,mass.shield)*.60,group);
 flightRotate(r.model.getObjectByName('forearmL'),flightX,lagPitch*Math.max(mass.blade,mass.shield)*.55,group);
 flightRotate(r.model.getObjectByName('upperarmL'),flightZ,lagRoll*Math.max(mass.blade,mass.shield)*.45,group);
 if(r.chassis==='bulwark')flightRotate(r.model.getObjectByName('forearmR'),flightX,lagPitch*mass.blade*.6,group);
 if(!menu){
  const slash=p.shotCue;
  r.weaponKick=0;r.bladeFollow=0;r.shieldYield=0;
  if(slash?.kind==='blade'&&slash.elapsed<.68&&mass.blade>0&&!cast&&ultimate<.05&&(p.dashTime||0)<=0){
   const age=Math.max(0,slash.elapsed),cut=Math.sin(Math.min(1,age/.22)*Math.PI),follow=age>.12?Math.sin(Math.min(1,(age-.12)/.56)*Math.PI):0;
   r.bladeFollow=follow*mass.blade;
   if(r.chassis!=='bulwark'){
    // Open the elbow outwards; the blade traces beside the shield rather than across the chest.
    flightRotate(r.model.getObjectByName('upperarmL'),flightZ,cut*(.35+mass.blade*.10),group);
    flightRotate(r.model.getObjectByName('forearmL'),flightX,-cut*(.75+mass.blade*.12)-follow*.10*mass.blade,group);
   }
   flightRotate(r.spine,flightZ,follow*.025*mass.blade,group);
   flightRotate(r.waist,flightY,-follow*.035*mass.blade,group);
  }
  let gunAt=cued&&['beam','nova','lance'].includes(cue.kind)?t-cue.elapsed:null,gunYaw=cue?.yaw??group.rotation.y;
  if(cast?.lastPulse>=0&&cast.chassis!=='bulwark'&&cast.chassis!=='breaker'){const at=t-(cast.elapsed-cast.lastPulse);if(at>(r.lastGunAt??-Infinity)+.01){gunAt=at;gunYaw=cast.yaw??group.rotation.y;}}
  r.gunPulses=(r.gunPulses||[]).filter(pulse=>t-pulse.at<.7);
  if(gunAt!==null&&Math.abs(gunAt-(r.lastGunAt??-Infinity))>.001){r.gunPulses.push({at:gunAt,yaw:gunYaw});r.gunPulses=r.gunPulses.slice(-4);r.lastGunAt=gunAt;}
  if(mass.gun&&r.gunPulses.length&&r.chassis!=='bulwark'&&ultimate<.05){
   // Every shot keeps its world impulse while the chassis turns beneath it.
   gunAxis.set(0,0,0);for(const pulse of r.gunPulses){const age=Math.max(0,t-pulse.at),impulse=(1-Math.exp(-age*85))*Math.exp(-age*(13-mass.gun*4)),yaw=pulse.yaw-group.rotation.y;gunAxis.x+=Math.cos(yaw)*impulse;gunAxis.z-=Math.sin(yaw)*impulse;}
   r.weaponKick=Math.min(.95,gunAxis.length())*mass.gun;gunAxis.normalize();
  }
  const hit=p.hitReact;
  if(hit){const kick=Math.sin(Math.min(1,hit.elapsed/.22)*Math.PI)*Math.exp(-hit.elapsed*6)*hit.strength;const side=Math.sin(hit.yaw-group.rotation.y);r.spine?.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),side*kick*.12));r.head?.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),kick*.035));}
  const block=p.blockReact||(hit?.shielded?hit:null);let shieldLoad=0,shieldSide=0;
  if(r.shieldFace&&block)for(const impulse of [block,...(block.previous||[])]){
   const age=impulse.elapsed,load=age<.65?(1-Math.exp(-age*65))*Math.exp(-age*(10-mass.shield*3))*Math.cos(age*8)*(.55+.45*(impulse.force??impulse.strength))*(.35+mass.shield*.65):0;
   shieldLoad+=load;shieldSide+=load*Math.sin(impulse.yaw-group.rotation.y);
  }
  const shieldOmega=(r.chassis==='bulwark'?24:28)-mass.shield*8;
  dampMotion(r,'shieldResponse',Math.max(-.3,Math.min(.7,shieldLoad)),shieldOmega,dt);r.shieldYield=r.shieldResponse;
  dampMotion(r,'shieldTwist',Math.max(-.7,Math.min(.7,shieldSide)),shieldOmega,dt);
  const launch=p.missileCue;if(launch){const kick=Math.sin(Math.min(1,launch.elapsed/.24)*Math.PI)*.045;for(const side of ['R','L'])r.model.getObjectByName('launcher'+side)?.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-kick));}
 }
 // Long cannon barrels keep ground clearance without changing the grip or firing pose.
 const gunLevel=Math.max(0,...(r.armamentState?.weapons||[]).filter(w=>w.id==='beam'||w.id==='nova').map(w=>w.level));
 const bladeLevel=Math.max(0,...(r.armamentState?.weapons||[]).filter(w=>w.id==='blade'||w.id==='storm').map(w=>w.level));
 const heavyBlade=r.chassis==='bulwark'&&bladeLevel>=7;
 const carrying=(gunLevel>=7&&r.chassis!=='bulwark'||heavyBlade)&&!cast&&r.active!=='Attack'&&r.active!=='Dash'&&!r.actions.ShotUpper.isRunning()&&ultimate<.05;
 if(!carrying&&(cast||fired||r.active==='Attack'||r.actions.ShotUpper.isRunning()))r.weaponCarry=0;
 const groundCarry=heavyBlade?.68+Math.max(0,bladeLevel-7)*.03:gunLevel>=8?.68+(gunLevel-8)*.08:.24;
 const carryTarget=carrying?groundCarry*(menu?1:1-r.flight):0;
 r.weaponCarry=(r.weaponCarry||0)+(carryTarget-(r.weaponCarry||0))*(1-Math.exp(-dt*16));
 if(r.weaponCarry)flightRotate(r.model.getObjectByName('forearmR'),flightX,-r.weaponCarry,group);
 // Preserve the outgoing upper pose at flight skill/dash boundaries, then release it.
 // The raw sampled baseline above remains separate, so constant mixer tracks cannot drift.
 const carryKey=`${cast?(frameLayer===r.actions.GuardUpper?'guard':'skill'):'carry'}:${(p.dashTime||0)>0?'dash':ultimate>.05?'ultimate':'normal'}`;
 if(menu||cast||ultimate>.05||(p.dashTime||0)>0)r.fireBypassUntil=0;
 else if(fired)r.fireBypassUntil=t+.28;
 r.firingBypass=!cast&&ultimate<.05&&(p.dashTime||0)<=0&&(r.fireBypassUntil||0)>t;
 const carryEdge=flying&&r.carryKey!==undefined&&(carryKey!==r.carryKey||fired);
 if(carryEdge){
  r.carryTime=0;r.carryDuration=(r.chassis==='bulwark'?.18:.13)+payload*.045;
  for(const pose of r.carryPose){
   pose.departure.copy(pose.last);carryRotation.copy(pose.last).multiply(carryInverse.copy(pose.prior).invert()).normalize();
   if(carryRotation.w<0)carryRotation.set(-carryRotation.x,-carryRotation.y,-carryRotation.z,-carryRotation.w);
   const length=Math.hypot(carryRotation.x,carryRotation.y,carryRotation.z),angle=2*Math.atan2(length,carryRotation.w),speed=Math.min(1.2,angle/Math.max(.001,r.carryStep||dt));
   pose.velocity.set(carryRotation.x,carryRotation.y,carryRotation.z).multiplyScalar(length>1e-8?speed/length:0);
  }
 }
 const carryAge=r.carryTime??Infinity,ratio=Math.min(1,carryAge/(r.carryDuration||1)),carryWeight=1-ratio*ratio*ratio*(ratio*(ratio*6-15)+10);
 for(const pose of r.carryPose){
  // Only the actual firing chain bypasses recovery; the loaded shield and wings keep their momentum.
  if(flying&&carryWeight>0&&!(r.firingBypass&&firingChain.has(pose.bone.name))){const speed=pose.velocity.length(),travel=.05*(1-Math.exp(-carryAge/.05));carryAxis.copy(pose.velocity).multiplyScalar(speed>1e-8?1/speed:0);carryRotation.setFromAxisAngle(carryAxis,speed*travel).multiply(pose.departure);pose.bone.quaternion.slerp(carryRotation,carryWeight).normalize();}
  pose.prior.copy(pose.last);pose.last.copy(pose.bone.quaternion).normalize();
 }
 r.carryTime=carryAge+dt;r.carryKey=carryKey;r.carryStep=dt;
 // The charge has a readable support pose, separate from the released force.
 // Apply after recovery capture, so interrupted casts cannot replay the brace.
 r.chargeLean=menu?0:(r.skillBrace||0)*(r.chassis==='bulwark'?.075:r.chassis==='weissritter'?.045:.055);
 if(r.chargeLean){
  flightRotate(r.spine,flightX,r.chargeLean,group);
  flightRotate(r.head,flightX,-r.chargeLean*.65,group);
  // Raise the supporting shoulder into the load; do not move the firing hand independently.
  flightRotate(r.model.getObjectByName('clavicleL'),flightZ,-r.chargeLean*.65,group);
 }
 // Real skill recoil outlives the cast and never becomes a captured recovery pose.
 if(!menu&&skillForce){
  flightRotate(r.spine,skillAxis,-skillForce,group);flightRotate(r.head,skillAxis,skillForce*.35,group);
  const compress=r.flight*Math.max(0,r.skillLoad)*.45,rock=-r.flight*skillForce*.50;
  flightRotate(r.model.getObjectByName('pelvis'),skillAxis,rock,group);flightRotate(r.waist,skillAxis,-rock*.85,group);
  for(const side of ['R','L']){flightRotate(r.model.getObjectByName('thigh'+side),flightX,-compress*.5,group);flightRotate(r.model.getObjectByName('shin'+side),flightX,compress,group);flightRotate(r.model.getObjectByName('ankle'+side),flightX,-compress*.5,group);}
  r.hoverLift-=r.flight*Math.max(0,r.skillLoad)*.12;
 }
 // Recoil is current force, not part of the pose captured for the next skill.
 if(!menu&&r.weaponKick){
  flightRotate(r.spine,gunAxis,-r.weaponKick*.040,group);
  flightRotate(r.head,gunAxis,r.weaponKick*.015,group);
  flightRotate(r.model.getObjectByName('forearmR'),gunAxis,-r.weaponKick*.035,group);
  if(r.flight>.1)for(const side of ['R','L'])flightRotate(r.model.getObjectByName('thigh'+side),gunAxis,-r.weaponKick*.035,group);
 }
 // Contact force is an additive layer after pose recovery. Never capture it in the
 // outgoing pose: repeated shots must not swallow a fresh block or replay old recoil.
 if(!menu&&r.shieldFace&&Math.abs(r.shieldYield)>.00001){
  // Hinge deflection stays local to the loaded joint while the torso re-aims.
  r.model.getObjectByName('forearmL').quaternion.multiply(flightRotation.setFromAxisAngle(flightX,-r.shieldYield*.09));
  const shoulder=r.model.getObjectByName('upperarmL');
  shoulder.quaternion.multiply(flightRotation.setFromAxisAngle(flightZ,r.shieldYield*.045));
  shoulder.quaternion.multiply(flightRotation.setFromAxisAngle(flightY,r.shieldTwist*.045));
  flightRotate(r.spine,flightX,-r.shieldYield*.028,group);
 }
 // A real armor hit briefly rings through the loaded torso; never move collision coordinates.
 r.hitTremor=0;
 r.hitStability??=1;
 if(menu){r.hitStability=1;r.hitStabilityVelocity=0;}else dampMotion(r,'hitStability',(p.dashTime||0)>0?.45:cast||ultimate>.05?.72:1,24,dt);
 const armorHit=p.hitReact;
 if(!menu&&!reducedMotion&&armorHit&&!armorHit.shielded&&armorHit.elapsed>0&&armorHit.elapsed<.32){
  const age=armorHit.elapsed,envelope=(1-Math.exp(-age*90))*Math.exp(-age*8)*Math.pow(1-age/.32,2);
  r.hitTremor=Math.sin(age*70)*envelope*Math.max(0,Math.min(1,armorHit.strength))*(r.chassis==='bulwark'?.7:1)*r.hitStability;
  const incoming=armorHit.yaw-group.rotation.y;
  r.spine.quaternion.multiply(flightRotation.setFromAxisAngle(flightX,r.hitTremor*.045*Math.cos(incoming)));
  r.spine.quaternion.multiply(flightRotation.setFromAxisAngle(flightZ,-r.hitTremor*.035*Math.sin(incoming))).normalize();
  r.head.quaternion.multiply(flightRotation.setFromAxisAngle(flightX,-r.hitTremor*.025)).normalize();
 }
 // Bound the complete upgraded weapon volume against the ground, including recovery
 // and landing blends. Only rotate the carrying elbow; grip and rigid lengths stay intact.
 if(r.handWeaponBounds?.length){
  const elbow=r.model.getObjectByName('forearmR'),basePose=elbow.quaternion.clone(),floor=group.position.y+.025-(menu?0:r.hoverLift||0);
  const lowest=()=>{group.updateMatrixWorld(true);let y=Infinity;for(const {g,bounds}of r.handWeaponBounds)for(const x of [bounds.min.x,bounds.max.x])for(const h of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])y=Math.min(y,clearancePoint.set(x,h,z).applyMatrix4(g.matrixWorld).y);return y;};
  let angle=0;while(lowest()<floor&&angle<1.2){angle+=.08;elbow.quaternion.copy(basePose);flightRotate(elbow,flightX,-angle,group);}
  if(angle){let lo=angle-.08,hi=angle;for(let i=0;i<4;i++){const mid=(lo+hi)*.5;elbow.quaternion.copy(basePose);flightRotate(elbow,flightX,-mid,group);if(lowest()<floor)lo=mid;else hi=mid;}angle=hi;}
  r.weaponClearance=Math.max(angle,(r.weaponClearance||0)*Math.exp(-dt*14));elbow.quaternion.copy(basePose);flightRotate(elbow,flightX,-r.weaponClearance,group);
 }
 updateMechHydraulics(r.model,r.hydraulics);
 const skillDrive=Math.min(1,skillJet.length()),skillBoost=skillDrive+(r.skillBrace||0)*.10;
 const boost=menu?0:ultimate>.05?1:(p.dashTime||0)>0?1:r.flight*(.28+Math.min(.45,speed*.055)+Math.min(.25,(r.flightForce||0)*.018)+(r.weaponKick||0)*.20+(r.shieldYield||0)*.12)+skillBoost;
 r.jetBoost=menu?0:(r.jetBoost||0)+(boost-(r.jetBoost||0))*(1-Math.exp(-dt*(boost>(r.jetBoost||0)?18:9)));
 updateWeissExhaust(r.exhaust,r.jetBoost,t,{forward:Math.max(.04,(r.flightForward||0)+skillJet.z),side:(r.flightSide||0)+skillJet.x,hover:r.flight,brake:r.flightBrake||0,turn:r.turnThrust||0,frame:group});
 if(!menu)updateControlExhaust(r.controlExhaust,r,t,dt,group,skillJet);else{for(const jet of r.controlExhaust){jet.plume.visible=false;jet.pressure=0;}r.hoverLift=0;r.locomotion='ground';r.shieldResponse=r.shieldResponseVelocity=r.shieldTwist=r.shieldTwistVelocity=r.shieldYield=0;r.gunPulses=[];r.lastGunAt=-Infinity;r.weaponKick=0;}

 return menu?0:r.hoverLift;
}

const carryInverse=new THREE.Quaternion(),carryRotation=new THREE.Quaternion(),carryAxis=new THREE.Vector3();
const firingChain=new Set(['waist','spine','clavicleR','shoulderR','upperarmR','forearmR','handR']);
const clearancePoint=new THREE.Vector3();
const gunAxis=new THREE.Vector3();
const skillAxis=new THREE.Vector3(),skillJet=new THREE.Vector3();
const flightAxis=new THREE.Vector3(),flightRotation=new THREE.Quaternion(),flightParent=new THREE.Quaternion();
function flightRotate(bone,axis,angle,group){
 if(!bone||!angle)return;bone.parent.updateWorldMatrix(true,false);
 flightAxis.copy(axis).applyQuaternion(group.quaternion).applyQuaternion(bone.parent.getWorldQuaternion(flightParent).invert());
 bone.quaternion.premultiply(flightRotation.setFromAxisAngle(flightAxis,angle));bone.updateMatrixWorld(true);
}
const flightX=new THREE.Vector3(1,0,0),flightY=new THREE.Vector3(0,1,0),flightZ=new THREE.Vector3(0,0,1);
function dampMotion(r,key,target,omega,dt){
 const velocityKey=key+'Velocity',offset=(r[key]||0)-target,c=(r[velocityKey]||0)+omega*offset,decay=Math.exp(-omega*dt);
 r[key]=target+(offset+c*dt)*decay;r[velocityKey]=((r[velocityKey]||0)-omega*c*dt)*decay;
}
function updateFlightPose(group,p,dx,dz,speed,t,dt){
 const r=group.userData,weight=r.flight,heavy=r.chassis==='bulwark';
 // Presentation inertia follows resolved displacement, including collisions, not held keys.
 const vx=Math.max(-30,Math.min(30,dx/dt)),vz=Math.max(-30,Math.min(30,dz/dt));
 const ax=Math.max(-40,Math.min(40,(vx-(r.velocityX??vx))/dt)),az=Math.max(-40,Math.min(40,(vz-(r.velocityZ??vz))/dt));r.velocityX=vx;r.velocityZ=vz;
 const sin=Math.sin(group.rotation.y),cos=Math.cos(group.rotation.y),forward=vx*sin+vz*cos,side=vx*cos-vz*sin,accel=ax*sin+az*cos,lateral=ax*cos-az*sin;
 r.flightAcceleration=accel;r.flightLateral=lateral;
 const sway=r.sway,targetZ=Math.max(-.30,Math.min(.32,forward*.025+accel*.006)),targetX=Math.max(-.24,Math.min(.24,-side*.025-lateral*.006));
 // Preserve world-space trailing momentum while the pelvis changes its heading.
 const heading=group.rotation.y-(r.swayFacing??group.rotation.y),s=Math.sin(heading),c=Math.cos(heading),oldX=sway.x,oldVx=sway.vx;
 sway.x=oldX*c+sway.z*s;sway.z=sway.z*c-oldX*s;sway.vx=oldVx*c+sway.vz*s;sway.vz=sway.vz*c-oldVx*s;r.swayFacing=group.rotation.y;
 // Damped second-order response allows a short overshoot after release/reversal.
 const spring=heavy?42:64,damping=heavy?9:11;
 for(let left=dt;left>1e-6;){const h=Math.min(left,1/120);sway.vx+=((targetX-sway.x)*spring-sway.vx*damping)*h;sway.vz+=((targetZ-sway.z)*spring-sway.vz*damping)*h;sway.x+=sway.vx*h;sway.z+=sway.vz*h;left-=h;}
 r.forwardSpeed=forward;r.flightForce=Math.max(Math.hypot(ax,az),(r.flightForce||0)*Math.exp(-dt*9));
 const nozzleBlend=1-Math.exp(-dt*12),forwardThrust=Math.max(0,Math.min(1,forward*.12+Math.max(0,accel)*.025)),sideThrust=Math.max(-1,Math.min(1,side*.12+lateral*.025));
 r.flightForward=(r.flightForward||0)+(forwardThrust-(r.flightForward||0))*nozzleBlend;r.flightSide=(r.flightSide||0)+(sideThrust-(r.flightSide||0))*nozzleBlend;
 // Hold a lateral counter-pulse long enough to see it after releasing the strafe input.
 r.controlSide=Math.abs(sideThrust)>.02?sideThrust:(r.controlSide||0)*Math.exp(-dt*10);
 r.flightBrake=Math.max(weight*Math.max(0,Math.min(1,-accel*.035)),(r.flightBrake||0)*Math.exp(-dt*9));
 // Attitude follows the same filtered demand as the nozzles; legs respond more slowly.
 dampMotion(r,'flightPitch',Math.max(-.16,Math.min(.22,r.flightForward*.20-r.flightBrake*.14+Math.min(0,forward*.016))),heavy?10:14,dt);
 dampMotion(r,'flightRoll',Math.max(-.16,Math.min(.16,-r.flightSide*.20-(r.flightTurn||0)*.04)),heavy?10:14,dt);
 const pitch=weight*r.flightPitch,roll=weight*r.flightRoll;
 flightRotate(r.model.getObjectByName('pelvis'),flightX,pitch,group);flightRotate(r.model.getObjectByName('pelvis'),flightZ,roll,group);
 // Stabilize weapon/head above the pelvis while the legs trail below it.
 const braced=p.frameCast||p.shotCue&&p.shotCue.elapsed<.45;
 flightRotate(r.waist,flightX,-pitch*(braced?.92:.55),group);flightRotate(r.waist,flightZ,-roll*(braced?.92:.70),group);
 flightRotate(r.spine,flightX,-.15*weight,group);
 for(const [i,s] of ['R','L'].entries()){
  const sign=i?-1:1,bone=n=>r.model.getObjectByName(n+s),knee=(heavy?.43:.60)+Math.max(0,sway.z)*.40;
  flightRotate(bone('thigh'),flightX,weight*(-.20+sway.z+sign*(.025+(r.flightTurn||0)*.04)),group);flightRotate(bone('thigh'),flightZ,weight*(sway.x+sign*.035),group);
  flightRotate(bone('shin'),flightX,weight*(knee+sign*.035),group);flightRotate(bone('ankle'),flightX,weight*(-.20-sway.z*.30),group);
  flightRotate(bone('foot'),flightX,weight*.10,group);
  flightRotate(bone('skirt'),flightX,-weight*(.14+Math.max(0,-sway.z)*.5),group);flightRotate(bone('hip_rear'),flightX,weight*Math.max(0,sway.z)*.5,group);
  flightRotate(bone('hip_side'),flightZ,weight*(sway.x*.4+sign*.03),group);
 }
 r.flightWingSpread=weight*(.035+Math.min(.045,speed*.006));
 for(const wing of r.skillWings)wing.bone.quaternion.multiply(flightRotation.setFromAxisAngle(flightZ,wing.sign*r.flightWingSpread));
 r.hoverLift=weight*((heavy?.72: r.chassis==='weissritter'?1.02:.88)+Math.sin(t*2.2)*.025);
 r.locomotion=weight<.03?'ground':!r.flightTarget?'landing':weight<.95?'takeoff':speed>.3?'cruise':r.flightForce>2||Math.hypot(sway.vx,sway.vz)>.08?'brake':'hover';
}
