import {intersectArmorSurface} from './armor-surface.mjs';
import * as THREE from './vendor/three.module.js';
import {defeatProfile,DEFEAT_LOOKS} from './defeat-feedback.mjs';

// Skill effects use simulation age, never wall time or gameplay randomness.
const UP = new THREE.Vector3(0, 1, 0), FORWARD = new THREE.Vector3(0, 0, 1);
const clamp = v => Math.max(0, Math.min(1, v));
export const COMBAT_FX_REVISION = 'impact-fx-v22';
export const isCombatFx = e => e.frameShot || ['weaponMuzzle','weaponSlash','shieldContact','armorArc','missileWake','missileBlast','frameCharge','frameGuard','frameSlash','frameMuzzle','frameImpact','frameBlock'].includes(e.type);

// Ownership is a shape/material channel, independent of weapon or biome colors.
export function createHostileProjectile(geo){
  const g=new THREE.Group();g.userData.hostileProjectile=true;
  const rim=new THREE.MeshBasicMaterial({color:'#260910',side:THREE.BackSide,toneMapped:false,transparent:true,depthWrite:false});
  const red=new THREE.MeshBasicMaterial({color:'#ff3158',toneMapped:false,transparent:true,depthWrite:false});
  const add=(shape,mat,scale,z=0,owned=false)=>{const o=new THREE.Mesh(shape,mat);o.scale.set(...scale);o.position.z=z;o.castShadow=false;o.receiveShadow=false;o.renderOrder=mat===rim?74:75;o.userData.ownedMaterial=owned;g.add(o);return o;};
  add(geo.octa,rim,[.34,.23,.52],0,true);
  add(geo.octa,red,[.25,.17,.43],0,true);
  add(geo.box,red,[.15,.10,.20],-.66);
  add(geo.box,red,[.10,.08,.15],-.98);
  return g;
}
export function updateHostileProjectile(g,b,ground){
  g.position.set(b.x,ground(b.x,b.z)+(b.y??1),b.z);
  g.rotation.y=Math.atan2(b.vx??0,b.vz??0);
  g.scale.setScalar((b.size||.25)/.25);
}

const HUNT_SEGMENTS=8;
export function createHuntArc(geometry,material){
  const bolt=new THREE.InstancedMesh(geometry,material,HUNT_SEGMENTS+2);
  bolt.instanceMatrix.setUsage(THREE.DynamicDrawUsage);bolt.frustumCulled=false;bolt.renderOrder=72;
  bolt.userData.ownedMaterial=true;
  bolt.userData.stroke={pose:new THREE.Object3D(),previous:new THREE.Vector3(),point:new THREE.Vector3(),direction:new THREE.Vector3()};
  return bolt;
}

export function updateHuntArc(bolt,start,end,event,reducedMotion=false){
  const {pose,previous,point,direction}=bolt.userData.stroke;
  const dx=end.x-start.x,dy=end.y-start.y,dz=end.z-start.z,flat=Math.hypot(dx,dz),length=Math.hypot(flat,dy);
  bolt.count=length>.001?HUNT_SEGMENTS+2:0;
  if(!bolt.count)return;
  const nx=flat>.001?dz/flat:1,nz=flat>.001?-dx/flat:0;
  const ratio=clamp(event.life/event.maxLife),age=event.maxLife-event.life;
  const phase=event.id*.73+(reducedMotion?0:age*31);
  const span=Math.min(.37,length*.075),width=.05+ratio*.043;
  const segment=(index,from,to,radius)=>{
    direction.subVectors(to,from);const distance=direction.length();
    pose.position.copy(from).add(to).multiplyScalar(.5);
    pose.quaternion.setFromUnitVectors(UP,direction.normalize());
    pose.scale.set(radius,distance,radius);pose.updateMatrix();bolt.setMatrixAt(index,pose.matrix);
  };
  previous.copy(start);
  let branch=HUNT_SEGMENTS;
  for(let i=1;i<=HUNT_SEGMENTS;i++){
    const t=i/HUNT_SEGMENTS,shape=4*t*(1-t);
    const bend=span*shape*(i%2?1:-1)*(.70+.25*Math.sin(phase+i*2));
    point.set(start.x+dx*t+nx*bend,start.y+dy*t+span*shape*.28*Math.sin(phase+i*3),start.z+dz*t+nz*bend);
    segment(i-1,previous,point,width);
    if(i===3||i===6){
      const sign=i===3?-1:1;
      previous.set(point.x+dx*.13+nx*span*sign,point.y+dy*.13+span*.31,point.z+dz*.13+nz*span*sign);
      segment(branch++,point,previous,width*.43);
    }
    previous.copy(point);
  }
  bolt.instanceMatrix.needsUpdate=true;
  bolt.material.opacity=.87*Math.sqrt(ratio);
}

export function createEscortShield(geometry,color){
  const group=new THREE.Group();
  const material=new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false});
  const rails=new THREE.InstancedMesh(geometry,material,4),pose=new THREE.Object3D();
  for(let i=0;i<4;i++){
    const upper=i>=2,angle=(i%2)*Math.PI+(upper?.70:.92);
    pose.position.y=upper?2.56:.84;
    pose.rotation.set(-Math.PI/2,0,angle);
    pose.scale.setScalar(upper?1.85:1.58);pose.updateMatrix();rails.setMatrixAt(i,pose.matrix);
  }
  rails.instanceMatrix.needsUpdate=true;rails.renderOrder=71;rails.userData.ownedMaterial=true;
  group.add(rails);group.userData.escortShield=rails;
  const transferMat=new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false});
  const packet=new THREE.Mesh(geometry,transferMat);
  packet.visible=false;packet.renderOrder=69;packet.userData.ownedMaterial=true;
  group.add(packet);
  group.userData.transfer=packet;
  group.userData.transferOrigin=new THREE.Vector3();
  return group;
}

export function updateEscortShield(group,event,actor,model,reducedMotion=false,emitter=null){
  group.visible=!!(model&&actor&&!actor.down&&actor.hp>0&&actor.shield>0&&actor.shieldTime>0&&actor.shieldTime<=event.life+.055);
  if(!group.visible)return;
  const age=event.maxLife-event.life,deploy=clamp(age/.14);
  const flash=actor.hitReact?.shielded&&!reducedMotion?.22*Math.exp(-actor.hitReact.elapsed*20):0;
  group.position.copy(model.position);group.rotation.y=actor.yaw||0;
  group.scale.setScalar(reducedMotion?1:.86+.14*deploy);
  const opacity=.28+.43*clamp(actor.shield/event.shieldStrength);
  group.userData.escortShield.material.opacity=Math.min(.84,opacity+flash)*Math.min(1,event.life/.24)*(.70+.30*deploy);
  const packet=group.userData.transfer,travel=clamp(age/.32);
  packet.visible=!!(emitter&&emitter!==model&&travel<1&&!reducedMotion);
  if(packet.visible){
    group.updateWorldMatrix(true,false);
    const start=group.worldToLocal(emitter.getWorldPosition(group.userData.transferOrigin));
    packet.position.copy(start).multiplyScalar((1-travel)**1.4);
    packet.position.y+=1.18+Math.sin(Math.PI*travel)*.82;
    packet.rotation.set(-Math.PI/2,0,travel*4);
    packet.scale.setScalar(.62+travel*.58);
    packet.material.opacity=.86*Math.min(1,(1-travel)*4);
  }
}

// Target-side effects share meshes across weapons. Every fragment in a batch is one instance.
export function createContactBurst(geo,glowTexture) {
  const group=new THREE.Group(),d=group.userData;
  function batch(shape,count,order) {
    const mat=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false});
    const mesh=new THREE.InstancedMesh(shape,mat,count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.userData.ownedMaterial=true;mesh.frustumCulled=false;mesh.renderOrder=order;
    group.add(mesh);return mesh;
  }
  d.sparks=batch(geo.octa,18,70);
  d.fire=batch(glowTexture?geo.plane:geo.sphere,7,69);
  if(glowTexture){
    // Soft, shaded lobes give the short burst volume, including against a bright floor.
    d.fire.material.map=glowTexture;
    d.fire.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 p = vMapUv * 2.0 - 1.0;
        float r2 = dot(p, p);
        float edge = 1.0 - smoothstep(0.40, 1.0, r2);
        if (edge < 0.015) discard;
        vec3 normal = vec3(p, sqrt(max(0.0, 1.0 - r2)));
        diffuseColor.rgb *= 0.44 + 0.76 * max(0.0, dot(normal, vec3(-0.36, 0.54, 0.76)));
        diffuseColor.a *= edge;
      `);
    };
  }
  const ringMat=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false});
  d.fullRim=geo.torus;d.brokenRim=geo.fxArc||geo.torus;
  d.rim=new THREE.Mesh(geo.torus,ringMat);
  d.rim.renderOrder=68;d.rim.userData.ownedMaterial=true;group.add(d.rim);
  if(glowTexture){
    const mat=new THREE.SpriteMaterial({map:glowTexture,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
    d.halo=new THREE.Sprite(mat);d.halo.renderOrder=68;d.halo.userData.ownedMaterial=true;group.add(d.halo);
  }
  d.pose=new THREE.Object3D();d.color=new THREE.Color();d.outerColor=new THREE.Color();d.soot=new THREE.Color('#645653');d.viewRay=new THREE.Vector3();
  d.contactBurst=true;return group;
}

const PLATE_COLORS=['#c5c5ad','#525a63','#db9258'];
const ELITE_PLATE_COLORS=['#efcc83','#595659','#ffe1a2'];

function fracturePlate(){
  const rim=new THREE.Shape();
  rim.moveTo(-.51,-.23);
  rim.lineTo(-.37,.42);rim.lineTo(.09,.49);rim.lineTo(.31,.22);
  rim.lineTo(.52,.15);rim.lineTo(.32,-.39);rim.lineTo(-.08,-.48);rim.closePath();
  const plate=new THREE.ExtrudeGeometry(rim,{depth:.80,bevelEnabled:true,bevelThickness:.10,bevelSize:.036,bevelSegments:1});
  plate.translate(0,0,-.40);
  const normal=plate.getAttribute('normal'),colors=[];
  for(let i=0;i<normal.count;i++){
    const light=.32+.68*Math.max(0,normal.getZ(i));
    colors.push(light,light*.96,light*.91);
  }
  plate.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return plate;
}

const fragmentSlide=(time,duration)=>1-(1-clamp(time/duration))**3;
function fragmentHop(time,duration,height){
  const u=clamp(time/duration);
  return 4*u*(1-u)*height;
}

function firstCrateContact(boxes,launch,ground,trace){
  const {x,z,dx,dz,flight,distance,skidTime,skidDistance,height,peak,bounceTime,bounceHeight,margin}=launch;
  const {ray,box,hit}=trace;
  const duration=flight+skidTime,steps=24;
  let [previous,next]=trace.points;
  const sample=(point,t)=>{
    const arc=clamp(t/flight);
    const reach=arc*distance+skidDistance*fragmentSlide(t-flight,skidTime);
    const px=x+dx*reach,pz=z+dz*reach;
    const lift=height*(1-arc)+4*peak*arc*(1-arc);
    point.set(px,ground(px,pz)+lift+fragmentHop(t-flight,bounceTime,bounceHeight),pz);
  };
  // Sweep the visible plate's lower edge against the rendered crate, once per trajectory.
  sample(previous,0);
  for(let step=1;step<=steps;step++){
    sample(next,duration*step/steps);
    let contact=null,best=Infinity;
    for(const crate of boxes){
      const {cos,sin,halfWidth,halfDepth,top}=crate;
      const sx=previous.x-crate.x,sz=previous.z-crate.z;
      const vx=next.x-previous.x,vz=next.z-previous.z;
      ray.origin.set(sx*cos-sz*sin,previous.y,sx*sin+sz*cos);
      ray.direction.set(vx*cos-vz*sin,next.y-previous.y,vx*sin+vz*cos);
      const length=ray.direction.length();
      if(length<1e-6)continue;
      ray.direction.multiplyScalar(1/length);
      box.min.set(-halfWidth-margin,crate.bottom-.35,-halfDepth-margin);
      box.max.set(halfWidth+margin,top,halfDepth+margin);
      if(box.containsPoint(ray.origin)||!ray.intersectBox(box,hit))continue;
      const fraction=hit.distanceTo(ray.origin)/length;
      if(fraction>1||fraction>=best)continue;
      const time=duration*(step-1+fraction)/steps;
      const reach=distance*clamp(time/flight)+skidDistance*fragmentSlide(time-flight,skidTime);
      const px=crate.x+hit.x*cos+hit.z*sin,pz=crate.z-hit.x*sin+hit.z*cos;
      const lid=Math.abs(hit.y-top)<1e-5&&previous.y>top&&Math.abs(hit.x)<=halfWidth&&Math.abs(hit.z)<=halfDepth;
      if(lid){
        const localX=dx*cos-dz*sin,localZ=dx*sin+dz*cos;
        const roomX=Math.abs(localX)>1e-6?(Math.sign(localX)*halfWidth-hit.x)/localX:Infinity;
        const roomZ=Math.abs(localZ)>1e-6?(Math.sign(localZ)*halfDepth-hit.z)/localZ:Infinity;
        const glide=Math.max(0,Math.min(skidDistance,roomX-.06,roomZ-.06));
        contact={time,reach,x:px,z:pz,top,glide};
      }else{
        const edgeX=Math.abs(Math.abs(hit.x)-(halfWidth+margin));
        const edgeZ=Math.abs(Math.abs(hit.z)-(halfDepth+margin));
        const localX=edgeX<edgeZ?Math.sign(hit.x):0,localZ=edgeX<edgeZ?0:Math.sign(hit.z);
        const nx=cos*localX+sin*localZ,nz=-sin*localX+cos*localZ;
        const incoming=dx*nx+dz*nz;
        if(incoming>=-1e-6)continue;
        contact={time,reach,x:px,z:pz,y:hit.y,
          vx:dx*.82-incoming*nx*1.18,vz:dz*.82-incoming*nz*1.18,
          sparkX:px-nx*margin,sparkZ:pz-nz*margin};
      }
      best=fraction;
    }
    if(contact)return contact;
    [previous,next]=[next,previous];
  }
  return null;
}

export function createDefeatBurstBatch(geo, glowTexture) {
  const group=new THREE.Group(),d=group.userData;
  const shardMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.71,metalness:.20});
  const chipMaterial=new THREE.MeshStandardMaterial({roughness:.64,metalness:.05});
  const volumeMaterial=new THREE.MeshBasicMaterial({map:glowTexture,transparent:true,depthWrite:false,toneMapped:false});
  const plane=geo.plane.clone();
  d.alpha=new THREE.InstancedBufferAttribute(new Float32Array(1024),1).setUsage(THREE.DynamicDrawUsage);
  plane.setAttribute('burstOpacity',d.alpha);
  volumeMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float burstOpacity;\nvarying float vBurstOpacity;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBurstOpacity = burstOpacity;');
    shader.fragmentShader='varying float vBurstOpacity;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 p = vMapUv * 2.0 - 1.0;
      float r2 = dot(p, p);
      float edge = r2 + 0.11 * sin(p.x * 11.5 + p.y * 8.4) * cos(p.y * 12.7);
      float density = 1.0 - smoothstep(0.36, 1.04, edge);
      if (density < 0.015) discard;
      vec3 normal = vec3(p, sqrt(max(0.0, 1.0 - r2)));
      float light = 0.49 + 0.73 * max(0.0, dot(normal, vec3(-0.46, 0.40, 0.79)));
      diffuseColor.rgb *= light;
      diffuseColor.a *= density * vBurstOpacity;
    `);
  };
  d.shards=new THREE.InstancedMesh(fracturePlate(),shardMaterial,240);
  d.shards.userData.ownedGeometry=true;
  d.shards.castShadow=true;
  d.chips=new THREE.InstancedMesh(geo.rock,chipMaterial,272);
  d.volumes=new THREE.InstancedMesh(plane,volumeMaterial,d.alpha.count);
  d.volumes.renderOrder=66;
  d.volumes.userData.ownedGeometry=true;
  for(const mesh of [d.shards,d.chips,d.volumes]){
    mesh.count=0;mesh.frustumCulled=false;mesh.userData.ownedMaterial=true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(mesh);
  }
  d.shards.geometry.computeBoundingBox();
  d.chips.geometry.computeBoundingBox();
  d.pose=new THREE.Object3D();d.color=new THREE.Color();d.heat=new THREE.Color('#ffa854');
  d.bounds=new THREE.Sphere();d.floorNormal=new THREE.Vector3();d.floorTilt=new THREE.Quaternion();
  d.level=new THREE.Quaternion();
  d.crateCache=new WeakMap();
  d.crateTrace={points:[new THREE.Vector3(),new THREE.Vector3()],ray:new THREE.Ray(),box:new THREE.Box3(),hit:new THREE.Vector3()};
  return group;
}

export function updateDefeatBurstBatch(group, events, camera, frustum, ground, reduced=false, warning=false, crates=null, defeatPoints=null) {
  const d=group.userData,{shards,chips,volumes,pose,color,heat,alpha,bounds,floorNormal,floorTilt,level}=d;
  shards.count=chips.count=volumes.count=0;
  if(!events.length)return;
  if(d.crates!==crates){d.crates=crates;d.crateCache=new WeakMap();}
  const visible=events.filter(e=>{
    const {size,height}=e.breakup;
    bounds.center.set(e.x,ground(e.x,e.z)+height,e.z);
    bounds.radius=size*3.3;
    return frustum.intersectsSphere(bounds);
  });
  const dense=visible.length>12;
  let reservedPlates=0,reservedChips=0,crowd=0;
  for(const e of visible){
    const profile=defeatProfile(e);
    if(profile.mounts||e.breakup.tier==='disabled'){
      const {plates,chips}=profile.bursts.at(-1);reservedPlates+=plates;reservedChips+=chips;
    }else crowd++;
  }
  const plateShare=Math.max(0,Math.floor((shards.instanceMatrix.count-reservedPlates)/Math.max(1,crowd)));
  const chipShare=Math.max(0,Math.floor((chips.instanceMatrix.count-reservedChips)/Math.max(1,crowd)));
  const visibility=(warning?.69:1)*(dense?.70:1);
  // Compare nearby clouds in the play camera. The hot cores and solid debris keep their own cues.
  const projected=!reduced&&!dense&&visible.length>1?visible.map(e=>{
    const {size,height}=e.breakup;
    const center=bounds.center.set(e.x,ground(e.x,e.z)+height+size*.24,e.z).applyMatrix4(camera.matrixWorldInverse);
    const depth=-center.z;
    if(depth<=camera.near)return null;
    const radius=size*1.12*camera.projectionMatrix.elements[5]/depth;
    center.applyMatrix4(camera.projectionMatrix);
    const cloudEnd=Math.max(1.04,defeatProfile(e).bursts.at(-1).start+.73);
    const fade=clamp((cloudEnd-(e.maxLife-e.life))/.40);
    return {x:center.x*camera.aspect,y:center.y,radius,fade};
  }):null;
  function volume(x,y,z,width,height,tint,opacity){
    if(opacity<=.003||volumes.count===alpha.count)return;
    const index=volumes.count++;
    pose.position.set(x,y,z);pose.quaternion.copy(camera.quaternion);pose.scale.set(width,height,1);pose.updateMatrix();
    volumes.setMatrixAt(index,pose.matrix);volumes.setColorAt(index,color.set(tint));alpha.setX(index,opacity);
  }
  for(let index=0;index<visible.length;index++){
    const e=visible[index],center=projected?.[index];
    let overlap=0;
    if(center)for(const other of projected){
      if(!other||other===center)continue;
      const separation=Math.hypot(center.x-other.x,center.y-other.y)/(center.radius+other.radius);
      overlap=Math.max(overlap,other.fade*clamp((1-separation)/.61));
    }
    const outerSize=1-overlap*.36;
    const {size,height,body}=e.breakup;
    const profile=defeatProfile(e),beats=profile.bursts;
    const heavy=beats.length===1,elite=beats.length===2&&e.breakup.tier!=='disabled';
    const detailed=!!profile.mounts,disabled=e.breakup.tier==='disabled';
    const age=e.maxLife-e.life,groundY=ground(e.x,e.z),seed=(e.id%37)*.77;
    const points=!reduced&&defeatPoints?.get(e);
    const bearing=body?.yaw??e.faceYaw;
    const look=DEFEAT_LOOKS[e.defeatLook||e.defeat?.kind||e.material];
    const palette=look?.shards??(elite?ELITE_PLATE_COLORS:PLATE_COLORS);
    const fire=look?.fire??(elite?'#ffb94f':'#ff8a33');
    const smoke=look?.smoke??'#5e453a',hotCore=look?.core??'#fff4c3';
    let crateRecord=d.crateCache.get(e);
    if(crates?.length&&!crateRecord){
      const nearby=crates.filter(box=>Math.hypot(box.x-e.x,box.z-e.z)<size*(detailed?4:2.9)+Math.hypot(box.halfWidth,box.halfDepth));
      crateRecord={nearby,contacts:[]};d.crateCache.set(e,crateRecord);
    }

    const plumeCount=reduced||dense?0:profile.plumes;
    for(let i=0;i<plumeCount;i++){
      const start=.17+i*.048,u=clamp((age-start)/(e.maxLife-start));
      if(age<start)continue;
      const angle=seed+i*2.4,spread=size*(.25+u*(.74+i%3*.14));
      const x=e.x+Math.sin(angle)*spread,z=e.z+Math.cos(angle)*spread;
      const nearFloor=i%2===0;
      const y=ground(x,z)+(nearFloor?size*(.18+.33*u):height*.48+size*(.18+.84*u));
      const opacity=(nearFloor?.29:.33)*Math.min(1,u*7)*(1-u)**1.6*visibility*(1-overlap*.74);
      const width=size*(.76+u*1.58)*outerSize;
      volume(x,y,z,width,width*(nearFloor?.55:1.15),smoke,opacity);
    }
    const pulses=reduced?1:beats.length;
    for(let i=0;i<pulses;i++){
      const beat=beats[i],{start,side,offset,width,aspect}=beat;
      const pulseLife=reduced?.23:beat.life;
      const recent=age-start;
      if(recent<0)continue;
      const spread=size*offset,angle=bearing+side;
      const point=points?.[i];
      const x=point?.x??(e.x+Math.sin(angle)*spread),z=point?.z??(e.z+Math.cos(angle)*spread);
      const componentY=point?.y??(groundY+height*(reduced||!body&&heavy?1:beat.height));
      if(detailed&&!reduced&&!dense&&recent>.12&&recent<.65){
        const drift=(recent-.12)/.53;
        const plume=size*(.57+drift*.93)*outerSize;
        volume(x+size*.21*drift,componentY+size*(.22+.69*drift),z,plume,plume*(i===beats.length-1?.55:1.03),smoke,
          Math.sin(Math.PI*drift)*.26*visibility*(1-overlap*.74));
      }
      if(recent>=pulseLife)continue;
      const u=recent/pulseLife;
      const growth=reduced?0:1-Math.exp(-u*5);
      const y=componentY+size*(reduced?0:(.12+.36*growth)*aspect);
      const fullBloom=size*(reduced?1.46:(.91+growth*1.35)*width);
      const bloom=fullBloom*outerSize;
      const flameOpacity=(reduced?.56:.96)*(1-u)**.84*visibility*(1-overlap*.23);
      if(!reduced&&!dense)for(const flank of [-1,1]){
        const fan=angle+flank*1.47,reach=bloom*(.12+.24*growth);
        volume(x+Math.sin(fan)*reach,y+bloom*.12*aspect,z+Math.cos(fan)*reach,bloom*.74,bloom*.87*aspect,
          look?fire:elite?'#f28727':'#e6511d',flameOpacity*.56*(1-overlap*.85));
      }
      volume(x,y,z,bloom,bloom*aspect,fire,flameOpacity);
      const core=fullBloom*(.52-.30*u);
      volume(x,y+.14*size,z,core,core*aspect,hotCore,.94*(1-u)**1.92*visibility);
    }
    for(const mesh of [shards,chips]){
      const plate=mesh===shards;
      const quota=plate?beats.at(-1).plates:beats.at(-1).chips;
      const budget=detailed||disabled?quota:plate?plateShare:chipShare;
      const count=Math.min(budget,reduced?(plate?2:1):quota);
      const {min,max}=mesh.geometry.boundingBox;
      for(let i=0;i<count&&mesh.count<mesh.instanceMatrix.count;i++){
        const mix=plate?0:.47;
        const r=(i*.61803399+(e.id%53)*.073+mix)%1;
        const wave=beats.findIndex(beat=>i<(plate?beat.plates:beat.chips));
        const source=beats[wave],point=points?.[wave];
        const followup=wave>0;
        let angle=e.faceYaw+seed*.7+i*2.39996323+mix;
        let seam=bearing+(i%2?-.79:.86),originScale=detailed?(plate?.12:.09):plate?.39:.24;
        if(plate&&!detailed){
          const side=elite?Math.sign(source.side):i%2?-1:1;
          seam=bearing+side*1.38;
          angle=seam+(r-.5)*(elite?1.21:.72);
          originScale=elite?source.offset:.28;
        }
        const followSource=!reduced&&(body||disabled)&&!point;
        const rootX=point?.x??(followSource?e.x+Math.sin(bearing+source.side)*size*source.offset:e.x);
        const rootZ=point?.z??(followSource?e.z+Math.cos(bearing+source.side)*size*source.offset:e.z);
        const originX=rootX+Math.sin(seam)*size*(followSource?.12:originScale);
        const originZ=rootZ+Math.cos(seam)*size*(followSource?.12:originScale);
        const delay=plate?.062+(i%4)*.023:.019+(i%5)*.014;
        const release=reduced?.025:source.start+delay;
        if(age<release)continue;
        const seconds=age-release,flight=(plate?.42+r*.19:.245+r*.15)+(detailed?.10:(heavy||disabled)&&plate?-.084:0);
        const arc=reduced?1:clamp(seconds/flight);
        const end=reduced?e.maxLife:plate?e.maxLife-.045*(i%4):release+flight+.26;
        const fade=clamp((end-age)/.17);
        if(fade<=0)continue;

        const skidTime=plate?.23:.13,skidDistance=size*(plate?.23:.17);
        const distance=size*(plate?.78+r*.94:1.30+r*1.23)*(1+.17*Math.cos(angle-e.faceYaw));
        const dx=Math.sin(angle),dz=Math.cos(angle);
        const startHeight=point?Math.max(.20,point.y-ground(originX,originZ))*(.94+r*.12)
          :height*(.69+r*.39)*(followSource||detailed?source.height:1);
        const peak=size*(.33+r*.62)*(heavy&&plate?.53:elite&&plate&&followup?1.12:detailed&&wave===beats.length-1?.62:1);
        const bounceTime=plate?.14:.085;
        const bounceHeight=size*(plate?.11+r*.11:.06+r*.07);
        const fullWidth=size*(plate?(heavy?.32:elite?.28:followup?.255:.21)+r*.17:.046+r*.035);
        const width=fullWidth*fade;
        let after=seconds-flight,slide=reduced?1:fragmentSlide(after,skidTime);
        const reach=reduced?size*(.48+r*.42):distance*arc+skidDistance*slide;
        let x=originX+dx*reach,z=originZ+dz*reach;
        let landX=originX+dx*distance,landZ=originZ+dz*distance;
        let lift=startHeight*(1-arc)+4*peak*arc*(1-arc),top;
        if(plate&&crateRecord?.nearby.length){
          if(reduced){
            for(const crate of crateRecord.nearby){
              const px=x-crate.x,pz=z-crate.z;
              if(Math.abs(px*crate.cos-pz*crate.sin)<=crate.halfWidth&&Math.abs(px*crate.sin+pz*crate.cos)<=crate.halfDepth)top=crate.top;
            }
          }else{
            const hits=crateRecord.contacts;
            if(hits[i]===undefined)hits[i]=firstCrateContact(crateRecord.nearby,{
              x:originX,z:originZ,dx,dz,flight,distance,skidTime,skidDistance,height:startHeight,peak,bounceTime,bounceHeight,margin:fullWidth*.71,
            },ground,d.crateTrace);
            const hit=hits[i];
            if(hit&&seconds>=hit.time){
              if(hit.top!==undefined){
                top=hit.top;after=seconds-hit.time;slide=fragmentSlide(after,skidTime);
                landX=hit.x;landZ=hit.z;
                x=landX+dx*hit.glide*slide;z=landZ+dz*hit.glide*slide;lift=0;
              }else{
                const remaining=Math.max(0,reach-hit.reach);
                x=hit.x+hit.vx*remaining;z=hit.z+hit.vz*remaining;
                if(hit.reach<distance){landX=hit.x+hit.vx*(distance-hit.reach);landZ=hit.z+hit.vz*(distance-hit.reach);}
                const spark=clamp(1-(seconds-hit.time)/.10);
                if(!dense&&spark>0)volume(hit.sparkX,hit.y+fullWidth*.16,hit.sparkZ,
                  fullWidth*.88,fullWidth*.58,'#ffce91',spark*.68*visibility);
              }
            }
          }
        }
        const bounce=reduced?0:fragmentHop(after,bounceTime,bounceHeight*(top===undefined?1:.60));
        const tumble=reduced?0:Math.min(seconds,flight)*((i%2?1:-1)*(plate?6+r*8:15+r*17));
        pose.position.set(x,0,z);
        const flatPitch=(plate&&i%3===1?1:-1)*Math.PI/2;
        pose.rotation.set(THREE.MathUtils.lerp(angle+tumble,flatPitch,slide),angle+tumble*.30,
          THREE.MathUtils.lerp(tumble*.61,0,slide),'YXZ');
        pose.scale.set(width*(plate?1.08:1.25+.7*(1-arc)),width*(.62+r*.65)*(plate&&elite?1.18:1),
          width*(plate?.13+r*.07:.51+r*.21));
        let slopeX=0,slopeZ=0;
        if(slide>0&&top===undefined){
          slopeX=(ground(x+.25,z)-ground(x-.25,z))*2;
          slopeZ=(ground(x,z+.25)-ground(x,z-.25))*2;
          floorNormal.set(-slopeX,1,-slopeZ).normalize();
          floorTilt.setFromUnitVectors(UP,floorNormal).slerp(level,1-slide);
          pose.quaternion.premultiply(floorTilt);
        }
        pose.updateMatrix();
        const matrix=pose.matrix.elements;
        // Project the rotated bounds onto the local slope to place the lowest edge above the floor.
        const right=matrix[1]-slopeX*matrix[0]-slopeZ*matrix[2];
        const up=matrix[5]-slopeX*matrix[4]-slopeZ*matrix[6];
        const forward=matrix[9]-slopeX*matrix[8]-slopeZ*matrix[10];
        const lower=right*(right>0?min.x:max.x)+up*(up>0?min.y:max.y)+forward*(forward>0?min.z:max.z);
        matrix[13]=(top??ground(x,z))+lift+bounce-lower+.012;
        mesh.setMatrixAt(mesh.count,pose.matrix);
        const hot=reduced?.12:Math.exp(-seconds*(plate?4.5:3.7))*(plate?.38:.90);
        mesh.setColorAt(mesh.count++,color.set(palette[i%3]).lerp(heat,hot));
        const landingLead=wave>0?beats[wave-1].plates:2;
        if(plate&&(i<2||i===landingLead||top!==undefined)&&!dense&&!reduced&&after>=0&&after<.24){
          const u=after/.24;
          volume(landX,(top??ground(landX,landZ))+size*(.07+.12*u),landZ,size*(.46+.65*u),size*(.25+.14*u),
            top===undefined?'#d0b397':'#e2c498',Math.sin(Math.PI*u)*.54*visibility);
        }
      }
    }
  }
  for(const mesh of [shards,chips,volumes])if(mesh.count){
    mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
  }
  if(volumes.count)alpha.needsUpdate=true;
}

export function updateContactBurst(group,e,point,camera,reduced=false,warning=false) {
  const d=group.userData,style=e.contactStyle,dead=e.outcome==='destroyed'||e.outcome==='podClear';
  const weak=e.outcome==='exposed'||e.outcome==='counter',shield=style==='shield'||e.outcome==='guard';
  const fire=!shield&&(dead||style==='hull'||style==='blast');
  const hard=e.targetClass==='ally'||e.material==='plate',t=clamp(1-e.life/e.maxLife),fade=1-t;
  const age=e.maxLife-e.life;
  const snap=!fire&&!shield&&(weak||e.skillHit);
  const pulse=reduced?.76:snap?.35+.65*Math.exp(-age/.052):1-.76*t;
  const travel=reduced?.32:1-Math.exp(-t*4);
  const heat=e.breakup?clamp(1-age/.17):reduced?1:e.defeat?.18+.82*Math.exp(-age/.21):1;
  const tint=shield?'#83eaff':weak?'#ffe17e':e.color||'#bcefff';
  const organic=dead&&(e.material==='spore'||e.material==='tide');
  const look=dead&&DEFEAT_LOOKS[e.defeatLook||e.material];
  const fragments=look?.fire??(hard?'#ffb458':tint);
  const weight=(warning&&e.targetClass==='boss'?(dead?.54:.82):1)*(e.breakup?.80:1);
  const outer=warning&&!weak&&!shield?(dead?.72:.82):1;
  group.position.copy(point);
  // Lift only along the sight line so the flash stays on the same screen pixel.
  d.viewRay.subVectors(camera.position,point).normalize();
  const facing=d.viewRay.x*Math.sin(e.faceYaw)+d.viewRay.z*Math.cos(e.faceYaw);
  group.position.addScaledVector(d.viewRay,.14+e.reach*(.59+Math.max(0,-facing)*.86));
  group.quaternion.copy(camera.quaternion);
  group.scale.setScalar(e.radius*(e.breakup?.56:e.defeat?.74:dead&&warning?.82:1));
  const pose=d.pose,seed=(e.id%19)*.31;
  function part(mesh,index,x,y,angle,sx,sy,sz,color){
    pose.position.set(x,y,0);pose.rotation.set(0,0,angle);pose.scale.set(sx,sy,sz);
    pose.updateMatrix();mesh.setMatrixAt(index,pose.matrix);mesh.setColorAt(index,d.color.set(color));
  }
  let count=0;
  function streak(x,y,angle,width,length,color){
    part(d.sparks,count++,x,y,angle-Math.PI/2,width,length,width,color);
  }
  const outward=Math.atan2(Math.sin(e.faceYaw)*camera.matrixWorld.elements[4]+Math.cos(e.faceYaw)*camera.matrixWorld.elements[6],
    Math.sin(e.faceYaw)*camera.matrixWorld.elements[0]+Math.cos(e.faceYaw)*camera.matrixWorld.elements[2]);
  if(!shield&&style==='arc'){
    for(let branch=0;branch<3;branch++){
      const angle=seed+branch*2.1;
      let x=0,y=0;
      for(let j=1;j<=3;j++){
        const bend=angle+(j%2?.53:-.53),length=(.31+travel*.16)*(1-branch*.09);
        const dx=Math.cos(bend)*length,dy=Math.sin(bend)*length;
        streak(x+dx/2,y+dy/2,bend,.075*pulse,length*.60,j===1?'#f6ffff':tint);x+=dx;y+=dy;
      }
    }
  }else if(!shield&&(style==='beam'||style==='blade'||style==='shot')){
    const blade=style==='blade',axis=blade?outward+.82:outward;
    streak(0,0,axis,(blade?.14:.10)*pulse,(blade?1.24:.85)*pulse,tint);
    streak(0,0,axis,(blade?.045:.05)*pulse,(blade?1.1:.65)*pulse,'#fffff1');
    if(style==='beam')streak(0,0,axis+Math.PI/2,.065*pulse,.49*pulse,'#e9ffff');
  }
  const n=reduced?3:fire?9:shield?4:hard?7:4;
  for(let i=0;i<n;i++){
    const turn=n===1?0:i/(n-1)-.5;
    const angle=dead||weak||style==='blast'?seed+i*2.4:outward+turn*(shield?1.7:fire?4.4:3.1)+Math.sin(i+seed)*.30;
    const length=(.30+travel*(.62+(i%3)*.18))*(fire?1.12:1);
    const chip=hard&&i%3===1;
    streak(Math.cos(angle)*length,Math.sin(angle)*length-(fire&&!reduced?t*t*.28:0),angle,
      (chip?.066:.044)*pulse,(chip?.14:.27)*pulse,i%3===0?'#fff8d8':shield?tint:i%2?fragments:tint);
  }
  d.sparks.count=count;d.sparks.instanceMatrix.needsUpdate=true;d.sparks.instanceColor.needsUpdate=true;
  d.sparks.material.opacity=Math.min(1,fade*2.5)*weight*(snap?pulse:e.breakup?heat:1);
  const flame=d.fire;flame.count=fire?7:1;
  if(fire){
    d.outerColor.set(look?.fire??'#e56627').lerp(d.soot,clamp((t-.28)*1.65));
    for(let i=0;i<6;i++){
      const angle=seed+i*2.4,distance=(.10+(.25+(i%3)*.055)*travel)*(i<4?1:.52)*outer;
      const size=(i<4?1.02:.78)*pulse*(.88+(i%3)*.09)*outer;
      part(flame,i,Math.cos(angle)*distance,Math.sin(angle)*distance+(reduced?0:t*.22),angle,size,size*.86,1,
        i<4?d.outerColor:look?.fire??'#ffb445');
    }
  }
  const core=(fire?.60:shield?.33:.42)*pulse*(fire&&!reduced?Math.exp(-t*1.7):1);
  part(flame,fire?6:0,0,0,0,core,core,1,look?.core??(fire&&!organic?'#fff2b2':'#efffff'));
  flame.instanceMatrix.needsUpdate=true;flame.instanceColor.needsUpdate=true;
  flame.material.opacity=Math.min(1,fade*(fire?1.8:2.5))*weight*(snap?pulse:heat);
  const shieldRim=shield||e.shieldLeak;
  d.rim.visible=weak||shieldRim||dead;
  if(d.rim.visible){
    d.rim.geometry=shieldRim?d.fullRim:d.brokenRim;
    d.rim.rotation.z=shieldRim?0:outward+.36;
    d.rim.scale.setScalar((shieldRim?.49:weak?.43:.38)+travel*(shieldRim?.47:.63));
    d.rim.material.color.set(weak?'#ffda66':shieldRim?'#83eaff':look?.fire??'#ffb15d');
    d.rim.material.opacity=fade*(shieldRim?.85:.65)*weight*(snap?.52+.48*pulse:heat);
  }
  if(d.halo){
    d.halo.scale.setScalar((fire?2.3:1.95)*pulse*outer);
    d.halo.material.color.set(fire?(look?.fire??'#ffae50'):tint);
    d.halo.material.opacity=.5*fade*weight*(snap?pulse:heat)*outer*outer;
  }
}

export function createCombatFx(e, geo, glowTexture) {
  if(e.type==='missileWake'){const g=createMissile(geo,glowTexture);g.userData.combatFx=true;g.userData.wake=true;g.userData.body.visible=false;prepareBlastReadability(g,[g.userData.smoke.material]);return g;}
  const g = new THREE.Group(), d = g.userData;
  if(e.type==='armorArc'){d.combatFx=true;d.glowTexture=glowTexture;d.arcGeometry=geo.cylinder;d.sparkGeometry=geo.sphere;return g;}
  d.combatFx = true; d.materials = []; d.temp = new THREE.Object3D(); d.a = new THREE.Vector3(); d.b = new THREE.Vector3();
  const material = (color, opacity) => {
    const m = new THREE.MeshBasicMaterial({color, opacity, transparent:true, depthWrite:false, side:THREE.DoubleSide, toneMapped:false});
    m.userData.opacity = opacity; d.materials.push(m); return m;
  };
  const color = material(e.color || '#9eefff', .75), white = material('#e8fcff', .86);
  const owned = new Set();
  const attach = obj => { if (!owned.has(obj.material)) { obj.userData.ownedMaterial = true; owned.add(obj.material); } g.add(obj); return obj; };
  const mesh = (shape, mat = color) => attach(new THREE.Mesh(shape, mat));
  const particles = (count, shape = geo.octa) => {
    const obj = attach(new THREE.InstancedMesh(shape, color, count)); obj.instanceMatrix.setUsage(THREE.DynamicDrawUsage); obj.frustumCulled = false;
    d.particles = obj;
    d.seeds = Array.from({length:count}, (_, i) => {
      const n = Math.sin((e.id + 1) * 19.17 + i * 74.31) * 43758.5453;
      return n - Math.floor(n);
    });
    return obj;
  };
  if(e.type==='weaponSlash'){
    const ribbon=new THREE.BufferGeometry();ribbon.setAttribute('position',new THREE.BufferAttribute(new Float32Array(7*6*3),3));ribbon.setDrawRange(0,0);
    d.ribbon=mesh(ribbon);d.ribbon.userData.ownedGeometry=true;d.ribbon.frustumCulled=false;d.samples=[];
    d.edge=mesh(geo.cylinder,white);d.rings=[mesh(geo.fxTorus||geo.torus,material(e.color,.10))];
  } else if (e.frameShot) {
    d.main = mesh(geo.cylinder); d.core = mesh(geo.cylinder, white);
    d.rings = Array.from({length:e.chassis === 'weissritter' ? 5 : 3}, () => mesh(geo.fxTorus || geo.torus));
    const railMat=material(e.color,.48);
    d.rails=Array.from({length:2},()=>mesh(geo.cylinder,railMat));
  } else if (e.type === 'frameGuard') {
    d.main = mesh(geo.frameGuard); color.opacity = color.userData.opacity = .065;
    const railMat = material(e.color, .65), segments = [];
    for (const y of [-1.5, 0, 1.5]) for (let i=0; i<18; i++) {
      const a=-.9+i*.1,b=a+.1; segments.push([[Math.sin(a)*2.6,y,Math.cos(a)*2.6],[Math.sin(b)*2.6,y,Math.cos(b)*2.6]]);
    }
    for(let i=0;i<=6;i++){const a=-.9+i*.3;segments.push([[Math.sin(a)*2.6,-1.5,Math.cos(a)*2.6],[Math.sin(a)*2.6,1.5,Math.cos(a)*2.6]]);}
    d.rails = attach(new THREE.InstancedMesh(geo.cylinder, railMat, segments.length));
    segments.forEach(([a,b],i)=>{d.temp.position.fromArray(a);d.b.fromArray(b);d.a.copy(d.b).sub(d.temp.position);d.temp.position.add(d.b).multiplyScalar(.5);d.temp.quaternion.setFromUnitVectors(UP,d.a.clone().normalize());d.temp.scale.set(.018,d.a.length(),.018);d.temp.updateMatrix();d.rails.setMatrixAt(i,d.temp.matrix);});
    d.rails.instanceMatrix.needsUpdate = true;
  } else if(e.type === 'missileBlast'){
    const hot=new THREE.MeshStandardMaterial({color:'#d5591f',emissive:'#ff7b2a',emissiveIntensity:1,roughness:.9,transparent:true,opacity:.48,depthWrite:false});hot.userData.opacity=.48;d.materials.push(hot);d.core=mesh(geo.sphere,material('#fff0c2',.86));d.fireballs=attach(new THREE.InstancedMesh(geo.sphere,hot,6));d.fireballs.frustumCulled=false;d.rings=[mesh(geo.fxTorus||geo.torus),mesh(geo.fxTorus||geo.torus,white)];particles(24,geo.rock);
    const dustMat=material('#baa185',.2);d.dust=attach(new THREE.InstancedMesh(geo.sphere,dustMat,12));d.dust.frustumCulled=false;
    const smokeMat=material('#787478',.2);d.smoke=attach(new THREE.InstancedMesh(geo.sphere,smokeMat,10));d.smoke.frustumCulled=false;
    if(glowTexture){const m=new THREE.SpriteMaterial({map:glowTexture,color:'#ffb266',transparent:true,opacity:.3,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});m.userData.opacity=.3;d.materials.push(m);d.blastGlow=attach(new THREE.Sprite(m));}
  } else if(e.type === 'frameSlash') {
    d.rings = [mesh(geo.frameSlash),mesh(geo.frameSlash,white),mesh(geo.frameSlash,material('#ffb66d',.43))];
    particles(18,geo.rock);
  } else {
    d.rings = Array.from({length:e.type === 'frameCharge' ? 3 : 2}, (_,i)=>mesh(e.type==='frameCharge'?(geo.fxArc||geo.torus):(geo.fxTorus||geo.torus),i===1?white:color));
    d.core = mesh(geo.sphere,white);
    if(glowTexture){const m=new THREE.SpriteMaterial({map:glowTexture,color:e.color,transparent:true,opacity:.34,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});m.userData.opacity=.34;d.materials.push(m);d.halo=attach(new THREE.Sprite(m));}
    const count = {frameCharge: 12, frameMuzzle: 8}[e.type] ?? 14;
    particles(e.variant === 'beamContact' ? 5 : count);
    if(e.type === 'frameCharge' && e.chassis === 'weissritter') {
      d.feeds = Array.from({length:4},()=>mesh(geo.cylinder));
      d.wingCores=Array.from({length:4},()=>mesh(geo.sphere,white));
      d.wingNames = ['wing_upperR','wing_upperL','wing_lowerR','wing_lowerL'];
    }
  }
  // A material can remain unused (e.g. no white shield layer); own it for disposal too.
  for(const m of d.materials)if(!owned.has(m)){const holder=new THREE.Mesh(geo.sphere,m);holder.visible=false;holder.userData.ownedMaterial=true;g.add(holder);}
  if(e.frameShot||e.type.startsWith('frame'))g.traverse(o=>{if(o.isMesh||o.isSprite)o.renderOrder=67;});
  if(e.type==='missileBlast')prepareBlastReadability(g,[d.core.material,d.fireballs.material,d.smoke.material,d.dust.material,...(d.blastGlow?[d.blastGlow.material]:[])]);
  return g;
}

export function updateCombatFx(g, e, source, ground, reducedMotion=false, aimPoint=null) {
  if(e.type==='armorArc'){updateArmorArc(g,e,source);return;}
  if(e.type==='missileWake'){g.userData.wakeTime=e.maxLife-e.life;updateMissile(g,e,null,ground);return;}
  const d=g.userData, age=clamp(1-e.life/e.maxLife), fade=1-age, knight=e.chassis==='weissritter';
  for(const m of d.materials)m.opacity=m.userData.opacity*fade;
  g.position.set(e.x,ground(e.x,e.z)+(e.y??1.6),e.z);g.rotation.set(0,0,0);g.scale.setScalar(1);
  const yaw=e.yaw||0;
  if(e.type==='weaponSlash'){
    const edge=source?.userData.bladeEdge;g.visible=!!edge;if(!edge)return;source.updateMatrixWorld(true);
    edge.root.getWorldPosition(d.a);edge.tip.getWorldPosition(d.b);g.position.set(0,0,0);g.quaternion.identity();
    const seconds=e.maxLife-e.life,last=d.samples.at(-1);
    if(last&&seconds<last.age)d.samples=[];
    if(!last||seconds!==last.age){d.samples.push({a:d.a.clone(),b:d.b.clone(),age:seconds});if(d.samples.length>8)d.samples.shift();}
    const pos=d.ribbon.geometry.attributes.position;let n=0;
    for(let i=1;i<d.samples.length;i++){const a=d.samples[i-1],b=d.samples[i];for(const p of [a.a,a.b,b.b,a.a,b.b,b.a])pos.setXYZ(n++,p.x,p.y,p.z);}
    pos.needsUpdate=true;d.ribbon.geometry.setDrawRange(0,n);d.ribbon.material.opacity=(.14+(e.level||1)*.012)*fade;
    const length=d.a.distanceTo(d.b);d.edge.position.copy(d.a).add(d.b).multiplyScalar(.5);d.edge.quaternion.setFromUnitVectors(UP,d.b.sub(d.a).normalize());d.edge.scale.set(.018+.012*(e.level||1)/10,length,.018);d.edge.material.opacity=.65*fade;
    const ring=d.rings[0];ring.position.set(e.x,ground(e.x,e.z)+.10,e.z);ring.rotation.x=Math.PI/2;ring.scale.setScalar(e.radius);ring.material.opacity=Math.min(.10,fade*.12);return;
  }
  if(e.type==='weaponMuzzle'||e.type==='shieldContact'){
    const shield=e.type==='shieldContact',anchor=shield?source?.userData.shieldFace:e.weapon==='lance'?source?.userData.lanceMuzzle||source?.userData.muzzle:source?.userData.beamMuzzle||source?.userData.muzzle;
    g.visible=!!anchor;if(!anchor)return;source.updateMatrixWorld(true);anchor.getWorldPosition(g.position);anchor.getWorldQuaternion(g.quaternion);
    const seconds=e.maxLife-e.life,size=shield?.20:.14+(e.level||1)*.013;
    if(shield){d.a.set(0,0,1).applyQuaternion(g.quaternion);if(d.a.dot(d.b.set(Math.sin(yaw),0,Math.cos(yaw)))<.1){g.visible=false;return;}}
    d.rings.forEach((r,i)=>{r.scale.setScalar(size*(.65+age*2.3)*(i?.76:1));r.position.z=.025+age*.18+i*.04;});
    d.core.scale.set(size*fade,size*fade,shield?.035:size*fade*2);d.core.material.opacity=.60*Math.exp(-seconds*24);
    if(d.halo){d.halo.scale.setScalar(size*2.8);d.halo.material.opacity=.13*Math.exp(-seconds*20);}
    for(let i=0;i<d.particles.count;i++){const angle=i*2.39996,span=(1-Math.exp(-seconds*20))*size*2;d.temp.position.set(Math.cos(angle)*span,Math.sin(angle)*span-seconds*seconds*.8,.05+seconds*(shield?.5:2));d.temp.rotation.set(angle,0,angle);d.temp.scale.set(.012*fade,.012*fade,(shield?.17:.08)*fade);d.temp.updateMatrix();d.particles.setMatrixAt(i,d.temp.matrix);}d.particles.instanceMatrix.needsUpdate=true;return;
  }
  if(e.frameShot){
    d.a.set(e.x,g.position.y,e.z);d.b.set(e.tx,ground(e.tx,e.tz)+(e.y??2.6),e.tz);
    if(source?.userData.authored){source.updateMatrixWorld(true);source.userData.muzzle.getWorldPosition(d.a);}
    if(aimPoint&&aimPoint.distanceToSquared(d.a)>.04){const reach=d.a.distanceTo(d.b);d.b.copy(aimPoint).sub(d.a).setLength(reach).add(d.a);}
    const length=d.a.distanceTo(d.b);g.position.copy(d.a);g.quaternion.setFromUnitVectors(UP,d.b.sub(d.a).normalize());
    const width=e.radius*(knight?.85+fade*.34:.72+fade*.42);
    d.main.position.set(0,length/2,0);d.main.scale.set(width,length,width);
    d.core.position.copy(d.main.position);d.core.scale.set(width*.19,length,width*.19);
    d.rings.forEach((r,i)=>{
      r.visible=knight||i<(e.pulse??1);
      const t=knight?Math.min(.91,.055+i*.13+(reducedMotion?0:age*.24)):.055+i*.09+(reducedMotion?0:age*.12);
      r.position.set(0,t*length,0);r.rotation.x=Math.PI/2;
      r.scale.setScalar(width*(knight?1.55+age*.58:2.1+age*.42));
    });
    d.rails.forEach((rail,i)=>{
      const reach=length*(knight?.79:.34),side=i?1:-1;
      const spread=width*(1.25+age*.66);
      rail.position.set(side*spread,length*.13+reach*.5,0);
      rail.scale.set(width*(knight?.11:.17),reach,width*.11);
    });
    return;
  }
  if(e.type==='frameGuard'){
    g.rotation.y=yaw; const deploy=clamp((e.maxLife-e.life)/.13);const width=e.radius/2.6;g.scale.set(width,.2+.8*deploy,width);
    d.materials[0].opacity=.055+.025*Math.sin(age*Math.PI);d.materials[2].opacity=(.4+.2*Math.sin(age*Math.PI))*Math.min(1,fade*12);return;
  }
  if(e.type==='missileBlast'){
    const seconds=e.maxLife-e.life,expand=1-Math.exp(-seconds*22),burn=Math.exp(-seconds*6);
    d.core.scale.setScalar(e.radius*.23*expand*Math.exp(-seconds*14)+.01);d.core.material.opacity=.6*Math.exp(-seconds*18);
    d.fireballs.material.opacity=.36*burn;d.fireballs.material.color.setRGB(1,.22+.5*burn,.035+.15*burn);d.fireballs.material.emissive.setRGB(1,.12+.45*burn,.02);d.fireballs.material.emissiveIntensity=.6+burn*.7;
    for(let i=0;i<6;i++){const a=i*2.39996;d.temp.position.set(Math.cos(a)*e.radius*.19*expand,(i%3-.7)*e.radius*.10*expand+seconds*.6,Math.sin(a)*e.radius*.19*expand);d.temp.rotation.set(a,age*2,a*.4);const size=e.radius*(.13+.085*(i%2))*expand*(.8+.2*fade);d.temp.scale.set(size,size*(.65+age*.45),size);d.temp.updateMatrix();d.fireballs.setMatrixAt(i,d.temp.matrix);}d.fireballs.instanceMatrix.needsUpdate=true;
    if(d.blastGlow){d.blastGlow.scale.setScalar(e.radius*(.45+expand*.55));d.blastGlow.material.opacity=.30*Math.exp(-seconds*9);}
    d.rings.forEach((r,i)=>{r.rotation.x=Math.PI/2;r.position.y=-(e.y??1.3)+.12+i*.06;r.scale.setScalar(e.radius*(.12+.98*(1-Math.exp(-seconds*(i?7:13)))));r.material.opacity=(i?.75:.5)*Math.exp(-seconds*(i?7:5));});
    for(let i=0;i<12;i++){const a=i*2.39996,r=e.radius*(.18+.80*expand);d.temp.position.set(Math.cos(a)*r,-(e.y??1.3)+.15+Math.sin(age*Math.PI)*.25,Math.sin(a)*r);d.temp.rotation.set(0,a,0);const size=e.radius*(.035+.10*age);d.temp.scale.set(size*1.7,size*.55,size);d.temp.updateMatrix();d.dust.setMatrixAt(i,d.temp.matrix);}d.dust.instanceMatrix.needsUpdate=true;d.dust.material.opacity=.24*Math.sin(age*Math.PI)*fade;
  }else if(e.type==='frameSlash'){
    g.position.y=ground(e.x,e.z)+.65;g.rotation.y=yaw;
    const swing=1-(1-age)**2;
    d.rings.forEach((r,i)=>{
      r.visible=i<2||!!e.counter;
      r.rotation.set(-Math.PI/2,0,-Math.PI*.92+(reducedMotion?0:(age-.5)*.24));
      r.scale.setScalar(e.radius*(.48+.49*swing)-i*.22);r.position.y=i*.23;
    });
  }else{
    if(['frameCharge','frameMuzzle'].includes(e.type)&&source?.userData.authored){source.updateMatrixWorld(true);source.userData.muzzle.getWorldPosition(g.position);}
    g.quaternion.setFromUnitVectors(FORWARD,d.a.set(Math.sin(yaw),0,Math.cos(yaw)));
    const charge=e.type==='frameCharge',muzzle=e.type==='frameMuzzle',block=e.type==='frameBlock';
    const huntImpact=e.type==='frameImpact'&&e.chassis==='wisp';
    d.rings.forEach((r,i)=>{
      const size=charge?e.radius*(1.25-age*.72)*(1+i*.24):e.radius*(.2+age*1.3)*(1-i*.24);
      r.scale.setScalar(Math.max(.02,size));r.position.set(0,0,charge?i*.26:age*.4-i*.12);r.rotation.z=(i%2?-1:1)*age*3;
      if(charge){r.rotation.y=(i-1)*.18;r.rotation.z+=i*2.1;}
      if(huntImpact){
        r.rotation.set(-Math.PI/2,0,i*Math.PI);
        r.position.set(0,-.80+i*.28,0);
        r.scale.setScalar((.33+age*.55)*(i?1.24:1));
      }
    });
    d.core.scale.set(charge?.06+age*.14:muzzle?.1+fade*.22:.06+fade*.14,charge?.06+age*.14:muzzle?.1+fade*.22:.06+fade*.14,muzzle?fade*(knight?1.5:.75):.1+fade*.16);
    if(block)d.core.scale.multiplyScalar(.7);
    if(d.halo)d.halo.scale.setScalar(charge?1+age*1.2:muzzle?1+fade*(knight?2.45:1.8):.7+fade*1.2);
    if(muzzle&&knight)d.core.material.opacity=.86*fade*fade;
    if(charge){for(const m of d.materials)m.opacity=m.userData.opacity*(.4+age*.6);}
    if(d.feeds){
      g.updateMatrixWorld(true);
      d.feeds.forEach((f,i)=>{
        const bone=source?.userData.model?.getObjectByName(d.wingNames[i]);f.visible=d.wingCores[i].visible=!!bone;
        if(!bone)return;
        d.a.set(0,1.35,0);bone.localToWorld(d.a);g.worldToLocal(d.a);d.wingCores[i].position.copy(d.a);d.wingCores[i].scale.setScalar(.11+age*.09);d.b.set(0,0,-.15);const len=d.a.distanceTo(d.b);
        f.position.copy(d.a).add(d.b).multiplyScalar(.5);f.quaternion.setFromUnitVectors(UP,d.b.sub(d.a).normalize());f.scale.set(.035+age*.025,len,.035+age*.025);
      });
    }
  }
  if(d.smoke){for(let i=0;i<d.smoke.count;i++){const a=i*2.4,spread=e.radius*(.09+age*.22);d.temp.position.set(Math.cos(a)*spread,age*1.35-.3+(i%3)*.16,Math.sin(a)*spread);d.temp.rotation.set(a,age,a*.3);d.temp.scale.setScalar(e.radius*(.05+age*.13));d.temp.updateMatrix();d.smoke.setMatrixAt(i,d.temp.matrix);}d.smoke.instanceMatrix.needsUpdate=true;d.smoke.material.opacity=.18*Math.sin(age*Math.PI)*Math.sqrt(fade);}
  if(d.particles){
    d.particles.visible=!reducedMotion||e.type==='missileBlast';
    if(!d.particles.visible)return;
    const charge=e.type==='frameCharge',slash=e.type==='frameSlash',blast=e.type==='missileBlast',impact=e.type==='frameImpact';
    for(let i=0;i<d.particles.count;i++){
      const seed=d.seeds[i],angle=i*2.39996+seed*.8,span=charge?(1-age)*e.radius*1.8+.12:age*(1.3+seed*2.8),size=(charge?.065:.045+seed*.045)*(charge?.5+age:fade);
      if(blast){const travel=(1-Math.exp(-age*6))*e.radius*(.45+seed*.55);d.temp.position.set(Math.cos(angle)*travel,Math.sin(age*Math.PI)*(.6+seed*2.0)-age*1.4,Math.sin(angle)*travel);}
      else if(impact){
        const compact=e.heavyHit||e.counter||e.variant==='beamContact';
        const travel=compact?(1-Math.exp(-age*7))*(e.radius||.5)*2.05:span,fan=travel*(.35+seed*.25);
        d.temp.position.set(Math.cos(angle)*fan,Math.sin(angle)*fan-age*age*.7,-travel*(.55+seed*.6));
      }
      else if(slash){const a=-1.2+i/(d.particles.count-1)*2.4;d.temp.position.set(Math.sin(a)*e.radius*(.45+age*.65),Math.sin(age*Math.PI)*(.3+seed),Math.cos(a)*e.radius*(.45+age*.65));}
      else d.temp.position.set(Math.cos(angle)*span,Math.sin(angle)*span-(charge?0:age*age*.8),(seed-.5)*span+(charge?-age*.4:age*.6));
      d.temp.rotation.set(angle,seed*6,age*4);d.temp.scale.set(size,size,charge?size:size*(2.5+seed*3));d.temp.updateMatrix();d.particles.setMatrixAt(i,d.temp.matrix);
    }
    d.particles.instanceMatrix.needsUpdate=true;
  }
}

// Select a real rigid armor triangle once, then carry its local discharge on its bone.
function mountArmorArc(g,e,source){
  const d=g.userData,rig=source?.userData.model;if(!rig)return false;source.updateMatrixWorld(true);
  const meshes=[];rig.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
  const ray=new THREE.Raycaster(),dir=new THREE.Vector3(Math.sin(e.yaw),0,Math.cos(e.yaw)),center=new THREE.Vector3();source.getWorldPosition(center);
  let hit;
  for(const height of [2.45,2.0,2.9]){
    ray.set(center.clone().addScaledVector(dir,7).add(new THREE.Vector3(0,height,0)),dir.clone().negate());
    const hits=[];
    for(const mesh of meshes)intersectArmorSurface(mesh,ray,hits);
    hits.sort((a,b)=>a.distance-b.distance);hit=hits[0];if(hit)break;
  }
  if(!hit)return false;
  const mesh=hit.object,geom=mesh.geometry,weights=geom.attributes.skinWeight,indices=geom.attributes.skinIndex,pos=geom.attributes.position;
  const boneIndex=i=>{const w=[weights.getX(i),weights.getY(i),weights.getZ(i),weights.getW(i)];const k=w.indexOf(Math.max(...w));return [indices.getX(i),indices.getY(i),indices.getZ(i),indices.getW(i)][k];};
  const owner=boneIndex(hit.face.a);d.anchor=mesh.skeleton.bones[owner];d.surfaceHit=hit.point.clone();
  const raw=new THREE.Vector3().fromBufferAttribute(pos,hit.face.a),vertex=new THREE.Vector3(),near=[],index=geom.index,indicesCount=index?.count||pos.count;
  // Armor is rigidly weighted. Nearby triangle samples stay on that same articulated part.
  for(let i=Math.max(0,(hit.faceIndex-600)*3);i<Math.min(indicesCount,(hit.faceIndex+601)*3);i+=3){const a=index?index.getX(i):i;vertex.fromBufferAttribute(pos,a);const distance=vertex.distanceTo(raw);if(distance<1.25&&boneIndex(a)===owner)near.push({ids:[a,index?index.getX(i+1):i+1,index?index.getX(i+2):i+2],distance});}
  near.sort((a,b)=>a.distance-b.distance);const surfaces=[];
  for(let i=0;i<Math.min(96,near.length);i++){
    const face=near[Math.floor(i*near.length/Math.min(96,near.length))],v=face.ids.map(j=>mesh.getVertexPosition(j,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
    const point=v[0].clone().multiplyScalar(.2).addScaledVector(v[1],.3).addScaledVector(v[2],.5),normal=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize();
    if(normal.dot(dir)>.05&&point.distanceTo(hit.point)<.8)surfaces.push(d.anchor.worldToLocal(point.addScaledVector(normal,.08)));
  }
  if(!surfaces.length)surfaces.push(d.anchor.worldToLocal(hit.point.clone().addScaledVector(dir,.045)));
  const start=d.anchor.worldToLocal(hit.point.clone().addScaledVector(dir,.08));
  d.contact=start;d.outward=dir.clone().transformDirection(d.anchor.matrixWorld.clone().invert());
  const tangent=new THREE.Vector3(0,1,0).cross(d.outward);if(tangent.lengthSq()<.01)tangent.set(1,0,0);tangent.normalize();const bitangent=d.outward.clone().cross(tangent);
  d.emberDirections=Array.from({length:8},(_,i)=>{const a=i*2.39996+e.id;return d.outward.clone().multiplyScalar(.7).addScaledVector(tangent,Math.cos(a)*.75).addScaledVector(bitangent,Math.sin(a)*.75).normalize();});
  const ends=surfaces.filter(p=>p.distanceTo(start)>.25);
  d.nodes=Array.from({length:3},(_,branch)=>{const goal=(ends.length?ends:surfaces)[Math.floor((branch+.5)*(ends.length||surfaces.length)/3)];return Array.from({length:7},(_,j)=>{if(j===0)return start.clone();const desired=start.clone().lerp(goal,j/6);return surfaces.reduce((best,p)=>p.distanceToSquared(desired)<best.distanceToSquared(desired)?p:best,surfaces[0]).clone();});});
  if(!d.lines){
    const sparkMatHot=new THREE.MeshBasicMaterial({color:e.shielded?'#c6f6ff':'#ffd49a',transparent:true,opacity:1,depthWrite:false,toneMapped:false});
    d.embers=new THREE.InstancedMesh(d.arcGeometry,sparkMatHot,8);d.embers.frustumCulled=false;d.embers.userData.ownedMaterial=true;
    const values=new Float32Array(3*6*2*3),colors=new Float32Array(values.length),geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(values,3));geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    const material=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:1,depthWrite:false,toneMapped:false});
    d.lines=new THREE.LineSegments(geometry,material);d.lines.frustumCulled=false;d.lines.userData.ownedGeometry=d.lines.userData.ownedMaterial=true;g.add(d.lines,d.embers);
    const tubeMat=new THREE.MeshBasicMaterial({color:'#39adff',transparent:true,opacity:.9,depthWrite:false,toneMapped:false});d.tubes=new THREE.InstancedMesh(d.arcGeometry,tubeMat,18);d.tubes.frustumCulled=false;d.tubes.userData.ownedMaterial=true;g.add(d.tubes);d.tubeTransform=new THREE.Object3D();d.tubeDirection=new THREE.Vector3();
    const sparkMat=new THREE.MeshBasicMaterial({color:'#e8fcff',transparent:true,opacity:1,depthWrite:false,toneMapped:false});d.crawlers=new THREE.InstancedMesh(d.sparkGeometry,sparkMat,3);d.crawlers.frustumCulled=false;d.crawlers.userData.ownedMaterial=true;g.add(d.crawlers);
    if(d.glowTexture){const m=new THREE.SpriteMaterial({map:d.glowTexture,color:'#9fefff',transparent:true,opacity:.3,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});d.flash=new THREE.Sprite(m);d.flash.userData.ownedMaterial=true;d.flash.scale.setScalar(1.1);g.add(d.flash);}
  }
  if(d.flash)d.flash.position.copy(d.contact);
  return true;
}
function updateArmorArc(g,e,source){
  const d=g.userData;if(!d.anchor&&!mountArmorArc(g,e,source)){g.visible=false;return;}g.visible=true;
  d.anchor.updateWorldMatrix(true,false);d.anchor.matrixWorld.decompose(g.position,g.quaternion,g.scale);
  const age=1-e.life/e.maxLife,fade=Math.pow(1-age,.65),positions=d.lines.geometry.attributes.position,colors=d.lines.geometry.attributes.color;let n=0;
  for(let b=0;b<d.nodes.length;b++)for(let i=0;i<6;i++){
    const head=(age*3+b*.19)%1,energy=Math.max(.08,1-Math.abs((i/6)-head)*3.8)*fade;
    const a=d.nodes[b][i],c=d.nodes[b][i+1],tf=d.tubeTransform;tf.position.copy(a).add(c).multiplyScalar(.5);const len=a.distanceTo(c);tf.quaternion.setFromUnitVectors(UP,d.tubeDirection.subVectors(c,a).normalize());tf.scale.set(.055+energy*.025,len,.055+energy*.025);tf.updateMatrix();d.tubes.setMatrixAt(b*6+i,tf.matrix);
    for(const point of [d.nodes[b][i],d.nodes[b][i+1]]){positions.setXYZ(n,point.x,point.y,point.z);colors.setXYZ(n,.18+energy*.75,.5+energy*.5,1);n++;}
  }
  positions.needsUpdate=colors.needsUpdate=true;d.tubes.instanceMatrix.needsUpdate=true;
  for(let b=0;b<3;b++){const t=((age*3+b*.19)%1)*6,i=Math.min(5,Math.floor(t)),tf=d.tubeTransform;tf.position.copy(d.nodes[b][i]).lerp(d.nodes[b][i+1],t-i);tf.quaternion.identity();tf.scale.setScalar(.08+.02*fade);tf.updateMatrix();d.crawlers.setMatrixAt(b,tf.matrix);}d.crawlers.instanceMatrix.needsUpdate=true;
  const burst=clamp((e.maxLife-e.life)/.20);d.embers.visible=burst<1;
  if(d.embers.visible){d.emberDirections.forEach((direction,i)=>{const tf=d.tubeTransform;tf.position.copy(d.contact).addScaledVector(direction,burst*(.6+i*.045));tf.quaternion.setFromUnitVectors(UP,direction);tf.scale.set(.018*(1-burst),.10+.16*(1-burst),.018*(1-burst));tf.updateMatrix();d.embers.setMatrixAt(i,tf.matrix);});d.embers.instanceMatrix.needsUpdate=true;d.embers.material.opacity=1-burst;}
  const flicker=.55+.45*Math.pow(Math.sin(age*97+e.id),2);d.lines.material.opacity=fade*flicker;d.tubes.material.opacity=fade*flicker*.95;d.crawlers.material.opacity=fade*flicker;
  if(d.flash)d.flash.material.opacity=fade*.6*flicker;
}

export function createMissile(geo,glowTexture){
  const root=new THREE.Group(),body=new THREE.Group();root.add(body);const d=root.userData;d.body=body;d.offset=new THREE.Vector3();d.a=new THREE.Vector3();d.b=new THREE.Vector3();d.temp=new THREE.Object3D();
  const shell=new THREE.MeshStandardMaterial({color:'#e7e5d8',metalness:.65,roughness:.34}),metal=new THREE.MeshStandardMaterial({color:'#283640',metalness:.7,roughness:.4}),fire=new THREE.MeshBasicMaterial({color:'#ffad5e',transparent:true,opacity:.85,depthWrite:false,toneMapped:false}),core=new THREE.MeshBasicMaterial({color:'#fff4c4',toneMapped:false});
  const owned=new Set();const add=(shape,mat,pos,scale,parent=body)=>{const m=new THREE.Mesh(shape,mat);m.position.fromArray(pos);m.scale.fromArray(scale);if(!owned.has(mat)){m.userData.ownedMaterial=true;owned.add(mat);}parent.add(m);return m;};
  add(geo.cylinder,shell,[0,0,0],[.13,.65,.13]).rotation.x=Math.PI/2;
  add(geo.cone,metal,[0,0,.45],[.14,.32,.14]).rotation.x=Math.PI/2;
  for(let i=0;i<4;i++){const fin=add(geo.box,metal,[Math.cos(i*Math.PI/2)*.13,Math.sin(i*Math.PI/2)*.13,-.21],[.25,.025,.3]);fin.rotation.z=i*Math.PI/2;}
  d.flame=add(geo.cone,fire,[0,0,-.68],[.15,.65,.15]);d.flame.rotation.x=-Math.PI/2;
  add(geo.sphere,core,[0,0,-.37],[.085,.085,.10]);
  const smokeMat=new THREE.MeshBasicMaterial({color:'#827c79',transparent:true,opacity:.18,depthWrite:false});d.smoke=new THREE.InstancedMesh(geo.sphere,smokeMat,14);d.smoke.frustumCulled=false;d.smoke.userData.ownedMaterial=true;root.add(d.smoke);
  d.trail=new THREE.InstancedMesh(geo.cylinder,fire,13);d.trail.frustumCulled=false;root.add(d.trail);
  if(glowTexture){const mat=new THREE.SpriteMaterial({map:glowTexture,color:'#ffa765',transparent:true,opacity:.6,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});d.glow=new THREE.Sprite(mat);d.glow.userData.ownedMaterial=true;d.glow.position.z=-.45;d.glow.scale.setScalar(1.2);body.add(d.glow);}
  return root;
}
export function updateMissile(root,b,source,ground){
  const d=root.userData,age=(b.age||0)+(d.wakeTime||0);
  const position=(p,out)=>out.set(p.x,ground(p.x,p.z)+(b.y??.9)+.4+1.8*Math.exp(-p.age*3),p.z).addScaledVector(d.offset,Math.exp(-p.age/ .13));
  if(!d.started){d.started=true;const anchor=(b.nova?source?.userData.novaLauncher:null)||source?.userData.armamentLaunchers?.[b.launchSide?'L':'R']||source?.userData.model?.getObjectByName('launcher'+(b.launchSide?'L':'R'));if(anchor){source.updateMatrixWorld(true);anchor.getWorldPosition(d.a);d.offset.set(b.launchX??b.x,ground(b.launchX??b.x,b.launchZ??b.z)+(b.y??.9)+2.2,b.launchZ??b.z);d.offset.subVectors(d.a,d.offset);}}
  position({x:b.x,z:b.z,age:b.age||0},d.body.position);
  const samples=b.trail||[];
  if(samples.length){position(samples[0],d.a);d.b.copy(d.body.position).sub(d.a);if(d.b.lengthSq()>.0001)d.body.quaternion.setFromUnitVectors(FORWARD,d.b.normalize());}
  else d.body.quaternion.setFromUnitVectors(FORWARD,d.a.set(b.vx||0,0,b.vz||1).normalize());
  const wakeFade=d.wake?clamp(1-d.wakeTime/.45):1;d.smoke.material.opacity=.18*wakeFade;d.trail.material.opacity=.85*(d.wake?Math.pow(clamp(1-d.wakeTime/.16),2):1);
  const flame=.8+.16*Math.sin(age*91+b.id);d.flame.scale.y=.65*flame;if(d.glow)d.glow.material.opacity=.5+flame*.1;
  for(let i=0;i<14;i++){
    const sample=samples[i];d.temp.quaternion.identity();
    if(sample){position(sample,d.temp.position);const old=age-sample.age;d.temp.position.y+=old*.35;const size=(.08+old*.6)*clamp((.75-old)/.3);d.temp.scale.setScalar(size);}else d.temp.scale.setScalar(0);
    d.temp.updateMatrix();d.smoke.setMatrixAt(i,d.temp.matrix);
    if(i<13){if(sample){position(sample,d.a);if(i===0)d.b.copy(d.body.position);else position(samples[i-1],d.b);d.temp.position.copy(d.a).add(d.b).multiplyScalar(.5);const length=d.a.distanceTo(d.b);d.temp.quaternion.setFromUnitVectors(UP,d.b.sub(d.a).normalize());const width=.055*clamp(1-(age-sample.age)/.45);d.temp.scale.set(width,length,width);}else d.temp.scale.setScalar(0);d.temp.updateMatrix();d.trail.setMatrixAt(i,d.temp.matrix);}
  }
  d.smoke.instanceMatrix.needsUpdate=d.trail.instanceMatrix.needsUpdate=true;
}

export function applyEnemyImpact(object,enemy){
 const hit=enemy.impact;if(!hit)return;
 let x=0,z=0;
 for(const impulse of [hit,...(hit.previous||[])]){const weight=clamp(impulse.weight||0),age=impulse.elapsed;
  const kick=impulse.strength*(1-Math.exp(-age*60))*Math.exp(-age*(13-weight*4))*(1+weight*.18)*Math.cos(age*weight*5)*clamp((.45-age)/.10);
  x+=Math.sin(impulse.yaw)*kick;z+=Math.cos(impulse.yaw)*kick;
 }
 const scale=Math.min(1,(enemy.boss?.14:.70)/Math.max(.00001,Math.hypot(x,z)));x*=scale;z*=scale;
 object.position.x+=x*.45;object.position.z+=z*.45;
 const yaw=enemy.yaw||0;object.rotation.x+=(z*Math.cos(yaw)+x*Math.sin(yaw))*.18;object.rotation.z-=(x*Math.cos(yaw)-z*Math.sin(yaw))*.18;
}
export function combatCameraKick(effects,player,out,reduced=false){
 out.set(0,0,0);if(reduced)return out;
 let strongest=0;
 const warning=effects.some(e=>e.type==='telegraph'||e.type==='groundWave');
 for(const e of effects){
  if(e.soundOnly)continue;
  const ownRelease=e.sourceId===player.id&&(e.type==='frameMuzzle'||e.type==='frameSlash');
  if(e.type==='bossArrivalImpact'){
   const age=Math.max(0,e.maxLife-e.life),radius=32;
   const range=Math.max(0,1-Math.hypot(e.x-player.x,e.z-player.z)/radius);
   const kick=(e.variant==='drop'?.31:.16)*Math.exp(-age*11)*range*(warning?.26:1);
   if(kick>strongest){strongest=kick;out.set(0,-kick*Math.sin(age*23),0);}
   continue;
  }
  if(e.bossContact&&e.sourceId===player.id){
   const age=Math.max(0,e.maxLife-e.life);
   const strength=(e.bossContact==='ram'?.19:.065)*Math.exp(-age*16)*(warning?.46:1)*(e.shielded?.7:1);
   const kick=strength*Math.sin(Math.min(1,age/.19)*Math.PI*1.4);
   if(strength>strongest){strongest=strength;out.set(-Math.sin(e.yaw)*kick,kick*.30,-Math.cos(e.yaw)*kick);}
   continue;
  }
  const weak=e.outcome==='exposed'||e.outcome==='counter';
  if(e.type==='frameImpact'&&(e.confirmedImpact||weak)&&e.sourceId===player.id){
   const age=Math.max(0,e.maxLife-e.life),range=Math.max(0,1-Math.hypot(e.x-player.x,e.z-player.z)/(e.skillHit||weak?52:14));
   const strength=(e.skillHit?.18:weak?.11:.075)*(1-Math.exp(-age*130))*Math.exp(-age*13)*range*clamp(e.life/.06)*(warning?.36:1);
   if(strength>strongest){
    strongest=strength;
    const yaw=e.yaw||0,impulse=strength*Math.cos(age*43);
    out.set(-Math.sin(yaw)*impulse,Math.sin(age*53)*strength*.45,-Math.cos(yaw)*impulse);
   }
   continue;
  }
  const weight=ownRelease?(e.chassis==='weissritter'?.10:e.chassis==='bulwark'?.085:.045):e.type==='missileBlast'?.12:e.type==='frameImpact'&&e.heavyHit?.028:0;
  if(!weight)continue;
  const age=Math.max(0,(e.maxLife||e.life)-e.life),distance=Math.hypot(e.x-player.x,e.z-player.z);
  const strength=weight*Math.exp(-age*17)*Math.max(0,1-distance/20);
  if(strength<=strongest)continue;strongest=strength;
  if(ownRelease){
   // One coherent counter-kick, then a small return. No random shake per frame.
   const kick=strength*Math.sin(Math.min(1,age/.16)*Math.PI*1.25),yaw=e.yaw||0;
   out.set(-Math.sin(yaw)*kick,kick*.28,-Math.cos(yaw)*kick);
  }else out.set(Math.sin(age*103+e.id)*strength,Math.cos(age*89+e.id)*strength*.6,0);
 }
 return out;
}

// Screen-space torso envelopes protect gameplay silhouettes without another render pass.
export function prepareBlastReadability(group,materials){
 const mask={areas:{value:Array.from({length:8},()=>new THREE.Vector4(-10,-10,0,0))},viewport:{value:new THREE.Vector2(1,1)},stack:{value:1}};
 group.userData.readability=mask;
 for(const material of new Set(materials)){
  material.onBeforeCompile=shader=>{
   shader.uniforms.fxAreas=mask.areas;shader.uniforms.fxViewport=mask.viewport;shader.uniforms.fxStack=mask.stack;
   shader.fragmentShader='uniform vec4 fxAreas[8];\nuniform vec2 fxViewport;\nuniform float fxStack;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`float readable=1.0;vec2 screen=gl_FragCoord.xy/fxViewport;
for(int i=0;i<8;i++){vec4 area=fxAreas[i];float d=length((screen-area.xy)/max(area.zw,vec2(0.00001)));readable=min(readable,mix(0.12,1.0,smoothstep(0.45,1.0,d)));}
diffuseColor.a*=readable*fxStack;
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'blast-readability-v1';
 }
}
const maskCenter=new THREE.Vector3(),maskRight=new THREE.Vector3(),maskUp=new THREE.Vector3(),maskWorld=new THREE.Vector3();
export function updateBlastReadability(group,camera,viewport,bodies,overlap=1){
 const mask=group.userData.readability;if(!mask)return;
 mask.viewport.value.copy(viewport);mask.stack.value=1/Math.max(1,overlap);
 for(let i=0;i<8;i++){
  const area=mask.areas.value[i],body=bodies[i];area.set(-10,-10,0,0);if(!body)continue;
  maskWorld.set(body.x,body.y,body.z);maskCenter.copy(maskWorld).project(camera);if(maskCenter.z< -1||maskCenter.z>1)continue;
  maskRight.set(body.halfWidth||1.5,0,0).applyQuaternion(camera.quaternion).add(maskWorld).project(camera);
  maskUp.set(0,body.halfHeight||2.3,0).applyQuaternion(camera.quaternion).add(maskWorld).project(camera);
  area.set(maskCenter.x*.5+.5,maskCenter.y*.5+.5,Math.max(.005,Math.abs(maskRight.x-maskCenter.x)*.5),Math.max(.005,Math.abs(maskUp.y-maskCenter.y)*.5));
 }
}
