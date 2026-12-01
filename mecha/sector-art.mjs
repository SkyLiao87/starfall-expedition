import * as THREE from './vendor/three.module.js';
import {NATIVE_BY_ID} from './sectors.mjs';
import {bossGateWalk} from './arrival-fx.mjs?v=duo-relay-1';

const P=Math.PI;
const up=new THREE.Vector3(0,1,0);
function joint(parent,x,y,z){
 const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g;
}
function link(view,parent,mat,a,b,r){
 const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),axis=end.clone().sub(start);
 const piece=view.mesh(view.geo.cylinder,mat,parent,start.lerp(end,.5).toArray(),[r,axis.length(),r]);
 piece.quaternion.setFromUnitVectors(up,axis.normalize());return piece;
}

export function buildLairBoss(v,g,rig){
 const m=v.mat,geo=v.geo;
 const mesh=(p,key,mat,at,scale,rot)=>{const o=v.mesh(geo[key],mat,p,at,scale);if(rot)o.rotation.set(...rot);return o;};
 const plate=(p,mat,at,size,rot)=>v.plate(p,mat,at,size,rot);
 const part=(key,mat,at,size,rot)=>mesh(g,key,mat,at,size,rot);
 if(rig.kind==='prism'){
  part('octa',m.navy,[0,4.72,0],[5.45,2.05,3.05]);
  part('cylinder',m.steel,[0,5.25,0],[4.3,.65,2.42]);
  rig.shoulders=[];
  rig.beamPorts=[];
  const feet=[];
  for(const sign of [-1,1]){
   const shoulder=joint(g,sign*2.45,5.55,.35);
   rig.shoulders.push({shoulder,sign});
   plate(shoulder,m.ivory,[0,0,0],[4.65,.82,4.5],[.06,sign*.10,sign*-.115]);
   plate(shoulder,m.orbit,[sign*1.13,-.51,.47],[2.17,.48,3.85],[0,sign*.21,sign*-.16]);
   plate(shoulder,m.steel,[sign*.99,.41,-.60],[1.24,.15,2.75],[0,sign*.10,sign*-.10]);
   mesh(shoulder,'box',m.aqua,[sign*.95,.38,.95],[1.38,.12,.24]);
   mesh(shoulder,'octa',m.aqua,[sign*.30,1.08,-1.43],[.61,1.33,.40],[.11,0,sign*-.18]);
   const port=mesh(shoulder,'octa',m.aqua,[sign*2.03,-.15,2.22],[.42,.46,.57]);
   port.visible=false;rig.beamPorts.push(port);
   for(const z of [-1,1]){
    const leg=joint(g,sign*2.92,4.93,z*1.49);
    leg.userData.plant=[leg.position.y,leg.position.z];
    rig.legs.push(leg);
    mesh(leg,'sphere',m.steel,[0,0,0],[.68,.64,.62]);
    link(v,leg,m.navy,[0,0,0],[sign*.77,-2.03,z*.38],.38);
    link(v,leg,m.ivory,[sign*.16,-.33,.2],[sign*.84,-2.11,z*.43+.2],.31);
    mesh(leg,'sphere',m.steel,[sign*.8,-2.1,z*.4],[.46,.45,.46]);
    link(v,leg,m.ivory,[sign*.78,-2.1,z*.4],[sign*1.22,-4.48,z*.8],.27);
    link(v,leg,m.navy,[sign*.51,-2.45,z*.43],[sign*.9,-4.49,z*.75],.13);
    feet.push(plate(leg,m.navy,[sign*1.23,-4.65,z*.88],[.96,.36,1.14]));
   }
  }
  part('cylinder',m.navy,[0,4.92,2.47],[1.16,.68,1.16],[P/2,0,0]);
  part('torus',m.steel,[0,4.92,2.88],[.97,.97,.97]);
  const lowerLens=part('sphere',m.aqua,[0,4.92,2.91],[.72,.72,.34]);
  part('octa',m.aqua,[0,7.2,-1.05],[.65,2.42,.52]);
  rig.lens=joint(g,0,8.04,.45);
  rig.lensShutters=[];
  for(const sign of [-1,1]){
   const shutter=joint(rig.lens,0,0,0);
   rig.lensShutters.push({shutter,sign});
   mesh(shutter,'escortArc',m.ivory,[0,0,0],[1.89,1.89,2.85],[0,0,sign<0?-.81:2.33]);
   mesh(shutter,'escortArc',m.steel,[0,0,.04],[1.72,1.72,1.72],[0,0,sign<0?-.81:2.33]);
   link(v,shutter,m.steel,[sign*1.76,0,0],[sign*.75,0,0],.15);
  }
  rig.core=mesh(rig.lens,'sphere',m.white,[0,0,0],[.8,.8,.8]);
  rig.breakParts=[
   {node:rig.lens},rig.shoulders.map(({shoulder,sign})=>({node:shoulder,offset:[sign*.30,1.45,-1.48]})),
   {node:lowerLens,offset:[0,-.42,.50]},[feet[1],feet[3]].map(node=>({node})),
  ];
  rig.height=10.1;
 }else if(rig.kind==='rail'){
  rig.treads=[];
  plate(g,m.navy,[0,1.75,-.25],[6.1,2.0,8.9]);
  const drive=joint(g,0,2.27,2.17);
  plate(drive,m.gold,[0,0,0],[5.65,.8,5.5],[.28,0,0]);
  const jawCaps=[];
  plate(g,m.steel,[0,1.37,4.08],[5.8,.52,2.35],[.22,0,0]);
  plate(g,m.gold,[0,3.14,-1.95],[4.98,1.55,4.05]);
  rig.driveLamp=mesh(drive,'cylinder',m.hot,[0,.26,2.50],[.57,.21,.57],[P/2,0,0]);
  rig.crashLamp=mesh(drive,'cylinder',m.aqua,[0,.30,2.53],[.72,.23,.72],[P/2,0,0]);
  for(const sign of [-1,1]){
   const tread=joint(g,0,0,0),hubs=[];
   rig.treads.push({tread,hubs,sign});
   plate(g,m.black,[sign*3.24,1.07,-.19],[1.65,1.85,8.95]);
   plate(g,m.gold,[sign*3.23,2.25,-.2],[1.91,.71,8.95]);
   for(let i=0;i<7;i++){
    const z=3.35-i*1.18;
    const hub=joint(tread,sign*4.06,1.08,z);hubs.push(hub);
    mesh(hub,'cylinder',m.steel,[0,0,0],[.48,.29,.48],[0,0,P/2]);
    mesh(hub,'cylinder',m.rust,[sign*.19,0,0],[.31,.18,.31],[0,0,P/2]);
    if(i===0||i===3||i===6)mesh(hub,'box',m.gold,[sign*.30,.17,0],[.12,.22,.09]);
    part('box',m.navy,[sign*3.25,1.97,z],[1.66,.13,.27]);
   }
   part('box',m.hot,[sign*3.29,2.33,4.42],[.65,.19,.11]);
   const jaw=joint(g,sign*1.97,3.55,.65);rig.arms.push(jaw);
   mesh(jaw,'sphere',m.steel,[0,0,0],[.67,.64,.67]);
   link(v,jaw,m.steel,[0,0,0],[sign*.76,1.58,1.62],.34);
   link(v,jaw,m.gold,[sign*.25,.54,.51],[sign*.88,1.84,1.93],.51);
   jawCaps.push(plate(jaw,m.gold,[sign*.82,2.23,2.74],[1.15,.71,2.75],[-.31,0,sign*.18]));
   plate(jaw,m.navy,[sign*.77,2.08,3.78],[.95,.50,.83],[.28,0,0]);
   for(let i=0;i<3;i++)mesh(jaw,'octa',m.steel,[sign*.82,1.96,2.24+i*.55],[.23,.44,.25]);
  }
  const wheel=joint(g,0,4.23,-3.32);rig.flywheel=wheel;
  mesh(wheel,'torus',m.gold,[0,0,0],[2.23,2.23,3.8],[0,P/2,0]);
  mesh(wheel,'cylinder',m.steel,[0,0,0],[.55,1.4,.55],[0,0,P/2]);
  for(let i=0;i<8;i++){
   const a=i*P/4;
   link(v,wheel,m.steel,[0,0,0],[0,Math.sin(a)*2.12,Math.cos(a)*2.12],.17);
  }
  rig.breakParts=[
   {node:wheel,offset:[0,2.16,0]},jawCaps.map(node=>({node,offset:[0,.01,-1.39]})),
   {node:drive,offset:[0,.26,1.28]},rig.treads.map(({hubs})=>({node:hubs[1]})),
  ];
  rig.height=6.75;
 }else{
  rig.petals=[];
  part('sphere',m.jade,[0,4.1,0],[2.04,3.0,1.58]);
  const sac=part('sphere',m.pollen,[0,4.03,.85],[1.46,2.08,1.09]);
  part('octa',m.ivory,[0,6.46,.78],[1.12,1.82,.78]);
  const crown=part('octa',m.pollen,[0,8.22,.70],[.50,1.05,.48]);
  const lowerShell=part('octa',m.jade,[0,1.76,.2],[.85,1.40,.78]);
  for(const side of [-1,1]){
   for(let i=0;i<3;i++){
    const y=2.95+i*.87;
    part('torus',i===1?m.copper:m.ivory,[0,y,.15],[1.73+i*.13,1.48,1.46],[P/2,side*.14,side*.18]);
   }
   const arm=joint(g,side*1.68,5.68,.32);rig.arms.push(arm);
   mesh(arm,'sphere',m.copper,[0,0,0],[.61,.60,.61]);
   link(v,arm,m.ivory,[0,0,0],[side*1.45,-.11,1.22],.41);
   link(v,arm,m.copper,[side*.13,-.37,0],[side*1.45,-.44,1.28],.18);
   mesh(arm,'sphere',m.jade,[side*1.5,-.19,1.24],[.52,.52,.52]);
   mesh(arm,'sweptWing',m.ivory,[side*2.09,-1.55,1.2],[side*2.1,3.15,.58],[.28,0,side*.53]);
   mesh(arm,'sweptWing',m.pollen,[side*2.15,-1.9,1.22],[side*1.57,2.24,.35],[.28,0,side*.56]);
   for(const aft of [false,true]){
    const petal=joint(g,side*.84,aft?6.51:6.04,aft?-1.08:.25);
    const rest=side*(aft?-1.02:-.36);
    petal.rotation.set(aft?-.56:.16,side*(aft?.15:.32),rest);
    const size=[side*(aft?2.5:3.9),aft?4.33:3.21,.72],at=[side*(aft?1.08:1.92),aft?1.31:.73,0];
    mesh(petal,'sweptWing',m.ivory,at,size);
    mesh(petal,'sweptWing',m.jade,[at[0],at[1]-.28,at[2]+.18],[size[0]*.87,size[1]*.82,.53]);
    rig.petals.push({petal,side,rest});
   }
  }
  rig.breakParts=[
   {node:crown},[rig.petals[0],rig.petals[2]].map(({petal,side})=>({node:petal,offset:[side*1.2,.6,.15]})),
   {node:sac},{node:lowerShell},
  ];
  rig.height=10.15;
 }
}

export function animateLairBoss(model,enemy,time,simulationTime,motion,reducedMotion){
 const rig=model.userData,{move,warning,release,age,wind,strike,rest,ultimateRest,handoff,ready,rushProgress,beat}=motion;
 const peak=warning?.bossUltimate?wind*wind:0;
 const stepTime=reducedMotion?simulationTime:time;
 const entering=enemy.arrival?.style==='gate'&&simulationTime<enemy.arrival.end;
 const gait=entering?bossGateWalk(enemy.arrival,simulationTime):null;
 if(rig.kind==='prism'){
  const overload=move==='lens',shot=move==='bossShot',charging=move==='refraction'||overload,scanning=move==='scan';
  const brace=wind*.65+strike*.75+rest*.35+handoff*.36+ready*.23;
  rig.lens.rotation.y=charging||shot?0:scanning?(beat%2?1:-1)*(.25+.38*wind-.42*strike):Math.sin(stepTime*.57)*.27;
  rig.lens.rotation.x=overload?-.26*wind+.17*strike+.09*ultimateRest:scanning?-.18*wind+.20*strike:shot?-.08*wind+.17*strike:0;
  rig.core.scale.setScalar(enemy.exposedTime>0?1.18:.8+wind*(charging?.38:.14)+strike*.18+peak*.28);
  rig.shoulders.forEach(({shoulder,sign})=>{
   shoulder.rotation.set((overload?-.30:.14)*wind-.20*strike,sign*(scanning?.41:.24)*brace,
    sign*(.13*wind+.41*peak+.07*ready));
   shoulder.position.z=.35-(charging?.46:.24)*strike-.16*peak-.18*ultimateRest;
  });
  rig.beamPorts.forEach(port=>{
   port.visible=charging&&!!(warning||release);
   const power=.26+wind*.43+strike*.48;port.scale.set(power,power,power*1.25);
  });
  model.rotation.x+=.08*wind-(scanning?.06:.12)*strike+.10*handoff;
  for(const {shutter,sign} of rig.lensShutters){
   shutter.position.x=sign*((enemy.prismCounter?.86:enemy.exposedTime>0?.48:.14*wind+.72*peak+.14*ready)+.18*ultimateRest);
  }
  const walk=Math.min(1,Math.hypot(enemy.moveX||0,enemy.moveZ||0));
  rig.legs.forEach((leg,i)=>{
   const [y,z]=leg.userData.plant;
   if(!gait){
    const stride=Math.sin(stepTime*5.4+(i===0||i===3?0:P))*walk;
    leg.position.y=y+.32*Math.max(0,stride)-.045*brace;
    leg.position.z=z+.63*stride+Math.sign(z)*(.29*brace+.30*peak);
    leg.rotation.x=-.11*stride-Math.sign(z)*(.08*brace+.07*peak);
    leg.rotation.z=Math.sign(leg.position.x)*.08*brace;
    return;
   }
   const phase=(gait.walk*2+(i===0||i===3?0:.5))%1;
   const swing=Math.max(0,(phase-.56)/.44);
   const step=phase<.56?1-2*phase/.56:-Math.cos(swing*P);
   const lift=Math.sin(swing*P);
   leg.position.y=y+.82*lift*gait.weight;
   leg.position.z=z+(step*1.06+.18*lift)*gait.weight;
   leg.rotation.x=(-step*.15-.20*lift)*gait.weight;
   leg.rotation.z=0;
  });
 }else if(rig.kind==='rail'){
  const stalled=enemy.exposedTime>0;
  const railWindup=warning?.rushLength!=null?wind:0;
  const overload=move==='overdrive',slam=move==='railSlam',jaws=move==='clamp'||move==='bossStrike'||overload||slam;
  const coasting=THREE.MathUtils.smoothstep(rushProgress,.60,1);
  const braking=release?.type==='railRushFx'?Math.exp(-7*age)*(reducedMotion?1:Math.cos(15*age)):0;
  const compression=coasting*.88+braking;
  rig.driveLamp.visible=!stalled;
  rig.crashLamp.visible=stalled;
  rig.driveLamp.scale.set(.57*(1+railWindup*.43),.21,.57*(1+railWindup*.43));
  rig.flywheel.rotation.x=stalled?0:stepTime*1.65+peak*3.6+railWindup*railWindup*8+(enemy.rush?.elapsed||0)*28;
  const previous=rig.trackPosition;
  const travel=previous?Math.hypot(enemy.x-previous.x,enemy.z-previous.z):0;
  rig.trackPosition={x:enemy.x,z:enemy.z};
  rig.trackTurn=gait?THREE.MathUtils.smoothstep(gait.walk,0,1)*20
   :(rig.trackTurn||0)+travel*2.0;
  for(const {tread,hubs,sign} of rig.treads){
   tread.position.y=gait?Math.sin(gait.walk*P*6)*.085*sign*gait.weight:.07*compression;
   for(const hub of hubs)hub.rotation.x=rig.trackTurn;
  }
  model.rotation.x+=(stalled?.048:0)-.085*railWindup+(enemy.rush?.028:0)+.22*compression+(jaws?.12*strike:0)+.09*handoff;
  rig.arms.forEach((arm,i)=>{
   const side=i?1:-1;
   arm.rotation.x=stalled?.45+.22*braking:-.07+(jaws?(slam?-.56:overload?-.64:-.40)*wind+(slam?.69:.43)*strike:.41*railWindup)
    +(enemy.rush?.27:0)+.12*compression-.10*ready+.17*ultimateRest;
   arm.rotation.y=side*(jaws?(overload?.52:.36)*wind-.39*strike-.18*rest:0);
   arm.rotation.z=side*(stalled?.20:.11+.13*handoff+(jaws?(overload?.32:.18)*wind:0));
  });
 }else{
  const hatch=move==='hatch',spore=move==='spore';
  model.position.y+=.35+Math.sin(stepTime*1.36)*.24+peak*.55+(hatch?.48*wind:-.17*wind);
  rig.petals.forEach(({petal,side,rest:angle},i)=>{
   petal.rotation.z=angle-side*(Math.sin(stepTime*1.3+i*.32)*.09+(spore?-.25:.36)*wind+.29*peak+(hatch?-.16:.21)*strike);
   petal.rotation.y=side*(hatch?.23*wind:spore?-.24*wind:.18*strike);
  });
  rig.arms.forEach((arm,i)=>{arm.rotation.x=Math.sin(stepTime*1.2+i)*.15+(hatch?-.33:.38)*wind+.25*strike;});
 }
}

export function makeNativeEnemy(v,id){
 const g=new THREE.Group(),m=v.mat,geo=v.geo,{biome,role}=NATIVE_BY_ID[id];
 const legs=[];g.userData={legs,type:role};
 const color=[m.rust,m.deepSea,m.orbit,m.furnace,m.ivory,m.gold,m.jade][biome];
 const light=[m.hot,m.aqua,m.violet,m.hot,m.aqua,m.hot,m.pollen][biome];
 const add=(k,mat,p,s,rot,parent=g)=>{const o=v.mesh(geo[k],mat,parent,p,s);if(rot)o.rotation.set(...rot);return o;};
 if(role==='ranged'){
  add('sphere',color,[0,1.2,0],[.88,.43,.91]);
  add('cylinder',m.navy,[0,1.07,.34],[.39,.73,.39],[P/2,0,0]);
  add('sphere',light,[0,1.13,.75],[.27,.23,.25]);
  for(const side of [-1,1]){
   if(biome===1)add('sweptWing',color,[side*.89,1.23,-.24],[side*1.22,.69,.27],[P/2,0,side*.46]);
   else if(biome===2)add('escortArc',light,[side*.43,1.28,0],[.83,.83,.87],[P/2,0,side*P/2]);
   else add('octa',light,[side*.55,1.49,-.19],[.25,.81,.35],[0,0,-side*.23]);
  }
 }else if(role==='tank'){
  add(biome===3?'sphere':'armor',color,[0,1.06,-.11],[1.18,biome===3?.62:1.17,1.24]);
  add('armor',m.navy,[0,.63,.91],[1.35,.81,.7],[-.22,0,0]);
  add('box',light,[0,.82,1.26],[.78,.17,.11]);
  for(const side of [-1,1]){
   if(biome===5){add('armor',m.navy,[side*.86,.49,-.11],[.69,.83,1.9]);add('cylinder',m.steel,[side*1.2,.47,.4],[.24,.2,.24],[0,0,P/2]);}
   else{
    for(const z of [-.50,.36]){
     const leg=joint(g,side*.64,.6,z);legs.push(leg);
     add('armor',m.rust,[side*.36,-.14,0],[.79,.26,.42],[0,0,-side*.19],leg);
    }
    add('octa',light,[side*.53,1.45,-.26],[.24,.41,.27]);
   }
  }
 }else{
  add('sphere',color,[0,1.15,0],[.54,.74,.51]);
  add('octa',light,[0,1.4,.44],[.37,.42,.26]);
  for(const side of [-1,1]){
   const leg=joint(g,side*.36,.88,0);legs.push(leg);
   add('armor',m.navy,[side*.12,-.39,-.06],[.32,.82,.34],[0,0,side*.24],leg);
   add('sweptWing',biome===6?m.ivory:color,[side*.72,1.06,.28],[side*.69,1.03,.24],[.24,0,side*.36]);
  }
 }
 return g;
}
