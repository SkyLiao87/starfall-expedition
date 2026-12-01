import * as THREE from './vendor/three.module.js';

const unit=n=>Math.max(0,Math.min(1,n));
const ease=n=>{const p=unit(n);return p*p*(3-2*p);};

export function makePortalSurface(view,parent,position,radius) {
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,
    uniforms:{time:{value:0},accent:{value:new THREE.Color('#a795ff')},power:{value:1}},
    vertexShader:`varying vec2 aperture;
      void main(){aperture=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec2 aperture;
      uniform float time,power;
      uniform vec3 accent;
      void main(){
        float r=max(length(aperture),.001), a=atan(aperture.y,aperture.x+.00001);
        float depth=sqrt(r), t=time*2.05;
        float bend=sin(a*3.0+depth*13.0+t*.55)*.68;
        float spoke=.5+.5*cos(a*4.0+depth*17.0+bend-t);
        float strand=pow(spoke,6.0);
        float veil=.5+.5*sin(depth*27.0-t*1.8+sin(a*5.0+depth*13.0)*1.5);
        float pulse=.5+.5*cos(a*2.0+time*2.9);
        float lip=smoothstep(.72,.97,r)*(.24+.72*pow(pulse,6.0));
        float flow=(strand*(.58+.30*veil)+.10*veil)*smoothstep(.08,.68,r);
        vec3 color=vec3(.008,.010,.029)+accent*(.085*r+(flow+lip)*power);
        color+=vec3(.18,.50,.70)*pow(spoke,16.0)*veil*smoothstep(.35,1.0,r)*power*.66;
        gl_FragColor=vec4(color,1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=view.mesh(view.geo.circle,material,parent,position,[radius,radius,radius],false);
  mesh.userData.ownedMaterial=true;
  return mesh;
}

export const BOSS_ENTRANCE_CUE={drop:'空中目标正在接近',burrow:'地底震动 · 首领正在破土',gate:'裂门开启 · 首领正在入场'};

export function bossGateWalk(arrival,time) {
  const walk=unit((time-arrival.start-.36)/(arrival.end-arrival.start-.66));
  return {walk,weight:ease(walk/.10)*ease((1-walk)/.14)};
}

function makeGroundArrival(view,group,style) {
  const heavy=style==='burrow', dark=view.stage===6?0x665447:0x756250;
  const grit=new THREE.MeshStandardMaterial({color:dark,roughness:.94});
  const rocks=[];
  for(let i=0;i<(heavy?12:7);i++){
    const stone=view.mesh(view.geo.rock,grit,group,[0,0,0],[1,1,1],false);
    if(i===0)stone.userData.ownedMaterial=true;
    rocks.push(stone);
  }
  const haze=[];
  for(let i=0;i<(heavy?8:6);i++){
    const material=new THREE.SpriteMaterial({map:view.glowTexture,color:heavy?0xd2b38a:0xd0c9bb,depthWrite:false,opacity:0});
    const puff=new THREE.Sprite(material);
    puff.renderOrder=28;puff.userData.ownedMaterial=true;group.add(puff);haze.push(puff);
  }
  const ripple=view.ring(group,0xc4dddc,1,.16);
  ripple.material=ripple.material.clone();ripple.userData.ownedMaterial=true;
  return {rocks,haze,ripple};
}

function animateGroundArrival(ground,enemy,age,underFire,reduced) {
  const heavy=enemy.arrival.style==='burrow';
  const impact=unit(age/(heavy?.70:.46)), visibility=(underFire?.32:1)*(reduced?.40:1);
  const radius=enemy.radius;
  ground.ripple.visible=!heavy&&age>=0&&impact<1;
  ground.ripple.scale.setScalar(radius*(.59+1.34*ease(impact)));
  ground.ripple.material.opacity=.64*(1-impact)*visibility;
  for(const [i,stone] of ground.rocks.entries()){
    const delay=(i%3)*.025,u=age-delay,h=heavy?(3.6+i%5*.72):(2.3+i%4*.49),lifetime=heavy?1.06:.67;
    stone.visible=u>=0&&u<lifetime&&(!reduced||i<4);
    if(!stone.visible)continue;
    const angle=i*2.39996+.32,travel=radius*(.40+(heavy?1.20:.91)*ease(u/.7));
    stone.position.set(Math.cos(angle)*travel,Math.max(.13,u*h-u*u*6.5),Math.sin(angle)*travel);
    stone.rotation.set(u*7.4+i,u*9.6,i*.5);
    const size=(heavy?.39:.24)+(i%4)*.075;
    stone.scale.set(size*1.3,size*.81,size).multiplyScalar(1-.95*ease((u-lifetime+.22)/.22));
  }
  for(const [i,puff] of ground.haze.entries()){
    const u=age-(i%3)*.047+.045,phase=unit(u/(heavy?1.12:.64));
    puff.visible=u>0&&phase<1&&(!reduced||i%2===0);
    if(!puff.visible)continue;
    const angle=i*2.39996+.22,r=radius*(.32+ease(phase)*1.18);
    const size=1.9+phase*(heavy?3.7:2.7);
    puff.position.set(Math.cos(angle)*r,.26+phase*(heavy?1.03:.62),Math.sin(angle)*r);
    puff.scale.set(size*1.46,size*(heavy?.85:.59),1);
    puff.material.rotation=i*.89+phase*.35;
    puff.material.opacity=(heavy?.47:.29)*Math.sin(Math.PI*phase)*visibility;
  }
}

export function makeBossEntrance(view,enemy) {
  const group=new THREE.Group();
  const {style}=enemy.arrival;
  const ring=view.ring(group,style==='drop'?0x9ed6f6:0xb7a1ec,enemy.radius*1.15,.12);
  ring.material=ring.material.clone();ring.userData.ownedMaterial=true;
  const portal=style==='gate'?makePortalSurface(view,group,[0,0,0],1):null;
  if(portal)portal.material.uniforms.accent.value.set('#807ac5');
  const trail=style==='drop'?view.mesh(view.geo.cylinder,view.fxMaterial(0xa9ddff).clone(),group,[0,0,0],[.34,1,.34],false):null;
  if(trail)trail.userData.ownedMaterial=true;
  const ground=style==='gate'?null:makeGroundArrival(view,group,style);
  group.userData={ring,portal,trail,ground};
  return group;
}

export function updateBossEntrance(group,actor,enemy,time,floor,reduced,underFire) {
  const {style,start,end,impactAt}=enemy.arrival, elapsed=time-start;
  const p=unit(elapsed/(end-start)), yaw=enemy.yaw||0;
  const {ring,portal,trail,ground}=group.userData;
  actor.visible=elapsed>=0&&(style!=='gate'||elapsed>.35);
  actor.userData.bar.visible=false;
  group.visible=elapsed>=0;
  group.position.set(enemy.x,floor,enemy.z);group.rotation.y=yaw;
  const height=actor.userData.frameBounds.max.y;
  const impactAge=impactAt==null?Infinity:time-impactAt;
  ring.scale.setScalar(enemy.radius*(.80+.17*ease(p/.64)));
  ring.material.opacity=(underFire?.16:.48)*ease(elapsed/.22)*(1-ease(p/.72));
  if(style==='gate'){
    const {walk,weight}=bossGateWalk(enemy.arrival,time);
    const opening=ease(elapsed/.32)*(1-ease((p-.76)/.24));
    const back=enemy.radius*1.70;
    portal.position.set(0,height*.47,-back*.70);
    portal.scale.set(enemy.radius*1.18*Math.max(.01,opening),Math.max(.1,height*.65*opening),1);
    portal.material.uniforms.time.value=reduced?0:time;
    portal.material.uniforms.power.value=(underFire?.30:.48)+.24*opening;
    const travel=ease(walk);
    actor.position.x-=Math.sin(yaw)*back*(1-travel);
    actor.position.z-=Math.cos(yaw)*back*(1-travel);
    actor.scale.setScalar(.46+.54*ease(walk/.47));
    if(!reduced){
      actor.position.y+=.13*Math.abs(Math.sin(walk*Math.PI*4))*weight;
      actor.rotation.z+=Math.sin(walk*Math.PI*4)*.055*weight;
      actor.rotation.x+=.08*Math.sin(walk*Math.PI*8)*weight;
    }
  }else if(style==='burrow'){
    const dig=elapsed<.27?0:ease((elapsed-.27)/.95);
    const lift=1-dig;
    actor.position.y-=Math.max(3,height*.92)*lift;
    actor.rotation.x+=lift*.27;
    if(!reduced&&impactAge>=0)actor.rotation.z+=.095*Math.sin(impactAge*24)*Math.exp(-impactAge*8);
  }else{
    const fall=unit((elapsed-.14)/(impactAt-start-.14));
    const flightLift=(1-fall*fall*fall)*(reduced?5:13);
    const absorb=impactAge>=0?ease(impactAge/.11)*(1-ease((impactAge-.11)/.52)):0;
    const settle=impactAge>=.18?Math.sin((impactAge-.18)*12)*Math.exp(-(impactAge-.18)*9):0;
    actor.position.y+=flightLift-(reduced?.25:.65)*absorb+.24*settle;
    actor.rotation.x+=.10*(1-fall)+.18*absorb-.025*settle;
    actor.scale.y=1-.048*absorb;
    trail.visible=!reduced&&elapsed>.16&&fall<1;
    trail.position.y=flightLift+height*.65+2.8;
    trail.scale.y=4.8;
    trail.material.opacity=(underFire?.12:.34)*Math.sin(Math.PI*fall);
  }
  if(ground)animateGroundArrival(ground,enemy,impactAge,underFire,reduced);
}
