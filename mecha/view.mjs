import {prepareArmorSurface} from './armor-surface.mjs';
import {lairFor,NATIVE_BY_ID} from './sectors.mjs';
import {buildLairBoss,animateLairBoss,makeNativeEnemy} from './sector-art.mjs?v=defeat-feedback-1';
import {DEFEAT_PROFILES,defeatProfile} from './defeat-feedback.mjs';
import {sampleBossMotion,sweepFacing} from './boss-motion.mjs?v=boss-cover-passage-1';
import {createExhaustBatch,beginExhaustBatch,endExhaustBatch} from './mech-exhaust-batch.mjs?v=1';
import {buildScenery,updateScenery,makeTerrainTexture,SCENERY_REVISION} from './scenery.mjs?v=target-contacts-5';
import {updateArmament,makeDrone} from './armament.mjs?v=boss-arsenal-2';
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {loadWeissritter,makeWeissritter,loadLancer,makeLancer,loadBulwark,makeBulwark,makeBreaker,loadRefractor,makeRefractor,makeResearch,animateWeissritter,createWeissEnvironment} from './weissritter.mjs?v=weissritter-tip-pitch-9';
import { heightAt, MAP_SCALE, MAP_HALF, FREIGHT_RAILS, droneCount, droneLaunch, MINE_FUSE, MINE_BLAST_RADIUS, BARRAGE_GAP, ULTIMATE_WINDUP, bossArriving, duoCounterTarget, RAIL_BUMPER, RAIL_RUSH_DURATION } from './engine.mjs?v=defeat-feedback-1';
import {makePortalSurface,makeBossEntrance,updateBossEntrance} from './arrival-fx.mjs?v=boss-cover-passage-1';
import {RETURN_GATE_COLORS} from './return-gate.mjs?v=boss-cover-passage-1';
import {makeSpecialFx,updateSpecialFx,SPECIAL_FX_TYPES,addBossImpactFx,updateBossImpactFx} from './special-fx.mjs?v=boss-arsenal-2';
import {FRAME_SKILLS} from './campaign.mjs?v=boss-arsenal-2';
import {ENEMY_IDS,enemyLoaded,enemyRevision,loadEnemy,makeEnemyModel,animateEnemyModel,makeEnemyBatch as makeAuthoredEnemyBatch,setEnemyInstance,finishEnemyBatch} from './enemies.mjs?v=boss-cover-passage-1';

import {createHostileProjectile,updateHostileProjectile,createCombatFx,updateCombatFx,isCombatFx,COMBAT_FX_REVISION,createMissile,updateMissile,applyEnemyImpact,combatCameraKick,prepareBlastReadability,updateBlastReadability,createHuntArc,updateHuntArc,createEscortShield,updateEscortShield,createContactBurst,updateContactBurst,createDefeatBurstBatch,updateDefeatBurstBatch} from './combat-fx.mjs?v=crowd-warning-1';

const PI = Math.PI, UP = new THREE.Vector3(0, 1, 0);
// Offsets are in model space, from the named joints in the authored guardian rigs.
const GUARDIAN_BREAK_MOUNTS={
  rust:side=>[
    ['cannon'+side,[side*.36,2.80,-1.36],true],['cannon'+(-side),[0,.24,2.45],true],
    ['head',[0,.15,.48],true],['crab'+side+'0_foot',[0,0,.18],true],
  ],
  tide:side=>[
    ['body',[side*1.18,4.20,-1.07]],['body',[-side*1.75,1.74,1.41],'tide_signal'],
    ['body',[0,.62,3.05],'tide_core'],[side>0?'tentacle0_3':'tentacle4_3',[0,0,.15],true],
  ],
  orbit:side=>[
    ['halo',[side*.39,3.88,0],true],['wing'+side+'0',[side*1.36,.96,-.17],true],
    ['chest',[0,.14,1.74],'orbit_core'],['leg'+side+'_foot',[0,0,.16],true],
  ],
  furnace:side=>[
    ['chest',[side*1.69,5.40,-2.03],'furnace_signal'],['arm'+side+'00',[side*.40,.88,-.34],true],
    ['chest',[0,-.35,3.0],'furnace_core'],['leg'+side+'_foot',[0,0,.18],true],
  ],
};

function positionDefeatedBoss(model,event,pose,age,profile){
  const {rotation,lift,base,height}=pose,defeat=event.defeat;
  const duration=defeat.duration??event.maxLife;
  const staged=!!profile?.mounts,lastBurst=staged?profile.bursts.at(-1).start:0;
  const progress=clamp((age-.06)/(duration*.53),0,1);
  const fall=staged?THREE.MathUtils.smoothstep(age,.13,lastBurst-.33):progress*progress;
  const settle=staged?THREE.MathUtils.smoothstep(age,lastBurst-.17,duration):clamp((age-duration*.42)/(duration*.51),0,1);
  const direction=event.yaw-rotation.y,rail=defeat.kind==='rail';
  const tip=staged?fall*(rail?.39:.48)+settle*.42:fall*(rail?.66:.92);
  const drop=staged?settle*height*.97-fall*height*.045:height*(.15*fall+settle*settle*.99);
  model.position.set(event.x+Math.sin(event.yaw)*.7*fall,base+lift*(1-fall)-drop,
    event.z+Math.cos(event.yaw)*.7*fall);
  model.rotation.set(rotation.x+Math.cos(direction)*tip,rotation.y,rotation.z-Math.sin(direction)*tip);
  model.scale.setScalar(defeat.scale);
}

function poseFallingEnemy(model,body){
  if(body.defeatProgress===undefined)return;
  const lean=body.defeatProgress**2,heading=body.defeatYaw-body.yaw;
  model.position.y-=.48*lean;
  model.rotateX(Math.cos(heading)*.40*lean);
  model.rotateZ(-Math.sin(heading)*.58*lean);
}

function poseDisabledFrame(model,event,ground,reduced){
  const age=event?event.maxLife-event.life:1;
  const progress=reduced?1:THREE.MathUtils.smoothstep(age,0,.55);
  const {hoverLift=0,exhaust,boosters,controlExhaust}=model.userData;
  for(const jet of exhaust||boosters||[])jet.visible=false;
  for(const {plume} of controlExhaust||[])plume.visible=false;
  model.position.y=THREE.MathUtils.lerp(model.position.y+hoverLift,ground-.30,progress);
  model.rotation.z=-.87*progress;
}

function restoreDefeatParts(pose){
  for(const part of pose?.parts||[])if(part){
    if(part.scale)part.node.scale.copy(part.scale);
    else part.node.visible=part.visible;
  }
}
const STAGE_COLORS = [
  { sky: 0xb7b6ab, fog: 0xb7b6ab, ground: [0xc69770, 0xa1785b, 0xd4ad84], key: 0xffe4bd, fill: 0xa8e9ed, accent: 0x72e9e4 },
  { sky: 0x10495b, fog: 0x10495b, ground: [0x3b7680, 0x285b68, 0x6a9891], key: 0xa7f9ff, fill: 0x327fb1, accent: 0x70eeff },
  { sky: 0x11152d, fog: 0x11152d, ground: [0x454964, 0x343b50, 0x606780], key: 0xf0d9ff, fill: 0x8695ea, accent: 0xbfa1ff },
  { sky: 0x251b29, fog: 0x251b29, ground: [0x4c535b, 0x333b4a, 0x53585a], key: 0xffbc9e, fill: 0x705f97, accent: 0xff6656 },
  { sky: 0x314d54, fog: 0x314d54, ground: [0x70878a, 0x546d72, 0x9ca7a4], key: 0xf0fff8, fill: 0x9cddda, accent: 0x85efe2 },
  { sky: 0x383335, fog: 0x383335, ground: [0x7c6c62, 0x5b4b44, 0x9a8371], key: 0xffe0b1, fill: 0x8d9da9, accent: 0xffc679 },
  { sky: 0x213e31, fog: 0x213e31, ground: [0x537166, 0x374e46, 0x708678], key: 0xeaffc7, fill: 0x7ab9a9, accent: 0xc1e89b },
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ELITE_MARK_HEIGHT={grunt:2.48,fast:1.93,tank:1.89,ranged:2.60};
const rand = (seed) => { let a = seed | 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

function chamferBox() {
  const s = new THREE.Shape();
  s.moveTo(-.42, -.5); s.lineTo(.42, -.5); s.lineTo(.5, -.42); s.lineTo(.5, .42);
  s.lineTo(.42, .5); s.lineTo(-.42, .5); s.lineTo(-.5, .42); s.lineTo(-.5, -.42); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .84, bevelEnabled: true, bevelThickness: .08, bevelSize: .035, bevelSegments: 1, steps: 1, curveSegments: 1 });
  g.translate(0, 0, -.42); return g;
}

function armorPanel() {
  const shape=new THREE.Shape();shape.moveTo(-.46,.5);shape.lineTo(.46,.5);shape.lineTo(.5,.12);shape.lineTo(.34,-.33);shape.lineTo(0,-.5);shape.lineTo(-.34,-.33);shape.lineTo(-.5,.12);shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:.92,bevelEnabled:true,bevelThickness:.04,bevelSize:.025,bevelSegments:1,steps:1,curveSegments:1});g.translate(0,0,-.46);return g;
}

function sweptWing() {
  const s=new THREE.Shape();s.moveTo(-.33,-.5);s.quadraticCurveTo(-.47,-.43,-.40,-.31);
  s.lineTo(-.14,.08);s.quadraticCurveTo(.13,.44,.55,.49);s.lineTo(.38,.24);
  s.lineTo(.48,.15);s.lineTo(.18,-.22);s.quadraticCurveTo(-.06,-.49,-.33,-.5);
  const g=new THREE.ExtrudeGeometry(s,{depth:.74,bevelThickness:.13,bevelSize:.026,bevelSegments:2,steps:1,curveSegments:5});
  g.translate(0,0,-.37);return g;
}

function eliteChevron() {
  const shape=new THREE.Shape();
  shape.moveTo(-.54,.20);shape.lineTo(0,-.10);shape.lineTo(.54,.20);
  shape.lineTo(.54,-.035);shape.lineTo(0,-.34);shape.lineTo(-.54,-.035);shape.closePath();
  const edge=new THREE.ShapeGeometry(shape);
  const face=edge.clone().scale(.80,.69,1).translate(0,-.009,.01);
  edge.scale(1.16,1.18,1);
  for(const [geometry,hex] of [[edge,'#211922'],[face,'#ffdb8e']]){
    const color=new THREE.Color(hex),rgb=[];
    for(let i=0;i<geometry.attributes.position.count;i++)rgb.push(color.r,color.g,color.b);
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  }
  const geometry=mergeGeometries([edge,face]);edge.dispose();face.dispose();return geometry;
}

function radialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d'), g = ctx.createRadialGradient(32,32,1,32,32,32);
  g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.2,'rgba(255,255,255,.7)'); g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0,0,64,64); return new THREE.CanvasTexture(c);
}

// HUD bounds are sampled only when the layout or Boss visibility changes.
export function combatFrame(height,top,bottom){
  top=clamp(top,0,height*.48);bottom=clamp(bottom,top+height*.16,height);
  return {offset:height/2-(top+bottom)/2,half:(bottom-top)/height*.92};
}
// Only call on static subtrees. Spatial cells retain useful frustum/shadow culling.
export function batchStaticMeshes(root,excluded=[]){
 root.updateWorldMatrix(true,true);
 const inverse=root.matrixWorld.clone().invert(),groups=new Map(),matrix=new THREE.Matrix4();
 const visit=o=>{
   if(excluded.includes(o))return;
   if(o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh&&!Array.isArray(o.material)&&!o.material.transparent&&!o.userData.ownedGeometry&&!o.userData.ownedMaterial&&!Object.keys(o.userData).length){
     matrix.multiplyMatrices(inverse,o.matrixWorld);const e=matrix.elements;
     const key=[o.geometry.uuid,o.material.uuid,o.castShadow,o.receiveShadow,o.renderOrder,o.layers.mask,Math.floor(e[12]/32),Math.floor(e[14]/32)].join(':');
     if(!groups.has(key))groups.set(key,[]);groups.get(key).push({object:o,matrix:matrix.clone()});
   }
   for(const child of o.children)visit(child);
 };visit(root);
 let removed=0,batches=0;
 for(const pieces of groups.values()){
   if(pieces.length<2)continue;const first=pieces[0].object,mesh=new THREE.InstancedMesh(first.geometry,first.material,pieces.length);
   mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;mesh.renderOrder=first.renderOrder;mesh.layers.mask=first.layers.mask;
   pieces.forEach(({object,matrix},i)=>{mesh.setMatrixAt(i,matrix);object.removeFromParent();});
   mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();root.add(mesh);removed+=pieces.length;batches++;
 }
 return {instances:removed,batches};
}
// Merge only rigid leaf meshes sharing an immediate joint; animated groups stay intact.
export function batchRigidParts(root,excluded=[]){
 const parents=[];root.traverse(o=>{if(o.children.length)parents.push(o);});let parts=0,batches=0;
 for(const parent of parents){
   if(excluded.some(o=>{for(let a=parent;a;a=a.parent)if(a===o)return true;return false;}))continue;
   const groups=new Map();
   for(const o of parent.children){
     if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||o.children.length||Array.isArray(o.material)||o.material.transparent||Object.keys(o.userData).length||Object.keys(o.geometry.morphAttributes).length)continue;
     o.updateMatrix();if(o.matrix.determinant()<=0)continue;
     const key=[o.material.uuid,o.castShadow,o.receiveShadow,o.layers.mask,o.renderOrder,Object.keys(o.geometry.attributes).sort().join(',')].join(':');
     if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);
   }
   for(const meshes of groups.values()){
     if(meshes.length<2)continue;
     const pieces=meshes.map(o=>{const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();return g.applyMatrix4(o.matrix);});
     const geometry=mergeGeometries(pieces,false);pieces.forEach(g=>g.dispose());if(!geometry)continue;
     const first=meshes[0],mesh=new THREE.Mesh(geometry,first.material);mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;mesh.layers.mask=first.layers.mask;mesh.renderOrder=first.renderOrder;mesh.userData.ownedGeometry=true;
     for(const o of meshes)o.removeFromParent();parent.add(mesh);parts+=meshes.length;batches++;
   }
 }
 return {parts,batches};
}
export class WorldView {
  constructor(canvas,{initialChassis=null}={}) {
    this.canvas = canvas; canvas.dataset.fxRevision = COMBAT_FX_REVISION;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(47, 1, .1, 400);
    this.cameraYaw = .45; this.pitch = .78; this.cameraTarget = new THREE.Vector3();
    this.cameraPosition = new THREE.Vector3();this.combatKick=new THREE.Vector3();this.fxViewport=new THREE.Vector2();this.reducedMotion=typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches; this.temp = new THREE.Vector3(); this.temp2 = new THREE.Vector3();
    this.contactAim=new THREE.Vector3();
    this.stage = -1; this.time = 0; this.previousPlayer = null; this.wasMenu = null; this.walk = 0;
    this.geo = {
      box: new THREE.BoxGeometry(1,1,1), armor: chamferBox(), panel:armorPanel(), sweptWing:sweptWing(),
      relaySegment:new THREE.TorusGeometry(1,.098,6,14,Math.PI*.31),escortArc:new THREE.TorusGeometry(1,.045,5,15,Math.PI*.56),
      cylinder: new THREE.CylinderGeometry(1,1,1,12), nozzle: new THREE.CylinderGeometry(.78,1,1,12,1,true), cone: new THREE.ConeGeometry(1,1,6),
      sphere: new THREE.IcosahedronGeometry(1,1), rock: new THREE.IcosahedronGeometry(1,0),
      octa: new THREE.OctahedronGeometry(1), plane: new THREE.PlaneGeometry(1,1),
      warningRing:new THREE.RingGeometry(.93,1.015,64),roleRing:new THREE.RingGeometry(.98,1,64),circle: new THREE.CircleGeometry(1,48), ring: new THREE.RingGeometry(.94,1,64),
      impactOctagon:new THREE.RingGeometry(.82,1.015,8),
      torus: new THREE.TorusGeometry(1,.065,6,48), slash:new THREE.TorusGeometry(1,.075,5,24,PI*1.25),
      frameGuard: new THREE.CylinderGeometry(2.6,2.6,3.1,24,1,true,-.9,1.8),
      fxTorus:new THREE.TorusGeometry(1,.028,5,40),fxArc:new THREE.TorusGeometry(1,.028,5,36,Math.PI*1.5),
      frameSlash: new THREE.TorusGeometry(1,.045,5,28,Math.PI*.84),eliteChevron:eliteChevron(),
    };
    this.mat = {
      ivory: new THREE.MeshStandardMaterial({ color: 0xe6e2cf, roughness: .4, metalness: .45 }),
      ivoryDark: new THREE.MeshStandardMaterial({ color: 0x9fb5b4, roughness: .5, metalness: .55 }),
      navy: new THREE.MeshStandardMaterial({ color: 0x202f3e, roughness: .5, metalness: .65 }),
      steel: new THREE.MeshStandardMaterial({ color: 0x536a78, roughness: .32, metalness: .8 }),
      orange: new THREE.MeshStandardMaterial({ color: 0xdd7743, roughness: .38, metalness: .45 }),
      black: new THREE.MeshStandardMaterial({ color: 0x111e2b, roughness: .66, metalness: .45 }),
      enemy: new THREE.MeshStandardMaterial({ color: 0x853f4c, roughness: .5, metalness: .6 }),
      enemyLight: new THREE.MeshStandardMaterial({ color: 0xb16267, roughness: .45, metalness: .4 }),
      cyan: new THREE.MeshStandardMaterial({ color: 0x79fbef, emissive: 0x32dfed, emissiveIntensity: 2, roughness: .18 }),
      red: new THREE.MeshStandardMaterial({ color: 0xffc28b, emissive: 0xff4534, emissiveIntensity: 2, roughness: .22 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xe4ae51, roughness: .4, metalness: .65 }),
      white: new THREE.MeshBasicMaterial({ color: 0xcaf9f0 }),
      health: new THREE.MeshBasicMaterial({ color: 0xff7075 }),
      healthBg: new THREE.MeshBasicMaterial({ color: 0x17252d, transparent:true, opacity:.8 }),
      mineArmed: new THREE.MeshBasicMaterial({color:0xffc97b,transparent:true,opacity:.68,depthTest:false,depthWrite:false,toneMapped:false}),
      mineBlast: new THREE.MeshBasicMaterial({color:0xff3158,transparent:true,opacity:.94,depthTest:false,depthWrite:false,toneMapped:false}),
      mineOutline: new THREE.MeshBasicMaterial({color:0x190d16,transparent:true,opacity:.86,depthTest:false,depthWrite:false,toneMapped:false}),
      rust:new THREE.MeshStandardMaterial({color:0x8e5143,roughness:.65,metalness:.6}),
      deepSea:new THREE.MeshStandardMaterial({color:0x28596b,roughness:.28,metalness:.72}),
      aqua:new THREE.MeshStandardMaterial({color:0x81e7ee,emissive:0x2ebccf,emissiveIntensity:1.6,roughness:.2}),
      orbit:new THREE.MeshStandardMaterial({color:0x88889e,roughness:.3,metalness:.8}),
      violet:new THREE.MeshStandardMaterial({color:0xb091f0,emissive:0x9962d9,emissiveIntensity:1.6,roughness:.25}),
      furnace:new THREE.MeshStandardMaterial({color:0x643c38,roughness:.62,metalness:.6}),
      hot:new THREE.MeshStandardMaterial({color:0xffb267,emissive:0xff632a,emissiveIntensity:2.2,roughness:.25}),
      jade:new THREE.MeshStandardMaterial({color:0x365a46,roughness:.38,metalness:.48}),
      pollen:new THREE.MeshStandardMaterial({color:0xd8f58c,emissive:0x9bd32f,emissiveIntensity:1.3,roughness:.31}),
      copper:new THREE.MeshStandardMaterial({color:0xa57250,roughness:.39,metalness:.74}),
      void:new THREE.MeshBasicMaterial({color:0x020107,side:THREE.DoubleSide}),
    };
    this.glowTexture = radialTexture(); this.glowMaterials = new Map(); this.effectMaterials = new Map();
    this.shadowMat = new THREE.MeshBasicMaterial({ map:this.glowTexture, color:0x06181b, transparent:true, opacity:.35, depthWrite:false });
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.entities = new THREE.Group(); this.scene.add(this.entities);
    this.defeatBursts=createDefeatBurstBatch(this.geo,this.glowTexture);
    this.entities.add(this.defeatBursts);
    const rankMaterial=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,toneMapped:false});
    this.eliteMarks=new THREE.InstancedMesh(this.geo.eliteChevron,rankMaterial,512);
    this.eliteMarks.count=0;this.eliteMarks.frustumCulled=false;this.eliteMarks.renderOrder=77;
    this.eliteMarks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.eliteMarks.userData.ownedMaterial=true;
    this.entities.add(this.eliteMarks);
    this.heroModels=new Map();this.hero=this.makeHero('lancer');this.heroModels.set('lancer',this.hero);this.entities.add(this.hero);
    this.heroShadow = this.mesh(this.geo.plane, this.shadowMat, this.entities, [0,.02,0],[4,4,4]); this.heroShadow.rotation.x = -PI/2;
    this.enemyBatches=new Map();this.instanceDummy=new THREE.Object3D();this.instanceMatrix=new THREE.Matrix4();this.alliedMeshes=new Map();this.enemyMeshes = new Map();this.bossEntries=new Map(); this.bulletMeshes = new Map(); this.pickupMeshes = new Map(); this.poiMeshes = new Map(); this.effectMeshes = new Map(); this.droneMeshes=new Map();
    this.mineMeshes = new Map();
    this.enemyFrustum=new THREE.Frustum();this.enemyCullSphere=new THREE.Sphere();
    this.hemi = new THREE.HemisphereLight(0xb7f2f5,0x3d3949,2); this.scene.add(this.hemi);
    this.key = new THREE.DirectionalLight(0xffe4bd,3.8); this.key.position.set(-15,28,14); this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048,2048); Object.assign(this.key.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:80});
    this.key.shadow.bias = -.0003; this.key.shadow.normalBias = .035; this.scene.add(this.key, this.key.target);
    this.rim = new THREE.DirectionalLight(0x71dded,2.1); this.rim.position.set(12,12,-15); this.scene.add(this.rim);
    this.heroLight=new THREE.DirectionalLight(0xe1f4ff,1.6);this.heroLight.position.set(8,9,13);this.scene.add(this.heroLight,this.heroLight.target);
    this.resize();
    this.weissEnvironment=createWeissEnvironment(this.renderer);
    this.assetJobs=new Map();this.loadedAssets=new Set();
    this.assetLoaders=new Map([['weissritter',loadWeissritter],['lancer',loadLancer],['bulwark',loadBulwark],['refractor',loadRefractor]]);
    this.assetIds=[...this.assetLoaders.keys(),...ENEMY_IDS];
    this.initialReady=this.loadAssets(initialChassis?[initialChassis]:this.assetIds);
    // The displayed model owns the network first; the rest warm up only afterward.
    this.assetReady=this.initialReady.then(()=>this.loadAssets(this.assetIds)).catch(error=>{this.assetError=error;console.error('模型载入失败',error);});
  }

  loadAssets(ids=this.assetIds){return Promise.all(ids.filter(id=>this.assetIds.includes(id)).map(id=>{
    if(this.assetJobs.has(id))return this.assetJobs.get(id);
    const load=this.assetLoaders.get(id);
    const job=(async()=>{
      await (load?load(this.weissEnvironment.texture):loadEnemy(id,this.weissEnvironment.texture));
      if(load){
        prepareArmorSurface(id==='lancer'?makeLancer():id==='bulwark'?makeBulwark():id==='refractor'?makeRefractor():makeWeissritter());
        for(const key of id==='bulwark'?[id,'breaker']:id==='lancer'?[id,'research']:[id]){
          const old=this.heroModels.get(key);if(old){this.entities.remove(old);this.heroModels.delete(key);}
        }
        for(const [key,model] of this.alliedMeshes)if(model.userData.chassis===id||id==='lancer'&&model.userData.chassis==='research'||id==='bulwark'&&model.userData.chassis==='breaker'){this.entities.remove(model);this.alliedMeshes.delete(key);}
      }else{
        const old=this.enemyBatches.get(id);if(old){for(const b of [...old.batches,...(old.farBatches||[]),...(old.eliteBatches||[])]){this.entities.remove(b.mesh);b.mesh.dispose();}this.enemyBatches.delete(id);}
        for(const [key,model] of this.enemyMeshes)if(model.userData.kind===id){this.entities.remove(model);this.enemyMeshes.delete(key);}
      }
      this.loadedAssets.add(id);this.canvas.dataset.assetsLoaded=String(this.loadedAssets.size);this.onAssetProgress?.();
    })().catch(error=>{this.assetJobs.delete(id);throw error;});
    this.assetJobs.set(id,job);return job;
  }));}

  mesh(geometry, material, parent, position=[0,0,0], scale=[1,1,1], shadow=true) {
    const m = new THREE.Mesh(geometry,material); m.position.set(...position); m.scale.set(...scale);
    m.castShadow=shadow; m.receiveShadow=shadow; parent.add(m); return m;
  }
  box(parent, material, position, scale) { return this.mesh(this.geo.armor,material,parent,position,scale); }
  glow(parent,color,position,size) {
    if(!this.glowMaterials.has(color)) this.glowMaterials.set(color,new THREE.SpriteMaterial({map:this.glowTexture,color,transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending}));
    const s = new THREE.Sprite(this.glowMaterials.get(color)); s.position.set(...position); s.scale.set(size,size,1); parent.add(s); return s;
  }
  fxMaterial(color) {
    const key=String(color); if(!this.effectMaterials.has(key)) this.effectMaterials.set(key,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.75,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
    return this.effectMaterials.get(key);
  }
  ring(parent,color,r,y=0) { const m=this.mesh(this.geo.ring,this.fxMaterial(color),parent,[0,y,0],[r,r,r],false); m.rotation.x=-PI/2; return m; }

  heroMaterial(chassis) {
    if (!this.chassisMaterials) this.chassisMaterials=new Map();
    if (!this.chassisMaterials.has(chassis)) {
      const palette={
        lancer:[0xf0f4eb,0x4a7ac9,0x25344c,0x3ae8ff],
        bulwark:[0x4b5058,0xf2a557,0x171e29,0xffbe53],
        wisp:[0x6c5887,0xb5a6d6,0x302b47,0xe5a8ff],
        seraph:[0xfff1db,0x4a9789,0x2f4c53,0x83f1c7],
      }[chassis]||[0xeaf0e9,0x406fc7,0x25344c,0x70e8ff];
      const mats={...this.mat};
      for(const [i,key] of ['body','accent','frame','light'].entries())mats[key]=key==='light'?new THREE.MeshBasicMaterial({color:palette[i],toneMapped:false}):new THREE.MeshStandardMaterial({color:palette[i],roughness:key==='frame'?.45:key==='accent'?.29:.35,metalness:key==='frame'?.65:key==='accent'?.35:.18});
      this.chassisMaterials.set(chassis,mats);
    }
    return this.chassisMaterials.get(chassis);
  }

  plate(parent,material,position,scale,rotation=[0,0,0]) {
    const mesh=this.mesh(this.geo.panel,material,parent,position,scale);mesh.rotation.set(...rotation);return mesh;
  }

  makeHero(chassis='lancer',{optimize=true,exhaust=false}={}) {
    if(['weissritter','lancer','bulwark','breaker','refractor','research'].includes(chassis)){const model=chassis==='research'?makeResearch():chassis==='refractor'?makeRefractor():chassis==='breaker'?makeBreaker():chassis==='lancer'?makeLancer():chassis==='bulwark'?makeBulwark():makeWeissritter();if(model){if(optimize){for(const jet of model.userData.controlExhaust)batchRigidParts(jet.plume.parent,[jet.plume]);if(exhaust)createExhaustBatch(model);}return model;}const pending=new THREE.Group();pending.userData={chassis,pending:true};return pending;}
    const g=new THREE.Group(),m=this.heroMaterial(chassis),heavy=chassis==='bulwark',slim=chassis==='wisp',healer=chassis==='seraph';
    const rig={chassis,legs:[],shins:[],arms:[],forearms:[],wings:[],boosters:[],tools:[],previous:null,walk:0};g.userData=rig;
    const hipY=slim?1.94:1.87,hipX=heavy?.49:slim?.31:.39,shoulderX=heavy?1.18:slim?.74:.89;
    this.box(g,m.frame,[0,hipY,0],[heavy?1.12:.75,.42,.55]);
    this.mesh(this.geo.cylinder,m.steel,g,[0,hipY+.32,0],[heavy?.4:.27,.37,heavy?.4:.27]);
    this.plate(g,m.body,[0,hipY+.05,.32],[heavy?1.15:.86,.55,.24]);
    for(const side of [-1,1]) {
      this.plate(g,m.body,[side*(heavy?.66:.47),hipY-.05,.02],[heavy?.51:.38,.65,.47],[0,0,side*-.24]);
      this.plate(g,m.accent,[side*.29,hipY+.13,.47],[.27,.2,.045]);
    }
    const torsoWidth=heavy?1.65:slim?.91:1.25;
    this.box(g,m.frame,[0,2.68,-.01],[torsoWidth,.92,.7]);
    this.plate(g,m.body,[0,2.84,.22],[torsoWidth*1.13,.92,.69],[slim?-.18:-.08,0,0]);
    this.plate(g,m.accent,[0,3.08,.56],[torsoWidth*.91,slim?.14:.24,.13]);
    this.box(g,m.frame,[0,2.67,.61],[.48,.42,.08]);
    if(healer)this.mesh(this.geo.cylinder,m.light,g,[0,2.69,.68],[.2,.08,.2]).rotation.x=PI/2;
    else this.mesh(this.geo.octa,m.light,g,[0,2.68,.7],[heavy?.25:.18,.23,.08]);
    this.glow(g,m.light.color.getHex(),[0,2.69,.8],.94);
    this.mesh(this.geo.torus,m.light,g,[0,2.68,.71],[.235,.235,.235]);
    this.box(g,m.steel,[0,2.36,.38],[.34,.09,.1]);
    for(const side of [-1,1]) {
      this.plate(g,slim?m.accent:m.body,[side*torsoWidth*.38,2.72,.54],[slim?.23:.35,.50,.18],[0,0,side*-.23]);
      for(let i=0;i<2;i++)this.box(g,m.frame,[side*torsoWidth*.4,2.62+i*.1,.67],[.23,.035,.025]);
      this.plate(g,m.body,[side*.48,3.27,-.03],[.25,.29,.65],[0,0,side*-.22]);
    }
    this.mesh(this.geo.cylinder,m.steel,g,[0,3.35,0],[.18,.25,.18]);
    const head=new THREE.Group();head.position.set(0,3.65,.025);g.add(head);rig.head=head;
    this.box(head,m.frame,[0,0,0],[slim?.47:.58,.49,.55]);
    if(slim){
      this.plate(head,m.body,[0,.14,-.035],[.58,.39,.69],[-.22,0,0]);
      this.plate(head,m.accent,[0,.31,-.08],[.32,.10,.55],[-.14,0,0]);
    }else{
      this.mesh(this.geo.sphere,m.body,head,[0,.12,-.035],[.36,.28,.35]);
      this.plate(head,m.accent,[0,.19,.25],[.51,.14,.17],[-.17,0,0]);
    }
    this.plate(head,m.frame,[0,-.015,.3],[.55,.27,.09]);
    for(const side of [-1,1]) {
      this.box(head,m.light,[side*.13,.015,.355],[.25,slim?.052:.076,.025]).rotation.z=side*(slim?-.21:-.06);
      this.plate(head,m.body,[side*.28,-.1,.15],[.17,.31,.36],[0,side*.14,side*-.13]);
      const fin=this.plate(head,m.accent,[side*(heavy?.31:.35),.43,-.02],[heavy?.18:.12,heavy?.46:.7,.08],[0,0,side*-.55]);
      if(slim)fin.scale.y=.95;
    }
    this.plate(head,m.body,[0,-.21,.31],[.23,.18,.16]);
    this.plate(head,m.accent,[0,.2,.36],[.14,.18,.05]);
    if(healer){const circlet=this.mesh(this.geo.torus,m.accent,head,[0,.38,-.09],[.49,.49,.49]);circlet.rotation.x=.15;}
    for(const side of [-1,1]) {
      const leg=new THREE.Group();leg.position.set(side*hipX,hipY,0);g.add(leg);rig.legs.push(leg);
      this.mesh(this.geo.sphere,m.steel,leg,[0,0,0],[.22,.22,.22]);
      this.box(leg,m.frame,[0,-.43,slim?-.06:0],[heavy?.42:.31,.8,.35]);
      this.plate(leg,m.body,[0,-.39,.18],[heavy?.65:slim?.37:.49,.72,.37]);
      this.plate(leg,m.accent,[0,-.51,.39],[heavy?.42:.26,.22,.055]);
      this.mesh(this.geo.cylinder,m.steel,leg,[0,-.81,slim?-.16:0],[.19,heavy?.62:.43,.19]).rotation.z=PI/2;
      const shin=new THREE.Group();shin.position.set(0,-.84,slim?-.16:0);leg.add(shin);rig.shins.push(shin);
      this.box(shin,m.frame,[0,-.39,slim?.13:0],[heavy?.4:.27,.78,.31]);
      this.plate(shin,m.body,[0,-.37,slim?.22:.16],[heavy?.67:slim?.35:.5,.78,heavy?.66:.45]);
      this.plate(shin,m.accent,[0,-.46,slim?.45:.41],[heavy?.37:.23,.36,.06]);
      this.box(shin,m.light,[0,-.56,slim?.49:.46],[.08,.23,.03]);
      this.box(shin,m.frame,[0,-.17,slim?.49:.45],[heavy?.49:slim?.26:.36,.045,.025]);
      this.box(shin,m.steel,[side*(heavy?.27:.2),-.37,.2],[.065,.42,.14]);
      const footZ=slim?.44:.25;
      this.box(shin,m.frame,[0,-.88,footZ],[heavy?.75:slim?.4:.55,.18,heavy?1.06:.85]);
      this.plate(shin,m.body,[0,-.8,footZ+.12],[heavy?.73:slim?.38:.53,.21,heavy?.92:.81],[-.11,0,0]);
      if(slim)this.plate(shin,m.accent,[0,-.35,-.23],[.17,.71,.19],[.25,0,0]);
      const arm=new THREE.Group();arm.position.set(side*shoulderX,3.01,-.005);g.add(arm);rig.arms.push(arm);
      this.mesh(this.geo.sphere,m.steel,arm,[0,0,0],[heavy?.31:.25,heavy?.31:.25,heavy?.31:.25]);
      if(healer){
        this.mesh(this.geo.sphere,m.body,arm,[side*.12,.14,.015],[.37,.29,.42]).rotation.z=side*-.25;
        this.plate(arm,m.accent,[side*.12,-.045,.35],[.48,.22,.14],[0,0,side*-.19]);
      }else this.plate(arm,heavy?m.accent:m.body,[side*.1,.1,0],[heavy?.94:.43,heavy?.8:.54,heavy?.99:.87],[0,0,side*-.31]);
      this.plate(arm,m.accent,[side*.12,.19,.41],[heavy?.65:slim?.34:.49,.2,.045],[0,0,side*-.16]);
      this.plate(arm,m.frame,[side*(heavy?.49:.32),-.06,.0],[.11,heavy?.55:.34,.56]);
      this.box(arm,m.frame,[side*.1,-.02,heavy?.55:.43],[heavy?.57:.39,.055,.025]);
      this.box(arm,m.steel,[side*.1,-.17,heavy?.55:.43],[heavy?.44:.29,.1,.035]);
      this.mesh(this.geo.cylinder,m.steel,arm,[side*(heavy?.35:.24),.04,heavy?.55:.43],[.045,.035,.045]).rotation.x=PI/2;
      this.box(arm,m.frame,[side*.04,-.44,.015],[heavy?.4:.29,.6,.32]);
      this.plate(arm,m.body,[side*.04,-.42,.2],[heavy?.42:slim?.27:.34,.46,.13]);
      this.mesh(this.geo.sphere,m.steel,arm,[side*.04,-.76,.03],[.18,.18,.18]);
      const forearm=new THREE.Group();forearm.position.set(side*.04,-.76,.03);arm.add(forearm);rig.forearms.push(forearm);
      forearm.rotation.x=side===1?-.7:-.12;
      if(healer)this.mesh(this.geo.sphere,m.body,forearm,[0,-.25,.12],[.24,.34,.25]);
      else this.plate(forearm,m.body,[0,-.24,.06],[heavy?.55:.28,.58,heavy?.57:.40]);
      this.box(forearm,m.frame,[0,-.58,.04],[heavy?.35:.27,.21,.27]);
      this.plate(forearm,m.accent,[side*.16,-.22,.21],[.12,.34,.08]);
    }
    this.plate(g,m.frame,[0,2.8,-.55],[.84,.97,.52]);
    for(const side of [-1,1]) {
      const x=side*.37;
      this.mesh(this.geo.cylinder,m.frame,g,[x,2.65,-.72],[.21,.73,.21]);
      this.mesh(this.geo.nozzle,m.steel,g,[x,2.31,-.72],[.24,.30,.24]);
      this.mesh(this.geo.torus,slim?m.accent:m.body,g,[x,2.16,-.72],[.222,.222,.222]).rotation.x=PI/2;
      this.plate(g,slim?m.body:m.accent,[x,2.69,-.87],[.35,.64,.23],[-.12,0,side*.10]);
      const nozzle=new THREE.Group();nozzle.position.set(x,2.15,-.72);nozzle.rotation.z=PI;nozzle.visible=false;g.add(nozzle);rig.boosters.push(nozzle);
      const flame=this.mesh(this.geo.cone,this.fxMaterial(chassis==='wisp'?0x8b57ff:0x2298ff),nozzle,[0,.15,0],[.22,.30,.22],false);
      this.mesh(this.geo.cone,this.fxMaterial(0xcbefff),flame,[0,-.18,0],[.52,.64,.52],false);
    }
    const weapon=new THREE.Group();rig.forearms[1].add(weapon);weapon.position.set(0,-.56,.17);weapon.rotation.x=.7;rig.weapon=weapon;
    if(chassis==='lancer') {
      this.box(weapon,m.frame,[0,.03,.48],[.28,.32,1.47]);this.plate(weapon,m.body,[0,.09,.43],[.4,.25,1.1]);
      this.box(weapon,m.accent,[0,.12,.91],[.33,.13,.54]);
      this.box(weapon,m.frame,[0,-.16,-.12],[.17,.35,.25]);
      this.box(weapon,m.steel,[0,.02,1.52],[.15,.18,.83]);this.box(weapon,m.frame,[0,.02,1.97],[.25,.25,.2]);
      this.box(weapon,m.light,[0,.02,2.08],[.13,.1,.025]);
      for(const side of [-1,1])this.box(weapon,m.light,[side*.205,.12,.7],[.025,.055,1.19]);
      for(const side of [-1,1])this.plate(weapon,m.body,[side*.22,.03,1.11],[.15,.27,.75],[0,side*.15,0]);
      this.box(weapon,m.frame,[0,.3,.22],[.13,.14,.47]);this.box(weapon,m.light,[0,.3,.47],[.08,.07,.035]);
      for(const side of [-1,1]) {
        const wing=new THREE.Group();wing.position.set(side*.45,3.04,-.69);g.add(wing);rig.wings.push(wing);
        this.box(wing,m.steel,[side*.4,.18,0],[.91,.2,.28]).rotation.z=side*.3;
        this.plate(wing,m.body,[side*.96,.5,-.12],[.42,1.75,.28],[0,side*.15,side*-.52]);
        this.plate(wing,m.accent,[side*.67,.11,-.28],[.32,1.2,.19],[0,side*.12,side*-.35]);
        this.box(wing,m.light,[side*1.11,.62,.04],[.065,1.02,.03]).rotation.z=side*-.52;
      }
    } else if(heavy) {
      const shield=new THREE.Group();rig.forearms[0].add(shield);shield.position.set(-.23,-.22,.26);rig.shield=shield;
      this.plate(shield,m.frame,[0,0,0],[1.3,2.03,.33]);this.plate(shield,m.accent,[0,.08,.18],[1.12,1.8,.28]);
      this.plate(shield,m.body,[0,-.05,.36],[.79,1.31,.15]);this.box(shield,m.light,[0,.17,.46],[.12,.83,.035]);
      for(const side of [-1,1])this.box(shield,m.steel,[side*.49,-.11,.31],[.12,1.22,.13]);
      weapon.rotation.set(-.25,0,-.2);
      this.box(weapon,m.frame,[0,.16,0],[.18,.76,.19]);this.box(weapon,m.steel,[0,.58,0],[.72,.19,.24]);
      this.plate(weapon,m.steel,[0,1.78,0],[.7,2.5,.2],[0,0,PI]);
      this.plate(weapon,m.accent,[0,1.75,.12],[.52,2.32,.06],[0,0,PI]);this.box(weapon,m.light,[.28,1.75,.17],[.075,2.2,.035]);
      for(const side of [-1,1]){this.box(g,m.frame,[side*.73,3.39,-.52],[.63,.66,.83]);for(let k=0;k<3;k++)this.mesh(this.geo.cylinder,m.steel,g,[side*.73+(k-1)*.16,3.75,-.52],[.06,.3,.06]);}
    } else if(slim) {
      this.plate(weapon,m.frame,[0,.06,.39],[.24,.22,1.03]);this.box(weapon,m.light,[0,.06,.96],[.1,.05,.12]);
      for(const side of [-1,1]){
        this.box(g,m.frame,[side*.68,2.99,-.73],[.81,.19,.26]).rotation.z=side*.09;
        this.plate(g,m.steel,[side*1.31,2.65,-.76],[.20,1.17,.25],[.16,0,side*.63]);
        this.plate(g,m.body,[side*1.32,2.67,-.92],[.14,.92,.13],[.16,0,side*.63]);
      }
      for(const side of [-1,1])for(let i=0;i<3;i++) {
        const wing=new THREE.Group();wing.position.set(side*(1.02+i*.29),3.05-i*.40,-.63-i*.13);g.add(wing);rig.wings.push(wing);
        this.mesh(this.geo.sphere,m.steel,wing,[0,0,0],[.15,.145,.16]);
        const rake=side*(-.39-i*.10);
        const blade=this.mesh(this.geo.sweptWing,i===2?m.body:m.accent,wing,[side*.08,0,0],[.67-i*.08,1.72-i*.25,.19]);
        blade.rotation.set(0,side<0?PI:0,rake,'ZYX');
        this.plate(wing,m.body,[side*.034,-.21,-.065],[.30,.68-i*.08,.16],[0,0,rake]);
        this.plate(wing,m.frame,[side*-.08,-.39,-.014],[.19,.35,.19],[0,0,rake]);
        this.box(wing,m.light,[side*.21,.22,-.111],[.040,.45-i*.085,.031]).rotation.z=side*-.68;
      }
      this.plate(g,m.body,[0,3.01,-.87],[.42,1.25,.25],[.19,0,0]);
      this.plate(g,m.accent,[0,3.22,-.99],[.30,.53,.15],[.15,0,0]);
      this.box(g,m.light,[0,3.19,-1.073],[.064,.25,.025]).rotation.x=.15;
    } else {
      const halo=new THREE.Group();halo.position.set(0,3.08,-.71);g.add(halo);rig.halo=halo;
      this.mesh(this.geo.torus,m.frame,halo,[0,0,0],[1.16,1.16,.92]);
      this.plate(g,m.body,[0,2.78,-.91],[.54,.68,.24],[.06,0,0]);
      this.mesh(this.geo.torus,m.accent,g,[0,2.83,-1.065],[.16,.16,.16]);
      this.mesh(this.geo.octa,m.light,g,[0,2.83,-1.079],[.085,.085,.04]);
      for(let i=0;i<4;i++){
        const a=i*PI/2+.29;
        this.mesh(this.geo.relaySegment,m.body,halo,[0,0,.021],[1.30,1.30,1.66]).rotation.z=a;
        this.mesh(this.geo.relaySegment,m.accent,halo,[0,0,-.087],[1.24,1.24,1.17]).rotation.z=a;
        const q=a+.49;
        this.plate(halo,m.steel,[Math.cos(q)*1.16,Math.sin(q)*1.16,-.055],[.30,.17,.22],[0,0,q]);
        this.box(halo,m.light,[Math.cos(q)*1.27,Math.sin(q)*1.27,-.214],[.20,.069,.03]).rotation.z=q+PI/2;
      }
      for(const side of [-1,1]) {
        this.plate(g,m.body,[side*.8,2.35,-.6],[.51,1.48,.22],[0,side*.18,side*-.24]);
        this.mesh(this.geo.cylinder,m.steel,g,[side*.57,3.14,-.68],[.12,.64,.12]).rotation.z=PI/2;
        const tool=new THREE.Group();tool.position.set(side*.57,2.66,-.64);g.add(tool);rig.tools.push(tool);
        this.box(tool,m.frame,[side*.4,-.05,0],[.85,.15,.17]).rotation.z=side*-.18;
        this.mesh(this.geo.sphere,m.steel,tool,[side*.82,-.12,0],[.15,.15,.15]);
        this.mesh(this.geo.sphere,m.body,tool,[side*.97,-.43,.01],[.17,.39,.17]).rotation.z=side*.44;
        this.plate(tool,m.accent,[side*.97,-.40,-.14],[.19,.41,.10],[0,0,side*.44]);
        this.mesh(this.geo.octa,m.light,tool,[side*1.16,-.73,.11],[.11,.15,.10]);
        for(const a of [-1,1])this.box(tool,m.body,[side*1.16+a*.14,-.82,.05],[.06,.26,.09]).rotation.z=a*.3;
      }
      weapon.rotation.x=.05;this.box(weapon,m.steel,[0,.66,0],[.12,1.7,.12]);
      this.mesh(this.geo.torus,m.accent,weapon,[0,1.61,0],[.4,.4,.4]);this.mesh(this.geo.octa,m.light,weapon,[0,1.61,0],[.22,.27,.14]);
    }
    for(const wing of rig.wings)wing.userData.restY=wing.position.y;
    // The two native frames expose the same attachment seats as authored rigs.
    const seat=(name,p)=>{const o=new THREE.Group();o.name=name;o.position.set(...p);g.add(o);return o;};
    rig.armamentRig=true;rig.armamentScale=.61;rig.model=g;rig.nativeWeaponParts=weapon.children.filter(o=>o.isMesh);
    rig.armamentJoints={head,forearmL:rig.forearms[1],forearmR:rig.forearms[0],backpack:seat('native_backpack',[0,2.85,-.50]),spine:seat('native_spine',[0,2.85,0]),waist:seat('native_waist',[0,hipY,0]),clavicleL:rig.arms[1],ankleR:rig.shins[0],ankleL:rig.shins[1],hip_rearL:seat('native_hip_L',[.32,hipY,-.10]),hip_rearR:seat('native_hip_R',[-.32,hipY,-.10])};
    rig.muzzle=new THREE.Object3D();rig.muzzle.name='Rifle_muzzle';rig.muzzle.position.set(0,.05,.96);weapon.add(rig.muzzle);
    const breech=new THREE.Object3D();breech.name='Rifle_breech';breech.position.set(0,.05,0);weapon.add(breech);
    if(optimize)rig.rigidBatches=batchRigidParts(g,[rig.weapon]);
    return g;
  }

  finishLeadArmor(model, chassis) {
    if (!['lancer','bulwark','weissritter'].includes(chassis) || !model.userData.authored) return;
    this.leadArmorMaterials ||= new WeakMap();
    // The lead reads at a closer camera distance. Keep the highlights broad enough
    // to show the edges of the ceramic plates separately from the exposed metal.
    const finishes = {
      '01': [.52,.54], '02': [.43,.56], '03': [.36,.62],
      '05': [.35,.57], '06': [.39,.62], '10': [.55,.50],
    };
    const finish = material => {
      const values = finishes[material.name.split('_')[0]];
      if (!values) return material;
      if (!this.leadArmorMaterials.has(material)) {
        const polished = material.clone();
        [polished.roughness,polished.envMapIntensity] = values;
        this.leadArmorMaterials.set(material, polished);
      }
      return this.leadArmorMaterials.get(material);
    };
    model.traverse(part => {
      if (!part.isMesh) return;
      part.material = Array.isArray(part.material) ? part.material.map(finish) : finish(part.material);
    });
  }

  animateHero(model,p,t,dt,{menu=false,ultimate=0}={}) {
    if(model.userData.pending)return 0;
    if(model.userData.authored)return animateWeissritter(model,p,t,dt,{menu,ultimate,reducedMotion:this.reducedMotion});
    const r=model.userData;
    const dx=r.previous&&!menu&&dt?p.x-r.previous.x:0,dz=r.previous&&!menu&&dt?p.z-r.previous.z:0;
    const speed=Math.min(1,Math.hypot(dx,dz)/(Math.max(.001,dt)*6));
    const flight=!menu&&p.locomotion!=='ground';
    const yaw=p.yaw||0, blend=1-Math.exp(-dt*9);
    const forward=clamp((dx*Math.sin(yaw)+dz*Math.cos(yaw))/(Math.max(.001,dt)*6),-1,1);
    const yawDelta=yaw-(r.previous?.yaw??yaw), turn=dt?clamp(Math.atan2(Math.sin(yawDelta),Math.cos(yawDelta))/(dt*16),-1,1):0;
    const side=clamp((dx*Math.cos(yaw)-dz*Math.sin(yaw))/(Math.max(.001,dt)*6)+turn*.75,-1,1);
    r.flightPitch=THREE.MathUtils.lerp(r.flightPitch||0,flight?forward:0,blend);
    r.flightBank=THREE.MathUtils.lerp(r.flightBank||0,flight?side:0,blend);
    r.previous=menu?null:{x:p.x,z:p.z,yaw};r.walk+=dt*(speed>.02?11:2);
    const stride=flight?0:Math.sin(r.walk)*.37*speed;
    const cast=!menu&&p.frameCast, skill=cast&&FRAME_SKILLS[cast.chassis];
    const deploy=skill?(cast.elapsed<skill.windup?Math.sin(clamp(cast.elapsed/skill.windup,0,1)*PI/2):Math.cos(clamp((cast.elapsed-skill.windup)/(skill.duration-skill.windup),0,1)*PI/2)**2):0;
    r.legs.forEach((leg,i)=>{leg.rotation.x=(i?1:-1)*stride;});
    r.shins.forEach((shin,i)=>{shin.rotation.x=(r.chassis==='wisp'?-.13:0)+Math.max(0,(i?-1:1)*stride)*.7;});
    if(flight){
      const lightweight=r.chassis==='wisp',react=p.hitReact;
      const tremor=react?Math.sin(react.elapsed*66)*Math.exp(-react.elapsed*18)*Math.min(.045,react.strength*.045):0;
      model.rotateX(r.flightPitch*.15-deploy*.055+tremor);
      model.rotateZ(-r.flightBank*(lightweight?.23:.13)+tremor*.7);
      r.legs.forEach((leg,i)=>{leg.rotation.x=-.12-r.flightPitch*.23+(i?1:-1)*r.flightBank*.11;});
      r.shins.forEach(shin=>{shin.rotation.x=.18+Math.abs(r.flightPitch)*.19;});
    }
    r.arms[0].rotation.x=-stride*.65-(r.chassis==='bulwark'?.12:0);
    r.arms[1].rotation.x=stride*.12-ultimate*.8;
    r.head.rotation.y=menu?.12:0;
    r.weapon.rotation.z=r.chassis==='bulwark'?-.2-ultimate*.9:ultimate*-.12;
    r.wings.forEach((wing,i)=>{const side=i<r.wings.length/2?-1:1;wing.rotation.y=Math.sin(t*.8+i)*.045+side*((p.evolution||0)*.13+deploy*.22);wing.position.y=wing.userData.restY+(r.chassis==='wisp'?Math.sin(t*1.4+i)*.08:0);});
    if(r.halo)r.halo.rotation.z=Math.sin(t*.55)*.06+ultimate*.4+deploy*.21;
    r.tools.forEach((tool,i)=>{tool.rotation.z=Math.sin(t*1.3+i)*.08+(i?1:-1)*(ultimate*.6+deploy*.2);});
    const boost=(p.dashTime||0)>0?1:flight?Math.min(.78,.32+Math.abs(r.flightPitch)*.45+Math.abs(r.flightBank)*.25):ultimate;
    for(const booster of r.boosters){
      booster.visible=boost>.1||menu;
      booster.rotation.set(flight?.12+r.flightPitch*.46:0,0,PI+(flight?-r.flightBank*.34:0));
      const flame=booster.children[0],length=boost>.1?.30+boost*.82+Math.sin(t*35+booster.position.x*3)*.07:.23,width=.20+boost*.08;
      flame.position.y=length*.5;flame.scale.set(width,length,width);
    }
    return flight?.28+Math.sin(t*2.6)*.045:Math.abs(Math.sin(r.walk))*speed*.04;
  }

  makeBoss(kind='rust') {
    const authored=makeEnemyModel(kind);
    if(authored){
      const rig=authored.userData,bar=new THREE.Group();bar.position.y=rig.height+.6;authored.add(bar);rig.bar=bar;rig.barWidth=5.15;
      this.mesh(this.geo.plane,this.mat.healthBg,bar,[0,0,0],[5.3,.2,1],false);rig.fill=this.mesh(this.geo.plane,this.mat.health,bar,[0,0,.02],[5.15,.105,1],false);rig.frameBounds.expandByPoint(new THREE.Vector3(0,rig.height+.8,0));return authored;
    }
    const g=new THREE.Group(),m=this.mat,rig={kind,legs:[],arms:[],spinners:[],tentacles:[],bar:null};g.userData=rig;
    const plate=(mat,pos,scale,rot)=>this.plate(g,mat,pos,scale,rot);
    if(['prism','rail','hive'].includes(kind)){
      rig.lair=true;buildLairBoss(this,g,rig);
    } else if(kind==='rust') {
      this.box(g,m.black,[0,3.9,0],[5.9,2.1,6.1]);plate(m.rust,[0,5.05,.15],[6.3,1.4,6.3]);
      plate(m.enemyLight,[0,4.3,3.12],[4.9,1.6,.33]);this.box(g,m.black,[0,4.2,3.4],[2.7,.55,.25]);
      this.box(g,m.red,[0,4.3,3.55],[2.1,.14,.12]);
      for(const side of [-1,1])for(let i=0;i<3;i++) {
        const leg=new THREE.Group();leg.position.set(side*2.6,4,(i-1)*2.15);g.add(leg);rig.legs.push(leg);
        this.mesh(this.geo.cylinder,m.steel,leg,[0,0,0],[.58,.9,.58]).rotation.z=PI/2;
        this.box(leg,m.rust,[side*1.15,-.3,0],[2.8,.8,.95]).rotation.z=side*-.25;
        this.mesh(this.geo.sphere,m.black,leg,[side*2.46,-.67,0],[.55,.55,.55]);
        this.plate(leg,m.rust,[side*2.75,-2.1,.03],[.85,3.1,.93],[0,0,side*.17]);
        this.box(leg,m.black,[side*3.0,-3.58,.22],[1.25,.54,1.7]);
        this.box(leg,m.orange,[side*2.78,-1.5,.53],[.47,.55,.08]);
      }
      const turret=new THREE.Group();turret.position.set(0,6.05,-.65);g.add(turret);rig.spinners.push(turret);
      this.mesh(this.geo.cylinder,m.steel,turret,[0,-.1,0],[1.9,.6,1.9]);this.box(turret,m.rust,[0,.65,0],[3.5,1.5,2.8]);
      for(const side of [-1,1]){this.mesh(this.geo.cylinder,m.black,turret,[side*.82,.77,2.4],[.38,3.9,.38]).rotation.x=PI/2;this.mesh(this.geo.cylinder,m.red,turret,[side*.82,.77,4.38],[.24,.1,.24]).rotation.x=PI/2;}
      this.box(g,m.rust,[0,8.3,-1.7],[1.7,1.7,1.4]);this.mesh(this.geo.cylinder,m.black,g,[0,9.45,-1.7],[.7,1.4,.7]);
      this.mesh(this.geo.cylinder,m.red,g,[0,10.18,-1.7],[.5,.08,.5]);
      for(const side of [-1,1])for(let i=0;i<4;i++)this.box(g,m.steel,[side*2.2,5.9,-1.6+i*.8],[.9,.4,.36]);
      rig.height=10.6;
    } else if(kind==='tide') {
      this.mesh(this.geo.sphere,m.deepSea,g,[0,8.15,0],[4.9,2.7,4.9]);
      const belt=this.mesh(this.geo.torus,m.steel,g,[0,7.6,0],[5,5,5]);belt.rotation.x=PI/2;
      const lightBelt=this.mesh(this.geo.torus,m.aqua,g,[0,7.58,0],[4.65,4.65,4.65]);lightBelt.rotation.x=PI/2;
      this.mesh(this.geo.sphere,m.black,g,[0,7.15,0],[3.2,1.5,3.2]);
      this.mesh(this.geo.octa,m.red,g,[0,6.72,0],[1.1,1.65,1.1]);this.glow(g,0x57e8ec,[0,7,0],5.6);
      for(let i=0;i<8;i++) {
        const a=i*PI/4,x=Math.sin(a)*3.4,z=Math.cos(a)*3.4;
        const tentacle=new THREE.Group();tentacle.position.set(x,6.7,z);tentacle.rotation.y=a;g.add(tentacle);rig.tentacles.push(tentacle);
        this.mesh(this.geo.sphere,m.steel,tentacle,[0,0,0],[.5,.5,.5]);
        this.box(tentacle,m.deepSea,[0,-1.1,.2],[.43,2.3,.6]);
        this.mesh(this.geo.sphere,m.aqua,tentacle,[0,-2.27,.2],[.32,.32,.32]);
        this.box(tentacle,m.steel,[0,-3.3,.55],[.29,2.2,.34]).rotation.x=-.22;
        this.mesh(this.geo.octa,m.red,tentacle,[0,-4.45,.82],[.36,.7,.36]);
        this.mesh(this.geo.cylinder,m.black,g,[x,8.9,z],[.62,1.2,.62]);this.mesh(this.geo.cylinder,m.aqua,g,[x,9.55,z],[.4,.09,.4]);
      }
      rig.height=11.3;
    } else if(kind==='orbit') {
      const ring=new THREE.Group();ring.position.set(0,7.8,-1.2);ring.rotation.y=.2;g.add(ring);rig.spinners.push(ring);
      this.mesh(this.geo.torus,m.steel,ring,[0,0,0],[5.4,5.4,5.4]);this.mesh(this.geo.torus,m.violet,ring,[0,0,.1],[5.06,5.06,5.06]);
      for(let i=0;i<8;i++){const a=i*PI/4;this.plate(ring,m.orbit,[Math.sin(a)*5.4,Math.cos(a)*5.4,.1],[.7,1.4,.6],[0,0,-a]);}
      this.box(g,m.black,[0,5.5,0],[1.7,2.4,1.35]);plate(m.orbit,[0,7,.3],[2.6,2.4,1.6]);
      this.mesh(this.geo.octa,m.red,g,[0,7.15,1.21],[.6,.8,.25]);plate(m.orbit,[0,9.45,.1],[1.18,1.3,1.1]);
      this.box(g,m.red,[0,9.6,.72],[.8,.13,.07]);
      for(const side of [-1,1]) {
        plate(m.orbit,[side*.55,10.25,0],[.22,1.7,.25],[0,0,side*-.4]);
        const wing=new THREE.Group();wing.position.set(side*1.15,7.9,-.35);g.add(wing);rig.arms.push(wing);
        for(let i=0;i<4;i++)this.plate(wing,i%2?m.steel:m.orbit,[side*(1.2+i*.87),.8-i*.3,-i*.2],[.84,4.8-i*.42,.46],[0,side*.12,side*-.65]);
        this.box(g,m.black,[side*.65,3.75,0],[.7,2.7,.7]);plate(m.orbit,[side*.65,2.2,.08],[.86,1.15,.86]);
        this.box(g,m.steel,[side*1.63,6.2,.45],[.65,2.5,.68]);
      }
      this.mesh(this.geo.cylinder,m.steel,g,[2,6.2,2.9],[.17,10,.17]).rotation.x=PI/2;
      plate(m.violet,[2,6.2,8],[.65,1.3,.5],[PI/2,0,0]);rig.height=13.4;
    } else {
      this.box(g,m.black,[0,3.9,0],[3.5,1.5,2.6]);this.box(g,m.furnace,[0,6.5,0],[4.7,4.2,3.1]);
      this.mesh(this.geo.sphere,m.hot,g,[0,6.6,1.6],[1.5,1.7,.7]);this.glow(g,0xff812e,[0,6.6,2.2],5);
      for(let i=-2;i<=2;i++)this.box(g,m.black,[i*.55,6.6,2.13],[.23,3.6,.34]);
      plate(m.furnace,[0,9.9,.15],[2.25,1.8,1.8]);this.box(g,m.red,[0,10,1.1],[1.45,.18,.09]);
      for(const side of [-1,1]) {
        const leg=new THREE.Group();leg.position.set(side*1.25,4,0);g.add(leg);rig.legs.push(leg);
        this.box(leg,m.steel,[0,-1.05,0],[1.4,2.2,1.4]);this.plate(leg,m.furnace,[0,-2.6,.3],[1.7,2.2,1.75]);this.box(leg,m.black,[0,-3.55,.65],[2,.7,2.8]);
        for(let i=0;i<3;i++) {
          const arm=new THREE.Group();arm.position.set(side*2.15,8.2-i*1.35,-i*.42);arm.rotation.z=side*(.45-i*.35);g.add(arm);rig.arms.push(arm);
          this.mesh(this.geo.sphere,m.steel,arm,[0,0,0],[.72,.72,.72]);this.box(arm,m.furnace,[side*1.18,-.28,0],[2.45,.87,1.1]);
          this.mesh(this.geo.sphere,m.black,arm,[side*2.4,-.57,0],[.61,.61,.61]);
          this.plate(arm,m.furnace,[side*2.7,-1.85,.22],[1.04,2.5,1.1],[0,0,side*.2]);
          this.mesh(this.geo.octa,m.hot,arm,[side*2.95,-3.12,.28],[.65,.8,.65]);
        }
        this.box(g,m.black,[side*1.45,10.6,-.6],[.85,4,.85]);this.mesh(this.geo.cylinder,m.hot,g,[side*1.45,12.65,-.6],[.35,.12,.35]);
      }
      rig.height=13.2;
    }
    const bar=new THREE.Group();bar.position.y=rig.height+.6;g.add(bar);rig.bar=bar;
    this.mesh(this.geo.plane,m.healthBg,bar,[0,0,0],[5.3,.2,1],false);rig.fill=this.mesh(this.geo.plane,m.health,bar,[0,0,.02],[5.15,.105,1],false);rig.barWidth=5.15;
    g.updateMatrixWorld(true);rig.frameBounds=new THREE.Box3().setFromObject(g);
    return g;
  }

  makeEnemy(type,boss=false) {
    const g=new THREE.Group(),m=this.mat,legs=[]; g.userData={legs,type,boss};
    if(boss || type==='boss') {
      this.box(g,m.navy,[0,1.45,0],[2.2,.7,1.25]);
      this.box(g,m.enemy,[0,2.7,0],[2.7,1.8,1.7]);
      this.box(g,m.enemyLight,[0,3.35,.8],[1.7,.44,.3]);
      this.box(g,m.black,[0,2.65,.88],[1.2,1.1,.15]);
      this.mesh(this.geo.octa,m.red,g,[0,2.7,1.04],[.43,.43,.22]); this.glow(g,0xff462d,[0,2.7,1.17],1.7);
      this.box(g,m.navy,[0,3.9,0],[1,.6,.95]); this.box(g,m.red,[0,3.95,.51],[.7,.1,.07]);
      for(const s of [-1,1]) {
        this.box(g,m.enemy,[s*1.75,2.9,-.1],[.9,1.3,1.2]);
        this.mesh(this.geo.cylinder,m.navy,g,[s*1.75,2.98,.93],[.36,1.3,.36]).rotation.x=PI/2;
        this.mesh(this.geo.cylinder,m.red,g,[s*1.75,2.98,1.61],[.26,.06,.26]).rotation.x=PI/2;
        this.box(g,m.steel,[s*1.75,3.72,-.2],[.68,.24,.9]);
        const leg=new THREE.Group();leg.position.set(s*.84,1.5,0);g.add(leg);legs.push(leg);
        this.box(leg,m.navy,[0,-.44,0],[.67,.95,.8]);this.box(leg,m.enemyLight,[0,-.63,.4],[.86,.73,.56]);
        this.box(leg,m.black,[0,-1.18,.35],[1.05,.5,1.65]);
      }
    } else if(type==='fast') {
      this.box(g,m.navy,[0,.63,0],[.75,.38,.91]);
      this.mesh(this.geo.octa,m.enemyLight,g,[0,.83,.1],[.6,.4,.65]);
      this.box(g,m.red,[0,.71,.68],[.37,.08,.07]);
      for(const s of [-1,1]) for(const f of [-1,1]) { const l=new THREE.Group();l.position.set(s*.38,.65,f*.3);g.add(l);legs.push(l);
        this.box(l,m.steel,[s*.36,-.12,0],[.8,.15,.15]).rotation.z=s*-.35;
        this.box(l,m.enemy,[s*.7,-.39,0],[.16,.62,.2]).rotation.z=s*.22; }
    } else if(type==='ranged') {
      this.mesh(this.geo.octa,m.enemy,g,[0,1.5,0],[.95,.56,.8]);
      this.box(g,m.navy,[0,1.42,.65],[.5,.42,.4]); this.mesh(this.geo.octa,m.red,g,[0,1.47,.88],[.25,.2,.11]);
      for(const s of [-1,1]) { const fin=this.box(g,m.enemyLight,[s*.87,1.47,-.08],[.8,.13,.73]);fin.rotation.z=s*.2;
        this.mesh(this.geo.cylinder,m.navy,g,[s*.74,1.24,0],[.19,.32,.19]); this.glow(g,0xff644c,[s*.74,1.06,0],.65); }
      this.ring(g,0xff705f,.65,.55);
    } else {
      const tank=type==='tank', scale=tank?1.45:1;
      this.box(g,m.navy,[0,.73,0],[.56,.35,.4]);
      this.box(g,m.enemy,[0,1.12,0],[.85,.67,.63]);
      this.box(g,m.enemyLight,[0,1.33,.33],[.77,.25,.16]);
      this.box(g,m.navy,[0,1.64,0],[.45,.38,.43]); this.box(g,m.red,[0,1.66,.24],[.31,.07,.03]);
      this.mesh(this.geo.octa,m.red,g,[0,1.11,.37],[.15,.16,.07]);
      for(const s of [-1,1]) {
        this.box(g,m.enemy,[s*.6,1.17,0],[.38,.53,.5]); this.box(g,m.navy,[s*.64,.81,.08],[.26,.37,.3]);
        const leg=new THREE.Group();leg.position.set(s*.24,.72,0);g.add(leg);legs.push(leg);
        this.box(leg,m.steel,[0,-.21,0],[.25,.45,.3]); this.box(leg,m.enemyLight,[0,-.49,.13],[.33,.35,.54]);
        if(tank) this.box(g,m.steel,[s*.52,1.62,-.13],[.48,.31,.72]);
      }
      if(tank) this.box(g,m.enemyLight,[0,1.14,.6],[1,.75,.3]);
      g.scale.setScalar(scale);
    }
    const bar=new THREE.Group();bar.position.y=boss?5.1:type==='tank'?3.15:2.35;g.add(bar);
    this.mesh(this.geo.plane,m.healthBg,bar,[0,0,0],[boss?3:1,.12,1],false);
    const fill=this.mesh(this.geo.plane,m.health,bar,[0,0,.01],[boss?2.92:.94,.065,1],false);
    g.userData.bar=bar;g.userData.fill=fill;g.userData.barWidth=boss?2.92:.94;
    return g;
  }

  makeEnemyBatch(type) {
    const authored=makeAuthoredEnemyBatch(type);
    if(authored){for(const b of [...authored.batches,...authored.farBatches,...authored.eliteBatches])this.entities.add(b.mesh);this.enemyBatches.set(type,authored);return authored;}
    const template=NATIVE_BY_ID[type]?makeNativeEnemy(this,type):this.makeEnemy(type,false);
    if(template.userData.bar)template.remove(template.userData.bar);template.updateMatrixWorld(true);
    const grouped=new Map();
    template.traverse(part=>{
      if(!part.isMesh)return;
      const key=part.geometry.uuid+':'+part.material.uuid;
      if(!grouped.has(key))grouped.set(key,{parts:[],mesh:null});grouped.get(key).parts.push(part);
    });
    const batches=[...grouped.values()];
    for(const batch of batches){const part=batch.parts[0];batch.mesh=new THREE.InstancedMesh(part.geometry,part.material,512*batch.parts.length);batch.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);batch.mesh.count=0;batch.mesh.castShadow=false;batch.mesh.receiveShadow=true;batch.mesh.frustumCulled=false;this.entities.add(batch.mesh);}
    const bounds=NATIVE_BY_ID[type]?new THREE.Box3().setFromObject(template).getBoundingSphere(new THREE.Sphere()):null;
    if(bounds)bounds.radius+=.24;
    const value={template,batches,bounds};this.enemyBatches.set(type,value);return value;
  }

  renderEnemyInstances(enemies,t,player) {
    const groups={grunt:[],fast:[],tank:[],ranged:[]};
    for(const key of this.enemyBatches.keys())groups[key]??=[];
    for(const e of enemies)if(!(e.hp<=0)&&!e.trap&&e.hatchWarningId==null&&!e.freightElite&&!e.boss&&e.type!=='boss')(groups[e.species||e.type]??=[]).push(e);
    const camera=this.camera;
    const cameraMatrix=camera.matrixWorldInverse.elements;
    const projectionScale=(this.canvas?.clientHeight||0)*camera.projectionMatrix.elements[5]*.5;
    this.enemyFrustum.setFromProjectionMatrix(this.instanceMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem,camera.reversedDepth);
    for(const [type,list] of Object.entries(groups)) {
      if(!list.length&&!this.enemyBatches.has(type))continue;
      const value=this.enemyBatches.get(type)||this.makeEnemyBatch(type),{template,batches}=value;
      if(value.authored){
        list.length=Math.min(list.length,512);
        let visibleCount=0,farCount=0,eliteCount=0;
        for(const e of list){
          const dummy=this.instanceDummy;
          dummy.position.set(e.x,heightAt(e.x,e.z,this.stage)+(e.y||0),e.z);
          dummy.rotation.set(0,e.yaw||0,0);dummy.scale.setScalar(e.elite?1.35:1);applyEnemyImpact(dummy,e);poseFallingEnemy(dummy,e);dummy.updateMatrix();
          const sphere=this.enemyCullSphere.copy(e.elite&&value.poses.eliteBounds||value.poses.bounds).applyMatrix4(dummy.matrix);
          if(!this.enemyFrustum.intersectsSphere(sphere)){setEnemyInstance(value,-1,e,dummy.matrix,t);continue;}
          let far=false;
          if(player&&!this.inspectionFullEnemyDetail&&value.farBatches.length&&!e.elite&&(e.x-player.x)**2+(e.z-player.z)**2>64){
            const {x,y,z}=sphere.center,depth=-(cameraMatrix[2]*x+cameraMatrix[6]*y+cameraMatrix[10]*z+cameraMatrix[14])-sphere.radius;
            const threshold=value.actors.get(e.id)?.far?53:45;
            far=depth>0&&projectionScale*sphere.radius/depth<threshold;
          }
          const armor=e.elite&&value.eliteBatches.length?eliteCount++:-1;
          setEnemyInstance(value,far?farCount++:visibleCount++,e,dummy.matrix,t,far,armor);
        }
        finishEnemyBatch(value,list,visibleCount,farCount,eliteCount);continue;
      }
      if(!list.length){for(const batch of batches)batch.mesh.count=0;continue;}
      const role=template.userData.type;
      template.userData.legs.forEach((leg,i)=>{leg.rotation.x=Math.sin(t*(role==='fast'?13:6)+i*PI)*.22;});template.updateMatrixWorld(true);
      for(const batch of batches)batch.mesh.count=0;
      // ponytail: fixed 512 slots per enemy kind; engine cap is below this, grow only if the game cap increases.
      for(let i=0;i<Math.min(512,list.length);i++) {
        const e=list[i],dummy=this.instanceDummy;
        dummy.position.set(e.x,heightAt(e.x,e.z,this.stage)+(e.y||0)+(role==='ranged'?Math.sin(t*2+e.id)*.13:Math.abs(Math.sin(t*6+e.id))*.035),e.z);
        dummy.rotation.set(0,e.yaw||0,0);dummy.scale.setScalar(NATIVE_BY_ID[type]&&e.elite?1.35:1);applyEnemyImpact(dummy,e);poseFallingEnemy(dummy,e);dummy.updateMatrix();
        if(value.bounds&&!this.enemyFrustum.intersectsSphere(this.enemyCullSphere.copy(value.bounds).applyMatrix4(dummy.matrix)))continue;
        for(const batch of batches)for(const part of batch.parts){this.instanceMatrix.multiplyMatrices(dummy.matrix,part.matrixWorld);batch.mesh.setMatrixAt(batch.mesh.count++,this.instanceMatrix);}
      }
      for(const batch of batches)batch.mesh.instanceMatrix.needsUpdate=true;
    }
  }

  renderEliteMarks(enemies) {
    const marks=this.eliteMarks,dummy=this.instanceDummy;
    let count=0;
    for(const enemy of enemies){
      if(!enemy.elite||enemy.boss||enemy.type==='boss'||enemy.hp<=0)continue;
      const armorHeight=this.enemyBatches.get(enemy.type)?.poses?.eliteHeight||0;
      const markerHeight=Math.max(ELITE_MARK_HEIGHT[enemy.type]||2.48,armorHeight+.20);
      dummy.position.set(enemy.x,heightAt(enemy.x,enemy.z,this.stage)+(enemy.y||0)+markerHeight*1.35,enemy.z);
      dummy.quaternion.copy(this.camera.quaternion);dummy.scale.setScalar(enemy.regionalElite?1.42:1);dummy.updateMatrix();
      marks.setMatrixAt(count++,dummy.matrix);
      if(count===marks.instanceMatrix.count)break;
    }
    marks.count=count;marks.instanceMatrix.needsUpdate=true;
  }

  makeMine() {
    const g = new THREE.Group(), m = this.mat;
    this.mesh(this.geo.cylinder,m.black,g,[0,.17,0],[.56,.34,.56]);
    this.mesh(this.geo.cylinder,m.steel,g,[0,.34,0],[.47,.12,.47]);
    g.userData.core = this.mesh(this.geo.octa,m.hot,g,[0,.49,0],[.23,.22,.23],false);
    for (let i = 0; i < 3; i++) {
      const angle = i * Math.PI * 2 / 3;
      const lug = this.box(g,m.gold,[Math.sin(angle)*.54,.21,Math.cos(angle)*.54],[.18,.19,.29]);
      lug.rotation.y = angle;
    }
    const ring = (geo,material,radius,order) => {
      const mesh = this.mesh(geo,material,g,[0,.08,0],[radius,radius,radius],false);
      mesh.rotation.x = -PI/2; mesh.renderOrder = order;
      return mesh;
    };
    g.userData.trigger = ring(this.geo.ring,m.mineArmed,1.7,79);
    g.userData.outline = ring(this.geo.warningRing,m.mineOutline,MINE_BLAST_RADIUS,80);
    g.userData.blast = ring(this.geo.ring,m.mineBlast,MINE_BLAST_RADIUS,81);
    g.userData.fuse = ring(this.geo.ring,m.mineArmed,1,79);
    return g;
  }

  renderHostileProjectiles(bullets) {
    const hostile=bullets.filter(b=>b.enemy);
    if(!hostile.length&&!this.hostileShots)return;
    const batch=this.hostileShots??={template:createHostileProjectile(this.geo),capacity:0,meshes:[]};
    if(hostile.length>batch.capacity){
      batch.capacity=Math.max(32,batch.capacity*2,hostile.length);
      for(const mesh of batch.meshes){mesh.removeFromParent();mesh.dispose();}
      batch.meshes=batch.template.children.map(part=>{
        part.updateMatrix();
        const mesh=new THREE.InstancedMesh(part.geometry,part.material,batch.capacity);
        mesh.userData.ownedMaterial=part.userData.ownedMaterial;mesh.renderOrder=part.renderOrder;
        mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.entities.add(mesh);return mesh;
      });
    }
    const dummy=this.instanceDummy,ground=(x,z)=>heightAt(x,z,this.stage);
    dummy.rotation.set(0,0,0);
    for(const [i,bullet] of hostile.entries()){
      updateHostileProjectile(dummy,bullet,ground);dummy.updateMatrix();
      for(const [j,mesh] of batch.meshes.entries()){
        this.instanceMatrix.multiplyMatrices(dummy.matrix,batch.template.children[j].matrix);
        mesh.setMatrixAt(i,this.instanceMatrix);
      }
    }
    for(const mesh of batch.meshes){mesh.count=hostile.length;mesh.instanceMatrix.needsUpdate=true;}
  }

  updateBoss(model,e,t,dt,effects,simulationTime=t,recovery,takeover,phasePrep) {
    const rig=model.userData;
    rig.battlePose=true;
    restoreDefeatParts(rig.defeatPose);
    rig.defeatPose=null;
    const motion=sampleBossMotion(effects,e.id,simulationTime,recovery,takeover,e.rush,phasePrep);
    motion.rushProgress=e.rush?clamp(e.rush.elapsed/RAIL_RUSH_DURATION,0,1):0;
    const lock=(rig.kind==='orbit'||rig.kind==='rust')&&effects.find(f=>f.owner===e.id&&Number.isFinite(f.castYaw)&&(rig.kind==='orbit'?f.variant==='sweep':f.slagStep));
    const fired=rig.kind==='orbit'&&effects.findLast(f=>f.owner===e.id&&f.sweepStep&&f.type==='beam');
    const next=rig.kind==='orbit'&&effects.find(f=>f.owner===e.id&&f.sweepStep&&f.type==='telegraph');
    let yaw=lock?.castYaw??fired?.castYaw??motion.aim??e.yaw??0;
    if(next||fired)yaw=sweepFacing(next,fired,motion.age);
    else if(Number.isFinite(motion.warning?.reentryYaw)){
      const warning=motion.warning,turn=clamp((warning.maxLife-warning.life)/.90,0,1);
      yaw=warning.castFacing+(warning.reentryYaw-warning.castFacing)*turn*turn*(3-2*turn);
    }else if(Number.isFinite(motion.release?.reentryYaw))yaw=motion.release.reentryYaw;
    if(recovery)yaw=e.yaw+(fired?yaw-fired.yaw:0);
    model.position.set(e.x,heightAt(e.x,e.z,this.stage)+(e.y||0),e.z);model.rotation.set(0,yaw,0);applyEnemyImpact(model,e);
    if(!this.reducedMotion&&rig.kind==='rust'){
      model.rotation.x+=motion.ground*.11;
      model.position.y-=motion.ground*.12;
    }
    if(rig.kind==='tide')model.position.y+=Math.sin(t*.8)*.28;
    if(rig.authored)animateEnemyModel(model,e,t,dt,effects,recovery,motion);
    else if(rig.lair){
      const previous=rig.bossPosition;
      if(dt>0){
        const lateral=previous?((e.x-previous.x)*Math.cos(yaw)-(e.z-previous.z)*Math.sin(yaw))/dt:0;
        const lean=this.reducedMotion?0:clamp(-lateral*.045,-.115,.115);
        rig.bossLean=(rig.bossLean||0)+(lean-(rig.bossLean||0))*(1-Math.exp(-dt*9));
        rig.bossPosition={x:e.x,z:e.z};
      }
      model.rotateZ(rig.bossLean||0);
      animateLairBoss(model,e,t,simulationTime,motion,this.reducedMotion);
    }
    else{
    rig.legs.forEach((leg,i)=>{leg.rotation.x=Math.sin(t*2.7+i*PI)*.09;});
    rig.tentacles.forEach((tentacle,i)=>{tentacle.rotation.x=Math.sin(t*1.2+i*.7)*.11;tentacle.rotation.z=Math.cos(t+i)*.08;});
    rig.spinners.forEach((spinner,i)=>{if(rig.kind==='orbit')spinner.rotation.z=t*.08;else spinner.rotation.y=Math.sin(t*.6)*.14;});
    rig.arms.forEach((arm,i)=>{if(rig.kind==='orbit')arm.rotation.y=Math.sin(t*.5+i)*.04;else arm.rotation.x=Math.sin(t*.8+i)*.12;});
    }
    rig.bar.quaternion.setFromAxisAngle(UP,-model.rotation.y).multiply(this.camera.quaternion);
    const ratio=clamp(e.hp/e.maxHp,0,1);rig.fill.scale.x=rig.barWidth*ratio;rig.fill.position.x=-(1-ratio)*rig.barWidth*.5;
  }

  updateBossDefeat(model,event) {
    const rig=model.userData,defeat=event.defeat;
    const profile=defeatProfile(event)??(event.bossDestroyed?DEFEAT_PROFILES.boss:null);
    if(rig.defeatPose?.event!==event){
      restoreDefeatParts(rig.defeatPose);
      const posed=rig.battlePose;
      const pose=rig.defeatPose={
        event,
        rotation:posed?model.rotation.clone():new THREE.Euler(0,defeat.yaw,0),
        lift:posed?Math.max(0,model.position.y-heightAt(model.position.x,model.position.z,this.stage)):defeat.y,
        base:heightAt(event.x,event.z,this.stage),height:rig.height*defeat.scale,
      };
      if(profile?.mounts){
        const camera=this.camera?.position;
        const sideYaw=camera?Math.atan2(camera.x-event.x,camera.z-event.z):event.faceYaw;
        const side=Math.sin(sideYaw-pose.rotation.y)<0?-1:1;
        const anchors=rig.breakParts?.map(m=>{
          const mount=Array.isArray(m)?m[side<0?0:1]:m;
          return {...mount,removable:mount.node};
        }) || (rig.joints&&GUARDIAN_BREAK_MOUNTS[rig.kind]?.(side).map(([name,offset,part])=>{
          const node=rig.joints.get(name);
          return {node,offset,removable:part===true?node:part&&rig.model?.getObjectByName(part)};
        })) || [];
        model.updateWorldMatrix(true,true);
        const inverse=model.matrixWorld.clone().invert();
        const hull=new THREE.Object3D();
        const fallback=[[side*.7,.90,-1.2],[-side*2.1,.68,1.25],[0,.48,1.9],[side*1.9,.18,.28]];
        const points=profile.mounts.map((index,i)=>{
          const mount=anchors[index],[x,y,z]=fallback[index];
          const point=mount?.node?mount.node.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse)
            :new THREE.Vector3(x,y*rig.height,z);
          if(mount?.node&&mount.offset)point.add(new THREE.Vector3(...mount.offset));
          positionDefeatedBoss(hull,event,pose,profile.bursts[i].start,profile);
          hull.updateMatrix();
          point.applyMatrix4(hull.matrix);
          point.y=Math.max(point.y,heightAt(point.x,point.z,this.stage)+.35);
          return point;
        });
        (this.bossBreakPoints??=new WeakMap()).set(event,points);
        pose.parts=profile.mounts.map(index=>{
          const node=anchors[index]?.removable;
          return node?{node,visible:node.visible,scale:node.isBone?node.scale.clone():null}:null;
        });
      }
    }
    const age=event.maxLife-event.life;
    positionDefeatedBoss(model,event,rig.defeatPose,age,profile);
    rig.defeatPose.parts?.forEach((part,i)=>{
      if(!part)return;
      const {node,visible,scale}=part,beat=profile.bursts[i].start;
      if(scale)node.scale.copy(scale).multiplyScalar(1-.94*THREE.MathUtils.smoothstep(age,beat+.06,beat+.16));
      else node.visible=visible&&age<beat+.10;
    });
    rig.bar.visible=false;
    model.visible=true;
  }

  clearGroup(group) {
    group.traverse(o=> { if(o.userData.ownedGeometry) o.geometry.dispose(); if(o.userData.ownedMaterial) o.material.dispose();if(o.isInstancedMesh)o.dispose(); });
    group.clear();
  }

  buildWorld(state) {
    this.clearGroup(this.world);
    for(const entities of [this.poiMeshes,this.enemyMeshes,this.bossEntries])this.sync(entities,[],()=>null,()=>{});
    this.stage=state.stage||0;this.obstacles=state.obstacles;this.tileKey=state.tile?.key??String(this.stage);this.mapRevision=state.mapRevision;
    const palette=STAGE_COLORS[this.stage]||STAGE_COLORS[0],lair=lairFor(this.stage),floorStage=lair?.floor??this.stage,random=rand(541+this.stage*173+[...this.tileKey].reduce((sum,c)=>sum+c.charCodeAt(0),0));
    this.scene.background=new THREE.Color(palette.sky); this.fogDensity=this.stage===1?.0125:this.stage===0?.0065:.007;this.scene.fog=new THREE.FogExp2(palette.fog,this.fogDensity);
    this.hemi.color.set(palette.fill); this.hemi.groundColor.set(this.stage===0?0x66513f:0x252a48); this.hemi.intensity=[1.45,1.45,1.4,1.35,1.4,1.38,1.44][this.stage];
    this.key.color.set(palette.key);this.key.intensity=[3.4,2.8,3.1,3.0,2.75,3.0,2.8][this.stage];this.rim.color.set(palette.accent);this.rim.intensity=[1.25,1.45,1.65,1.4,1.28,1.15,1.28][this.stage];
    const grid=80,size=118*MAP_SCALE,g=new THREE.PlaneGeometry(size,size,grid,grid);g.rotateX(-PI/2);
    const pos=g.attributes.position,colors=[],c=new THREE.Color(),[sand,stain,dust]=palette.ground.map(hex=>new THREE.Color(hex));
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i),z=pos.getZ(i),edge=Math.max(Math.abs(x),Math.abs(z));
      const outside=Math.max(0,edge-(MAP_HALF+1));pos.setY(i,heightAt(x,z,this.stage)-outside*.48);
      const weather=(Math.sin(x*.09+Math.cos(z*.07)*2)+Math.sin(z*.13+x*.04)+2)*.25;
      c.copy(sand).lerp(stain,weather*.75).lerp(dust,Math.max(0,Math.sin(x*.035-z*.06))*.22);colors.push(c.r,c.g,c.b);
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
    const textures=this.sectorTextures??=[]; // Load only the current ground and the shared deck.
    const terrainTexture=this.currentTerrain=textures[floorStage]??=makeTerrainTexture(floorStage);
    const floorMat=new THREE.MeshStandardMaterial({map:terrainTexture,bumpMap:terrainTexture,bumpScale:[.058,.033,.046,.062][floorStage],vertexColors:true,roughness:[.95,.57,.89,.86][floorStage],metalness:this.stage===3?.16:.04});
    const ground=this.mesh(g,floorMat,this.world);ground.userData.ownedGeometry=true;ground.userData.ownedMaterial=true;ground.castShadow=false;ground.receiveShadow=true;
    if(state.freight){
      for(const rail of FREIGHT_RAILS)for(const offset of [-.93,.93]){
        const mark=this.mesh(this.geo.plane,this.mat.steel,this.world,[0,heightAt(0,rail.z,this.stage)+.09,rail.z+offset],[17,.18,1],false);
        mark.rotation.x=-PI/2;
      }
    }
    if(this.stage===0) {
      const waterMat=new THREE.MeshStandardMaterial({color:0x267b81,roughness:.34,metalness:.25});
      const water=this.mesh(this.geo.plane,waterMat,this.world,[0,-4.4,0],[450,450,450],false);water.rotation.x=-PI/2;water.userData.ownedMaterial=true;
      for(let i=0;i<55;i++) {
        const a=random()*PI*2,r=70+random()*90,x=Math.sin(a)*r,z=Math.cos(a)*r;
        this.mesh(this.geo.rock,this.mat.ivoryDark,this.world,[x,-3+random()*2,z],[3+random()*9,2+random()*11,3+random()*9]);
      }
      for(let i=0;i<48;i++) {
        const x=(random()-.5)*100*MAP_SCALE,z=(random()-.5)*100*MAP_SCALE;if(Math.hypot(x,z)<8||Math.abs(x)<6||Math.abs(z)<6)continue;
        const grass=new THREE.Group();grass.position.set(x,heightAt(x,z,0),z);this.world.add(grass);
        for(let j=0;j<3;j++){const blade=this.mesh(this.geo.cone,this.mat.ivoryDark,grass,[(random()-.5)*.5,.35,(random()-.5)*.5],[.055,.7+random()*.45,.055],false);blade.rotation.z=(random()-.5)*.5;}
      }
    }
    if(this.stage===1) {
      for(let i=0;i<35;i++) {
        const a=random()*PI*2,r=(42+random()*33)*MAP_SCALE,x=Math.sin(a)*r,z=Math.cos(a)*r;
        const coral=new THREE.Group();coral.position.set(x,heightAt(x,z,1),z);this.world.add(coral);
        const mat=i%2?this.mat.ivoryDark:this.mat.orange;
        for(let j=0;j<3;j++){const branch=this.mesh(this.geo.cylinder,mat,coral,[(j-1)*.45,1+random(),0],[.14,2+random()*2,.14]);branch.rotation.z=(j-1)*.4;}
      }
      const bubblePositions=[];for(let i=0;i<90;i++)bubblePositions.push((random()-.5)*105*MAP_SCALE,random()*30,(random()-.5)*105*MAP_SCALE);
      const bg=new THREE.BufferGeometry();bg.setAttribute('position',new THREE.Float32BufferAttribute(bubblePositions,3));
      const bm=new THREE.PointsMaterial({map:this.glowTexture,color:0xa2f8fb,size:.08,transparent:true,opacity:.24,alphaTest:.02,depthWrite:false});
      this.bubbles=new THREE.Points(bg,bm);this.bubbles.userData.ownedGeometry=true;this.bubbles.userData.ownedMaterial=true;this.world.add(this.bubbles);
    } else this.bubbles=null;
    if(this.stage>=2&&!lair) {
      const stars=[];for(let i=0;i<650;i++){const a=random()*PI*2,el=random()*1.2;stars.push(Math.cos(a)*Math.cos(el)*170,Math.sin(el)*170,Math.sin(a)*Math.cos(el)*170);}
      const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(stars,3));
      const sm=new THREE.PointsMaterial({color:0xd5d8ff,size:.33,sizeAttenuation:true,fog:false});
      const sky=new THREE.Points(sg,sm);sky.userData.ownedGeometry=true;sky.userData.ownedMaterial=true;this.world.add(sky);
      const moonMat=new THREE.MeshStandardMaterial({color:this.stage===2?0xaaa2ad:0x863f3f,roughness:1});
      const moon=this.mesh(new THREE.IcosahedronGeometry(20,3),moonMat,this.world,[-80,48,-125],[1,1,1],false);moon.userData.ownedGeometry=true;moon.userData.ownedMaterial=true;
      for(let i=0;i<16;i++) {
        const a=i/16*PI*2,r=(62+random()*14)*MAP_SCALE,x=Math.sin(a)*r,z=Math.cos(a)*r;
        const h=4+random()*15;this.box(this.world,this.mat.navy,[x,h/2-1,z],[2.5,h,2.5]);
        this.box(this.world,this.mat.steel,[x,h-1,z],[3.7,.6,3.7]);this.glow(this.world,palette.accent,[x,h-.4,z],1.4);
      }
    }
    if(!lair){
    const orbit=new THREE.Group();orbit.position.set(0,33,-100);orbit.rotation.set(.35,-.25,.35);this.world.add(orbit);
    const orbitMat=new THREE.MeshStandardMaterial({color:this.stage<2?0xa4b7b6:0x67718f,metalness:.65,roughness:.5});
    const orbitRing=this.mesh(this.geo.torus,orbitMat,orbit,[0,0,0],[31,31,31],false);orbitRing.userData.ownedMaterial=true;
    for(let i=0;i<8;i++){const a=i*PI/4;const node=this.box(orbit,this.mat.navy,[Math.cos(a)*31,Math.sin(a)*31,0],[3,5,3]);node.rotation.z=a;}
    }
    this.routeWorld=new THREE.Group();this.world.add(this.routeWorld);const routes=this.routeWorld;
    const deck=textures[4]??=makeTerrainTexture(4),deckColor=new THREE.Color([0x5e5854,0x3b626b,0x47505e,0x454f5f,0x7a9798,0x70584a,0x4b6c59][this.stage]);
    const roadMat=new THREE.MeshStandardMaterial({map:deck,bumpMap:deck,bumpScale:.025,vertexColors:true,roughness:this.stage===1?.53:.77,metalness:.32});
    for(let axis=0;axis<2;axis++) {
      const width=[9.4,9.4,9.4,9.4,6.7,axis?4.4:10.2,5.8][this.stage];
      const roadGeo=new THREE.PlaneGeometry(width,108*MAP_SCALE,8,76);roadGeo.rotateX(-PI/2);if(axis)roadGeo.rotateY(PI/2);
      const {position:rp,uv}=roadGeo.attributes,wear=[];
      for(let i=0;i<rp.count;i++){
        const x=rp.getX(i),z=rp.getZ(i),edge=THREE.MathUtils.smoothstep(Math.abs(uv.getX(i)*2-1),.53,1);
        const dustDrift=edge*(.24+.19*Math.sin(x*.29+z*.38+Math.cos(z*.23)));
        rp.setY(i,heightAt(x,z,this.stage)+.065+axis*.008);
        c.copy(deckColor).lerp(stain,dustDrift).multiplyScalar(.96+.11*Math.sin(x*.22-z*.25+Math.sin(z*.54)));wear.push(c.r,c.g,c.b);
      }
      roadGeo.setAttribute('color',new THREE.Float32BufferAttribute(wear,3));roadGeo.computeVertexNormals();
      const road=this.mesh(roadGeo,roadMat,routes,[0,0,0],[1,1,1],false);road.receiveShadow=true;road.userData.ownedGeometry=true;if(!axis)road.userData.ownedMaterial=true;
      for(let d=-70;d<=70;d+=5)for(const side of [-1,1]) {
        const edge=width*.5-.45,x=axis?d:side*edge,z=axis?side*edge:d;
        this.box(routes,this.mat.ivoryDark,[x,heightAt(x,z,this.stage)+.085,z],axis?[2.2,.035,.1]:[.1,.035,2.2]);
      }
    }
    for(const side of [-1,1])for(const half of [-1,1])for(let axis=0;axis<2;axis++) {
      const center=half*27.5*MAP_SCALE,x=axis?side*(MAP_HALF+1):center,z=axis?center:side*(MAP_HALF+1);
      this.box(routes,this.mat.navy,[x,.55,z],axis?[1.5,2.1,40*MAP_SCALE]:[40*MAP_SCALE,2.1,1.5]);
      this.box(routes,this.mat.steel,[x,1.65,z],axis?[1.7,.2,40*MAP_SCALE]:[40*MAP_SCALE,.2,1.7]);
      for(let d=10;d<=62;d+=10){const bx=axis?side*(MAP_HALF+1):half*d,bz=axis?half*d:side*(MAP_HALF+1);this.box(routes,this.mat.ivoryDark,[bx,1.3,bz],[2.4,3.5,2.4]);}
    }
    this.addPad();
    this.scenery=buildScenery(state,heightAt,MAP_HALF,this.glowTexture,this.weissEnvironment?.texture);this.world.add(this.scenery);
    this.staticBatches={terrain:batchStaticMeshes(this.world,[this.routeWorld,this.pad,this.scenery]),routes:batchStaticMeshes(this.routeWorld),pad:batchStaticMeshes(this.pad)};

  }

  addPad() {
    const p=new THREE.Group();let top=heightAt(0,0,this.stage);for(let i=0;i<16;i++)top=Math.max(top,heightAt(Math.sin(i*PI/8)*4.4,Math.cos(i*PI/8)*4.4,this.stage));p.position.y=top+.16;this.world.add(p);this.pad=p;
    this.mesh(this.geo.cylinder,this.mat.navy,p,[0,-.17,0],[4.4,.34,4.4]);
    this.mesh(this.geo.cylinder,this.mat.steel,p,[0,.025,0],[3.86,.07,3.86]);
    this.ring(p,STAGE_COLORS[this.stage].accent,3.55,.07);
    for(let i=0;i<8;i++){const a=i*PI/4,x=Math.sin(a)*3.1,z=Math.cos(a)*3.1;const stripe=this.box(p,this.mat.ivoryDark,[x,.08,z],[.5,.035,.16]);stripe.rotation.y=a;}
    this.ring(p,0xe3be79,1.6,.07);
  }

  makePOI(p) {
    const g=new THREE.Group(),m=this.mat,type=p.type;g.userData.type=type;
    if(type==='gate') {
      const locked=new THREE.Group(),open=new THREE.Group();g.add(locked,open);g.userData.locked=locked;g.userData.open=open;
      for(const side of [-1,1]) {
        this.box(g,m.navy,[side*6,3.5,0],[1.65,7,2.2]);this.plate(g,m.ivoryDark,[side*6,4.9,.96],[1.9,3.3,.3]);
        this.box(g,m.steel,[side*6,.35,0],[2.45,.7,3]);this.box(g,m.steel,[side*6,7.08,0],[2.1,.35,2.45]);
        this.box(locked,m.red,[side*5.29,3.7,.1],[.13,5.3,.22]);this.box(open,m.cyan,[side*5.29,3.7,.1],[.13,5.3,.22]);
        for(let i=0;i<3;i++){const arrow=this.plate(open,m.cyan,[side*3.8,.13,1.2-i*.65],[.36,.52,.05],[PI/2,0,0]);arrow.rotation.z=PI;}
      }
      this.box(g,m.navy,[0,7.1,0],[11.1,.65,1.8]);this.box(g,m.steel,[0,7.5,0],[11.7,.16,2]);
      const barrier=this.mesh(this.geo.plane,this.fxMaterial(0xf18063),locked,[0,3.25,.1],[10.8,6.2,1],false);barrier.material=barrier.material.clone();barrier.material.opacity=.17;barrier.userData.ownedMaterial=true;
      for(let i=-3;i<=3;i++)this.box(locked,m.red,[i*1.45,3.25,.13],[.055,6.2,.05]);
      this.box(locked,m.red,[0,3.25,.15],[10.8,.06,.05]);this.box(open,m.cyan,[0,7.12,.97],[5.2,.12,.05]);
      return g;
    }
    if(type==='basePortal') {
      this.mesh(this.geo.cylinder,m.black,g,[0,.08,0],[4.1,.3,4.1]);this.ring(g,0x586584,3.75,.26);
      const portal=new THREE.Group();portal.position.y=3.25;g.add(portal);g.userData.portal=portal;
      this.mesh(this.geo.torus,m.steel,portal,[0,0,0],[2.8,2.8,2.8]);this.mesh(this.geo.circle,m.void,portal,[0,0,.015],[2.55,2.55,2.55],false);
      const energy=new THREE.Group();portal.add(energy);g.userData.energy=energy;
      g.userData.field=makePortalSurface(this,energy,[0,0,.045],2.56);
      const emit=new THREE.MeshBasicMaterial({color:0xbcafff});
      const edge=this.mesh(this.geo.torus,emit,energy,[0,0,.1],[2.59,2.59,2.59],false);edge.userData.ownedMaterial=true;
      g.userData.emit=emit;
      const spin=new THREE.Group();energy.add(spin);g.userData.spin=spin;
      for(let i=0;i<8;i++){const a=i*PI/4;this.plate(spin,emit,[Math.sin(a)*2.85,Math.cos(a)*2.85,.08],[.13,.39,.12],[0,0,-a]);}
      const approach=new THREE.Group();g.add(approach);g.userData.approach=approach;
      for(const side of [-1,1])for(const distance of [3.55,4.25,4.95]){
        for(const wing of [-1,1])this.box(approach,emit,[wing*.26,.18,distance*side],[.63,.035,.075]).rotation.y=wing*side*.55;
      }
      const shutter=new THREE.Group();portal.add(shutter);g.userData.shutter=shutter;
      for(const side of [-1,1]){
        this.box(shutter,m.steel,[side*.72,0,.12],[.28,4.14,.17]).rotation.z=side*.50;
        this.box(shutter,m.navy,[side*.79,0,.14],[.58,2.55,.20]);
      }
      for(const side of [-1,1]){this.plate(g,m.navy,[side*3.02,1.83,0],[1.1,3.5,1.35],[0,0,side*-.12]);this.box(g,m.violet,[side*3.11,2.1,.72],[.1,2.5,.08]);}
      return g;
    }
    if(type==='rescue') {
      this.mesh(this.geo.cylinder,m.navy,g,[0,.2,0],[1.25,.4,1.25]);this.ring(g,0x82cfff,1.6,.08);
      this.plate(g,m.ivoryDark,[0,1.45,-.15],[1.52,2.6,1.3]);this.plate(g,m.black,[0,1.45,.54],[1.12,2.2,.2]);
      this.mesh(this.geo.sphere,m.aqua,g,[0,1.62,.73],[.28,.35,.12]);this.box(g,m.cyan,[0,.91,.73],[.35,.54,.09]);
      for(const side of [-1,1])this.box(g,m.cyan,[side*.67,1.6,.65],[.065,1.85,.06]);
      const signal=this.mesh(this.geo.torus,m.cyan,g,[0,3.25,0],[.58,.58,.58]);g.userData.signal=signal;
      return g;
    }
    const colors={scientist:0x8cf6bc,archiveTerminal:0x7ef0d9,freightBox:0xffcc71,freightUpload:0x7eeadd,freightCrate:0xffa35b,freightCore:0xffdf88,freightRepair:0x85edaa,chest:0xffca64,heal:0x8af4ad,support:0x65dffc,fusion:0xeaa0ff,guardian:0xff8d6d,portal:0x76fff1};
    const color=colors[type]||0x81fff4;
    this.mesh(this.geo.cylinder,m.navy,g,[0,.15,0],[1.25,.3,1.25]); g.userData.baseRing=this.ring(g,color,1.45,.055);
    const icon=new THREE.Group();g.add(icon);g.userData.icon=icon;
    if(type==='archiveTerminal'){
      this.plate(icon,m.steel,[0,.62,0],[1.28,1.24,.78]);
      this.box(icon,m.navy,[0,1.27,0],[1.45,.30,.94]);
      this.mesh(this.geo.octa,this.fxMaterial(color),icon,[0,1.75,0],[.35,.48,.35],false);
      g.userData.freightSignal=icon.children.at(-1);
    }else if(type==='scientist'){
      const capsule=this.mesh(this.geo.cylinder,m.steel,icon,[0,.75,0],[.66,1.4,.66]);
      capsule.rotation.z=-.24;
      this.plate(icon,m.navy,[0,.82,.56],[.78,.72,.18],[0,0,-.24]);
      this.box(icon,this.fxMaterial(color),[0,.87,.67],[.42,.17,.05]);
      this.ring(icon,color,1.05,.38);
      g.userData.freightSignal=this.mesh(this.geo.octa,this.fxMaterial(color),icon,[0,1.62,0],[.26,.4,.26],false);
    }else if(type.startsWith('freight')){
      this.box(icon,m.navy,[0,.54,0],[1.50,.84,1.16]);
      this.plate(icon,m.steel,[0,.96,0],[1.65,.22,1.24]);
      this.box(icon,this.fxMaterial(color),[0,.65,.59],[.9,.11,.05]);
      const signal=this.mesh(this.geo.octa,this.fxMaterial(color),icon,[0,1.62,0],[.22,.38,.22],false);
      g.userData.freightSignal=signal;
      if(type==='freightCrate')icon.scale.set(1.8,1.5,1.3);
    }else if(type==='chest') {
      this.box(icon,m.navy,[0,.66,0],[1.5,.8,1]);this.box(icon,m.gold,[0,1.13,0],[1.55,.27,1.07]);
      for(const s of [-1,1])this.box(icon,m.steel,[s*.52,.85,.52],[.14,.68,.1]);
      this.box(icon,m.cyan,[0,.81,.55],[.26,.17,.06]);
    }else if(type==='heal') {
      this.mesh(this.geo.cylinder,m.ivory,icon,[0,.84,0],[.52,1.25,.52]);this.mesh(this.geo.cylinder,m.steel,icon,[0,1.45,0],[.59,.15,.59]);
      this.box(icon,this.fxMaterial(color),[0,1.05,.55],[.18,.62,.07]);this.box(icon,this.fxMaterial(color),[0,1.05,.56],[.58,.18,.07]);
      this.ring(icon,color,.75,1.65);
    }else if(type==='support') {
      this.mesh(this.geo.octa,m.steel,icon,[0,1.5,0],[.55,.45,.55]);this.mesh(this.geo.octa,m.cyan,icon,[0,1.65,.32],[.2,.2,.13]);
      for(const s of [-1,1])this.box(icon,m.ivory,[s*.75,1.5,0],[.95,.12,.7]);this.ring(icon,color,1,1.1);
    }else if(type==='fusion') {
      this.mesh(this.geo.octa,this.fxMaterial(color),icon,[0,1.55,0],[.43,.63,.43]);
      for(const s of [-1,1]){const r=this.mesh(this.geo.torus,m.steel,icon,[0,1.55,0],[.86,.86,.86]);r.rotation.set(s*.7,0,s*.6);}
    }else if(type==='guardian') {
      this.box(icon,m.navy,[0,1.7,0],[.8,3.1,.8]);this.box(icon,m.steel,[0,3.12,0],[1.1,.3,1.1]);
      this.mesh(this.geo.octa,m.red,icon,[0,2.95,0],[.47,.78,.47]);
      for(const s of [-1,1])this.box(icon,m.enemy,[s*.62,2.22,0],[.22,2.3,.37]).rotation.z=s*-.16;
      this.ring(icon,color,1.2,1.9);this.ring(icon,color,.95,3.45);
    }else if(type==='portal') {
      const arch=this.mesh(this.geo.torus,m.steel,icon,[0,2.1,0],[1.8,1.8,1.8]);
      g.userData.portalRing=this.mesh(this.geo.torus,this.fxMaterial(color),icon,[0,2.1,.03],[1.65,1.65,1.65]);
      const inner=this.mesh(this.geo.circle,this.fxMaterial(0x276e84),icon,[0,2.1,0],[1.55,1.55,1.55],false);inner.material=inner.material.clone();inner.material.opacity=.23;inner.userData.ownedMaterial=true;g.userData.portalField=inner;
      for(const s of [-1,1])this.box(icon,m.ivoryDark,[s*1.8,.9,0],[.6,1.8,.7]);
    }
    g.userData.glow=this.glow(g,color,[0,1.3,0],2); return g;
  }

  sync(map,list,create,update) {
    const ids=new Set();for(const data of list||[]) {ids.add(data.id);let object=map.get(data.id);if(!object){object=create(data);map.set(data.id,object);this.entities.add(object);}update(object,data);}
    for(const [id,object] of map)if(!ids.has(id)){this.entities.remove(object);
      const key=map===this.effectMeshes&&object.userData.effectPoolKey;
      if(key&&(this.effectPoolSize||0)<64){this.effectPool??=new Map();if(!this.effectPool.has(key))this.effectPool.set(key,[]);object.visible=false;this.effectPool.get(key).push(object);this.effectPoolSize=(this.effectPoolSize||0)+1;}
      else object.traverse(o=>{if(o.userData.ownedGeometry)o.geometry.dispose();if(o.userData.ownedMaterial)o.material.dispose();if(o.isInstancedMesh)o.dispose();});map.delete(id);}
  }

  contactPosition(e,state,out) {
    const offsetX=Math.sin(e.faceYaw)*e.reach,offsetZ=Math.cos(e.faceYaw)*e.reach;
    if(e.targetClass==='ally'){
      const arc=this.effectMeshes.get(e.armorEvent)?.userData;
      if(arc?.anchor&&arc.contact)return arc.anchor.localToWorld(out.copy(arc.contact));
      const actor=e.targetId===state.player.id?this.hero:this.alliedMeshes.get(e.targetId);
      if(actor)return out.set(actor.position.x+offsetX,actor.position.y+2.35*actor.scale.y,actor.position.z+offsetZ);
    }
    const model=this.enemyMeshes.get(e.targetId);
    if(model){
      const rig=model.userData;
      const weak=(e.exposedPoint||e.outcome==='exposed')&&(rig.kind==='prism'?rig.core:rig.kind==='rail'?rig.crashLamp:null);
      if(weak)return weak.getWorldPosition(out);
      return out.set(model.position.x+offsetX,model.position.y+rig.height*model.scale.y*.49,model.position.z+offsetZ);
    }
    const target=state.enemies.find(enemy=>enemy.id===e.targetId);
    const x=target?.x??e.x,z=target?.z??e.z;
    const batch=target&&this.enemyBatches.get(target.species||target.type);
    const bounds=batch?.poses?.bounds||batch?.bounds;
    const y=bounds?(target.y||0)+bounds.center.y*(target.elite?1.35:1):e.y;
    return out.set(x+offsetX,heightAt(x,z,this.stage)+y,z+offsetZ);
  }

  makeEffect(e) {
    if(e.type==='counterTarget'){
      const g=new THREE.Group();
      for(const [layer,color] of [[0,'#10312d'],[1,'#9dffe1']]){
        const material=new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,depthTest:false,toneMapped:false});
        for(let i=0;i<4;i++){
          const corner=i*PI/2+PI/4;
          const pair=new THREE.Group();pair.rotation.y=corner;g.add(pair);
          for(let side=-1;side<=1;side+=2){
            const bar=this.mesh(this.geo.plane,material,pair,[side*.22,layer*.025,1],[.5,layer?.085:.15,1],false);
            bar.rotation.set(-PI/2,0,side*.61);bar.renderOrder=76+layer;
            bar.userData.ownedMaterial=i===0&&side===-1;
          }
        }
      }
      return g;
    }
    // Reset per-hit contacts and per-swing ribbons; missile wakes keep their trajectory history.
    const reusable=['beam','arc','slash','ring','frameAim','telegraph','groundWave','explosion','weaponMuzzle','shieldContact','missileBlast','frameCharge','frameGuard','frameSlash','frameMuzzle','frameImpact','frameBlock','armorArc','weaponSlash','escortShield'].includes(e.type);
    const guardianBurst=e.type==='explosion'&&['shockwave','water','meteor','hatch','spore','mineBlast'].includes(e.variant);
    const sweep=e.type==='beam'&&['sweep','prism','ram','clamp','bind'].includes(e.variant);
    const fallingMeteor=e.type==='telegraph'&&e.variant==='meteor';
    const bossImpact=e.bossUltimate&&e.bossMove&&(e.type==='explosion'||e.type==='beam');
    const refraction=e.bossMove==='refraction', rail=e.bossMove==='ram'&&e.variant==='ram';
    const cross=e.bossMove==='orbitCross', scan=e.bossMove==='scan', jaws=e.bossMove==='clamp';
    const wave=e.bossMove==='rustWave', slag=e.bossMove==='slag';
    const ultimateStyle=bossImpact?e.bossMove:e.type==='telegraph'&&!!e.bossUltimate;
    const key=e.contactStyle?'target-contact':reusable?JSON.stringify([e.type,!!e.frameShot,e.chassis,e.color,!!e.enemy,e.attack,!!e.shielded,!!e.roleCue,e.variant,ultimateStyle,refraction,rail,cross,scan,jaws,wave,slag]):null,pool=key&&this.effectPool?.get(key),cached=pool?.pop();
    if(cached){if(e.type==='armorArc')cached.userData.anchor=null;if(e.type==='weaponSlash'){cached.userData.samples=[];cached.userData.ribbon.geometry.attributes.position.array.fill(0);cached.userData.ribbon.geometry.setDrawRange(0,0);}this.effectPoolSize--;if(!pool.length)this.effectPool.delete(key);cached.visible=true;cached.position.set(0,0,0);cached.rotation.set(0,0,0);cached.scale.setScalar(1);
      if(cached.userData.seeds)for(let i=0;i<cached.userData.seeds.length;i++){const n=Math.sin((e.id+1)*19.17+i*74.31)*43758.5453;cached.userData.seeds[i]=n-Math.floor(n);}return cached;}
    if(e.contactStyle){
      const group=createContactBurst(this.geo,this.glowTexture);group.userData.effectPoolKey=key;return group;
    }
    if(e.type==='escortShield'){
      const g=createEscortShield(this.geo.escortArc,e.color);g.userData.effectPoolKey=key;return g;
    }
    if(isCombatFx(e)){
      const g=createCombatFx(e,this.geo,this.glowTexture),previous=e.type==='missileWake'?this.bulletMeshes.get(e.missileId):null;
      if(previous?.userData.started){g.userData.offset.copy(previous.userData.offset);g.userData.started=true;}
      g.userData.effectPoolKey=key;return g;
    }
    const g=new THREE.Group(),hostile=e.type==='telegraph'||e.enemy===true;
    const color=refraction?(e.type==='telegraph'?'#ff678f':'#4bd7fc'):rail?'#ff6749':cross?'#f191ff':scan?'#ff80bd':jaws?'#ffa25f':wave?'#ffbe5b':slag?'#ff7946':hostile?'#ff3158':e.color||0x86f5f0;
    const mat=this.fxMaterial(color).clone();g.userData.material=mat;g.userData.hostileEffect=hostile;
    if(e.type==='frameAim'||hostile||e.roleCue){mat.blending=THREE.NormalBlending;mat.toneMapped=false;}
    if(e.freightRail!=null)mat.color.set(e.charged?'#ff5364':'#ffca75');
    if(e.type==='telegraph'){mat.depthTest=e.attack==='line';mat.depthWrite=false;mat.blending=THREE.NormalBlending;mat.toneMapped=false;}
    const add=(geo)=>{const obj=this.mesh(geo,mat,g,[0,0,0],[1,1,1],false);obj.userData.ownedMaterial=!g.userData.materialOwned;g.userData.materialOwned=true;return obj;};
    if(sweep){
      g.userData.main=add(this.geo.plane);g.userData.main.rotation.x=-PI/2;
      const coreMat=new THREE.MeshBasicMaterial({color:refraction?'#e9fdff':cross?'#ffe4ff':e.variant==='prism'?'#9ff9f3':e.variant==='sweep'?'#ff9bac':'#ffc78b',transparent:true,opacity:.8,depthWrite:false,toneMapped:false});
      const core=this.mesh(this.geo.plane,coreMat,g,[0,.035,0],[1,1,1],false);
      core.rotation.x=-PI/2;core.renderOrder=73;core.userData.ownedMaterial=true;g.userData.sweepCore=core;
      if(refraction||cross||scan||jaws||e.sweepStep)g.userData.main.renderOrder=72;
    }
    else if(e.type==='arc'&&!hostile){g.userData.huntArc=createHuntArc(this.geo.cylinder,mat);g.add(g.userData.huntArc);}
    else if(e.type==='beam'||e.type==='arc') {g.userData.main=add(this.geo.cylinder);g.userData.main.scale.set(.1,1,.1);}
    else if(e.type==='slash') {const obj=add(this.geo.slash);obj.rotation.x=PI/2;g.userData.main=obj;}
    else if(e.type==='frameAim'||e.type==='telegraph'&&e.attack==='line') {g.userData.main=add(this.geo.plane);g.userData.main.rotation.x=-PI/2;}
    else if(e.type==='explosion') {g.userData.main=add(e.variant==='water'?this.geo.cylinder:this.geo.sphere);g.userData.ring=add(guardianBurst?this.geo.roleRing:this.geo.ring);g.userData.ring.rotation.x=-PI/2;}
    else {g.userData.main=add(slag?this.geo.impactOctagon:wave?this.geo.warningRing:e.roleCue&&e.sourceId!=null?this.geo.roleRing:this.geo.ring);g.userData.main.rotation.x=-PI/2;}
    if(e.type==='groundWave'){
      const rim=new THREE.Mesh(this.geo.warningRing,new THREE.MeshBasicMaterial({
        color:'#2b131b',transparent:true,opacity:.93,depthWrite:false,depthTest:false,toneMapped:false,
      }));
      rim.rotation.x=-PI/2;rim.renderOrder=78;rim.userData.ownedMaterial=true;g.add(rim);
      mat.depthTest=false;mat.depthWrite=false;
      g.userData.main.renderOrder=79;
      g.userData.groundWaveRim=rim;
    }
    if(e.type==='explosion'){
      prepareBlastReadability(g,[mat]);
      if(e.variant==='water'){
        mat.color.set('#79e5dc');
        g.userData.waterJets=[-1,1].map(side=>{
          const jet=add(this.geo.cone);
          jet.rotation.z=-side*.26;
          return jet;
        });
      }
      if(e.variant==='meteor')mat.color.set('#ee925e');
      if(e.variant==='hatch'||e.variant==='spore')mat.color.set('#a9d87e');
      if(hostile){
        const dark=new THREE.MeshBasicMaterial({color:'#120c15',transparent:true,opacity:.9,depthTest:false,depthWrite:false,toneMapped:false});
        const edge=new THREE.MeshBasicMaterial({color:guardianBurst?'#ff8895':color,transparent:true,opacity:.88,depthTest:false,depthWrite:false,toneMapped:false});
        g.userData.ring.material=edge;g.userData.ring.userData.ownedMaterial=true;g.userData.ring.renderOrder=slag?64:81;
        const rim=new THREE.Mesh(slag?this.geo.impactOctagon:this.geo.warningRing,dark);rim.rotation.x=-PI/2;rim.renderOrder=slag?63:80;rim.userData.ownedMaterial=true;g.add(rim);g.userData.impactRim=rim;g.userData.impactMaterials=[dark,edge];
      }
    }
    if(e.type==='telegraph'){
      const edge=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.94,depthTest:false,depthWrite:false,toneMapped:false});
      const dark=new THREE.MeshBasicMaterial({color:'#120c15',transparent:true,opacity:.9,depthTest:false,depthWrite:false,toneMapped:false});
      const attach=(geometry,material,order)=>{const part=new THREE.Mesh(geometry,material);part.rotation.x=-PI/2;part.renderOrder=order;g.add(part);return part;};
      if(e.attack==='line'){g.userData.warningEdges=[dark,edge].map((m,i)=>Array.from({length:4},()=>attach(this.geo.plane,m,80+i)));for(const row of g.userData.warningEdges)row[0].userData.ownedMaterial=true;}
      else{g.userData.warningRim=attach(slag?this.geo.impactOctagon:this.geo.warningRing,dark,80);g.userData.warningRim.userData.ownedMaterial=true;g.userData.main.renderOrder=81;edge.dispose();}
      if(e.variant==='sweep'&&!cross){
        g.userData.sweepNotches=Array.from({length:3},()=>attach(this.geo.plane,edge,82));
      }
      if(cross){
        g.userData.crossSpine=attach(this.geo.plane,edge,82);g.userData.crossSpine.position.y=.055;
      }
      if(wave||slag){
        const material=new THREE.MeshBasicMaterial({color:slag?'#ffd4ad':'#ffd684',transparent:true,opacity:.9,depthTest:false,depthWrite:false,toneMapped:false});
        g.userData.relayTicks=Array.from({length:wave?8:3},(_,i)=>{
          const tick=attach(this.geo.plane,material,82);tick.userData.ownedMaterial=i===0;
          return tick;
        });
      }
      if(e.variant==='prism'){
        const guideMat=new THREE.MeshBasicMaterial({color:'#8dffe2',transparent:true,opacity:.94,depthTest:false,depthWrite:false,toneMapped:false});
        const rails=[attach(this.geo.plane,guideMat,82),attach(this.geo.plane,guideMat,82)];
        rails[0].userData.ownedMaterial=true;
        g.userData.prismGapRails=rails;
      }
      if(e.variant==='ram'){
        const material=new THREE.MeshBasicMaterial({color:'#ffdb9b',transparent:true,opacity:.98,depthTest:false,depthWrite:false,toneMapped:false});
        const bars=[attach(this.geo.plane,material,82),attach(this.geo.plane,material,82)];
        bars[0].userData.ownedMaterial=true;
        g.userData.railStopBars=bars;
        g.userData.railArrows=Array.from({length:8},(_,i)=>{
          const wing=attach(this.geo.plane,material,82);wing.rotation.z=i%2?.64:-.64;return wing;
        });
      }
      if(e.variant==='water'||e.variant==='spore'){
        const lockMat=new THREE.MeshBasicMaterial({color:'#ff9bac',transparent:true,opacity:.66,depthTest:false,depthWrite:false,toneMapped:false});
        const lock=attach(this.geo.roleRing,lockMat,79);
        lock.userData.ownedMaterial=true;g.userData.waterLock=lock;
      }
      if(e.variant==='hatch'){
        const shell=new THREE.MeshStandardMaterial({color:'#69864c',roughness:.52,metalness:.32});
        const coreMat=new THREE.MeshBasicMaterial({color:'#c5ff85',toneMapped:false});
        this.mesh(this.geo.cylinder,this.mat.navy,g,[0,.22,0],[1.10,.44,1.10],false);
        const core=this.mesh(this.geo.octa,coreMat,g,[0,1.20,0],[.48,.84,.48],false);
        core.userData.ownedMaterial=true;
        const leaves=Array.from({length:3},(_,i)=>{
          const hinge=new THREE.Group();hinge.rotation.y=i*PI*2/3;g.add(hinge);
          const leaf=this.mesh(this.geo.armor,shell,hinge,[0,.92,.66],[.67,1.55,.37],false);
          leaf.userData.ownedMaterial=i===0;
          return leaf;
        });
        g.userData.hatchPod={core,leaves};
      }
      if(e.variant==='barrageCharge'){
        const guide = new THREE.Group();
        const material = new THREE.MeshBasicMaterial({color:'#75eddb',transparent:true,opacity:.8,depthTest:false,depthWrite:false,toneMapped:false});
        for(const side of [-1,1]){
          const heading = new THREE.Group();
          heading.rotation.y = side * BARRAGE_GAP;
          const stripe = attach(this.geo.plane,material,79);
          stripe.position.set(0,.025,11);
          stripe.scale.set(.14,16,1);
          stripe.userData.ownedMaterial = side === -1;
          heading.add(stripe);guide.add(heading);
        }
        g.add(guide);g.userData.barrageGuide=guide;
      }
    }
    if(bossImpact){
      addBossImpactFx(g,e,this.geo);
      for(const part of [g.userData.impactRim,g.userData.ring,g.userData.sweepCore]){
        if(part)part.renderOrder=68;
      }
    }
    if(fallingMeteor&&!slag){
      const falling=new THREE.Group(),ember=new THREE.MeshBasicMaterial({color:'#ffd18b',toneMapped:false});
      const streak=new THREE.MeshBasicMaterial({color:'#f76e42',transparent:true,opacity:.60,depthWrite:false,toneMapped:false});
      const core=this.mesh(this.geo.rock,ember,falling,[0,0,0],[.64,.80,.64],false);
      const tail=this.mesh(this.geo.cone,streak,falling,[0,1.37,0],[.57,2.7,.57],false);
      core.userData.ownedMaterial=true;tail.userData.ownedMaterial=true;
      g.add(falling);g.userData.falling=falling;
    }
    g.userData.effectPoolKey=key;return g;
  }

  renderDrones(state,menu){
    const player=state.player,cast=player.frameCast?.chassis==='wisp'?player.frameCast:null;
    const skill=FRAME_SKILLS.wisp;
    const arc=cast&&state.effects.findLast(e=>e.type==='arc'&&e.chassis==='wisp'&&e.roleCue&&e.sourceId===player.id);
    const flight=[];
    if(!menu)for(const actor of [player,...state.allies]){
      if(actor.down||actor.hp<=0)continue;
      const level=actor===player?(actor.weapons||[]).find(w=>w.id==='drone')?.level||0:
        actor.chassis==='wisp'?Math.min(10,1+Math.floor((player.level-1)/3)):0;
      const hunting=actor===player&&!!cast;
      const count=Math.max(droneCount(level),Number(hunting));
      for(let slot=0;slot<count;slot++)flight.push({id:`${actor.id}:${actor.chassis}:${slot}:${level||1}`,actor,level:level||1,slot,hunting:hunting&&slot===0,temporary:!level});
    }
    this.huntMuzzle=null;
    this.sync(this.droneMeshes,flight,({actor,level})=>{
      const drone=makeDrone(level,actor.chassis),muzzle=drone.userData.muzzle;
      drone.userData.flash=this.mesh(this.geo.octa,this.fxMaterial(0xc5f5d6),muzzle,[0,0,.045],[1,1,1],false);
      return drone;
    },(drone,{actor,slot,hunting,temporary})=>{
      const launch=droneLaunch(actor,state.time,slot),volley=actor.droneVolley;
      const age=state.time-(volley?.time??-Infinity),heading=volley?.headings[slot];
      const deployed=hunting?Math.min(clamp(cast.elapsed/skill.windup,0,1),clamp((skill.duration-cast.elapsed)/skill.windup,0,1)):0;
      if(hunting){
        const bearing=cast.huntBearing??cast.yaw,forward=Math.sin(bearing),right=Math.cos(bearing);
        const flank=1.45+Math.sin(cast.elapsed*10)*.38;
        launch.x=THREE.MathUtils.lerp(launch.x,actor.x+forward*3.7+right*flank,deployed);
        launch.z=THREE.MathUtils.lerp(launch.z,actor.z+right*3.7-forward*flank,deployed);
      }
      const yaw=hunting?(arc?Math.atan2(arc.tz-launch.z,arc.tx-launch.x):cast.yaw):
        age<.27&&Number.isFinite(heading)?heading:actor.yaw||0;
      const flash=hunting?(arc?clamp((arc.life-.055)/.085,0,1):0):
        Number.isFinite(heading)?clamp(1-age/.12,0,1):0;
      drone.scale.setScalar(.78*(temporary?.35+.65*deployed:1));
      const muzzle=drone.userData.muzzle,offset=muzzle.position.z*drone.scale.z+flash*.085;
      drone.rotation.y=yaw;
      drone.position.set(launch.x-Math.sin(yaw)*offset,heightAt(launch.x,launch.z,this.stage)+launch.y+.9+deployed*.90,launch.z-Math.cos(yaw)*offset);
      drone.userData.flash.visible=flash>0;
      drone.userData.flash.material=this.fxMaterial(hunting?0xdfbcff:0xc5f5d6);
      drone.userData.flash.scale.set(.14*flash,.14*flash,.32*flash);
      if(hunting)this.huntMuzzle=muzzle;
    });
  }

  projectGate(gate) {
    return this.temp.set(gate.x,heightAt(gate.x,gate.z,this.stage)+6.67,gate.z).project(this.camera);
  }

  isDefeatVisible(event) {
    const y=heightAt(event.x,event.z,this.stage)+event.breakup.height;
    const {x,y:screenY,z}=this.temp.set(event.x,y,event.z).project(this.camera);
    return Math.abs(x)<1.08&&Math.abs(screenY)<1.08&&Math.abs(z)<1;
  }

  render(state,dt,{menu=false,returnGateGoal=false}={}) {
    if(!state?.player)return;
    dt=state.inspectionPoseFrozen?0:Math.min(dt||.016,.05);if(menu||state.mode==='playing')this.time+=dt;
    const tileKey=state.tile?.key??String(state.stage||0);
    if(this.stage!==(state.stage||0)||this.obstacles!==state.obstacles||this.tileKey!==tileKey||this.mapRevision!==state.mapRevision)this.buildWorld(state);
    const p=state.player,t=this.time,base=heightAt(p.x,p.z,this.stage),ground=base+(p.y||0),chassis=p.chassis||state.chassis||'lancer';
    if(!this.heroModels.has(chassis)){
      const model=this.makeHero(chassis);
      this.finishLeadArmor(model,chassis);
      this.heroModels.set(chassis,model);
      this.entities.add(model);
    }
    for(const [kind,model]of this.heroModels)model.visible=kind===chassis;this.hero=this.heroModels.get(chassis);
    const charging=!menu&&state.cinematic>0&&state.ultimateEvent;
    const burst=!menu&&state.effects.findLast(e=>e.type==='ultimateBurst');
    const breakups=menu?[]:state.effects.filter(e=>e.breakup&&!e.soundOnly);
    const disabledEvent=actor=>breakups.findLast(e=>e.breakup.tier==='disabled'&&e.targetId===actor.id);
    const ultimate=charging?.18+.70*clamp(1-state.cinematic/ULTIMATE_WINDUP,0,1)
      :burst?.92*Math.max(0,1-(burst.maxLife-burst.life)/.55):0;
    this.hero.position.set(menu?0:p.x,menu?this.pad.position.y+.18:ground+.1,menu?0:p.z);
    this.hero.rotation.set(0,menu?-.3+Math.sin(t*.2)*.055:(p.yaw||0),0);this.hero.scale.setScalar(menu?1.3:1);
    const shot=state.effects?.find(e=>e.type==='beam'&&e.sourceId===p.id);if(!menu&&this.hero.userData.authored&&shot){this.hero.userData.aimYaw=Math.atan2(shot.tx-shot.x,shot.tz-shot.z);this.hero.userData.aimUntil=t+.7;}
    if(Number.isFinite(state.inspectionFacing)&&!menu&&this.hero.userData.authored){this.hero.userData.aimYaw=state.inspectionFacing+this.hero.userData.aimCorrection;this.hero.userData.aimUntil=t+.1;}
    if(p.frameCast&&!menu){this.hero.userData.aimYaw=p.frameCast.yaw;this.hero.userData.aimUntil=t+.1;}
    updateArmament(this.hero,p,state.campaign,{environment:this.weissEnvironment.texture});
    if(!menu&&p.hp<=0)poseDisabledFrame(this.hero,disabledEvent(p),base,this.reducedMotion);
    else this.hero.position.y+=this.animateHero(this.hero,p,t,menu||state.mode==='playing'?dt:0,{menu,ultimate});
    this.heroShadow.position.set(this.hero.position.x,menu?this.pad.position.y+.11:base+.07,this.hero.position.z);this.heroShadow.scale.setScalar(menu?5:3.2+Math.min(2,(p.y||0)+(this.hero.userData.hoverLift||0)));
    this.pad.visible=menu;this.routeWorld.visible=!menu;
    const bosses=menu?[]:(state.enemies||[]).filter(e=>(e.boss||e.type==='boss'||e.freightElite)&&e.hp>0);
    const defeated=menu||this.reducedMotion?[]:state.effects.filter(e=>e.defeat&&e.maxLife-e.life<(e.defeat.duration??e.maxLife))
      .map(event=>({id:event.targetId,bossKind:event.defeat.kind,event}));
    const reset=state.duoReset;
    const resetTarget=reset&&reset.owner===duoCounterTarget(state)?bosses.find(e=>e.id===reset.owner):null;
    this.sync(this.enemyMeshes,[...bosses,...defeated],e=>this.makeBoss(e.bossKind||['rust','tide','orbit','furnace'][this.stage]),(o,e)=>{
      if(e.event){this.updateBossDefeat(o,e.event);return;}
      const recovering=reset?.owner===e.id?{...reset,age:Math.max(0,state.time-reset.start)}:null;
      this.updateBoss(o,e,t,state.mode==='playing'?dt:0,state.effects||[],state.time,recovering,
        state.bossTakeover?.owner===e.id?state.bossTakeover:null,state.bossPhasePrep?.owner===e.id?state.bossPhasePrep:null);
      o.visible=true;o.userData.bar.visible=true;
      o.scale.setScalar(e.freightElite?.53:1);
    });
    const underFire=bosses.some(enemy=>enemy.rush)||state.effects.some(effect=>effect.type==='telegraph'||effect.type==='groundWave');
    const bossHandoff=bosses.some(enemy=>enemy.phaseHandoff);
    const protectBossCue=underFire||!!resetTarget||bossHandoff;
    this.sync(this.bossEntries,bosses.filter(e=>bossArriving(state,e)),e=>makeBossEntrance(this,e),(o,e)=>{
      updateBossEntrance(o,this.enemyMeshes.get(e.id),e,state.time,heightAt(e.x,e.z,this.stage),this.reducedMotion,underFire);
    });
    const mines = menu ? [] : (state.enemies || []).filter(e => e.trap && e.hp > 0);
    this.sync(this.mineMeshes,mines,()=>this.makeMine(),(mesh,mine)=>{
      mesh.position.set(mine.x,heightAt(mine.x,mine.z,this.stage),mine.z);
      const armed = state.time >= mine.armedAt;
      mesh.userData.trigger.visible = armed && !mine.fuseUntil;
      mesh.userData.blast.visible = !!mine.fuseUntil;
      mesh.userData.outline.visible = mesh.userData.blast.visible;
      mesh.userData.fuse.visible = mesh.userData.blast.visible;
      if (mine.fuseUntil) {
        const progress = clamp(1 - (mine.fuseUntil-state.time)/MINE_FUSE,0,1);
        mesh.userData.fuse.scale.setScalar(1.7+(MINE_BLAST_RADIUS-1.7)*progress);
      }
      mesh.userData.core.scale.setScalar(armed ? .24 : .14);
    });
    this.sync(this.alliedMeshes,menu?[]:state.allies||[],a=>{
      const model=this.makeHero(a.chassis||'lancer',{exhaust:true});const bar=new THREE.Group();bar.position.y=4.6;model.add(bar);model.userData.healthBar=bar;
      this.mesh(this.geo.plane,this.mat.healthBg,bar,[0,0,0],[1.35,.11,1],false);model.userData.healthFill=this.mesh(this.geo.plane,this.mat.white,bar,[0,0,.01],[1.29,.065,1],false);return model;
    },(o,a)=>{
      const ground=heightAt(a.x,a.z,this.stage);
      o.position.set(a.x,ground+(a.y||0)+.1,a.z);o.rotation.set(0,a.yaw||0,0);o.scale.setScalar(.93);
      const shot=state.effects?.find(e=>e.type==='beam'&&e.sourceId===a.id);
      if(o.userData.authored&&shot){o.userData.aimYaw=Math.atan2(shot.tx-shot.x,shot.tz-shot.z);o.userData.aimUntil=t+.7;}
      if(a.frameCast){o.userData.aimYaw=a.frameCast.yaw;o.userData.aimUntil=t+.1;}
      updateArmament(o,a,state.campaign,{ally:true,playerLevel:p.level,environment:this.weissEnvironment.texture});
      if(a.down)poseDisabledFrame(o,disabledEvent(a),ground,this.reducedMotion);
      else o.position.y+=this.animateHero(o,a,t,state.mode==='playing'?dt:0);
      const r=o.userData;r.healthBar.visible=a.hp<a.maxHp;r.healthBar.quaternion.setFromAxisAngle(UP,-o.rotation.y).multiply(this.camera.quaternion);r.healthFill.scale.x=1.29*clamp(a.hp/a.maxHp,0,1);
    });
    this.renderDrones(state,menu);
    const nextSweep=state.effects?.find(e=>e.type==='telegraph'&&e.sweepStep);
    const nextSlag=state.effects?.find(e=>e.type==='telegraph'&&e.slagStep);
    const nextUltimate=state.effects.reduce((next,e)=>
      e.type==='telegraph'&&e.bossUltimate&&(!next||e.life<next.life)?e:next,null);
    const chargeEffect=charging?{
      type:'ultimateCharge',id:'ultimate-charge',kind:charging.pilot==='sniper'?'sniper':charging.kind,
      x:p.x,y:p.y,z:p.z,yaw:p.yaw,life:state.cinematic,maxLife:ULTIMATE_WINDUP,
    }:null;
    const visibleEffects=menu?[]:state.effects.filter(e=>!e.soundOnly&&e.type!=='text'&&e.type!=='bossArrivalImpact'
      &&(!e.breakup||e.maxLife-e.life<.17));
    if(resetTarget)visibleEffects.push({type:'counterTarget',id:`counter-${resetTarget.id}`,x:resetTarget.x,z:resetTarget.z,radius:resetTarget.radius+.85,life:reset.end-state.time});
    for(const boss of bosses){
      const rush=boss.rush;
      if(rush?.bossMove!=='ram'||!boss.lair)continue;
      const length=rush.length+RAIL_BUMPER+.5, life=Math.max(.001,RAIL_RUSH_DURATION-rush.elapsed);
      visibleEffects.push({type:'telegraph',attack:'line',variant:'ram',id:`rush-lane-${boss.id}`,bossMove:'ram',rushLane:true,
        x:boss.x,z:boss.z,tx:rush.x+rush.sx*length,tz:rush.z+rush.sz*length,width:rush.halfWidth*2,life,maxLife:RAIL_RUSH_DURATION,hitsCrate:rush.hitsCrate});
      visibleEffects.push({type:'railRushFx',id:`rush-trails-${boss.id}`,x:boss.x,z:boss.z,yaw:boss.yaw,life,maxLife:RAIL_RUSH_DURATION});
    }
    if(chargeEffect)visibleEffects.push(chargeEffect);
    if(!menu)for(const warning of state.effects){
      if(warning.type!=='telegraph'||!warning.ultimateLead)continue;
      const owner=state.enemies.find(e=>e.id===warning.owner&&e.hp>0);
      if(owner)visibleEffects.push({
        type:'bossCharge',id:`boss-charge-${warning.id}`,kind:owner.bossKind,
        x:owner.x,z:owner.z,y:0,yaw:owner.yaw,radius:owner.radius,
        life:warning.life,maxLife:warning.maxLife,color:warning.color,
      });
    }
    // Capture the last rendered launch offset before retiring the projectile mesh.
    this.sync(this.effectMeshes,visibleEffects,e=>SPECIAL_FX_TYPES.has(e.type)?makeSpecialFx(e,this.geo,this.glowTexture):this.makeEffect(e),(o,e)=>{
      if(o.userData.specialFx){
        updateSpecialFx(o,e,(x,z)=>heightAt(x,z,this.stage),this.reducedMotion,protectBossCue);
        return;
      }
      if(o.userData.escortShield){
        const recipient=e.recipientId===p.id?p:state.allies.find(ally=>ally.id===e.recipientId);
        const emitter=e.sourceId===p.id?this.hero:this.alliedMeshes.get(e.sourceId);
        updateEscortShield(o,e,recipient,recipient===p?this.hero:this.alliedMeshes.get(e.recipientId),this.reducedMotion,emitter);return;
      }
      if(o.userData.contactBurst)return;
      if(o.userData.combatFx){
        const aim=e.aimContact?this.contactPosition(e.aimContact,state,this.contactAim):null;
        updateCombatFx(o,e,e.sourceId===p.id?this.hero:this.alliedMeshes.get(e.sourceId),(x,z)=>heightAt(x,z,this.stage),this.reducedMotion,aim);return;
      }
      if(e.type==='counterTarget'){
        o.scale.setScalar(e.radius);
        o.position.set(e.x,heightAt(e.x,e.z,this.stage)+.14,e.z);
        return;
      }
      const ratio=clamp(e.life/(e.maxLife||1),0,1),r=e.radius||1,main=o.userData.main;
      const warningWidth=(e.width||2)+2*(e.hitPadding||0);
      const nextBeat=e.sweepStep?nextSweep:e.slagStep?nextSlag:null;
      const hasFollowUp=e.enemy&&e.bossCast!=null&&nextBeat?.bossCast===e.bossCast&&nextBeat.bossBeat>e.bossBeat;
      const tail=hasFollowUp?.44+.56*clamp(1-(e.maxLife-e.life)/.11,0,1):1;
      const impactOpacity=tail*((e.bossIntercept||e.bossReentry||e.bossUltimate)&&protectBossCue?(underFire||bossHandoff?.58:.72):1);
      if(e.freightRail!=null)o.userData.material.color.set(e.life<=1.2?'#ff5364':'#ffca75');
      o.userData.material.opacity=e.type==='telegraph'?(e.attack==='line'?.16+(1-ratio)*.12:.72+(1-ratio)*.18):ratio*(e.roleCue?.62:.8);
      o.position.set(e.x,heightAt(e.x,e.z,this.stage)+(e.y??.12),e.z);
      if(o.userData.groundWaveRim){
        o.position.y=heightAt(e.x,e.z,this.stage)+.095;
        main.scale.setScalar(e.front);
        o.userData.groundWaveRim.scale.setScalar(e.front);
        o.userData.material.opacity=.94;
        return;
      }
      if(o.userData.sweepCore){
        const dx=e.tx-e.x,dz=e.tz-e.z,length=Math.hypot(dx,dz);
        o.position.set(e.x+dx*.5,heightAt(e.x+dx*.5,e.z+dz*.5,this.stage)+.14,e.z+dz*.5);
        o.rotation.y=Math.atan2(dx,dz);
        const refraction=e.bossMove==='refraction';
        const precise=refraction||e.sweepStep||['orbitCross','scan','clamp'].includes(e.bossMove);
        main.scale.set(e.width*(precise?.57:1),length,1);
        o.userData.material.opacity=ratio*(refraction?.55:.38)*impactOpacity;
        o.userData.sweepCore.scale.set(refraction?.43:.30,length,1);
        o.userData.sweepCore.material.opacity=ratio*.90*impactOpacity;
      }else if(e.type==='beam'||e.type==='arc') {
        const y=heightAt(e.tx??e.x,e.tz??e.z,this.stage)+(e.y??1.5),a=this.temp.set(e.x,o.position.y,e.z),b=this.temp2.set(e.tx??e.x,y,e.tz??e.z);
        const source=e.sourceId===p.id?this.hero:this.alliedMeshes.get(e.sourceId);if(e.type==='beam'&&(source?.userData.authored||source?.userData.armamentRig)){source.updateMatrixWorld(true);(e.weapon==='lance'?source.userData.lanceMuzzle||source.userData.muzzle:source.userData.beamMuzzle||source.userData.muzzle).getWorldPosition(a);}
        if(e.type==='arc'){
          if(e.chassis==='wisp'&&e.roleCue&&e.sourceId===p.id&&this.huntMuzzle)this.huntMuzzle.getWorldPosition(a);
          else source?.userData.weaponArcMuzzles?.[e.weapon]?.getWorldPosition(a);
        }
        if(e.fromContact)this.contactPosition(e.fromContact,state,a);
        if(e.aimContact){
          const aim=this.contactPosition(e.aimContact,state,this.contactAim);
          if(e.type==='arc')b.copy(aim);
          else if(aim.distanceToSquared(a)>.04){const reach=a.distanceTo(b);b.copy(aim).sub(a).setLength(reach).add(a);}
        }
        if(o.userData.huntArc){o.position.set(0,0,0);updateHuntArc(o.userData.huntArc,a,b,e,this.reducedMotion);return;}
        const distance=a.distanceTo(b);o.position.copy(a).add(b).multiplyScalar(.5);main.quaternion.setFromUnitVectors(UP,b.sub(a).normalize());
        const w=e.type==='arc'?.07:Math.max(.06,e.radius||.12)*(.65+ratio*.35);main.scale.set(w,distance,w);
      }else if(e.type==='frameAim'||e.type==='telegraph'&&e.attack==='line') {const dx=(e.tx??e.x)-e.x,dz=(e.tz??e.z)-e.z;const x=(e.x+(e.tx??e.x))*.5,z=(e.z+(e.tz??e.z))*.5;main.scale.set(warningWidth,Math.hypot(dx,dz),1);o.position.set(x,heightAt(x,z,this.stage)+.08,z);o.rotation.y=Math.atan2(dx,dz);if(e.type==='frameAim')o.userData.material.opacity=.12+(1-ratio)*.12;else if(e.rushLane)o.userData.material.opacity=.10;}
      else if(e.type==='explosion') {
        const size=r*(1-ratio*.8);
        if(['shockwave','water','meteor','hatch','spore','mineBlast'].includes(e.variant)){
          // The hit resolves across the whole marked area in one simulation step.
          o.position.y=heightAt(e.x,e.z,this.stage)+.08;
          o.userData.ring.scale.setScalar(r);
          o.userData.ring.position.y=.04;
          if(e.variant==='water'){
            const height=.5+4.2*ratio;
            main.scale.set(r*.22,height,r*.22);main.position.y=height*.5;
            o.userData.waterJets.forEach((jet,i)=>{
              const length=height*(i?.68:.82);
              jet.position.set((i?1:-1)*r*.21,length*.46,i?r*.10:-r*.12);
              jet.scale.set(r*.16,length,r*.16);
            });
            o.userData.material.opacity*=.56;
          }else{
            main.scale.set(size*.54,r*.045,size*.54);main.position.y=.1;
            o.userData.material.opacity*=.44;
          }
        }else{
          main.scale.setScalar(size);
          main.position.y=size*.25;
          o.userData.ring.scale.setScalar(size*1.4);
          o.userData.ring.position.y=.1;
        }
        if(e.bossDestroyed&&protectBossCue){
          main.scale.y*=.35;
          main.position.y*=.35;
          o.userData.material.opacity*=.18;
        }
        o.userData.material.opacity*=impactOpacity;
      }
      else if(e.type==='slash') {main.scale.setScalar(r);o.rotation.y=(e.yaw||0)+(1-ratio)*PI*.6;}
      else {main.scale.setScalar(e.type==='telegraph'?r:r*(1.1-ratio*.3));if(e.type==='telegraph')o.position.y=heightAt(e.x,e.z,this.stage)+.08;}
      if(o.userData.impactRim){o.userData.impactRim.scale.copy(o.userData.ring.scale);o.userData.impactRim.position.copy(o.userData.ring.position);o.userData.impactMaterials.forEach((m,i)=>m.opacity=ratio*(i?.88:.9)*impactOpacity);}
      if(o.userData.warningRim)o.userData.warningRim.scale.setScalar(r);
      if(o.userData.barrageGuide)o.userData.barrageGuide.rotation.y=e.yaw;
      if(e.variant==='eliteArrival'){
        o.position.y=heightAt(e.x,e.z,this.stage)+.1;
        main.scale.setScalar(r*(1.45-ratio*.45));
        o.userData.material.opacity=.8;
      }
      if(o.userData.waterLock){
        o.userData.waterLock.visible=e.life<=(e.lockAt||.45);
        o.userData.waterLock.scale.setScalar(r*.83);
      }
      if(o.userData.hatchPod){
        const {core,leaves}=o.userData.hatchPod,progress=1-ratio;
        const spread=.17+progress*.42+(1-(e.podHealth??1))*.31;
        for(const leaf of leaves){leaf.position.z=.62+spread*.46;leaf.rotation.x=spread;}
        core.position.y=1.18+progress*.45;
        core.rotation.y=e.id*.45+(this.reducedMotion?0:progress*2.4);
      }
      if(o.userData.warningEdges){
        const width=warningWidth,length=Math.hypot(e.tx-e.x,e.tz-e.z);
        const featured=['refraction','orbitCross','scan','clamp'].includes(e.bossMove)||e.sweepStep||e.bossMove==='ram'&&e.variant==='ram';
        if(featured)o.userData.material.opacity=e.rushLane?.25:.23+(1-ratio)*.11;
        o.userData.warningEdges.forEach((row,layer)=>row.forEach((edge,i)=>{
          const thickness=featured?(layer?.38:.62):(layer?.19:.33);
          edge.position.set(i<2?0:(i===2?-1:1)*width/2,.025+layer*.005,i<2?(i===0?-1:1)*length/2:0);
          edge.scale.set(i<2?width:thickness,i<2?thickness:length,1);
        }));
      }
      if(o.userData.sweepNotches){
        const next=e===nextSweep;
        const [dark,edge]=o.userData.warningEdges;
        dark[0].material.opacity=e.sweepStep&&!next?.64:.90;
        edge[0].material.opacity=e.sweepStep?(next?.98:.50):.94;
        edge[0].material.color.set(next?'#ff7689':'#ff3158');
        if(e.sweepStep)o.userData.material.opacity=next?.29:.065;
        const length=Math.hypot(e.tx-e.x,e.tz-e.z);
        o.userData.sweepNotches.forEach((notch,i)=>{
          notch.visible=i<(e.sweepStep??0);
          notch.position.set(0,.065,Math.min(14,length*.5)-length*.5+i*1.2);
          notch.scale.set(e.width*.6,.55,1);
        });
      }
      if(o.userData.crossSpine){
        const length=Math.hypot(e.tx-e.x,e.tz-e.z);
        o.userData.crossSpine.scale.set(.41,length*.9,1);
        o.userData.material.opacity=.22+(1-ratio)*.12;
      }
      if(o.userData.relayTicks){
        const slag=e.slagStep!=null,ready=!slag||e===nextSlag;
        if(slag){
          const edge=(r+.6)/Math.cos(PI/8);
          main.scale.setScalar(edge);
          o.userData.warningRim.scale.setScalar(edge+.18);
          o.userData.warningRim.material.opacity=ready?.95:.70;
          o.userData.material.opacity=ready?.96:.63;
        }
        o.userData.relayTicks.forEach((tick,i)=>{
          tick.material.opacity=ready?.96:.62;
          if(slag){
            tick.visible=i<e.slagStep;
            tick.position.set((i-(e.slagStep-1)/2)*.92,.09,0);
            tick.scale.set(.42,1.55,1);
          }else{
            const a=i*PI/4;
            tick.position.set(Math.sin(a)*r*.88,.085,Math.cos(a)*r*.88);
            tick.rotation.z=-a;
            tick.scale.set(.48,r*.17,1);
          }
        });
      }
      if(o.userData.prismGapRails){
        o.userData.prismGapRails.forEach((rail,i)=>{
          rail.visible=!!e.gap;
          if(!e.gap)return;
          rail.position.set(-e.gap.offset+(i?1:-1)*(e.gap.halfWidth-.19),.075,0);
          rail.scale.set(.38,e.gap.length,1);
        });
      }
      if(o.userData.railStopBars){
        const end=Math.hypot(e.tx-e.x,e.tz-e.z)*.5;
        o.userData.railStopBars.forEach((bar,i)=>{
          bar.visible=!!e.hitsCrate;
          bar.position.set(0,.11,end-1.25-i*.94);
          bar.scale.set(e.width*.78,.30,1);
        });
        const stride=Math.min(6.4,Math.max(2.4,end*.43));
        o.userData.railArrows.forEach((wing,i)=>{
          const slot=Math.floor(i/2),dist=(slot+1)*stride-1.1+(this.reducedMotion?0:(1-ratio)*1.1);
          wing.visible=dist<end*2-2.3;
          wing.position.set((i%2?1:-1)*warningWidth*.12,.10,-end+dist);
          wing.scale.set(warningWidth*.31,.47,1);
        });
      }
      if(o.userData.falling){
        const falling=o.userData.falling;
        falling.visible=e.life<=.34;
        falling.position.y=.45+14*Math.pow(clamp(e.life/.34,0,1),1.25);
        falling.rotation.y=e.id*.63;
      }
      if(e.type==='telegraph'&&e.bossUltimate){
        const next=Math.abs(e.life-nextUltimate.life)<.001;
        if(o.userData.warningEdges){
          const [dark,edge]=o.userData.warningEdges;
          dark[0].material.opacity=next?.90:.60;
          edge[0].material.opacity=next?.98:.68;
          edge[0].material.color.set(next?'#ff738b':'#ff3158');
          o.userData.material.opacity=next?.18+(1-ratio)*.12:.09;
        }else{
          o.userData.warningRim.material.opacity=next?.90:.67;
          o.userData.material.opacity=next?.86+(1-ratio)*.12:.68;
        }
      }
      if(o.userData.bossImpact){
        if(o.userData.impactMaterials)o.userData.impactMaterials.forEach(m=>{m.opacity=ratio*.38*impactOpacity;});
        if(o.userData.sweepCore)o.userData.sweepCore.material.opacity=ratio*.30*impactOpacity;
        updateBossImpactFx(o,e,ratio,this.reducedMotion,impactOpacity);
      }
    });
    const visibleBullets=menu?[]:state.bullets;
    this.renderHostileProjectiles(visibleBullets);
    this.sync(this.bulletMeshes,visibleBullets.filter(b=>!b.enemy),b=>{
      if(b.missile)return createMissile(this.geo,this.glowTexture);
      const g=new THREE.Group();this.mesh(this.geo.sphere,this.fxMaterial(b.color||0x8cffff),g,[0,0,0],[1,1,1],false);
      const tail=this.mesh(this.geo.cylinder,this.fxMaterial(b.color||0x8cffff),g,[0,0,-.5],[.035,1,.035],false);tail.rotation.x=PI/2;return g;
    },(o,b)=>{
      if(b.missile){updateMissile(o,b,b.owner===p.id?this.hero:this.alliedMeshes.get(b.owner),(x,z)=>heightAt(x,z,this.stage));return;}
      o.position.set(b.x,heightAt(b.x,b.z,this.stage)+(b.y??1),b.z);o.rotation.y=Math.atan2(b.vx||0,b.vz||1);
      const size=b.size||.12;o.children[0].scale.set(size,size,size);o.children[1].scale.y=.7;
    });
    this.sync(this.pickupMeshes,menu?[]:state.pickups,pick=>{
      const g=new THREE.Group(),fragment=pick.type==='fragment',mat=fragment?this.heroMaterial(pick.fragment||'lancer').light:pick.type==='heal'?this.fxMaterial(0x9cf9a5):pick.type==='scrap'?this.mat.gold:this.mat.cyan;
      this.mesh(this.geo.octa,mat,g,[0,0,0],fragment?[.37,.65,.37]:[.18,.3,.18],false);
      if(fragment){const ring=this.mesh(this.geo.torus,this.mat.steel,g,[0,0,0],[.61,.61,.61],false);ring.rotation.x=.55;this.glow(g,mat.color.getHex(),[0,0,0],1.4);}return g;
    },(o,pick)=>{o.position.set(pick.x,heightAt(pick.x,pick.z,this.stage)+.43+Math.sin(t*2+pick.id)*.1,pick.z);o.rotation.y=t;});
    this.sync(this.poiMeshes,menu?[]:state.pois,q=>this.makePOI(q),(o,q)=>{
      o.position.set(q.x,heightAt(q.x,q.z,this.stage),q.z);o.visible=!q.used||q.type==='guardian';o.scale.setScalar(q.used?.75:1);
      if(q.type==='gate'){o.rotation.y=q.dir==='e'||q.dir==='w'?PI/2:0;o.userData.locked.visible=!q.open;o.userData.open.visible=!!q.open;}
      if(q.type==='basePortal'){
        const rig=o.userData;
        if(q.open&&!rig.wasOpen&&rig.wasOpen!==undefined)rig.openedAt=state.time;
        rig.wasOpen=!!q.open;
        rig.energy.visible=rig.approach.visible=!!q.open;rig.shutter.visible=!q.open;
        const {time,accent,power}=rig.field.material.uniforms;
        const threat=bosses.some(enemy=>enemy.rush)||state.effects.some(e=>(e.type==='telegraph'||e.type==='groundWave')&&(e.owner!=null));
        const flare=this.reducedMotion?0:Math.max(0,1-(state.time-(rig.openedAt??-1))/.52);
        const tone=RETURN_GATE_COLORS[returnGateGoal?'mission':'open'];
        time.value=this.reducedMotion?0:t;accent.value.set(tone);rig.emit.color.set(tone);
        rig.spin.rotation.z=this.reducedMotion?0:t*.34;
        power.value=(threat?.55:1)*(.73+flare*.58);
      }
      if(q.type==='rescue')o.userData.signal.rotation.y=t*.7;
      if(o.userData.freightSignal){
        o.userData.freightSignal.rotation.y=t*.75;
        o.userData.freightSignal.visible=q.open!==false;
        o.userData.freightSignal.position.y=1.62+Math.sin(t*2)*.08;
      }
      if(q.type==='portal'){const active=!!state.bossDefeated;o.userData.portalRing.visible=o.userData.portalField.visible=o.userData.glow.visible=o.userData.baseRing.visible=active;}
      if(o.userData.icon&&['fusion','support'].includes(q.type)){o.userData.icon.rotation.y=t*.4;o.userData.icon.position.y=Math.sin(t*1.8)*.1;}
    });
    if(this.bubbles)this.bubbles.position.y=this.reducedMotion?0:t*.3%25;
    if(this.scenery){this.scenery.visible=!menu;updateScenery(this.scenery,t,this.reducedMotion);}
    this.canvas.dataset.sceneryRevision=SCENERY_REVISION;this.canvas.dataset.sceneryInstances=String(this.scenery?.userData.instances||0);
    this.canvas.dataset.terrainReady=String(!!(this.currentTerrain?.image&&this.sectorTextures?.[4]?.image));
    const {clientWidth:width,clientHeight:height}=this.canvas;
    const touch=document.body.dataset.controls==='touch';
    const priority=!!document.querySelector('#boss-hud[data-priority]:not([hidden])');
    const portrait=width<height&&(width<=760||touch);
    const shortLandscape=touch&&width>height&&height<=600;
    const enteringBoss=this.bossEntries.size>0;
    const frameKey=`${menu}:${bosses.length}:${width}:${height}:${touch}:${priority}:${enteringBoss}`;
    if(this.combatFrameKey!==frameKey){
      this.combatFrameKey=frameKey;this.combatFrame=null;
      if((portrait||(shortLandscape&&priority)||enteringBoss)&&!menu){
        let top=12,bottom=height-12;
        for(const el of document.querySelectorAll('.hud-top,.allies-hud,.boss-hud,.objective,.minimap-wrap,.pilot-hud,.weapon-row,.ability-row,#joystick,.touch-actions')){
          const r=el.getBoundingClientRect();
          if(!r.height||((shortLandscape||enteringBoss)&&(r.right<width*.33||r.left>width*.67)))continue;
          if(r.top<height/2)top=Math.max(top,r.bottom+12);
          else bottom=Math.min(bottom,r.top-12);
        }
        this.combatFrame=combatFrame(height,top,bottom);
      }
    }
    const wantedOffset=this.combatFrame?.offset??0;
    const offset=this.viewFrameHeight===height&&(enteringBoss||this.blendingEntry)&&!this.reducedMotion
      ?THREE.MathUtils.lerp(this.viewFrameOffset,wantedOffset,1-Math.exp(-Math.max(dt,.016)*11))
      :wantedOffset;
    this.viewFrameHeight=height;this.viewFrameOffset=offset;
    this.blendingEntry=enteringBoss||Math.abs(offset-wantedOffset)>.5;
    if(this.combatFrame||Math.abs(offset)>.5)this.camera.setViewOffset(width,height,0,offset,width,height);
    else if(this.camera.view?.enabled)this.camera.clearViewOffset();
    if(menu) {
      this.camera.fov=43;
      if(this.camera.aspect<.85){this.hero.scale.setScalar(1.0);this.cameraTarget.set(0,.2,0);this.cameraPosition.set(7.8,5.8,11.8);}
      else if(chassis==='weissritter'){this.cameraTarget.set(-2.5,3.15,0);this.cameraPosition.set(5.8,5.8,14.8);}
      else {this.cameraTarget.set(-2.2,2.95,0);this.cameraPosition.set(8.4,6.45,12.5);}
    } else {
      this.camera.fov=47-(shortLandscape?8*clamp((360-height)/120,0,1):0);
      const focusBosses=bosses.length?bosses:defeated.filter(e=>defeatProfile(e.event)?.mounts)
        .map(e=>({...e,x:e.event.x,z:e.event.z,yaw:e.event.defeat.yaw}));
      let nearestBoss=null,bossDistance=Infinity;
      for(const enemy of focusBosses){const d=Math.hypot(enemy.x-p.x,enemy.z-p.z);if(d<bossDistance){bossDistance=d;nearestBoss=enemy;}}
      const wreck=nearestBoss?.event,finish=wreck&&defeatProfile(wreck);
      const focusWeight=finish?1-THREE.MathUtils.smoothstep(wreck.maxLife-wreck.life,finish.bursts.at(-1).start,finish.bodyEnd):1;
      const normalDistance=28+clamp(1-bossDistance/35,0,1)*10*focusWeight;
      let distance=normalDistance+(18-normalDistance)*ultimate*.55;
      this.cameraTarget.set(p.x,base+1.2+ultimate*1.2,p.z);
      const framing=nearestBoss?clamp((42-bossDistance)/14,0,1)*focusWeight:0;
      if(framing>0) {
        const framed = focusBosses.filter(enemy => enemy === nearestBoss || Math.hypot(enemy.x-p.x,enemy.z-p.z) <= 36);
        this.temp.set(0,0,0);
        for (const enemy of framed) {
          const model = this.enemyMeshes.get(enemy.id), bounds = model.userData.frameBounds;
          this.temp.x += enemy.x;
          this.temp.y += (bossArriving(state,enemy)?heightAt(enemy.x,enemy.z,this.stage):model.position.y) + (bounds.min.y + bounds.max.y)*.5;
          this.temp.z += enemy.z;
        }
        this.temp.multiplyScalar(1/framed.length);
        this.cameraTarget.lerp(this.temp,.42*framing);
        const sy=Math.sin(this.cameraYaw),cy=Math.cos(this.cameraYaw),sp=Math.sin(this.pitch),cp=Math.cos(this.pitch);
        const tangent=Math.tan(this.camera.fov*PI/360);let fitDistance=distance;const points=[];
        const fitPoint=(x,y,z)=>points.push([x,y,z]);
        const fit=(x,y,z)=>{
          const dx=x-this.cameraTarget.x,dy=y-this.cameraTarget.y,dz=z-this.cameraTarget.z;
          const right=dx*cy-dz*sy,up=-dx*sy*sp+dy*cp-dz*cy*sp,depth=dx*sy*cp+dy*sp+dz*cy*cp;
          fitDistance=Math.max(fitDistance,Math.abs(right)/(tangent*this.camera.aspect*.78)+depth,Math.abs(up)/(tangent*(this.combatFrame?.half??.61))+depth);
        };
        for (const enemy of framed) {
          const model = this.enemyMeshes.get(enemy.id), bounds = model.userData.frameBounds;
          const yaw=enemy.yaw||0,s=Math.sin(yaw),c=Math.cos(yaw);
          const floor=bossArriving(state,enemy)?heightAt(enemy.x,enemy.z,this.stage):model.position.y;
          const dropRoom=enemy.arrival?.style==='drop'?clamp(model.position.y-floor,0,4.5):0;
          for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y+dropRoom])for(const z of [bounds.min.z,bounds.max.z])fitPoint(enemy.x+x*c+z*s,floor+y,enemy.z-x*s+z*c);
        }
        for(const x of [-1.4,1.4])for(const y of [0,4.6])for(const z of [-1.4,1.4])fitPoint(p.x+x,this.hero.position.y+y,p.z+z);
        if(this.combatFrame){
          let lo=Infinity,hi=-Infinity;
          for(const [x,y,z] of points){const up=-(x-this.cameraTarget.x)*sy*sp+(y-this.cameraTarget.y)*cp-(z-this.cameraTarget.z)*cy*sp;lo=Math.min(lo,up);hi=Math.max(hi,up);}
          const shift=(lo+hi)/2;this.cameraTarget.addScaledVector(this.temp.set(-sy*sp,cp,-cy*sp),shift);
        }
        for(const point of points)fit(...point);
        distance+=(fitDistance-distance)*(this.combatFrame?1:framing);
      }
      if(this.inspectionZoom)distance=this.inspectionZoom;
      const planar=Math.cos(this.pitch)*distance;
      this.cameraPosition.set(this.cameraTarget.x+Math.sin(this.cameraYaw)*planar,this.cameraTarget.y+Math.sin(this.pitch)*distance,this.cameraTarget.z+Math.cos(this.cameraYaw)*planar);
    }
    if(this.wasMenu!==menu){this.camera.position.copy(this.cameraPosition);this.lookTarget=this.cameraTarget.clone();this.wasMenu=menu;}
    else {const smooth=1-Math.exp(-(state.inspectionPoseFrozen?.016:dt)*9);this.camera.position.lerp(this.cameraPosition,smooth);this.lookTarget.lerp(this.cameraTarget,smooth);}
    this.camera.lookAt(this.lookTarget);this.camera.updateProjectionMatrix();
    if(this.scene.fog)this.scene.fog.density=this.fogDensity*(this.combatFrame?Math.min(1,38/this.camera.position.distanceTo(this.lookTarget)):1);
    const lightTarget=menu?this.temp.set(0,0,0):this.temp.set(p.x,base,p.z);
    this.key.target.position.copy(lightTarget);this.key.position.copy(lightTarget).add(this.temp2.set(-15,28,14));this.key.target.updateMatrixWorld();
    this.heroLight.intensity=menu?2.5:.8;this.heroLight.position.set((menu?0:p.x)+8,(menu?0:base)+9,(menu?0:p.z)+13);this.heroLight.target.position.set(menu?0:p.x,(menu?0:base)+2.5,menu?0:p.z);this.heroLight.target.updateMatrixWorld();
    combatCameraKick(menu?[]:state.effects||[],p,this.combatKick,this.reducedMotion);this.camera.position.add(this.combatKick);
    this.camera.updateMatrixWorld();this.renderer.getDrawingBufferSize(this.fxViewport);
    const ruptureBodies=[];
    if(!this.reducedMotion)for(const e of breakups){
      if(!e.breakup.body)continue;
      const age=e.maxLife-e.life,duration=defeatProfile(e).bodyEnd;
      if(age<duration)ruptureBodies.push({...e.breakup.body,defeatProgress:age/duration,defeatYaw:e.yaw});
    }
    this.renderEnemyInstances(menu?[]:[...(state.enemies||[]),...ruptureBodies],t,p);
    this.renderEliteMarks(menu?[]:state.enemies||[]);
    updateDefeatBurstBatch(this.defeatBursts,breakups,this.camera,this.enemyFrustum,
      (x,z)=>heightAt(x,z,this.stage),this.reducedMotion,protectBossCue,this.scenery?.userData.fragmentBoxes,this.bossBreakPoints);
    for(const e of visibleEffects)if(e.contactStyle){
      updateContactBurst(this.effectMeshes.get(e.id),e,this.contactPosition(e,state,this.contactAim),this.camera,this.reducedMotion,protectBossCue);
    }
    const volumes=(state.effects||[]).filter(e=>!e.contactStyle&&['missileBlast','explosion','missileWake'].includes(e.type));
    const friends=menu?[]:[p,...state.allies||[]].filter(a=>!a.down).map(a=>({x:a.x,y:((a===p?this.hero:this.alliedMeshes.get(a.id))?.position.y??heightAt(a.x,a.z,this.stage)+(a.y||0)+.1)+2,z:a.z,halfWidth:1.65,halfHeight:2.45}));
    const warningOwners=new Set((state.effects||[]).filter(e=>e.type==='telegraph').map(e=>e.owner));
    for(const e of volumes){const object=this.effectMeshes.get(e.id);if(!object?.userData.readability)continue;
      const near=(state.enemies||[]).filter(a=>a.hp>0&&Math.hypot(a.x-e.x,a.z-e.z)<(e.radius||3)+6).sort((a,b)=>Number(warningOwners.has(b.id))-Number(warningOwners.has(a.id))||Math.hypot(a.x-e.x,a.z-e.z)-Math.hypot(b.x-e.x,b.z-e.z)).slice(0,5);
      const bodies=[...friends,...near.map(a=>({x:a.x,y:heightAt(a.x,a.z,this.stage)+(a.y||0)+(a.boss?3.8:1.3),z:a.z,halfWidth:a.boss?a.radius*.72:Math.max(.8,a.radius||.8),halfHeight:a.boss?3.6:1.35}))];
      const overlap=volumes.filter(other=>other.type!=='missileWake'&&Math.hypot(other.x-e.x,other.z-e.z)<(e.radius||3)+(other.radius||3)).length;
      updateBlastReadability(object,this.camera,this.fxViewport,bodies,overlap);
    }
    try{if(!state.inspectionWarmup){for(const model of this.alliedMeshes.values())beginExhaustBatch(model);this.renderer.render(this.scene,this.camera);}}
    finally{for(const model of this.alliedMeshes.values())endExhaustBatch(model);this.camera.position.sub(this.combatKick);}
    this.canvas.dataset.armamentRevision=this.hero.userData.armamentRevision||'';this.canvas.dataset.armament=JSON.stringify(this.hero.userData.armamentState?.weapons||[]);this.canvas.dataset.armamentTriangles=String(this.hero.userData.armamentTriangles||0);
    this.canvas.dataset.weaponLag=JSON.stringify([this.hero.userData.weaponLagPitch||0,this.hero.userData.weaponLagYaw||0,this.hero.userData.weaponLagRoll||0]);this.canvas.dataset.weaponKick=String(this.hero.userData.weaponKick||0);this.canvas.dataset.bladeFollow=String(this.hero.userData.bladeFollow||0);this.canvas.dataset.shieldYield=String(this.hero.userData.shieldYield||0);this.canvas.dataset.weaponClearance=String(this.hero.userData.weaponClearance||0);
    this.canvas.dataset.modelReady=['weissritter','lancer','bulwark','breaker','refractor','research'].includes(chassis)?(this.hero.userData.authored?chassis:'loading'):chassis;
    this.canvas.dataset.alliedModels=[...this.alliedMeshes.values()].map(o=>`${o.userData.chassis}:${o.userData.authored?'authored':o.userData.pending?'loading':'procedural'}`).join(',');
    this.canvas.dataset.modelRevision=this.hero.userData.revision||'procedural';
    this.canvas.dataset.alliedRevisions=[...this.alliedMeshes.values()].map(o=>`${o.userData.chassis}:${o.userData.revision||'procedural'}`).join(',');
    this.canvas.dataset.enemyModels=[...this.enemyBatches].map(([id,b])=>`${id}:${b.authored?'skinned-instanced':'procedural'}`).join(',');
    this.canvas.dataset.bossModels=bosses.map(e=>this.enemyMeshes.get(e.id))
      .map(o=>`${o.userData.kind}:${o.userData.authored?'authored':'procedural'}`).join(',');
    this.canvas.dataset.enemyAssets=ENEMY_IDS.filter(enemyLoaded).join(',');
    this.canvas.dataset.enemyRevisions=ENEMY_IDS.filter(enemyLoaded).map(id=>id+':'+enemyRevision(id)).join(',');
    this.canvas.dataset.motionRevision='weapon-inertia-v12';this.canvas.dataset.hitTremor=String(this.hero.userData.hitTremor||0);
    this.canvas.dataset.yawTorque=(this.hero.userData.turnThrust||0).toFixed(3);
    this.canvas.dataset.thrust=(this.hero.userData.jetBoost||0).toFixed(3);
    this.canvas.dataset.upperRecovery=Math.max(0,(this.hero.userData.carryDuration||0)-(this.hero.userData.carryTime??Infinity)).toFixed(3);
    this.canvas.dataset.locomotion=this.hero.userData.locomotion||'ground';
    this.canvas.dataset.controlJets=(this.hero.userData.controlExhaust||[]).filter(j=>j.plume.visible).map(j=>(j.side?'side':'front')+j.sign).join(',');
    this.canvas.dataset.hoverLift=(this.hero.userData.hoverLift||0).toFixed(3);
    this.canvas.dataset.armorFx=[...this.effectMeshes.values()].filter(o=>o.userData.anchor).map(o=>o.userData.anchor.name).join(',');
    this.canvas.dataset.specialFx=visibleEffects.filter(e=>SPECIAL_FX_TYPES.has(e.type))
      .map(e=>e.kind?`${e.type}:${e.kind}`:e.type).join(',');
    this.canvas.dataset.bossImpacts=visibleEffects.filter(e=>e.bossUltimate&&(e.type==='beam'||e.type==='explosion'))
      .map(e=>e.bossMove).join(',');
    this.canvas.dataset.heroTriangles=String(this.hero.userData.triangles||0);
  }

  resize() {
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    if(!w||!h||(w===this.viewportWidth&&h===this.viewportHeight))return;
    this.viewportWidth=w;this.viewportHeight=h;
    this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
  }
  setOrbit(deltaYaw,deltaPitch=0) {this.cameraYaw+=deltaYaw;this.pitch=clamp(this.pitch+deltaPitch,.48,1.14);}
  getCameraYaw() {return this.cameraYaw;}
  dispose() {for(const objects of this.effectPool?.values()||[])for(const root of objects)this.clearGroup(root);this.effectPool?.clear();this.effectPoolSize=0;this.clearGroup(this.world);this.clearGroup(this.entities);this.sectorTextures?.forEach(texture=>texture.dispose());for(const g of Object.values(this.geo))g.dispose();for(const m of Object.values(this.mat))m.dispose();for(const m of this.effectMaterials.values())m.dispose();for(const m of this.glowMaterials.values())m.dispose();for(const mats of this.chassisMaterials.values())for(const key of ['body','accent','frame','light'])mats[key].dispose();this.glowTexture.dispose();this.shadowMat.dispose();this.weissEnvironment?.dispose();this.renderer.dispose();}
}
