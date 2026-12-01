import * as THREE from './vendor/three.module.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const clamp = value => Math.max(0, Math.min(1, value));
export const ULTIMATE_PALETTES = {
  emp: ['#78e9e0','#e4fffc'],
  barrage: ['#ff9873','#fff0d9'],
  attack: ['#57deff', '#eaffff'],
  shield: ['#649dff', '#def4ff'],
  heal: ['#4fedaa', '#dcffe8'],
  sniper: ['#b58bff', '#f8e9ff'],
};
export const SPECIAL_FX_TYPES=new Set(['dashWake','ultimateCharge','ultimateBurst','bossCharge','bossBurst','railRushFx']);
// Each silhouette has its own rhythm: a slam, a swell, a rotating array or a rising plume.
const BOSS_STYLE = {
  rust:    {color:'#ffc37e',white:'#fff0cc',count:8, height:2.5, twist:.35, drop:true},
  tide:    {color:'#58e4ff',white:'#d6fbff',count:8, height:5.6, twist:2.1, drop:false},
  orbit:   {color:'#bf8aff',white:'#f3dfff',count:6, height:4.6, twist:1.45, drop:false},
  furnace: {color:'#ff8350',white:'#fff3aa',count:10,height:6.8, twist:.5, drop:true},
  prism:   {color:'#6cf9ef',white:'#ecffff',count:4, height:5.2, twist:1.6, drop:false},
  rail:    {color:'#ffa653',white:'#ffefac',count:4, height:3.3, twist:.18, drop:true},
  hive:    {color:'#a6ef5f',white:'#edffbe',count:5, height:6.4, twist:2.4, drop:false},
};
const BOSS_IMPACT_COLORS = {
  fault:BOSS_STYLE.rust, maelstrom:BOSS_STYLE.tide, eclipse:BOSS_STYLE.orbit,
  caldera:BOSS_STYLE.furnace, lens:BOSS_STYLE.prism, overdrive:BOSS_STYLE.rail, bloom:BOSS_STYLE.hive,
};

export function addBossImpactFx(group, event, geo) {
  const {color,white}=BOSS_IMPACT_COLORS[event.bossMove];
  const material=color=>new THREE.MeshBasicMaterial({
    color,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
  });
  const tint=material(color),core=material(white);
  const line=event.type==='beam';
  const shell=new THREE.Mesh(line?geo.plane:geo.fxTorus,tint);
  const filament=new THREE.Mesh(line?geo.box:geo.roleRing,core);
  shell.renderOrder=69;filament.renderOrder=70;
  shell.userData.ownedMaterial=filament.userData.ownedMaterial=true;
  if(!line)shell.rotation.x=filament.rotation.x=-Math.PI/2;
  const fragments=new THREE.InstancedMesh(event.bossMove==='caldera'?geo.rock:geo.octa,tint,line?6:9);
  fragments.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fragments.frustumCulled=false;
  fragments.renderOrder=71;
  group.add(shell,filament,fragments);
  group.userData.bossImpact={shell,filament,fragments,tint,core,pose:new THREE.Object3D()};
}

export function updateBossImpactFx(group,event,ratio,reducedMotion,opacity=1) {
  const {shell,filament,fragments,tint,core,pose}=group.userData.bossImpact;
  const age=1-ratio, fast=1-ratio**3;
  const line=event.type==='beam',radius=event.radius;
  const length=line?Math.hypot(event.tx-event.x,event.tz-event.z):0;
  const height=event.bossMove==='caldera'?4.6:event.bossMove==='fault'?1.7:3.1;
  tint.opacity=ratio**1.25*(reducedMotion?.43:.84)*opacity;
  core.opacity=ratio**2*.88*opacity;
  if(line){
    const rail=event.bossMove==='overdrive',prism=event.bossMove==='lens';
    const curtain=(rail?.88:prism?2.25:1.7)*ratio**.75;
    shell.rotation.set(0,Math.PI/2,0);
    shell.position.y=.12+curtain/2;
    shell.scale.set(length,curtain,1);
    filament.position.y=rail?.18:.42;
    filament.scale.set((rail?.48:.31)*radius*ratio+.03,.065+ratio*.19,length);
  }else{
    shell.position.y=.08;
    shell.scale.set(radius*(.22+.76*fast),radius*(.22+.76*fast),.42);
    filament.position.y=.12;
    filament.scale.setScalar(radius*(.38+.60*fast));
  }
  fragments.visible=!reducedMotion;
  if(reducedMotion)return;
  for(let i=0;i<fragments.count;i++){
    if(line){
      const offset=(i%2?1:-1)*radius*(.19+.47*fast);
      pose.position.set(offset,.22+Math.sin(Math.PI*age)*(i%3+1)*.6,(i+.5)/fragments.count*length-length/2);
      pose.rotation.set(.3*age,0,offset*.45);
      pose.scale.set(.08,.21*ratio,1.35*ratio+.13);
    }else{
      const angle=i*TAU/fragments.count;
      const spread=radius*(.22+.69*fast);
      const lift=height*Math.sin(Math.PI*age**.55)*(.55+.16*(i%4));
      pose.position.set(Math.sin(angle)*spread,.14+lift,Math.cos(angle)*spread);
      pose.rotation.set(age*2,angle,age-.25);
      const size=(.12+.06*(i%3))*ratio;
      pose.scale.set(size,event.bossMove==='caldera'?size*1.8:size*2.6,size);
    }
    pose.updateMatrix();
    fragments.setMatrixAt(i,pose.matrix);
  }
  fragments.instanceMatrix.needsUpdate=true;
}

export function makeSpecialFx(event, geo, glowTexture) {
  const root = new THREE.Group();
  const d = root.userData;
  const style=BOSS_STYLE[event.kind];
  const [color, white] = style?[style.color,style.white]:ULTIMATE_PALETTES[event.kind] || [event.color || '#83e7ff', '#eaffff'];
  const material = (color, opacity) => new THREE.MeshBasicMaterial({
    color, opacity, transparent:true, depthWrite:false, side:THREE.DoubleSide, toneMapped:false,
  });
  const accent = material(color,.6), bright = material(white,.85);
  const owned = new Set();
  const add = (shape, mat=accent, order=65) => {
    const mesh = new THREE.Mesh(shape,mat);
    mesh.renderOrder=order;
    mesh.userData.ownedMaterial=!owned.has(mat);
    owned.add(mat);
    root.add(mesh);
    return mesh;
  };
  const glow = (opacity=.18) => {
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
      map:glowTexture,color,opacity,transparent:true,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending,
    }));
    sprite.userData.ownedMaterial=true;
    sprite.renderOrder=63;
    root.add(sprite);
    return sprite;
  };
  const rings = (count, shape=geo.ring, mat=accent) => Array.from({length:count},()=>{
    const mesh=add(shape,mat);
    mesh.rotation.x=-Math.PI/2;
    return mesh;
  });
  const particles = (shape,count) => {
    const mesh=new THREE.InstancedMesh(shape,bright,count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=false;
    mesh.renderOrder=66;
    mesh.userData.ownedMaterial=!owned.has(bright);
    owned.add(bright);
    root.add(mesh);
    return mesh;
  };
  Object.assign(d,{specialFx:true,accent,bright,temp:new THREE.Object3D(),direction:new THREE.Vector3()});
  if(event.type==='railRushFx'){
    accent.color.set('#ffa351');bright.color.set('#ffd285');
    d.rails=[add(geo.plane,accent,48),add(geo.plane,accent,48)];
    for(const strip of d.rails)strip.rotation.x=-Math.PI/2;
    d.particles=particles(geo.octa,10);d.particles.renderOrder=49;
  }else if(event.type==='bossCharge'||event.type==='bossBurst'){
    d.rings=rings(3,geo.fxArc);
    d.rim=rings(1,geo.roleRing,bright)[0];
    d.pillars=Array.from({length:style.count},()=>add(geo.octa));
    d.core=glow(.12);
    d.particles=particles(geo.octa,style.count*2);
  }else if(event.type==='dashWake'){
    d.rings=rings(2,geo.fxTorus,bright);
    d.glow=glow();
    d.trails=Array.from({length:12},(_,i)=>add(geo.cylinder,i%3===1?bright:accent));
    const points=new Float32Array([
      -.96,1.03,-.36,-.37,1.53,-.06, -.37,1.53,-.06,0,1.72,.06,
      0,1.72,.06,.37,1.53,-.06, .37,1.53,-.06,.96,1.03,-.36,
      -.37,1.53,-.06,-.49,.44,-.30, .37,1.53,-.06,.49,.44,-.30,
      -.96,1.03,-.36,-1.24,.69,-.70, .96,1.03,-.36,1.24,.69,-.70,
      -.37,1.53,-.06,-.81,1.83,-.48, -.81,1.83,-.48,-1.24,.69,-.70,
      .37,1.53,-.06,.81,1.83,-.48, .81,1.83,-.48,1.24,.69,-.70,
      -.49,.44,-.30,-.32,.17,-.47, .49,.44,-.30,.32,.17,-.47,
    ]);
    const outline=new THREE.BufferGeometry();
    outline.setAttribute('position',new THREE.BufferAttribute(points,3));
    const echoMat=new THREE.LineBasicMaterial({color,transparent:true,opacity:.66,depthWrite:false,toneMapped:false});
    d.echoes=Array.from({length:3},(_,i)=>{
      const lines=new THREE.LineSegments(outline,echoMat);
      lines.userData.ownedGeometry=lines.userData.ownedMaterial=i===0;
      lines.renderOrder=66;
      root.add(lines);
      return lines;
    });
    d.particles=particles(geo.octa,12);
  }else if(event.type==='ultimateCharge'){
    d.rings=rings(3,geo.fxArc);
    d.core=glow();
    d.particles=particles(geo.octa,18);
  }else if(event.kind==='sniper'){
    d.beams=[add(geo.cylinder),add(geo.cylinder,bright)];
    d.rings=rings(5,geo.fxTorus);
    d.core=glow();
    d.particles=particles(geo.octa,12);
  }else{
    d.rings=rings(2,geo.ring);
    d.rings.push(...rings(1,geo.roleRing,bright));
    d.core=glow();
    d.particles=particles(geo.octa,28);
    d.targets=(event.targets||[]).map(()=>({
      arcs:rings(2,geo.fxArc),beacon:add(geo.octa,bright),light:glow(.15),
      ribs:event.kind==='shield'?Array.from({length:3},()=>add(geo.escortArc,bright)):[],
    }));
  }
  return root;
}

export function updateSpecialFx(root,event,ground,reducedMotion=false,underFire=false) {
  const d=root.userData;
  const u=clamp(1-event.life/event.maxLife),fade=1-u;
  const r=event.radius||1;
  const yaw=event.yaw||0;
  root.position.set(event.x,ground(event.x,event.z)+(event.y||0),event.z);
  root.rotation.y=yaw;
  const groundRing=(ring,size,height,spin=0)=>{
    ring.position.set(0,height,0);
    ring.rotation.set(-Math.PI/2,0,spin);
    ring.scale.setScalar(size);
  };
  const fillParticles=fn=>{
    const mesh=d.particles,pose=d.temp;
    for(let i=0;i<mesh.count;i++){
      pose.rotation.set(0,0,0);
      fn(pose,i,mesh.count);
      pose.updateMatrix();
      mesh.setMatrixAt(i,pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
  if(event.type==='railRushFx'){
    const brake=event.variant==='brake';
    const energy=brake?Math.pow(fade,2.1):Math.min(1,.65+u*.35);
    d.accent.opacity=energy*(reducedMotion?.23:.44);
    d.bright.opacity=energy*(reducedMotion?.36:.76);
    d.rails.forEach((strip,i)=>{
      strip.position.set((i?1:-1)*3.85,.14,-3.6-(brake?u*1.1:0));
      strip.scale.set(brake?.35:.24,(brake?5.1+u*.8:5.2+2.0*Math.sin(Math.PI*u)),1);
    });
    d.particles.visible=!reducedMotion;
    if(d.particles.visible)fillParticles((pose,i)=>{
      const side=i%2?1:-1,phase=brake?Math.min(1,u*1.25+(i%5)*.13):(u*2.2+i*.137)%1;
      pose.position.set(side*(3.7+phase*.87),.27+Math.sin(phase*Math.PI)*.56,-2.55-phase*(brake?3.4:6.0));
      pose.rotation.set(.65,side*.4,0);pose.scale.set(.07*(1-phase),.16,.55*(.75-phase*.6));
    });
    return;
  }
  if(event.type==='bossCharge'||event.type==='bossBurst'){
    const style=BOSS_STYLE[event.kind],charge=event.type==='bossCharge',quiet=reducedMotion?.62:1;
    const spin=reducedMotion?0:style.twist*u;
    const rise=charge?u:1-Math.pow(fade,3);
    const opacity=(charge?.27+.43*u:Math.pow(fade,1.5)*.81)*(underFire?.58:1);
    d.accent.opacity=opacity*quiet;
    d.bright.opacity=opacity*.86;
    d.core.position.set(0,charge?style.height*.55:style.height*.7,0);
    d.core.scale.setScalar((charge?2.4+3*u:4.2+rise*4)*quiet);
    d.core.material.opacity=opacity*(underFire?.10:.17)*quiet;
    d.rings.forEach((ring,i)=>{
      const radius=charge?r*(1.95-.35*u-.25*i):r*rise*(.59+i*.18);
      groundRing(ring,Math.max(.01,radius),charge?.18+i*style.height*.37:.14+i*.52*fade,spin+i*2.09);
      if(i===2&&!reducedMotion)ring.rotation.x+=.20*fade;
    });
    // Keep the biggest wave thin and low. The red collision warnings draw above it.
    groundRing(d.rim,charge?r*(1.27-.12*u):Math.max(.01,r*rise),.13);
    d.pillars.forEach((part,i)=>{
      const a=i*TAU/style.count+spin;
      const orbit=r*(charge?1.30-.40*u:.32+.42*rise);
      const h=style.height*(charge?.12+.20*u:.28+.40*Math.sin(Math.PI*rise));
      part.position.set(Math.sin(a)*orbit,charge?style.height*(style.drop?1-u*.5:.28+u*.30):h*(style.drop?.55:1.15),Math.cos(a)*orbit);
      part.rotation.set(.13*Math.sin(a),a,0);
      part.scale.set(.16+.17*rise,h*(underFire?.72:1),.16+.17*rise);
    });
    fillParticles((pose,i,count)=>{
      const a=i*TAU/count+(i%3)*.29+spin;
      const radius=r*(charge?2.2-1.45*u:.45+rise*(.40+i%4*.12));
      const h=style.height*(.17+(i%5)*.13);
      pose.position.set(Math.sin(a)*radius,h*(charge?(style.drop?1.6-u:1+u):(style.drop?fade:rise+fade*.5)),Math.cos(a)*radius);
      pose.rotation.y=a;
      pose.scale.set(.08,.18+(i%3)*.14,.08).multiplyScalar(charge?.55+u*.6:fade*1.35);
    });
    return;
  }else if(event.type==='dashWake'){
    root.position.set(0,0,0);
    root.rotation.y=0;
    const points=event.path;
    const first=points[0], last=points.at(-1);
    const sideX=Math.cos(yaw),sideZ=-Math.sin(yaw);
    const lifted=p=>ground(p.x,p.z)+p.y;
    d.accent.opacity=(reducedMotion?.43:.85)*fade;
    d.bright.opacity=.92*fade;
    d.glow.position.set(first.x,lifted(first)+1.03,first.z);
    d.glow.scale.setScalar(3+u*1.6);
    d.glow.material.opacity=(reducedMotion?.09:.30)*fade*fade;
    d.rings.forEach((ring,i)=>{
      const p=i?last:first;
      ring.position.set(p.x,lifted(p)+.95,p.z);
      ring.rotation.set(0,yaw,0);
      ring.scale.setScalar((i?.66:1.08)+u*.68);
    });
    d.echoes.forEach((echo,i)=>{
      const n=Math.floor(i*points.length/3);
      const p=points[n];
      echo.visible=!reducedMotion&&n<points.length-1;
      echo.position.set(p.x,lifted(p)+.22,p.z);
      echo.rotation.y=yaw;
      echo.scale.setScalar(1.04-i*.05);
    });
    d.echoes[0].material.opacity=.88*fade;
    const segments=Math.min(4,points.length-1);
    d.trails.forEach((trail,i)=>{
      const j=Math.floor(i/3), lane=i%3-1;
      trail.visible=j<segments&&(!reducedMotion||lane===0);
      if(!trail.visible)return;
      const a=points[Math.floor(j*(points.length-1)/segments)],b=points[Math.floor((j+1)*(points.length-1)/segments)];
      trail.position.set((a.x+b.x)*.5+sideX*lane*.68,(lifted(a)+lifted(b))*.5+.98+Math.abs(lane)*.38,(a.z+b.z)*.5+sideZ*lane*.68);
      d.direction.set(b.x-a.x,lifted(b)-lifted(a),b.z-a.z);
      const length=d.direction.length();
      trail.quaternion.setFromUnitVectors(UP,d.direction.normalize());
      const width=(lane===0?.092:.14)*(.48+fade*.52);
      trail.scale.set(width,length,width);
    });
    d.particles.visible=!reducedMotion;
    if(!reducedMotion)fillParticles((pose,i,n)=>{
      const sample=points[Math.floor(i*points.length/n)],side=i%2===0?1:-1;
      const spread=side*(.54+u*(.55+(i%5)*.15));
      const drift=u*(.26+(i%4)*.21);
      pose.position.set(sample.x+sideX*spread-Math.sin(yaw)*drift,lifted(sample)+.72+(i%4)*.23,sample.z+sideZ*spread-Math.cos(yaw)*drift);
      pose.rotation.y=yaw;
      pose.scale.set(.04,.045,.31*fade);
    });
    return;
  }
  if(event.type==='ultimateCharge'){
    d.accent.opacity=(reducedMotion?.31:.61)*(.38+u*.62);
    d.bright.opacity=.7*u;
    d.core.position.set(0,1.85,0);
    d.core.scale.setScalar(2.9+u*4.0);
    d.core.material.opacity=(reducedMotion?.10:.30)*u;
    d.rings.forEach((ring,i)=>groundRing(ring,3.3+i*.86-u*(1.2+i*.13),.20+i*.75,reducedMotion?i*2.1:i*2.1+u*(i%2?-2:3)));
    fillParticles((pose,i,n)=>{
      const a=i*TAU/n+(reducedMotion?0:u*3),rad=5.2-u*3.7;
      pose.position.set(Math.cos(a)*rad,.4+(i%6)*.56+u*.6,Math.sin(a)*rad);
      pose.scale.set(.046,.17+u*.26,.046);
    });
    return;
  }
  const glowIntensity=reducedMotion?.13:.35;
  d.accent.opacity=.58*fade;
  d.bright.opacity=.87*fade;
  d.core.position.set(0,1.65,0);
  d.core.material.opacity=glowIntensity*fade*fade;
  d.core.scale.setScalar(5+u*5);
  if(event.kind==='sniper'){
    const length=event.length;
    d.beams.forEach((beam,i)=>{
      beam.position.set(0,1.25,length*.5);
      beam.rotation.x=Math.PI/2;
      const width=(i?.19:r*.67)*(.38+fade*.62);
      beam.scale.set(width,length,width);
    });
    d.beams[0].material.opacity=.28*fade*fade;
    d.rings.forEach((ring,i)=>{
      ring.position.set(0,1.25,Math.min(length,(i+1)*4+u*(7+i*2)));
      ring.rotation.set(0,0,0);
      ring.scale.setScalar((.77+i*.32)*(1+u*.3));
    });
    fillParticles((pose,i)=>{
      const a=i*2.4;
      pose.position.set(Math.cos(a)*r*.58,1.25+Math.sin(a)*r*.45,4+i*3.6+u*4);
      pose.scale.set(.045,.045,.46*fade);
    });
  }else{
    const reach=1-Math.pow(1-u,3);
    d.rings.forEach((ring,i)=>groundRing(ring,r*(.06+reach*(.88-i*.22)),.15+i*.19));
    fillParticles((pose,i,n)=>{
      const angle=i*TAU/n,rad=r*(.10+reach*(.49+(i%5)*.087));
      pose.position.set(Math.cos(angle)*rad,.26+Math.sin(Math.PI*u)*(.36+(i%4)*.68),Math.sin(angle)*rad);
      pose.rotation.z=Math.cos(angle)*.62;
      pose.rotation.x=Math.sin(angle)*.62;
      const height=event.kind==='heal'?1.45:event.kind==='shield'?.84:.43;
      pose.scale.set(.08,height*(.35+fade*.65),.08);
    });
    for(const [i,target] of (event.targets||[]).entries()){
      const parts=d.targets[i], dx=target.x-event.x, dz=target.z-event.z;
      const x=dx*Math.cos(yaw)-dz*Math.sin(yaw),z=dx*Math.sin(yaw)+dz*Math.cos(yaw);
      const y=ground(target.x,target.z)+target.y-root.position.y;
      const shield=event.kind==='shield';
      parts.arcs.forEach((arc,j)=>{
        groundRing(arc,shield?2.65+j*.13:1.48+j*.33,y+.28+j*(shield?1.64:1.16),i+2.9*j+(reducedMotion?0:u*4));
        arc.position.x=x;arc.position.z=z;
      });
      parts.beacon.position.set(x,y+(shield?1.12:1.65+u*2.6),z);
      parts.beacon.rotation.y=u*2.6;
      parts.beacon.scale.set(shield?.11:.18,shield?1.18:1.44*fade,shield?.11:.18);
      parts.ribs.forEach((rib,j)=>{
        rib.position.set(x,y+.22,z);
        rib.rotation.set(0,j*TAU/6,Math.PI*.22);
        rib.scale.set(2.35,2.6,2.35);
      });
      parts.light.position.set(x,y+1.28,z);
      parts.light.scale.setScalar(shield?4.2:3.2);
      parts.light.material.opacity=glowIntensity*fade*.60;
    }
  }
}
