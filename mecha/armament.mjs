import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {CHASSIS, mountedWeapon, sortieLoadout} from './campaign.mjs?v=boss-arsenal-2';

export const ARMAMENT_REVISION='armament-v2';
// Visual mass only: damage, attack timing and save data remain authoritative in the engine.
export function armamentLoad(state){
 const level=ids=>Math.max(0,...(state?.weapons||[]).filter(w=>ids.includes(w.id)).map(w=>w.level));
 return {gun:level(['beam','nova','lance'])/10,blade:level(['blade','storm'])/10,shield:Math.min(10,Math.max(state?.equipment?.armor||0,state?.mods?.plating||0,(state?.items?.shield||0)*2,state?.intercept?3:0))/10};
}
const clamp=(n,max=10)=>Math.max(0,Math.min(max,Math.floor(Number(n)||0)));
const steps={
 beam:['制式光束步枪','增倍率瞄具','扩容电容匣','双侧散热片','护筒与导轨','加速线圈','重型供能舱','分段炮管','聚焦炮口','单手重光炮'],
 blade:['制式动力刃','加强护手','刃脊压条','导能刃槽','复合刃甲','根部驱动器','加长刃尖','展开侧刃','双侧储能舱','单手破阵重刃'],
 missile:['单管发射舱','测距瞄头','外挂弹匣','并列双管','防爆盖甲','双侧发射舱','四管弹巢','分段护盖','排焰散热翼','六管重型弹巢'],
 drone:['制式浮炮','光学瞄头','护罩导轨','双联炮管','供能机匣','矢量尾翼','散热鳍片','环形加速器','复合外壳','重型伴飞炮'],
 arc:['双极放电器','绝缘底座','导电线圈','侧置电容','加长电极','散热栅','分叉电极','增幅环','复合储能舱','六极雷霆发生器'],
 nova:['融合光束枪','复合瞄具','双能源匣','对称导轨','重型冷却片','爆裂导弹副舱','四轨加速器','分段重炮身','聚焦约束环','单手新星重炮'],
 storm:['融合雷刃','绝缘护手','双路刃脊','雷电导槽','复合护刃','刃根放电器','分叉刃尖','展开双侧刃','雷电储能舱','单手雷暴重刃']
};
export const weaponUpgradeLabel=(id,level)=>id==='lance'?'棱镜聚焦导轨':steps[id]?.[Math.max(0,clamp(level)-1)]||'';
export function armamentState(actor,campaign,{ally=false,playerLevel=1}={}){
 const base=ally?[{id:CHASSIS[actor.chassis]?.weapon||'beam',level:Math.min(10,1+Math.floor((playerLevel-1)/3))}]:actor.weapons||[];
 const weapons=sortieLoadout(campaign,actor.chassis,base);
 return {weapons:weapons.filter(w=>steps[w.id]||w.id==='lance').map(w=>({id:w.id,level:Math.max(1,clamp(w.level))})),
  ...(actor.chassis==='research'?{researchShield:campaign.research.design.role==='defense'||campaign.research.design.skill==='bulwark'}:{}),
  intercept:mountedWeapon(campaign,'intercept',actor.chassis),equipment:Object.fromEntries(['attack','armor','repair'].map(k=>[k,clamp(campaign?.equipment?.[k],8)])),mods:ally?{}:Object.fromEntries(['power','cooling','stride','magnet','plating','vitality'].map(k=>[k,clamp(actor.mods?.[k])])),items:ally?{}:Object.fromEntries(['life','leech','magnet','reactor','salvage','shield','thruster'].map(k=>[k,clamp(actor.items?.[k],5)]))};
}
const panelShape=new THREE.Shape();panelShape.moveTo(-.42,-.5);panelShape.lineTo(.42,-.5);panelShape.lineTo(.5,-.32);panelShape.lineTo(.5,.32);panelShape.lineTo(.34,.5);panelShape.lineTo(-.34,.5);panelShape.lineTo(-.5,.32);panelShape.lineTo(-.5,-.32);panelShape.closePath();
const bevel=new THREE.ExtrudeGeometry(panelShape,{depth:.86,bevelEnabled:true,bevelThickness:.07,bevelSize:.035,bevelSegments:2,steps:1});bevel.translate(0,0,-.43);
const edgeShape=new THREE.Shape();edgeShape.moveTo(-.5,-.5);edgeShape.lineTo(.5,-.5);edgeShape.lineTo(.46,.25);edgeShape.lineTo(0,.5);edgeShape.lineTo(-.46,.25);edgeShape.closePath();
const bladeGeometry=new THREE.ExtrudeGeometry(edgeShape,{depth:.78,bevelEnabled:true,bevelSize:.02,bevelThickness:.11,bevelSegments:1,steps:1});bladeGeometry.translate(0,0,-.39);bladeGeometry.rotateX(Math.PI/2);
const geometry={blade:bladeGeometry,panel:bevel,cylinder:new THREE.CylinderGeometry(.5,.5,1,16),ring:new THREE.TorusGeometry(.5,.09,6,20),sphere:new THREE.IcosahedronGeometry(.5,1)};
const palettes=new Map();
function materials(chassis){
 if(palettes.has(chassis))return palettes.get(chassis);
 const body={weissritter:0xe9edf1,lancer:0xe6e7eb,bulwark:0xe9ad63,breaker:0x854530,refractor:0xb8d4d1,wisp:0x957cc0,seraph:0xc8ece0}[chassis]||0xe3e8ec;
 const accent={weissritter:0x334fba,lancer:0x4265b7,bulwark:0xe1a64c,breaker:0xd75f35,refractor:0x217f75,wisp:0x715994,seraph:0x2b8c81}[chassis]||0x466392;
 const result={body:new THREE.MeshStandardMaterial({color:body,metalness:.45,roughness:.34}),accent:new THREE.MeshStandardMaterial({color:accent,metalness:.6,roughness:.31}),dark:new THREE.MeshStandardMaterial({color:0x17232d,metalness:.75,roughness:.42}),steel:new THREE.MeshStandardMaterial({color:0x8399a9,metalness:.87,roughness:.24}),light:new THREE.MeshStandardMaterial({color:0xa7f3ff,emissive:0x53cbea,emissiveIntensity:1.2,metalness:.3,roughness:.2}),violet:new THREE.MeshStandardMaterial({color:0xcab6fc,emissive:0x7957bb,emissiveIntensity:.8,metalness:.4,roughness:.27}),gold:new THREE.MeshStandardMaterial({color:0xffdc8b,emissive:0x9e6923,emissiveIntensity:.4,metalness:.7,roughness:.3}),green:new THREE.MeshStandardMaterial({color:0xa5efd2,emissive:0x3d9974,emissiveIntensity:.65,metalness:.4,roughness:.28})};
 palettes.set(chassis,result);return result;
}
// Static upgrade pieces merge by material at each real joint: detail adds geometry,
// not a draw call per bolt. Rebuild only when the authoritative loadout changes.
function builder(group,mats){
 const parts=[],batches=new Map(),dummy=new THREE.Object3D();
 const add=(name,type,mat,p,s,r=[0,0,0])=>{dummy.position.set(...p);dummy.scale.set(...s);dummy.rotation.set(...r);dummy.updateMatrix();const g=geometry[type].clone().applyMatrix4(dummy.matrix);const non=g.index?g.toNonIndexed():g;if(non!==g)g.dispose();const key=mat;const list=batches.get(key)||[];list.push(non);batches.set(key,list);parts.push(name);};
 const plate=(name,mat,p,s,r)=>add(name,'panel',mat,p,s,r);
 const tube=(name,mat,p,radius,length)=>add(name,'cylinder',mat,p,[radius*2,length,radius*2],[Math.PI/2,0,0]);
 const ring=(name,mat,p,radius)=>add(name,'ring',mat,p,[radius*2,radius*2,.7]);
 const finish=()=>{for(const [mat,pieces]of batches){const merged=mergeGeometries(pieces,false);pieces.forEach(g=>g.dispose());const mesh=new THREE.Mesh(merged,mats[mat]);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}group.userData.parts=parts;group.userData.triangles=group.children.filter(o=>o.isMesh).reduce((n,o)=>n+o.geometry.attributes.position.count/3,0);};
 const blade=(name,mat,p,s,r)=>add(name,'blade',mat,p,s,r);
 const column=(name,mat,p,radius,length)=>add(name,'cylinder',mat,p,[radius*2,length,radius*2]);
 return {plate,tube,ring,blade,column,finish};
}
function gun(g,level,b,{fused=false,base=true}={}){
 const {plate,tube,ring}=b,energy=fused?'gold':'light';
 if(!base){plate('receiver','dark',[0,0,.12],[.23,.30,.54]);tube('barrel','steel',[0,0,.64],.065,.85);plate('stock','accent',[0,0,-.25],[.19,.23,.28]);tube('bore',energy,[0,0,1.08],.04,.04);}
 if(level>=2){plate('optic-rail','dark',[0,.24,-.07],[.12,.10,.32]);tube('magnifying-optic','dark',[0,.33,.01],.074,.35);tube('optic-lens',energy,[0,.33,.19],.057,.024);}
 if(level>=3){plate('capacitor-magazine','dark',[.21,-.12,.02],[.17,.30,.37]);plate('magazine-armour','accent',[.23,-.13,.04],[.14,.25,.30]);for(let i=0;i<3;i++)plate('capacitor-charge-cell',energy,[.307,-.05-i*.06,.04],[.013,.027,.22]);}
 if(level>=4)for(const s of [-1,1])for(let i=0;i<4;i++)plate('cooling-fin','steel',[s*.16,0,.25+i*.085],[.07,.27,.026]);
 if(level>=5){plate('barrel-cast-shroud','body',[0,0,.58],[.40,.34,.70]);for(const s of [-1,1])plate('exposed-guide-rail','dark',[s*.225,0,.64],[.066,.15,.80]);}
 if(level>=6){for(const z of [.38,.54,.70])ring('accelerator-coil','steel',[0,0,z],.24);for(const s of [-1,1])plate('energy-conduit',energy,[s*.21,.09,.54],[.025,.035,.62]);}
 if(level>=7){plate('rear-power-breech','dark',[0,-.06,-.27],[.42,.40,.38]);plate('power-casing','accent',[0,-.07,-.28],[.35,.31,.42]);for(const s of [-1,1])plate('cast-side-armour','body',[s*.28,-.015,.32],[.18,.42,.84]);}
 if(level>=8){tube('extended-cannon-sleeve','dark',[0,0,1.02],.22,.65);for(const z of [.78,1.02,1.27])ring('segmented-barrel-collar','steel',[0,0,z],.245);for(const s of [-1,1])plate('long-accelerator-rail','accent',[s*.265,0,1.00],[.09,.22,.78]);}
 if(level>=9){tube('focusing-muzzle','dark',[0,0,1.40],.29,.21);ring('muzzle-armour-ring','body',[0,0,1.49],.285);tube('focusing-lens',energy,[0,0,1.516],.18,.025);for(let i=0;i<6;i++){const a=i*Math.PI/3;plate('muzzle-cooling-slot','steel',[Math.cos(a)*.273,Math.sin(a)*.273,1.41],[.045,.07,.15],[0,0,a]);}}
 if(level>=10){for(const s of [-1,1]){plate('heavy-cannon-cast-cheek','body',[s*.30,-.02,.76],[.23,.48,1.06]);plate('heavy-cannon-inset','dark',[s*.415,-.02,.80],[.027,.30,.65]);for(let i=0;i<5;i++)plate('cannon-heat-exchanger','steel',[s*.431,-.04,.55+i*.10],[.035,.22,.025]);plate('power-rail',energy,[s*.285,.24,.83],[.055,.027,.99]);}tube('recoil-counterweight','dark',[0,-.10,-.49],.18,.25);ring('terminal-focus-ring',energy,[0,0,1.54],.20);}
 if(fused){for(const s of [-1,1]){plate('fusion-reactor-bank','gold',[s*.16,.14,.03],[.10,.13,.40]);if(level>=4)plate('fusion-fourth-rail','gold',[0,s*.24,.68],[.13,.07,.82]);}if(level>=6){tube('nova-sub-launcher','dark',[.36,-.24,.16],.11,.52);tube('nova-loaded-warhead','gold',[.36,-.24,.43],.075,.07);const port=new THREE.Object3D();port.position.set(.36,-.24,.48);g.add(port);g.userData.novaLauncher=port;}}
 const muzzle=new THREE.Object3D();muzzle.name='Upgrade_muzzle';muzzle.position.z=level>=10?1.56:level>=9?1.54:level>=8?1.36:1;g.add(muzzle);return muzzle;
}
function sword(g,level,b,{fused=false,base=true}={}){
 const {plate,tube,ring,blade}=b,edge=fused?'violet':'light';
 if(!base){tube('gripped-hilt','dark',[0,0,-.12],.055,.34);blade('blade-volume','steel',[0,0,.61],[.24,.11,1.34]);plate('cast-crossguard','dark',[0,0,-.02],[.38,.17,.12]);plate('blade-energy-fuller',edge,[0,-.065,.57],[.05,.016,1.20]);}
 if(level>=2){plate('crossguard-armour','body',[0,0,-.01],[.51,.20,.16]);for(const s of [-1,1])plate('guard-end-cap','accent',[s*.24,0,-.01],[.10,.23,.18]);}
 if(level>=3){plate('blade-spine-rib','dark',[0,.07,.49],[.11,.08,.91]);for(const z of [.15,.44,.73])plate('spine-fastener','steel',[0,.118,z],[.045,.025,.04]);}
 if(level>=4)for(const s of [-1,1])plate('conductive-fuller',edge,[s*.105,-.084,.57],[.035,.026,1.1]);
 if(level>=5)for(const s of [-1,1])plate('replaceable-edge-armour','steel',[s*.16,0,.50],[.12,.16,.87],[0,s*.055,0]);
 if(level>=6){tube('blade-root-drive','dark',[0,0,.09],.18,.24);ring('blade-root-ring','accent',[0,0,.20],.18);plate('blade-driver-lens',edge,[0,-.19,.09],[.10,.04,.15]);}
 if(level>=7){blade('extended-piercing-tip','steel',[0,0,1.20],[.20,.12,.43],[0,0,0]);plate('tip-conductor',edge,[0,-.072,1.20],[.044,.02,.38]);}
 if(level>=8)for(const s of [-1,1]){blade('deployed-side-blade','steel',[s*.24,0,.71],[.16,.13,.97],[0,s*.14,0]);plate('side-blade-channel',edge,[s*.25,-.077,.72],[.04,.019,.87],[0,s*.14,0]);}
 if(level>=9)for(const s of [-1,1]){plate('hilt-capacitor','dark',[s*.29,0,.18],[.15,.23,.37]);plate('hilt-capacitor-case','accent',[s*.30,-.04,.20],[.12,.20,.30]);}
 if(level>=10){plate('heavy-blade-central-ridge','body',[0,.10,.76],[.23,.12,1.1]);for(const s of [-1,1]){blade('reinforced-broad-edge','steel',[s*.34,.015,.71],[.13,.19,1.04],[0,s*.11,0]);plate('terminal-edge',edge,[s*.35,-.095,.74],[.025,.016,.99],[0,s*.11,0]);}ring('pommel-counterweight','steel',[0,0,-.34],.13);}
 if(fused){for(const s of [-1,1])for(let i=0;i<2+Math.floor(level/3);i++)ring('lightning-induction-winding','violet',[0,0,.12+i*.16],.15+s*.012);}
}
function missiles(g,level,b){
 const {plate,tube}=b;const count=level>=10?6:level>=7?4:level>=4?2:1;
 plate('launcher-closed-hull','dark',[0,0,0],[level>=7?.72:.48,level>=7?.58:.41,.80]);
 for(let i=0;i<count;i++){const x=count===1?0:(i%2-.5)*.31,y=count<4?0:(Math.floor(i/2)-(Math.ceil(count/2)-1)/2)*.27;tube('launch-tube','steel',[x,y,.36],.12,.16);tube('loaded-warhead','accent',[x,y,.46],.081,.05);}
 if(level>=2){plate('rangefinder-mount','dark',[0,.27,.2],[.16,.13,.28]);tube('rangefinder-lens','light',[0,.27,.35],.045,.03);}
 if(level>=3)plate('reserve-ammunition-cassette','accent',[.31,0,-.15],[.20,.36,.60]);
 if(level>=5)plate('blast-armour','body',[0,.25,-.1],[.58,.13,.67]);
 if(level>=6)plate('powered-trunnion','steel',[0,-.28,-.2],[.35,.24,.30]);
 if(level>=8)for(const s of [-1,1])plate('hinged-launcher-cover','body',[s*.40,.04,-.10],[.14,.60,.77],[0,0,s*.08]);
 if(level>=9)for(const s of [-1,1])for(let i=0;i<4;i++)plate('exhaust-fin','steel',[s*.40,-.02,-.27+i*.10],[.12,.48,.025]);
 if(level>=10){plate('six-pack-keel','body',[0,-.40,-.1],[.90,.13,.87]);for(const s of [-1,1])plate('rack-status-strip','light',[s*.48,0,-.1],[.025,.26,.42]);}
}
export function makeDrone(level,chassis='weissritter'){
 const g=new THREE.Group();g.name='Armoured_support_drone';const b=builder(g,materials(chassis)),{plate,tube,ring}=b;
 plate('drone-cast-keel','dark',[0,-.03,0],[.45,.24,.88]);plate('drone-sensor-carapace','body',[0,.08,.02],[.42,.24,.68],[.16,0,0]);
 plate('drone-nose-cowling','accent',[0,.037,.35],[.26,.17,.29],[.17,0,0]);tube('drone-barrel','dark',[0,0,.53],.09,.40);tube('drone-bore','light',[0,0,.74],.06,.035);
 for(const side of [-1,1]){
  plate('swept-thruster-pylon','steel',[side*.26,-.01,-.16],[.38,.10,.45],[0,side*.45,0]);
  tube('vector-nacelle','dark',[side*.35,-.035,-.24],.095,.47);plate('nacelle-cowling','body',[side*.35,.053,-.18],[.22,.15,.44],[.13,side*.11,0]);
  ring('thruster-rim','steel',[side*.35,-.035,-.472],.092);tube('exhaust-core','violet',[side*.35,-.035,-.479],.052,.032);
 }
 if(level>=2){plate('tracking-camera','dark',[0,.20,.25],[.19,.13,.22]);tube('tracking-lens','light',[0,.20,.38],.055,.03);}
 if(level>=3)for(const s of [-1,1])plate('protective-slide','steel',[s*.31,0,0],[.08,.26,.64]);
 if(level>=4)for(const s of [-1,1])tube('twin-secondary-barrel','dark',[s*.18,-.02,.51],.06,.40);
 if(level>=5)plate('drone-energy-bank','accent',[0,-.18,-.14],[.46,.18,.47]);
 if(level>=6)for(const s of [-1,1])plate('vector-fin','body',[s*.42,0,-.28],[.28,.08,.40],[0,s*.3,0]);
 if(level>=7)for(let i=0;i<4;i++)plate('drone-radiator','steel',[0,.22,-.29+i*.10],[.38,.14,.025]);
 if(level>=8)for(const z of [.41,.60])ring('drone-acceleration-ring','light',[0,0,z],.19);
 if(level>=9)for(const s of [-1,1])plate('drone-composite-cheek','body',[s*.28,0,.19],[.19,.38,.70]);
 if(level>=10){tube('drone-heavy-muzzle','dark',[0,0,.85],.18,.22);ring('drone-focus-ring','steel',[0,0,.96],.18);tube('drone-focus-lens','light',[0,0,.98],.12,.025);}
 b.finish();for(const mesh of g.children)mesh.userData.ownedGeometry=true;
 const muzzle=new THREE.Object3D();muzzle.position.z=level>=10?.993:.758;g.add(muzzle);g.userData.muzzle=muzzle;
 g.userData.level=level;return g;
}
function arc(g,level,b){
 const {plate,tube,ring}=b;plate('insulated-generator','dark',[0,0,0],[.42,.38,.50]);
 for(const s of [-1,1]){tube('electrode-stem','steel',[s*.19,0,.42],.055,.73);tube('electrode-tip','violet',[s*.19,0,.81],.06,.08);}
 if(level>=2)plate('ceramic-insulator','body',[0,0,.23],[.55,.43,.12]);
 if(level>=3)for(const s of [-1,1])for(let i=0;i<3;i++)ring('copper-induction-coil','gold',[s*.19,0,.29+i*.12],.09);
 if(level>=4)for(const s of [-1,1])plate('side-capacitor','accent',[s*.34,0,-.02],[.19,.31,.43]);
 if(level>=5)for(const s of [-1,1])tube('extended-electrode','steel',[s*.19,0,1.00],.046,.35);
 if(level>=6)for(let i=0;i<4;i++)plate('generator-heat-sink','steel',[0,.25,-.16+i*.10],[.38,.10,.025]);
 if(level>=7)for(const s of [-1,1]){tube('forked-electrode','steel',[s*.40,0,.69],.04,.7);tube('fork-tip','violet',[s*.40,0,1.04],.047,.05);}
 if(level>=8)ring('resonance-ring','violet',[0,0,.72],.44);
 if(level>=9)plate('reinforced-core-casing','body',[0,-.18,-.1],[.78,.26,.63]);
 if(level>=10)for(const s of [-1,1]){tube('sixth-pole-stem','steel',[0,s*.27,.72],.05,.80);tube('sixth-pole-tip','violet',[0,s*.27,1.13],.06,.06);}
}
function shield(g,level,b,{base=true}={}){
 const {plate,tube}=b;
 if(!base){plate('shield-load-bracket','steel',[0,0,.05],[.29,.43,.28]);plate('solid-shield-core','dark',[0,0,.22],[.72,1.05,.20]);plate('cast-shield-face','body',[0,0,.35],[.65,.97,.12]);}
 if(level>=2)for(const s of [-1,1])plate('shield-rim','steel',[s*.35,0,.37],[.09,1.04,.15]);
 if(level>=3){plate('shield-keel','accent',[0,0,.44],[.13,.93,.13]);for(const y of [-.28,.28])plate('keel-fastener','steel',[0,y,.515],[.065,.06,.025]);}
 if(level>=4)for(const s of [-1,1])plate('shield-angled-cheek','body',[s*.20,0,.44],[.27,.70,.15],[0,s*.15,0]);
 if(level>=5)for(const y of [-.50,.50])plate('shield-end-cap','accent',[0,y,.37],[.65,.13,.17]);
 if(level>=6)for(const s of [-1,1]){plate('shield-capacitor-housing','dark',[s*.27,-.20,.55],[.15,.31,.17]);tube('shield-capacitor-lens','light',[s*.27,-.20,.65],.04,.035);}
 if(level>=7)for(const s of [-1,1])plate('deployable-shield-flank','body',[s*.44,0,.32],[.16,1.01,.18],[0,s*.18,0]);
 if(level>=8)for(const s of [-1,1])for(let i=0;i<4;i++)plate('shield-exhaust-slot','dark',[s*.22,.20+i*.055,.54],[.20,.026,.035]);
 if(level>=9)for(const s of [-1,1])plate('shield-energy-edge','light',[s*.49,0,.44],[.025,.90,.028]);
 if(level>=10){plate('tower-shield-crown','body',[0,.61,.33],[.70,.18,.23]);plate('tower-shield-tip','steel',[0,-.61,.33],[.46,.18,.22]);for(const s of [-1,1])plate('load-bearing-rim','dark',[s*.56,0,.31],[.10,1.22,.22]);}
}
const worldA=new THREE.Vector3(),worldB=new THREE.Vector3(),side=new THREE.Vector3(),up=new THREE.Vector3(),forward=new THREE.Vector3(),basis=new THREE.Matrix4();
function mounted(parent,name,position=[0,0,0],scale=1,rotation=[0,0,0]){const g=new THREE.Group();g.name=name;g.position.set(...position);g.scale.setScalar(scale);g.rotation.set(...rotation);parent.add(g);return g;}
function rifleFrame(r,name){
 if(r.weaponMount){const g=mounted(r.weaponMount.parent,name);g.position.copy(r.weaponMount.position);g.quaternion.copy(r.weaponMount.quaternion);g.scale.setScalar(r.weaponMount.length);return g;}
 const muzzle=r.sourceMuzzle||r.muzzle,breech=r.model.getObjectByName('Rifle_breech'),parent=muzzle.parent;
 r.model.updateWorldMatrix(true,true);breech.getWorldPosition(worldA);muzzle.getWorldPosition(worldB);parent.worldToLocal(worldA);parent.worldToLocal(worldB);forward.subVectors(worldB,worldA);const length=forward.length();forward.normalize();
 side.set(1,0,0).transformDirection(r.model.matrixWorld);side.transformDirection(basis.copy(parent.matrixWorld).invert());side.addScaledVector(forward,-side.dot(forward)).normalize();up.crossVectors(forward,side).normalize();basis.makeBasis(side,up,forward);
 const g=mounted(parent,name);g.position.copy(worldA);g.quaternion.setFromRotationMatrix(basis);g.scale.setScalar(length);r.weaponMount={parent,position:g.position.clone(),quaternion:g.quaternion.clone(),length};return g;
}
function ownedPart(r,parent,name,p,scale=1,rot=[0,0,0]){
 const factor=r.armamentScale||1,seat=r.armamentSeats.get(parent)||new THREE.Quaternion(),g=mounted(parent,name,[0,0,0],scale*factor);
 g.position.set(...p).applyQuaternion(seat).multiplyScalar(factor);g.quaternion.copy(seat).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)));r.armamentGroups.push(g);return g;
}
function finishPart(g,mats,fn){const b=builder(g,mats);fn(b);b.finish();}
export function disposeArmament(r){for(const g of r.armamentGroups||[]){g.removeFromParent();g.traverse(o=>{if(o.isMesh)o.geometry.dispose();});}r.armamentGroups=[];r.armamentSignature=null;r.bladeEdge=null;r.shieldFace=null;r.beamMuzzle=null;r.lanceMuzzle=null;r.novaLauncher=null;r.armamentLaunchers={};r.weaponArcMuzzles={};if(r.sourceMuzzle)r.muzzle=r.sourceMuzzle;}
export function updateArmament(group,actor,campaign,options={}){
 const r=group.userData;if(!r.authored&&!r.armamentRig)return;
 const state=armamentState(actor,campaign,options),signature=JSON.stringify(state);if(signature===r.armamentSignature)return;
 if(!r.sourceMuzzle)r.sourceMuzzle=r.muzzle;disposeArmament(r);r.armamentSignature=signature;r.armamentState=state;for(const part of r.nativeWeaponParts||[])part.visible=!state.weapons.length;r.model.updateWorldMatrix(true,true);
 if(!r.armamentSeats){
  r.armamentSeats=new Map();const orientation=r.model.getWorldQuaternion(new THREE.Quaternion()),nodes=new Set([r.model,...Object.values(r.armamentJoints||{})]);r.model.traverse(o=>{if(o.isBone)nodes.add(o);});
  for(const node of nodes)r.armamentSeats.set(node,node.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(orientation));
 }
 if(!r.weaponMount){const seat=rifleFrame(r,'Weapon_seat');seat.removeFromParent();}
 const mats=materials(r.chassis);if(options.environment)for(const material of Object.values(mats)){material.envMap=options.environment;material.envMapIntensity=.65;}
 const bone=name=>r.armamentJoints?.[name]||r.model.getObjectByName(name)||r.model;
 for(const w of state.weapons){
  let g;
  if(w.id==='lance'){
   const handheld=['lancer','weissritter','refractor','research'].includes(r.chassis);
   g=handheld?rifleFrame(r,'Weapon_lance'):ownedPart(r,bone('backpack'),'Weapon_lance',[-1.65,1,.22],.9);
   if(handheld)r.armamentGroups.push(g);
   finishPart(g,mats,({plate,tube,ring})=>{
    const length=1.05+w.level*.048;
    plate('lance-receiver','dark',[0,.02,.22],[.24,.23,.72]);
    plate('lance-optic','light',[0,.18,.21],[.10,.07,.23]);
    for(const side of [-1,1]){
     plate('lance-guide','steel',[side*.135,0,length*.49],[.065,.095,length]);
     plate('lance-channel','light',[side*.09,0,length*.53],[.027,.043,length*.83]);
    }
    tube('lance-nose','dark',[0,0,length],.09,.15);
    ring('lance-aperture','light',[0,0,length+.09],.085);
    for(let i=1;i<w.level;i++){
     const side=i%2?1:-1;
     plate('lance-cooling-segment',i>=6?'accent':'steel',[side*.17,.04,.24+Math.floor(i/2)*.13],[.09,.17,.075]);
    }
    const muzzle=new THREE.Object3D();muzzle.position.z=length+.10;g.add(muzzle);
    r.lanceMuzzle=muzzle;
    r.muzzle=muzzle;
   });
  }else if(w.id==='beam'||w.id==='nova'){
   const handheld=['lancer','weissritter','refractor','research'].includes(r.chassis)&&!r.lanceMuzzle&&!(w.id==='beam'&&state.weapons.some(o=>o.id==='nova'));
   if(!handheld)g=ownedPart(r,bone('backpack'),'Weapon_'+w.id,[-1.65,1.00,.22],.90,[0,0,0]);
   else{g=rifleFrame(r,'Weapon_'+w.id);r.armamentGroups.push(g);}
   finishPart(g,mats,b=>{const muzzle=gun(g,w.level,b,{fused:w.id==='nova',base:handheld});if(w.id==='nova'||!state.weapons.some(o=>o.id==='nova')){r.beamMuzzle=muzzle;if(handheld&&!r.lanceMuzzle)r.muzzle=muzzle;}if(g.userData.novaLauncher)r.novaLauncher=g.userData.novaLauncher;});
  }else if(w.id==='blade'||w.id==='storm'){
   const hasShield=state.intercept||Math.max(state.equipment.armor||0,state.mods.plating||0,(state.items.shield||0)*2)>0;
   if(['bulwark','breaker'].includes(r.chassis)){g=rifleFrame(r,'Weapon_'+w.id);r.armamentGroups.push(g);}else g=ownedPart(r,bone('forearmL'),'Weapon_'+w.id,hasShield?[1.72,.20,.02]:[.34,.20,.02],1.15,[Math.PI/2,0,0]);
   finishPart(g,mats,b=>sword(g,w.level,b,{fused:w.id==='storm',base:['bulwark','breaker'].includes(r.chassis)}));if(w.id==='storm'){const tip=new THREE.Object3D();tip.position.z=w.level>=7?1.40:1.0;g.add(tip);r.weaponArcMuzzles.storm=tip;}
   if(hasShield&&!['bulwark','breaker'].includes(r.chassis)){const dock=ownedPart(r,bone('forearmL'),'Upgrade_blade_dock',[1.72,.20,.02],1.15,[Math.PI/2,0,0]);finishPart(dock,mats,({plate})=>{plate('offset-blade-carrier','steel',[-.32,.02,0],[.72,.12,.16]);plate('blade-dock-lock','dark',[-.06,.02,0],[.15,.18,.22]);});}
   const root=new THREE.Object3D(),tip=new THREE.Object3D();root.position.set(0,-.12,.22);tip.position.set(0,-.12,w.level>=7?1.40:1.05);g.add(root,tip);r.bladeEdge={root,tip};
  }else if(w.id==='missile'){
   for(const sign of w.level>=6?[-1,1]:[-1]){g=ownedPart(r,bone('backpack'),'Weapon_missile'+sign,[sign*1.75,1.15,.20],1.0);finishPart(g,mats,b=>missiles(g,w.level,b));const count=w.level>=10?6:w.level>=7?4:w.level>=4?2:1,port=new THREE.Object3D();port.position.set(count===1?0:-.155,count<4?0:-(Math.ceil(count/2)-1)*.135,.50);g.add(port);r.armamentLaunchers[sign<0?'R':'L']=port;}
  }else if(w.id==='arc'){
   g=ownedPart(r,bone('backpack'),'Weapon_arc',[0,.88,.10],.85,[-Math.PI/2,0,0]);finishPart(g,mats,b=>arc(g,w.level,b));const tip=new THREE.Object3D();tip.position.set(.19,0,w.level>=5?1.18:.85);g.add(tip);r.weaponArcMuzzles.arc=tip;
  }else if(w.id==='drone'){
   g=ownedPart(r,bone('backpack'),'Weapon_drone_dock',[0,0,-.48],1);finishPart(g,mats,({plate})=>{plate('drone-docking-platform','dark',[0,0,0],[.85,.28,.44]);for(let i=0;i<w.level;i++)plate('docking-power-cell','green',[-.35+i*.078,0,-.24],[.045,.13,.04]);});
  }
 }
 const defense=Math.max(state.equipment.armor||0,state.mods.plating||0,(state.items.shield||0)*2,['bulwark','breaker'].includes(r.chassis)||state.researchShield?1:0);
 if(defense){const heavy=['bulwark','breaker'].includes(r.chassis);const g=ownedPart(r,bone(heavy?'shieldL':'forearmL'),'Upgrade_shield',heavy?[.24,.0,.12]:[.42,.05,0],heavy?1.85:1.0,[0,heavy?0:Math.PI/2,0]);finishPart(g,mats,b=>shield(g,Math.min(10,defense),b,{base:heavy}));const face=new THREE.Object3D();face.position.z=.72;g.add(face);r.shieldFace=face;}
 if(state.intercept){
  const heavy=['bulwark','breaker'].includes(r.chassis);
  const g=ownedPart(r,bone(heavy?'shieldL':'forearmL'),'Weapon_intercept',heavy?[.48,.16,.63]:[.40,-.05,.27],heavy?1.3:.90,[0,heavy?0:Math.PI/2,0]);
  finishPart(g,mats,({plate,tube})=>{
   plate('intercept-shell','dark',[0,0,0],[.74,1.07,.22]);
   for(const side of [-1,1])plate('intercept-vanes','steel',[side*.25,0,.14],[.25,.86,.13],[0,side*.17,side*.07]);
   tube('intercept-emitter','light',[0,.07,.19],.15,.12);
  });
  const face=new THREE.Object3D();face.position.z=.30;g.add(face);r.shieldFace=face;
 }
 // Each equipment and module level has its own visible component, so a capped
 // shield never hides a subsequent armour, cooling or targeting upgrade.
 for(const [id,level]of Object.entries(state.equipment))if(level){const g=ownedPart(r,bone(id==='attack'?'head':id==='armor'?'spine':'waist'),'Equipment_'+id,id==='attack'?[.34,.39,.29]:id==='armor'?[0,.1,.37]:[.65,-.15,-.10],1);finishPart(g,mats,({plate,tube})=>{
  if(id==='attack'){plate('fire-control-housing','dark',[0,0,0],[.32,.16,.27]);for(let i=0;i<level;i++)tube('optical-sensor-array','light',[(i%4-1.5)*.071,Math.floor(i/4)*.09,.16],.025,.05);}
  else if(id==='armor'){for(const s of [-1,1]){plate('chest-armour-carrier','dark',[s*.39,0,0],[.55,.65,.13]);for(let i=0;i<level;i++)plate('overlapping-armour-lamella','body',[s*.39,.27-i*.071,.1+i*.005],[.51,.10,.09],[0,s*.09,0]);}}
  else{plate('repair-tank-cradle','dark',[0,0,0],[.40,.35,.30]);for(let i=0;i<level;i++){tube('repair-fluid-cartridge','green',[(i%4-1.5)*.10,Math.floor(i/4)*.20,.11],.04,.19);}}
 });}
 const modulePlacement={power:['backpack',[0,-.35,-.65]],cooling:['backpack',[.67,0,-.58]],stride:['ankleR',[0,0,-.12]],magnet:['head',[-.33,.30,-.03]],plating:['clavicleL',[.2,.06,.02]],vitality:['waist',[-.55,0,-.18]]};
 for(const [id,level]of Object.entries(state.mods))if(level){const [joint,p]=modulePlacement[id];for(const jointName of id==='stride'?['ankleR','ankleL']:[joint]){const g=ownedPart(r,bone(jointName),'Module_'+id+(id==='stride'?'_'+jointName:''),p,.75);finishPart(g,mats,({plate,tube,ring,column})=>{
  plate('module-socket','dark',[0,0,0],[.40,.24,.25]);
  if(id==='magnet'){column('antenna-stem','steel',[0,.27,.08],.035,.55);for(let i=0;i<level;i++)plate('antenna-director','light',[0,.08+i*.045,.08],[.34-i*.014,.02,.025]);}
  else if(id==='stride'){for(let i=0;i<level;i++)plate('vector-actuator-segment','steel',[0,i*.037,.15],[.31,.028,.09]);tube('vector-vernier','light',[0,-.1,-.08],.09,.15);}
  else if(id==='plating'){for(let i=0;i<level;i++)plate('shoulder-laminate','body',[0,.10+i*.025,i*.027],[.49,.065,.35]);}
  else if(id==='cooling'){for(let i=0;i<level;i++)plate('liquid-cooling-fin','steel',[i*.045-.20,0,-.16],[.025,.42,.29]);}
  else{for(let i=0;i<level;i++){const x=(i%5-2)*.09,y=Math.floor(i/5)*.15;tube(id==='power'?'reactor-capacitor':'reserve-heart-cell',id==='power'?'gold':'green',[x,y,-.17],.034,.19);}}
 });}}
 for(const [id,level]of Object.entries(state.items))if(level){const left=['leech','magnet','shield'].includes(id),g=ownedPart(r,bone('hip_rear'+(left?'L':'R')),'Item_'+id,[left?.25:-.25,.04,-.24-['life','leech','magnet','reactor','salvage','shield','thruster'].indexOf(id)*.065],.68);finishPart(g,mats,({plate,tube})=>{
  plate('equipment-belt-dock','dark',[0,0,0],[.36,.13,.18]);for(let i=0;i<level;i++)if(id==='thruster'){tube('auxiliary-thruster','steel',[(i-(level-1)/2)*.13,0,-.14],.055,.23);tube('thruster-nozzle','light',[(i-(level-1)/2)*.13,0,-.27],.038,.03);}else plate(id+'-cartridge',id==='life'?'gold':id==='shield'?'light':'green',[(i-(level-1)/2)*.11,0,-.10],[.065,.18,.13]);
 });}
 r.handWeaponBounds=r.armamentGroups.filter(g=>g.parent===r.weaponMount?.parent).map(g=>{const bounds=new THREE.Box3();g.traverse(o=>{if(o.isMesh){o.geometry.computeBoundingBox();bounds.union(o.geometry.boundingBox);}});return {g,bounds};});
 group.userData.armamentRevision=ARMAMENT_REVISION;group.userData.armamentTriangles=r.armamentGroups.reduce((n,g)=>n+(g.userData.triangles||0),0);
}
