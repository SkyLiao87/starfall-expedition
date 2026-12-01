import assert from 'node:assert/strict';
import {createCampaign} from './campaign.mjs';
import {createGame,deploy,interact,jump,dash,step,saveProgress,STAGES,duoCounterTarget} from './engine.mjs';
import {NATIVE_ENEMIES} from './sectors.mjs';
import {createCombatSoundEvents} from './combat-audio.mjs';
import {sampleBossMotion,sweepFacing} from './boss-motion.mjs';

const tick=(s,seconds)=>{for(let i=0;i<Math.ceil(seconds*100);i++)step(s,{},.01);};
const byKind=(s,kind)=>s.effects.filter(e=>e.type==='telegraph'&&e.variant===kind);
const projectile=(s,boss,damage)=>s.bullets.push({id:99,owner:s.player.id,x:boss.x,z:boss.z,y:1,vx:0,vz:0,size:.2,life:.3,damage});
function arena(stage){
 const c=createCampaign();c.world.current='2,0';c.world.tiles['2,0']={visited:true,biome:stage,gates:{w:true}};
 const s=createGame({seed:27,campaign:c});s.mode='playing';s.spawnTimer=999;s.player.weapons=[];s.allies=[];
 const boss=s.enemies.find(e=>e.boss);delete boss.arrival;boss.attackCooldown=.001;
 s.bossOpening=null;
 Object.assign(boss,{x:0,z:-4});s.enemies=[boss];s.reinforcements=null;
 return {s,boss};
}

for(const [start,destination,dir,stage,kind] of [['1,0','2,0','e',4,'prism'],['0,-1','0,-2','n',5,'rail'],['-1,0','-2,0','w',6,'hive']]){
 const c=createCampaign();c.world.current=start;c.world.tiles[start]={visited:true,biome:1,gates:{[dir]:true}};
 const s=createGame({seed:51,campaign:c});s.mode='base';assert.equal(deploy(s,start),true);s.portalGrace=0;
 const gate=s.pois.find(o=>o.type==='gate'&&o.dir===dir);Object.assign(s.player,{x:gate.x,z:gate.z});assert.equal(interact(s),true);
 assert.equal(s.tile.key,destination);assert.equal(s.stage,stage);assert.equal(s.campaign.world.tiles[start].biome,1,'previously visited biome unchanged');
 const bosses=s.enemies.filter(e=>e.boss);const [boss,partner]=bosses;
 assert.equal(bosses.length,stage===6?1:2);assert.ok(boss?.lair);assert.equal(boss.bossKind,kind);
 assert.ok(Math.hypot(s.player.x-boss.x,s.player.z-boss.z)<=27,'visible on arrival');
 assert.ok(s.obstacles.length>=8&&s.obstacles.every(o=>o.structure&&Math.min(Math.abs(o.x),Math.abs(o.z))>o.r+4),'cardinal exits stay passable');
 assert.ok(s.pois.every(o=>o.type!=='guardian'));
 const oldWins=s.campaign.stats.bosses;
 s.player.weapons=[];
 assert.equal(boss.arrival.style,stage===6?'burrow':'gate');
 if(partner)assert.ok(partner.arrival.start>boss.arrival.start,'paired entrances stagger');
 projectile(s,boss,100000);tick(s,.02);
 assert.equal(boss.hp,boss.maxHp,'entrance blocks damage before the actor settles');
 assert.ok(!s.effects.some(e=>e.targetId===boss.id&&e.contactStyle),'entrance immunity cannot produce an armor burst');
 assert.ok(!s.effects.some(e=>e.owner===boss.id&&e.type==='telegraph'),'attacks begin after entrance');
 s.bullets=[];s.time=Math.max(...bosses.map(e=>e.arrival.end));
 projectile(s,boss,100000);tick(s,.02);
 assert.ok(!s.enemies.includes(boss),'defeat removes the target before the collapse cue ends');
 const defeats=s.effects.filter(e=>e.targetId===boss.id&&e.bossDestroyed);
 assert.deepEqual(defeats.map(e=>e.defeat.kind),[kind],'a defeat supplies exactly one matching render event');
 assert.ok(defeats[0].breakup.size>3&&defeats[0].maxLife>defeats[0].defeat.duration,'debris outlasts the boss collapse');
 if(partner){
  assert.equal(s.bossActive,true);assert.equal(s.campaign.stats.bosses,oldWins);
  assert.ok(!Object.values(s.tile.gates).every(Boolean),'first boss cannot open new exits');
  const partial=createGame({campaign:createCampaign(JSON.parse(JSON.stringify(s.campaign)))});
  assert.deepEqual(partial.enemies.filter(e=>e.boss).map(e=>e.bossKind),[partner.bossKind]);
  projectile(s,partner,100000);tick(s,.02);
 }
 assert.ok(Object.values(s.tile.gates).every(Boolean));assert.equal(s.tile.bossKills,1);assert.equal(s.campaign.stats.bosses,oldWins+1);
 assert.ok(s.pois.find(o=>o.type==='basePortal').open);
 for(const [key,side] of [['3,0','w'],['1,0','e'],['2,1','n'],['2,-1','s']]){
  if(destination==='2,0')assert.ok(s.campaign.world.tiles[key].gates[side]);
 }
 saveProgress(s);const restored=createGame({campaign:createCampaign(JSON.parse(JSON.stringify(s.campaign)))});
 assert.equal(restored.stage,stage);assert.equal(restored.tile.bossKills,1);assert.ok(!restored.enemies.some(e=>e.boss));
 assert.ok(Object.values(restored.tile.gates).every(Boolean));
 console.log('PASS',STAGES[stage].name,'real gate traversal, entry, once-only victory, reciprocal exits, and reload');
}

{
 const {s,boss}=arena(4);s.player.invulnerable=0;
 const hp=s.player.hp;
 tick(s,.03);assert.equal(byKind(s,'prism').length,2);
 tick(s,1.5);assert.equal(s.player.hp,hp,'stand between both beams');
 assert.ok(boss.prismCounter&&boss.exposedTime>2.65,'standing in the gap extends the counterattack window');
 const before=boss.hp;projectile(s,boss,100);tick(s,.02);
 assert.ok(Math.abs(before-boss.hp-136)<1e-6,'actual damage bonus in exposed window');
 assert.ok(s.effects.some(e=>e.targetId===boss.id&&e.outcome==='exposed'&&e.contactStyle==='shot'));
 boss.attackCooldown=.001;tick(s,2.15);
 assert.equal(byKind(s,'prism').length,0,'the lens cannot fire during the earned window');
 tick(s,.75);assert.equal(boss.exposedTime,0);
 assert.equal(boss.prismCounter,false);
 boss.attackCooldown=.001;tick(s,.02);
 const beams=byKind(s,'prism');assert.equal(beams.length,2);
 const [a,b]=beams;assert.ok(Math.abs((a.tx-a.x)*(b.tx-b.x)+(a.tz-a.z)*(b.tz-b.z))<1e-8,'second pattern crosses at 90 degrees');
 console.log('PASS prism gap, cross scan, and timed vulnerability');
}
for(const [x,z,dodged,hpLoss,earned] of [
 [2.59,10,false,0,true],
 [2.61,10,true,0,false],
 [2.61,10,false,21,false],
 [10,10,false,0,false],
 [0,-12,false,0,false],
 [0,40,false,0,false],
]){
 const {s,boss}=arena(4);
 Object.assign(s.player,{x:0,z:10,invulnerable:0});
 tick(s,.02);
 Object.assign(s.player,{x,z,invulnerable:dodged?3:0});
 const hp=s.player.hp;
 tick(s,1.46);
 assert.equal(hp-s.player.hp,hpLoss);
 assert.equal(boss.prismCounter,earned);
 assert.ok(boss.exposedTime>(earned?2.65:1.85)&&boss.exposedTime<=(earned?2.8:2));
}
console.log('PASS prism reward follows the marked corridor, not invulnerability or dodging outside');
{
 const {s,boss}=arena(5);s.player.invulnerable=0;
 const obstacle={x:0,z:18,r:3.1,h:3.6,structure:'rail'};s.obstacles=[obstacle];
 Object.assign(s.player,{x:0,z:8});
 tick(s,.03);
 const [lane]=byKind(s,'ram');assert.ok(lane?.hitsCrate&&lane.tz<obstacle.z-obstacle.r);
 const hp=s.player.hp;
 for(let i=0;i<84;i++)step(s,{x:1},.01);
 tick(s,.64);assert.ok(boss.rush,'body starts moving on warning release');
 tick(s,.54);assert.equal(s.player.hp,hp,'side-step avoids the charge');
 assert.ok(!boss.rush&&boss.exposedTime>1.65);
 assert.ok(Math.abs(boss.z-(obstacle.z-obstacle.r-boss.radius-.22))<.03);
 const bossHp=boss.hp, stopZ=boss.z;
 projectile(s,boss,100);tick(s,.02);
 assert.equal(boss.hp,bossHp-136,'attacking a stalled boss earns a damage bonus');
 assert.ok(s.effects.some(e=>e.targetId===boss.id&&e.outcome==='exposed'&&e.targetClass==='boss'));
 boss.attackCooldown=0;tick(s,.20);
 assert.equal(boss.z,stopZ,'stalled boss holds its position');
 assert.equal(byKind(s,'clamp').length,0);
 tick(s,1.8);
 assert.equal(boss.exposedTime,0);
 if(!byKind(s,'clamp').length){boss.attackCooldown=.001;tick(s,.02);}
 assert.equal(byKind(s,'clamp').length,2);
 console.log('PASS side-step, crate stop, bonus damage, stalled attack and resumed clamp lanes');
}
for(const dt of [.01,.05]){
 const {s,boss}=arena(5);s.obstacles=[];boss.contactCooldown=999;
 Object.assign(s.player,{x:0,z:18,invulnerable:0});
 step(s,{},dt);assert.equal(byKind(s,'ram')[0].hitsCrate,false);
 const hp=s.player.hp;
 while(!boss.rush&&s.time<2)step(s,{},dt);
 assert.ok(boss.rush&&boss.z<0);assert.equal(s.player.hp,hp,'far end of lane is harmless until the body reaches it');
 let hitZ;
 while(boss.rush&&s.time<3){
  step(s,{},dt);
  if(hitZ==null&&s.player.hp<hp)hitZ=boss.z;
 }
 assert.ok(hitZ>=13,'rush reaches the player at both supported time steps');
 assert.equal(s.damageLog.length,1);
 assert.ok(!boss.exposedTime,'an unobstructed charge does not expose the boss');
}
console.log('PASS charge damage follows the bumper at 100 Hz and 20 Hz');
{
 const {s,boss}=arena(6);
 tick(s,.03);assert.equal(byKind(s,'hatch').length,2);tick(s,2.1);
 const buds=s.enemies.filter(e=>e.species==='bud');assert.equal(buds.length,2);assert.ok(buds.every(e=>e.type==='fast'&&e.hp>0));
 boss.attackCooldown=.001;tick(s,.02);assert.equal(byKind(s,'spore').length,1);
 const spore=byKind(s,'spore')[0];s.player.x=3;tick(s,.12);assert.equal(spore.x,3,'warning tracks early movement');
 tick(s,.86);const lock=spore.x;s.player.x=10;tick(s,.09);assert.equal(spore.x,lock,'warning freezes before impact');
 projectile(s,boss,boss.maxHp*.52);tick(s,.03);
 assert.equal(boss.enraged,true);assert.equal(byKind(s,'hatch').length,0,'second phase waits for the active warning');
 tick(s,1.3);assert.ok(s.effects.some(e=>e.type==='telegraph'&&e.bossMove==='bloom'),'low-health phase opens with the ultimate after the current tell');
 tick(s,5.5);assert.equal(byKind(s,'hatch').length,3,'low-health phase still expands planting on the next cycle');
 console.log('PASS hive planting, real minions, tracking lock, and second phase');
}
{
 const {s,boss}=arena(6);
 tick(s,.02);
 const warnings=byKind(s,'hatch'),pod=s.enemies.find(e=>e.id===warnings[0].podId);
 const kills=s.player.kills,energy=s.player.energy;
 projectile(s,pod,pod.hp/2);tick(s,.02);
 assert.ok(byKind(s,'hatch').includes(warnings[0]),'a damaged pod still incubates');
 projectile(s,pod,pod.hp+1);tick(s,.02);
 assert.deepEqual(byKind(s,'hatch'),[warnings[1]],'destroying one pod cancels only its own threat');
 assert.ok(s.effects.some(e=>e.variant==='hatchClear'&&e.targetId===pod.id&&e.material==='spore'));
 assert.ok(!s.effects.some(e=>e.targetId===pod.id&&e.outcome==='hit'),'pod clear replaces the ordinary hit at the green core');
 assert.equal(s.player.kills,kills);assert.equal(s.pickups.length,0);
 assert.ok(s.player.energy-energy<.1,'no kill rewards for shooting a pod');
 tick(s,2.1);
 const buds=s.enemies.filter(e=>e.species==='bud');
 assert.equal(buds.length,1);assert.ok(!s.enemies.some(e=>e.hatchWarningId!=null));
 assert.ok(buds[0].x*warnings[1].x>0,'the surviving pod hatches on its own side');
 boss.attackCooldown=0;boss.pattern=0;tick(s,.02);
 assert.equal(byKind(s,'hatch').length,2);
 projectile(s,boss,boss.hp*2);tick(s,2.1);
 assert.ok(!s.enemies.some(e=>e.hatchWarningId!=null||e.species==='bud'));
 assert.equal(byKind(s,'hatch').length,0,'victory clears pending incubation');
 console.log('PASS shootable pods, isolated cancellation and lair cleanup');
}

for(const [stage,native] of NATIVE_ENEMIES.entries()){
 const c=createCampaign();c.world.current='1,0';c.world.tiles['1,0']={visited:true,biome:stage,gates:{}};
 const s=createGame({seed:21,campaign:c});s.spawnTimer=0;s.player.weapons=[];s.player.invulnerable=999;s.allies=[];
 tick(s,15);
 const natives=s.enemies.filter(e=>e.species===native.id);
 assert.ok(natives.length>0,STAGES[stage].name+' spawns its own creature');
 assert.ok(natives.every(e=>e.type===native.role));
 assert.ok(s.enemies.every(e=>!e.species||e.species===native.id));
}
console.log('PASS all seven biome-exclusive regular enemies spawn in their own sectors');

for(const dt of [.01,.05])for(const [stage,move,voice] of [[4,'refraction','bossLand'],[5,'ram','bossBurrow']]){
 const c=createCampaign();c.world.current='2,0';c.world.tiles['2,0']={visited:true,biome:stage};
 const s=createGame({campaign:c,seed:65});s.spawnTimer=999;s.player.weapons=[];
 s.player.x=0;s.player.z=16;
 const [lead,partner]=s.enemies;
 const {readyAt}=s.bossOpening;
 assert.ok(readyAt>=partner.arrival.end+.45,'first tell gives both bosses a settle beat');
 const heard=[],sound=createCombatSoundEvents(name=>heard.push(name));
 while(!s.effects.some(e=>e.bossOpener)&&s.time<readyAt+.3){
  step(s,{},dt);sound(s);sound(s);
  if(s.time<readyAt)assert.equal(s.effects.some(e=>e.type==='telegraph'),false,'no early attack during entrance or settling');
 }
 const threats=s.effects.filter(e=>e.type==='telegraph');
 assert.ok(threats.length&&threats.every(e=>e.bossOpener&&e.owner===lead.id&&e.bossMove===move&&e.life>1));
 assert.equal(s.bossOpening,null);
 assert.equal(heard.filter(name=>name===voice).length,1,'one synchronous impact sound');
 assert.equal(heard.filter(name=>name==='warn:'+move).length,1,'the opening warning gets its own cue');
}
console.log('PASS entrance impact deduplication, settle gaps and a single first warning at 20 and 100 Hz');

function dualArena(stage){
 const c=createCampaign();c.world.current='2,0';c.world.tiles['2,0']={visited:true,biome:stage,gates:{w:true}};
 const s=createGame({seed:51,campaign:c});s.spawnTimer=999;s.reinforcements=null;s.player.weapons=[];s.allies=[];
 s.player.invulnerable=999;
 const bosses=s.enemies.filter(e=>e.boss);
 for(const boss of bosses)delete boss.arrival;
 s.bossOpening=null;
 return {s,bosses};
}
const warnings=s=>s.effects.filter(e=>e.type==='telegraph');
// A follow-up is its own readable attack, with recovery before and after it.
for(const dt of [.01,.05])for(const stage of [4,5]){
 const {s,bosses:[lead,partner]}=dualArena(stage);
 s.obstacles=[];s.pois=[];
 Object.assign(lead,{x:0,z:stage===4?0:-3,attackCooldown:0});
 Object.assign(partner,{x:-7,z:5,attackCooldown:3.6});
 Object.assign(s.player,{x:0,z:19,invulnerable:0,items:{}});
 const hp=s.player.hp;
 const expected=stage===4?'sweep':'rustWave';
 let leadRecovered, partnerStarted, waveEnd, jumped=false, evaded=false;
 for(let i=0;i<900&&waveEnd==null;i++){
  const attack=s.effects.find(e=>e.owner===partner.id&&e.duoLink);
  if(attack){
   assert.equal(attack.bossMove,expected);
   partnerStarted??=s.time;
   assert.ok(s.effects.filter(e=>e.type==='telegraph'||e.type==='groundWave').every(e=>e.owner===partner.id));
   if(stage===5&&attack.type==='groundWave'&&!jumped){
    const distance=Math.hypot(s.player.x-attack.x,s.player.z-attack.z);
    if((distance-attack.front)/attack.radius*attack.maxLife<.31){assert.ok(jump(s));jumped=true;}
   }
  }
  const counter=duoCounterTarget(s);
  if(counter===lead.id)leadRecovered??=s.time;
  if(counter===partner.id){waveEnd=s.time;break;}
  // Leave the locked ram lane, or cross into the first sweep lane after it has fired.
  const freightDodge=stage===5&&(!!lead.rush||warnings(s).some(e=>e.owner===lead.id&&e.variant==='ram'));
  const playerX=freightDodge&&s.player.x<5.9?1:stage===4&&attack?.sweepStep===2?-1:0;
  if(stage===4&&attack?.sweepStep===2&&!evaded){
   s.player.yaw=-Math.PI/2;
   assert.ok(dash(s));
  }
  if(playerX)evaded=true;
  step(s,{x:playerX},dt);
 }
 assert.ok(evaded&&leadRecovered!=null&&partnerStarted!=null&&waveEnd!=null,'both warnings and recoveries are reachable');
 assert.ok(partnerStarted-leadRecovered>=.70,'the first counter window stays protected');
 assert.ok(s.dualAttackReadyAt-waveEnd>=.90,'full counter window after the pair attack');
 assert.equal(s.player.hp,hp,`stage ${stage}: dodge and jump routes avoid both attacks`);
}
console.log('PASS distinct archive/freight handoffs, safe routes and recovery at 20 and 100 Hz');
for(const stage of [4,5]){
 const {s,bosses:[lead,partner]}=dualArena(stage);
 s.obstacles=[];s.pois=[];
 Object.assign(lead,{x:0,z:stage===4?0:-3,attackCooldown:0});
 Object.assign(partner,{x:-7,z:5,attackCooldown:3.6});
 Object.assign(s.player,{x:0,z:19,invulnerable:0,items:{}});
 const hp=s.player.hp;
 for(let i=0;i<470&&s.duoFollowUp==null;i++){
  step(s,{x:stage===5&&s.player.x<5.9?1:0},.01);
 }
 assert.equal(duoCounterTarget(s),lead.id);
 assert.ok(s.duoFollowUp&&s.duoFollowUp.owner===partner.id,'the partner reserves a turn');
 // Change position during the reaction window, after the opener has already resolved.
 if(stage===4){
  s.player.yaw=Math.PI/2;
  assert.ok(dash(s));
  // Finish crossing the old beam while the first counter window is open.
  for(let i=0;i<64;i++)step(s,{x:1},.01);
 }else{
  for(let i=0;i<64;i++)step(s,{x:1},.01);
 }
 tick(s,.12);
 const attack=warnings(s).filter(e=>e.owner===partner.id&&e.duoLink);
 assert.equal(attack.length,stage===4?2:3,JSON.stringify({stage,x:s.player.x,z:s.player.z,moves:attack.map(e=>e.bossMove)}));
 assert.ok(attack.every(e=>e.bossMove===(stage===4?'orbitCross':'slag')));
 const locked=attack.map(e=>[e.x,e.z,e.tx,e.tz]);
 // Once the markers appear, they stay fixed even if the player reverses direction.
 if(stage===4){
  const line=attack[0];
  const dx=line.tx-line.x,dz=line.tz-line.z,length=Math.hypot(dx,dz);
  for(let i=0;i<113;i++)step(s,{x:(dx-dz)/length,z:(dz+dx)/length},.01);
 }else{
  const dx=attack[2].x-attack[0].x,dz=attack[2].z-attack[0].z,length=Math.hypot(dx,dz);
  for(let i=0;i<98;i++)step(s,{x:dz/length,z:-dx/length},.01);
 }
 assert.deepEqual(attack.map(e=>[e.x,e.z,e.tx,e.tz]),locked);
 for(let i=0;i<120&&duoCounterTarget(s)!==partner.id;i++)step(s,{},.01);
 assert.equal(duoCounterTarget(s),partner.id);
 assert.ok(s.dualAttackReadyAt-s.time>=.90);
 assert.equal(s.player.hp,hp,`stage ${stage}: the alternate attack has a dodge route`);
}
console.log('PASS changing position during recovery selects both alternate relays; markers stay locked');
{
 const {s,bosses:[prism,orbit]}=dualArena(4);
 s.obstacles=[];s.pois=[];
 Object.assign(s.player,{x:0,z:19,invulnerable:0,items:{}});
 Object.assign(prism,{x:0,z:0,attackCooldown:0});
 Object.assign(orbit,{x:0,z:-9,attackCooldown:2});
 const playerHp=s.player.hp;
 tick(s,.40);
 assert.ok(warnings(s).every(w=>w.owner===prism.id));
 assert.ok(Math.abs(orbit.x)>.15,'waiting partner moves off the casting boss line');
 assert.equal(duoCounterTarget(s),null);
 tick(s,1.08);
 assert.equal(s.player.hp,playerHp,'staying in the displayed corridor avoids both beams');
 assert.equal(duoCounterTarget(s),prism.id);
 const oldOrbit=orbit.hp;
 projectile(s,orbit,100);tick(s,.01);
 assert.equal(oldOrbit-orbit.hp,100,'the supporting boss has no recovery bonus');
 const oldPrism=prism.hp;
 projectile(s,prism,100);tick(s,.01);
 assert.equal(oldPrism-prism.hp,136,'the safe corridor retains its stronger counter');
 prism.exposedTime=0;prism.prismCounter=false;prism.attackCooldown=0;
 tick(s,.74);
 assert.equal(warnings(s)[0]?.owner,orbit.id,'the second boss picks up the turn when both are ready');
}
{
 const {s,bosses:[rail,rust]}=dualArena(5);
 s.obstacles=[];s.pois=[];
 Object.assign(s.player,{x:0,z:16,invulnerable:0,items:{}});
 Object.assign(rail,{x:-12,z:2,attackCooldown:999});
 Object.assign(rust,{x:0,z:0,attackCooldown:0});
 tick(s,1.65);
 assert.equal(duoCounterTarget(s),null,'the recovery starts after the traveling wave');
 tick(s,.80);
 assert.equal(duoCounterTarget(s),rust.id);
 const old=rust.hp;
 projectile(s,rust,100);tick(s,.01);
 assert.equal(old-rust.hp,118,'a clean follow-up rewards the player');
 const x=rust.x,z=rust.z;
 tick(s,.40);
 assert.deepEqual([rust.x,rust.z],[x,z],'the counter target stays in reach while recovering');
 tick(s,.40);
 assert.equal(duoCounterTarget(s),null);
 const hp=rust.hp;
 projectile(s,rust,100);tick(s,.01);
 assert.equal(hp-rust.hp,100,'the counter bonus expires with recovery');
}
console.log('PASS dual positioning, protected recovery, and counter damage');
for(const stage of [4,5]){
 const {s,bosses}=dualArena(stage);
 bosses.forEach(b=>b.attackCooldown=0);
 const seen=new Set();
 let lastOwner=null,lastOccupied=0,minGap=Infinity;
 for(let i=0;i<740;i++){
  step(s,{},.01);
  const owners=new Set([...warnings(s).map(e=>e.owner),...s.effects.filter(e=>e.type==='groundWave').map(e=>e.owner),...bosses.filter(b=>b.rush).map(b=>b.id)]);
  assert.ok(owners.size<=1,'the second boss waits for active warnings');
  for(const owner of owners){
   if(lastOwner!==null&&lastOwner!==owner)minGap=Math.min(minGap,s.time-lastOccupied);
   seen.add(owner);lastOwner=owner;lastOccupied=s.time;
  }
 }
 assert.deepEqual(seen,new Set(bosses.map(b=>b.id)));
 assert.ok(minGap>=.71&&minGap<=.75,`both bosses can act, with .72s after the last strike or rush: ${minGap}`);
 console.log('PASS',STAGES[stage].name,'separated full attacks, minimum recovery',minGap.toFixed(2),'seconds');
}

function waveArena(distance) {
 const {s,bosses:[rail,rust]}=dualArena(5);
 s.obstacles=[];s.pois=[];
 Object.assign(s.player,{x:0,z:distance,invulnerable:0});
 Object.assign(rust,{x:0,z:0,attackCooldown:0,contactCooldown:999});
 Object.assign(rail,{x:24,z:-5,attackCooldown:999});
 return {s,rust};
}
for(const dt of [.01,.05]){
 const results=[];
 for(const [distance,leap] of [[7,false],[12,false],[12,true],[14.4,false]]){
  const {s}=waveArena(distance);
  let jumped=false;
  while(s.time<2.6){
   const wave=s.effects.find(e=>e.type==='groundWave');
   if(leap&&!jumped&&wave&&(distance-wave.front)/wave.radius*wave.maxLife<=.30){
    assert.equal(jump(s),true);
    jumped=true;
   }
   step(s,{},dt);
  }
  if(leap)assert.ok(jumped);
  assert.equal(s.damageLog.length,leap||distance>14.1?0:1);
  results.push(s.damageLog[0]?.time);
 }
 assert.ok(results[0]>1.8&&results[1]-results[0]>.25,'impact follows distance at both simulation step sizes');
}
{
 const {s,rust}=waveArena(12);
 tick(s,1.58);
 assert.ok(s.effects.some(e=>e.type==='groundWave'));
 projectile(s,rust,100000);
 tick(s,.94);
 assert.equal(s.damageLog.length,0);
 assert.ok(!s.effects.some(e=>e.type==='groundWave'),'destroying the source clears its active wave');
}
console.log('PASS visible wave crossing, timed jump, range limit and owner cleanup');

{
 const {s,bosses:[first,survivor]}=dualArena(5);
 first.attackCooldown=0;tick(s,.02);
 assert.equal(warnings(s)[0]?.owner,first.id);
 survivor.attackCooldown=0;
 projectile(s,first,first.hp*2);tick(s,.01);
 assert.equal(warnings(s).length,0,'defeated boss cancels its pending attack');
 tick(s,1.31);assert.equal(warnings(s).length,0,'survivor waits through the handoff');
 tick(s,.06);assert.equal(warnings(s)[0]?.owner,survivor.id);
 console.log('PASS 1.35s handoff when the casting boss falls');
}

{
 const {s,bosses:[first,survivor]}=dualArena(4);
 survivor.attackCooldown=0;tick(s,.02);
 assert.equal(warnings(s).length,3);
 projectile(s,first,first.hp*2);tick(s,.01);
 assert.ok(warnings(s).every(w=>w.owner===survivor.id));
 assert.equal(warnings(s).length,3,'survivor keeps its existing windup');
 survivor.attackCooldown=0;
 tick(s,2.24);assert.equal(warnings(s).length,0);
 assert.equal(duoCounterTarget(s),survivor.id);
 const recovery=s.dualAttackReadyAt-s.time;
 assert.ok(recovery>1.28&&recovery<=1.34,'the surviving attack earns a full solo counter window');
 tick(s,recovery-.04);assert.equal(warnings(s).length,0,'handoff leaves recovery after the last surviving strike');
 tick(s,.08);assert.equal(warnings(s)[0]?.owner,survivor.id);
 console.log('PASS ongoing survivor attack resolves before it can start another');
}

{
 const {s,bosses:[prism,orbit]}=dualArena(4);
 s.obstacles=[];s.pois=[];
 Object.assign(s.player,{x:0,z:20,invulnerable:0});
 Object.assign(orbit,{x:0,z:0,attackCooldown:0});
 prism.attackCooldown=999;
 tick(s,.01);
 const lanes=byKind(s,'sweep');
 assert.deepEqual(lanes.map(lane=>lane.sweepStep),[1,2,3]);
 const hp=s.player.hp;
 tick(s,1.21);
 assert.deepEqual(byKind(s,'sweep').map(lane=>lane.sweepStep),[2,3]);
 assert.equal(s.player.hp,hp,'the first lane leaves the center open');
 for(let i=0;i<47;i++)step(s,{x:-1},.01);
 tick(s,.04);
 assert.deepEqual(byKind(s,'sweep').map(lane=>lane.sweepStep),[3]);
 assert.equal(s.player.hp,hp,'moving into the spent lane clears the center in time');
 tick(s,.5);
 assert.equal(byKind(s,'sweep').length,0);
 assert.equal(s.player.hp,hp);
 console.log('PASS the chained sweep gives a real walking escape between strikes');
}

for(const [stage,key,move,gap,near,far,impactSound] of [
 [4,'2,0','refraction',1.30,'sweep','orbitCross','prismContact'],
 [5,'0,-2','ram',1.44,'rustWave','slag','railContact'],
])for(const outcome of ['dodge','hit','shield','flank']){
 const c=createCampaign({world:{current:key,tiles:{[key]:{visited:true,biome:stage}}}});
 const s=createGame({campaign:c,seed:65});
 s.spawnTimer=999;s.player.weapons=[];s.reinforcements=null;s.player.z=16;
 const [lead,partner]=s.enemies.filter(e=>e.lair);
 const hp=s.player.hp,sounds=[],contacts=new Map();
 const sound=createCombatSoundEvents(name=>sounds.push(name));
 const stayInDanger=outcome==='hit'||outcome==='shield';
 if(outcome==='shield')s.player.items.shield=1;
 let counter,reply,postReply,firstCast,relocated;
 for(let i=0;i<750&&!postReply;i++){
  const tell=s.effects.find(e=>e.bossOpener&&e.type==='telegraph');
  const input={};
  if(tell){
   firstCast=tell.bossCast;
   const dx=tell.tx-tell.x,dz=tell.tz-tell.z,length=Math.hypot(dx,dz);
   if(stage===4&&stayInDanger&&tell.life<.14)Object.assign(s.player,{x:tell.x+dx/length*15,z:tell.z+dz/length*15});
   if(stage===5&&!stayInDanger&&tell.life>.36&&tell.life<1.12)Object.assign(input,{x:dz/length,z:-dx/length});
  }
  if(counter&&outcome==='flank'&&!relocated){
   const beam=s.duoFollowUp.beam;
   if(beam)Object.assign(s.player,{x:beam.x+beam.sx*15+beam.sz*10,z:beam.z+beam.sz*15-beam.sx*10});
   else Object.assign(s.player,{x:partner.x,z:partner.z+23});
   relocated=true;
  }
  const relay=!stayInDanger&&s.effects.find(e=>e.duoOpeningLink);
  if(relay?.type==='groundWave'&&relay.approaching.has(s.player.id)){
   const remaining=(Math.hypot(relay.x-s.player.x,relay.z-s.player.z)-relay.front)/relay.radius*relay.maxLife;
   if(remaining<=.29)jump(s);
  }else if(relay?.sweepStep===2)input.x=-1;
  else if(relay?.bossMove==='orbitCross'){
   const angle=Math.atan2(relay.tx-relay.x,relay.tz-relay.z)+Math.PI/4;
   Object.assign(input,{x:Math.sin(angle),z:Math.cos(angle)});
  }else if(relay?.slagStep)Object.assign(input,{x:Math.cos(relay.castYaw),z:-Math.sin(relay.castYaw)});
  step(s,input,.02);sound(s);
  if(!firstCast)continue;
  for(const e of s.effects)if(e.bossContact&&e.sourceId===s.player.id)contacts.set(e.id,e);
  const target=duoCounterTarget(s);
  if(!counter&&target===lead.id){
   assert.equal(s.duoFollowUp?.owner,partner.id,'the opening passes the turn to the partner');
   counter={time:s.time,hp:s.player.hp};
   assert.ok(Math.abs(s.dualAttackReadyAt-s.time-gap)<.001);
   assert.equal(s.duoOpeningRecovery,true);
  }
  if(counter&&!reply){
   const e=s.effects.find(e=>e.type==='telegraph'&&e.bossCast&&e.bossCast!==firstCast);
   if(e)reply={...e,time:s.time};
  }
  if(reply&&target===partner.id)postReply=s.dualAttackReadyAt-s.time;
 }
 assert.ok(counter&&reply&&reply.duoOpeningLink,'the protected interval ends with a marked opening reply');
 assert.ok(reply.time-counter.time>=gap-.001&&reply.time-counter.time<=gap+.021);
 if(outcome==='dodge'||outcome==='flank')assert.equal(reply.bossMove,outcome==='flank'?far:near);
 assert.ok(Math.abs(postReply-1.38)<.001,'finish the reply before the next protected counter window');
 assert.equal(contacts.size,stayInDanger?1:0);
 assert.equal(outcome==='hit',counter.hp<hp);
 if(stayInDanger){
  const [contact]=contacts.values();
  assert.equal(contact.bossContact,move);
  assert.equal(contact.shielded,outcome==='shield');
 }
 assert.equal(sounds.filter(name=>name===impactSound).length,outcome==='hit'?1:0);
 assert.equal(sounds.filter(name=>name===`strike:${move}`).length,1);
 if(outcome==='dodge'||outcome==='flank'){
  const reset=s.duoReset, origin={x:partner.x,z:partner.z};
  assert.equal(s.player.hp,hp,'each relay can be escaped with its advertised response');
  assert.equal(reset.owner,partner.id,'the spent boss owns the visible counter');
  assert.equal(reset.move,reply.bossMove);
  tick(s,.21);
  assert.equal(duoCounterTarget(s),partner.id);
  assert.ok(Math.hypot(partner.x-origin.x,partner.z-origin.z)<.07,'plant through the first part of the cooldown');
  tick(s,.69);
  assert.equal(duoCounterTarget(s),partner.id);
  assert.ok(Math.hypot(partner.x-origin.x,partner.z-origin.z)>.15,'recover into movement before the next round');
  tick(s,Math.max(0,reset.end-s.time-.03));
  assert.equal(warnings(s).length,0,'leave the full counter window before the next attack');
  tick(s,.13);
  assert.equal(warnings(s)[0]?.owner,lead.id);
  assert.equal(s.duoReset,null,'the marker state clears as the new turn begins');
 }
}
console.log('PASS both opening relays preserve counter windows and distinguish evade, shield and contact');

for(const [stage,key,nearMove,farMove,closeReply,farReply] of [
 [4,'2,0','scan','refraction','sweep','orbitCross'],
 [5,'0,-2','clamp','ram','rustWave','slag'],
])for(const near of [true,false]){
 const c=createCampaign({world:{current:key,tiles:{[key]:{visited:true,biome:stage}}}});
 const s=createGame({campaign:c,seed:65});
 const [lead,partner]=s.enemies.filter(e=>e.lair);
 s.player.z=16;s.player.invulnerable=100;s.player.weapons=[];s.spawnTimer=999;s.reinforcements=null;
 const until=predicate=>{
  for(let frame=0;frame<650;frame++){const found=predicate();if(found)return found;step(s,{},.02);}
  assert.fail('expected a later-round action');
 };
 until(()=>s.duoReset?.owner===partner.id&&duoCounterTarget(s)===partner.id);
 assert.equal(s.duoTactics,true,'adaptive choices begin after opening');
 Object.assign(s.player,{x:lead.x,z:lead.z+(near?10.5:24)});
 const leadAttack=until(()=>warnings(s).find(e=>e.owner===lead.id&&e.bossCast));
 assert.equal(leadAttack.bossMove,near?nearMove:farMove);
 until(()=>s.duoReset?.owner===lead.id&&duoCounterTarget(s)===lead.id);
 const recovery=s.dualAttackReadyAt-s.time;
 assert.ok(recovery>=1.15);
 Object.assign(s.player,{x:partner.x,z:partner.z+(near?10.5:24)});
 if(!near&&s.duoFollowUp?.beam){
  const b=s.duoFollowUp.beam;
  Object.assign(s.player,{x:b.x+b.sx*13+b.sz*12,z:b.z+b.sz*13-b.sx*12});
 }
 const next=until(()=>warnings(s).find(e=>e.owner===partner.id&&e.bossCast));
 assert.equal(next.bossMove,near?closeReply:farReply);
 assert.ok(warnings(s).every(e=>e.owner===partner.id),'no two heavy warnings overlap');
}

{
 const {s,bosses:[rail,rust]}=dualArena(5);
 s.duoTactics=true;s.pois=[];s.obstacles=[{x:0,z:10,r:3}];
 Object.assign(s.player,{x:0,z:22});
 Object.assign(rail,{x:0,z:0,attackCooldown:0});
 rust.attackCooldown=999;
 tick(s,.02);
 assert.equal(warnings(s)[0]?.bossMove,'clamp','a container between the charge and the player changes the move');
}

{
 const {s,bosses:[prism,orbit]}=dualArena(4);
 s.duoTactics=true;s.pois=[];s.obstacles=[];
 Object.assign(s.player,{x:0,z:22});
 Object.assign(prism,{x:0,z:0,attackCooldown:0,lastBossMove:'refraction',repeatedBossMove:2});
 orbit.attackCooldown=999;
 tick(s,.02);
 assert.equal(warnings(s)[0]?.bossMove,'scan','a viable alternate breaks a repeated regular attack');
}
console.log('PASS later tactics use live positioning, terrain and recent attacks');

for(const [stage,key,leadMove,partnerMove] of [[4,'2,0','lens','eclipse'],[5,'0,-2','overdrive','fault']]){
 for(const mode of ['both','before-cast','during-cast']){
  const s=createGame({seed:65,campaign:createCampaign({world:{current:key,tiles:{[key]:{visited:true,biome:stage}}}})});
  const [lead,partner]=s.enemies.filter(e=>e.lair);
  s.player.z=16;s.player.weapons=[];s.player.invulnerable=100;s.spawnTimer=999;s.reinforcements=null;s.pois=[];
  const until=predicate=>{
   for(let i=0;i<750;i++){const value=predicate();if(value)return value;step(s,{},.02);}
   assert.fail('half-health turn never reached');
  };
  const epic=()=>warnings(s).find(e=>e.bossUltimate);
  until(()=>s.duoReset?.owner===partner.id&&duoCounterTarget(s)===partner.id);
  Object.assign(s.player,{x:partner.x,z:partner.z+18});
  projectile(s,partner,partner.maxHp*.55);step(s,{},.02);
  if(mode!=='during-cast'){
   projectile(s,lead,lead.maxHp*(mode==='both'?.55:2));step(s,{},.02);
  }
  const first=until(epic);
  assert.equal(first.bossMove,partnerMove,'the eligible partner crossed half health first');
  assert.equal(first.owner,partner.id);
  if(mode==='during-cast'){
   until(()=>epic()?.life<.25);
   projectile(s,lead,lead.maxHp*2);step(s,{},.02);
   assert.equal(epic()?.bossCast,first.bossCast,'a surviving windup keeps its warning');
  }
  const gap=mode==='both'?1.68:1.82;
  until(()=>!epic()&&duoCounterTarget(s)===partner.id&&s.duoReset?.move===partnerMove);
  assert.ok(Math.abs(s.dualAttackReadyAt-s.time-gap)<.001);
  for(let i=0;i<Math.floor((gap-.04)/.02);i++){
   step(s,{},.02);assert.equal(warnings(s).length,0,'finish the full recovery before another warning');
  }
  if(mode==='both'){
   const second=until(epic);
   assert.equal(second.bossMove,leadMove);
   assert.equal(second.owner,lead.id);
   assert.ok(warnings(s).every(e=>e.owner===lead.id));
  }else{
   const restored=createGame({seed:65,campaign:createCampaign(JSON.parse(JSON.stringify(s.campaign)))});
   assert.deepEqual(restored.enemies.filter(e=>e.lair).map(e=>e.bossKind),[partner.bossKind]);
  }
 }
}

{
 const segment={sweepFrom:0,yaw:.43,sweepWindup:.5,life:.4};
 assert.ok(sweepFacing(segment,null,Infinity)<0,'turn away briefly before swinging into the marked lane');
 segment.life=.002;
 assert.ok(Math.abs(sweepFacing(segment,null,Infinity)-segment.yaw)<.002);
 assert.ok(sweepFacing(null,{yaw:.43,castYaw:0},.03)>.43,'carry visible momentum past the last sweep');
 const ground=life=>sampleBossMotion([{id:2,owner:6,type:'explosion',bossMove:'fault',maxLife:.65,life}],6,0).ground;
 assert.ok(ground(.65)>.95&&ground(.43)<-.25&&Math.abs(ground(.02))<.04);
}
console.log('PASS ordered half-health ultimates, solo handoff, full counter windows and weighted motion');

for(const [stage,key] of [[4,'2,0'],[5,'0,-2']]){
 for(const path of ['near','side','solo-near','solo-far','lose-partner']){
  const s=createGame({seed:65,campaign:createCampaign({world:{current:key,tiles:{[key]:{visited:true,biome:stage}}}})});
  const [lead,partner]=s.enemies.filter(e=>e.lair);
  const caster=stage===4?lead:partner, other=caster===lead?partner:lead;
  const solo=path.startsWith('solo');
  s.player.z=16;s.player.weapons=[];s.player.invulnerable=100;s.spawnTimer=999;s.reinforcements=null;s.pois=[];
  const until=fn=>{
   for(let i=0;i<900;i++){const value=fn();if(value)return value;step(s,{},.02);}
   assert.fail('missing the post-ultimate attack');
  };
  until(()=>duoCounterTarget(s)===partner.id&&s.duoReset?.owner===partner.id);
  if(solo){projectile(s,other,other.maxHp*3);step(s,{},.02);}
  Object.assign(s.player,{x:caster.x,z:caster.z+16});
  projectile(s,caster,caster.maxHp*.56);step(s,{},.02);
  const epic=until(()=>warnings(s).find(e=>e.bossUltimate));
  until(()=>s.duoReset?.move===epic.bossMove&&duoCounterTarget(s)===caster.id);
  const reset=s.duoReset,begin=s.time;
  if(stage===5&&!solo&&path!=='lose-partner'){
   const angle=path==='near'?0:Math.PI/2;
   Object.assign(s.player,{x:other.x+Math.sin(angle)*18,z:other.z+Math.cos(angle)*18});
  }else{
   const ahead=path==='solo-near'?7:path==='solo-far'?23:18,side=path==='side'?12:0;
   const sin=Math.sin(reset.yaw),cos=Math.cos(reset.yaw);
   Object.assign(s.player,{x:reset.x+sin*ahead+cos*side,z:reset.z+cos*ahead-sin*side});
  }
  if(path==='lose-partner'){
   tick(s,.58);projectile(s,other,other.maxHp*3);step(s,{},.02);
   assert.equal(duoCounterTarget(s),caster.id,'defeating the other boss keeps the same counter target');
   assert.equal(s.duoReset.start,begin,'the recovery keeps its original clock');
   assert.equal(s.bossTakeover,null);
   assert.ok(s.dualAttackReadyAt>=begin+1.82-.001);
  }
  const finish=s.dualAttackReadyAt;
  const next=until(()=>warnings(s).find(e=>e.owner===caster.id||e.owner===other.id));
  assert.ok(s.time>=finish-.001,'a warning waits for the complete counter window');
  assert.ok(next.bossCast,'the follow-on is a readable skill, including for a nearby solo boss');
  if(path==='lose-partner')assert.equal(next.owner,caster.id);
  else {
   const expected=stage===4?['sweep','orbitCross','scan','refraction']:['ram','clamp','rustWave','slag'];
   assert.equal(next.bossMove,expected[['near','side','solo-near','solo-far'].indexOf(path)]);
   assert.equal(next.owner,solo?caster.id:other.id);
  }
  assert.ok(s.time-finish<=.27,'the next skill follows the stance reset without an extra long idle');
 }
}
console.log('PASS distinct post-ultimate paths, solo responses and uninterrupted counter markers');

for(const [stage,key] of [[4,'2,0'],[5,'0,-2']]){
 const choices={};
 for(const route of ['front','rear','far','mix','solo']){
  const s=createGame({seed:65,campaign:createCampaign({world:{current:key,tiles:{[key]:{visited:true,biome:stage}}}})});
  const [lead,partner]=s.enemies.filter(e=>e.lair);
  const caster=stage===4?lead:partner,other=caster===lead?partner:lead;
  s.player.z=16;s.player.weapons=[];s.player.invulnerable=100;s.spawnTimer=999;s.reinforcements=null;s.pois=[];
  const until=fn=>{
   for(let i=0;i<900;i++){const value=fn();if(value)return value;step(s,{},.02);}
   assert.fail('missing a chained turn');
  };
  until(()=>s.duoReset?.owner===partner.id&&duoCounterTarget(s)===partner.id);
  if(route==='solo'){projectile(s,other,other.maxHp*3);step(s,{},.02);}
  Object.assign(s.player,{x:caster.x,z:caster.z+16});
  projectile(s,caster,caster.maxHp*.56);step(s,{},.02);
  let last=until(()=>warnings(s).find(e=>e.bossUltimate));
  let heavies=0,basics=0;
  choices[route]=[];
  for(let turn=0;turn<(route==='solo'?12:9);turn++){
   const reset=until(()=>s.duoReset?.move===last.bossMove&&duoCounterTarget(s)===last.owner&&s.duoReset);
   const solo=route==='solo',weight=Math.min(1,Math.max(0,7-heavies)/3);
   const min=turn===0?(solo?1.82:1.68):last.bossBasic?1.10:solo?1.34+.14*weight:1.28+.08*weight;
   assert.ok(reset.end-reset.start>=min-.001);
   const from=s.enemies.find(e=>e.id===last.owner);
   tick(s,.34);
   const forward=route==='mix'?[-10,29,10,-12,30,9,-13,29,10][turn]
    :route==='rear'?-14:solo?(stage===4?14:5.5):route==='far'&&turn>=4?29:17;
   const side=route==='mix'?[5,1,-3,-5,-2,3,5,1,-3][turn]:route==='rear'?(turn%2?4:-4):0;
   if(solo)Object.assign(s.player,{x:from.x+Math.sin(reset.yaw)*forward,z:from.z+Math.cos(reset.yaw)*forward});
   else Object.assign(s.player,{x:reset.x+Math.sin(reset.yaw)*forward+Math.cos(reset.yaw)*side,
    z:reset.z+Math.cos(reset.yaw)*forward-Math.sin(reset.yaw)*side});
   const next=until(()=>warnings(s).find(e=>e.bossCast&&e.bossCast!==last.bossCast));
   assert.ok(s.time>=reset.end-.001,'finish the counter before the next warning');
   assert.ok(s.time<=reset.end+(solo?.46:.42),'return to battle without a long idle');
   if(next.bossBasic){
    basics++;
    assert.ok(solo);
    assert.equal(next.attack,stage===4?'line':'ring');
    assert.ok(next.maxLife>=.76);
    assert.equal(next.relayWeight,undefined,'a basic keeps the heavy-attack transition intact');
   }else{
    assert.equal(next.relayWeight??0,Math.min(1,Math.max(0,6-heavies)/3));
    heavies++;
   }
   assert.equal(s.bossRelayTurns,Math.max(0,6-heavies));
   if(!solo&&turn<6&&route!=='mix')assert.notEqual(next.owner,last.owner,`the ready partner takes the next turn (${stage}/${route}/${turn+1})`);
   if(solo){
    const [a,b,c]=choices[route].slice(-3);
    assert.ok(!b||b!==c||c!==next.bossMove,'avoid three consecutive repeats');
    assert.ok(!a||a!==c||b!==next.bossMove||a===b,`avoid a fixed alternating pattern (${stage}/${a},${b},${c},${next.bossMove})`);
   }
   const owner=s.enemies.find(e=>e.id===next.owner);
   const geometry=()=>warnings(s).map(({x,z,tx,tz,width,radius})=>[x,z,tx,tz,width,radius]);
   const fixed=geometry(),yaw=owner.yaw,p={x:s.player.x,z:s.player.z};
   const d=Math.hypot(owner.x-p.x,owner.z-p.z);
   Object.assign(s.player,{x:owner.x-(p.z-owner.z)*12/d,z:owner.z+(p.x-owner.x)*12/d});
   for(let i=0;i<7;i++)step(s,{},.02);
   assert.deepEqual(geometry(),fixed);
   assert.equal(owner.yaw,yaw,'moving once the warning is visible leaves the boss facing the same way');
   Object.assign(s.player,p);
   choices[route].push(next.bossMove);
   last=next;
  }
  if(route==='solo')assert.ok(basics>=2&&heavies>=7,'ordinary attacks punctuate the heavy rotation');
 }
 assert.notDeepEqual(choices.front,choices.rear,'side/rear positioning changes the continuing sequence');
 assert.deepEqual(choices.front.slice(0,4),choices.far.slice(0,4),'same path before pulling away');
 assert.notDeepEqual(choices.front.slice(4),choices.far.slice(4),'pulling away changes the late selection');
 assert.notDeepEqual(choices.front.slice(4),choices.mix.slice(4),'repeated flank, retreat and return also change normal combat');
}

for(const stage of [4,5])for(const surviving of [0,1]){
 const check=(position)=>{
  const {s,bosses}=dualArena(stage);
  const survivor=bosses[surviving],other=bosses[1-surviving];
  s.pois=[];s.obstacles=[];
  Object.assign(survivor,{x:0,z:0,yaw:0,attackCooldown:10});
  Object.assign(other,{x:25,z:25,attackCooldown:10});
  const distance=stage===4?15:5.7;
  Object.assign(s.player,{x:0,z:distance});
  projectile(s,other,other.hp*3);
  step(s,{},.02);
  assert.equal(s.bossTakeover?.owner,survivor.id);
  const until=s.bossTakeover.end;
  while(s.time<until-.16)step(s,{},.02);
  assert.equal(warnings(s).length,0);
  const heading=survivor.yaw;
  const reach=position==='far'?32:distance;
  const way=position==='rear'?-1:1;
  Object.assign(s.player,{x:survivor.x+Math.sin(heading)*reach*way,z:survivor.z+Math.cos(heading)*reach*way});
  if(position==='cover'){
   survivor.repositionAt=until+1;
   s.obstacles=[{x:(survivor.x+s.player.x)/2,z:(survivor.z+s.player.z)/2,r:.75,structure:'rail'}];
  }
  while(!warnings(s).length&&s.time<until+.26)step(s,{},.02);
  const next=warnings(s)[0];
  assert.equal(next?.owner,survivor.id);
  assert.ok(s.time>=until);
  assert.equal(!!next.bossBasic,position==='front','commit from the current bearing, spacing and cover');
  if(next.bossBasic){
   const yaw=survivor.yaw;
   const bounds=[next.x,next.z,next.tx,next.tz,next.width,next.radius];
   Object.assign(s.player,{x:next.x+Math.cos(yaw)*12,z:next.z-Math.sin(yaw)*12,invulnerable:0});
   tick(s,.20);
   assert.equal(survivor.yaw,yaw);
   assert.deepEqual([next.x,next.z,next.tx,next.tz,next.width,next.radius],bounds);
   while(warnings(s).length)step(s,{},.02);
   assert.equal(s.damageLog.length,0,'the first solo basic can be dodged after it is readable');
   assert.equal(duoCounterTarget(s),survivor.id);
   assert.ok(s.dualAttackReadyAt-s.time>=1.10-.001);
  }
 };
 for(const position of stage===4?['front','rear','far']:['front','rear','far','cover'])check(position);
}

for(const dt of [.02,.05])for(const stage of [4,5])for(const slot of [0,1]){
 const run=(route)=>{
  const {s,bosses}=dualArena(stage);
  const boss=bosses[slot],other=bosses[1-slot];
  s.obstacles=[];s.pois=[];
  Object.assign(boss,{x:0,z:0,yaw:0,attackCooldown:10});
  Object.assign(other,{x:25,z:25,attackCooldown:10});
  Object.assign(s.player,{x:0,z:stage===4?15:5.5});
  projectile(s,other,other.hp*3);
  const first=()=>warnings(s).find(w=>w.bossCast);
  for(let i=0;i<90&&!first();i++)step(s,{},dt);
  assert.ok(first()?.bossBasic);
  for(let i=0;i<90&&!s.duoReset?.basic;i++)step(s,{},dt);
  const reset=s.duoReset;
  assert.equal(duoCounterTarget(s),boss.id);
  assert.ok(reset.end-reset.start>=1.10-.001);
  assert.equal(s.bossLastHeading,reset,'reposition from the actual preceding strike');
  const near=stage===4?10:7.9;
  const playerAt=(angle,d)=>Object.assign(s.player,{x:reset.x+Math.sin(reset.yaw+angle)*d,z:reset.z+Math.cos(reset.yaw+angle)*d});
  const advance=()=>{
   const yaw=boss.yaw,t=s.time;
   step(s,{},dt);
   const delta=Math.abs(Math.atan2(Math.sin(boss.yaw-yaw),Math.cos(boss.yaw-yaw)));
   assert.ok(delta<=(stage===4?2.90:2.50)*dt+1e-5,'no last-frame rotation jump');
   if(t<reset.end-dt-.001){
    assert.equal(duoCounterTarget(s),boss.id);
    assert.equal(first(),undefined);
   }
  };
  const circling=['circle','wide','reentry'].includes(route);
  if(circling){
   let stride;
   while(!first()&&s.time<reset.end+1.20){
    const elapsed=s.time-reset.start,angle=reset.yaw+Math.PI+(elapsed-.28)*4.4;
    const range=route==='wide'||route==='reentry'&&elapsed>=1.34&&elapsed<1.88?28:7.8;
    if(elapsed<.28)playerAt(0,near);
    else Object.assign(s.player,{x:boss.x+Math.sin(angle)*range,z:boss.z+Math.cos(angle)*range});
    advance();
    if(boss.soloFootwork){
     stride??={direction:boss.soloFootwork,x:boss.x,z:boss.z};
     assert.equal(boss.soloFootwork,stride.direction,'a step keeps its direction while the bearing changes');
    }
   }
   assert.ok(stride,'the boss chooses a path before committing');
   const {direction,x,z}=stride;
   const progress=(boss.x-x)*direction.x+(boss.z-z)*direction.z;
   assert.ok(progress>.42,`the boss moves along that path (${stage}/${slot}/${dt}/${route}, ${progress.toFixed(2)} in ${(s.time-direction.start).toFixed(2)}s)`);
  }else{
   while(s.time<reset.end-(route==='far'?.60:.08))advance();
   if(route==='far')playerAt(1.2,30);
   else playerAt(Math.PI,near);
   if(route==='return'){
    while(s.time<reset.end+.28)advance();
    assert.equal(first(),undefined,'rotating replaces an instant warning behind the boss');
    playerAt(boss.yaw-reset.yaw+Math.PI/2,30);
    const shift=s.time+.14;
    while(s.time<shift)advance();
    assert.equal(first(),undefined);
    playerAt(.12,near);
   }
   while(!first()&&s.time<reset.end+1.70)advance();
  }
  const next=first();
  assert.ok(next?.bossMove&&!next.bossBasic);
  if(circling){
   assert.equal(next.bossMove,stage===4?(slot===0?'scan':'orbitCross')
    :slot===0?(route==='wide'?'clamp':'railSlam'):(route==='wide'?'slag':'rustWave'));
   assert.ok(next.maxLife>=1.20);
   if(stage===4||next.bossMove==='clamp'){
    assert.ok(Math.hypot((next.x+next.tx)/2-s.player.x,(next.z+next.tz)/2-s.player.z)<.001);
   }
  }
  const geometry=()=>warnings(s).map(w=>[w.x,w.z,w.tx,w.tz,w.radius,w.width]);
  const fixed=geometry(),yaw=boss.yaw;
  playerAt(-1.55,24);
  for(let i=0;i<3;i++)step(s,{},dt);
  assert.equal(boss.yaw,yaw);
  assert.deepEqual(geometry(),fixed);
  return next.bossMove;
 };
 const rear=run('rear'),far=run('far'),near=run('return');
 assert.notEqual(near,far,'a last-minute return can change the skill after turning starts');
 if(slot===1&&stage===4)assert.equal(rear,'orbitCross');
 for(const route of ['circle','wide','reentry'])run(route);
}

for(const dt of [.02,.05])for(const stage of [4,5])for(const slot of [0,1]){
 const rounds=(withdraw,stayFar=false)=>{
  const {s,bosses}=dualArena(stage),boss=bosses[slot],other=bosses[1-slot];
  s.obstacles=[];s.pois=[];
  Object.assign(boss,{x:0,z:0,yaw:0,attackCooldown:10});
  Object.assign(other,{x:25,z:25,attackCooldown:10});
  Object.assign(s.player,{x:0,z:stage===4?15:5.5});
  projectile(s,other,other.hp*3);
  step(s,{},dt);s.pickups=[];
  const until=fn=>{
   for(let i=0;i<460;i++){const result=fn();if(result)return result;step(s,{},dt);}
   assert.fail(`the next solo beat did not appear (${stage}/${slot}/${dt}/${s.mode})`);
  };
  let active=until(()=>warnings(s).find(e=>e.bossBasic&&e.bossCast));
  const layouts=[],normal=[];
  let redirected=false;
  for(let round=0;round<6;round++){
   const reset=until(()=>s.duoReset?.move===active.bossMove&&duoCounterTarget(s)===boss.id&&s.duoReset);
   if(round>=3){
    assert.ok(reset.reentry);
    assert.ok(reset.end-reset.start>=1.42-.001);
   }else if(round){
    assert.equal(reset.intercept,active.bossIntercept);
    assert.ok(reset.hold>=(stage===4?.46:.56));
    assert.ok(reset.end-reset.start>=(stage===4?1.50:1.56)-.001);
   }
   let next;
   while(!next&&s.time<reset.end+1.4){
    const elapsed=s.time-reset.start;
    const angle=reset.yaw+(elapsed<.28?0:Math.PI+(elapsed-.28)*4.4);
    const far=withdraw&&(round===1||round===4||(round===2||round===5)&&elapsed>.65&&s.time<reset.end+.60);
    const range=stayFar&&round===2?33:far?28:7.8;
    Object.assign(s.player,{x:boss.x+Math.sin(angle)*range,z:boss.z+Math.cos(angle)*range});
    if(s.time<reset.end-.001)assert.equal(duoCounterTarget(s),boss.id);
    step(s,{},dt);
    if(round===5&&boss.soloFootwork?.redirected)redirected=true;
    if(s.time<reset.start+reset.hold-.001)assert.ok(Math.hypot(boss.x-reset.x,boss.z-reset.z)<.001);
    next=warnings(s).find(e=>e.bossCast!==active.bossCast&&e.bossCast);
   }
   assert.ok(next?.bossCast&&s.time>=reset.end-.001);
   assert.equal(!!next.bossReentry,round>=2);
   if(next.bossReentry){
    assert.equal(boss.interceptStreak,0);
    assert.equal(boss.regularSolo,true);
    assert.equal(next.bossIntercept,undefined);
    if(round===2&&stayFar)assert.equal(next.bossMove,stage===4?(slot===0?'refraction':'orbitCross'):(slot===0?'ram':'slag'));
    normal.push(next.bossMove);
   }else assert.ok(next.bossIntercept);
   const geometry=()=>warnings(s).map(e=>[e.x,e.z,e.tx,e.tz,e.width,e.radius]);
   const fixed=geometry(),yaw=boss.yaw;
   Object.assign(s.player,{x:boss.x+15,z:boss.z-4});
   step(s,{},dt);
   assert.equal(boss.yaw,yaw);
   assert.deepEqual(geometry(),fixed);
   assert.equal(duoCounterTarget(s),null);
   layouts.push(next.bossIntercept??'reentry');
   active=next;
  }
  const rejoined=until(()=>s.duoReset?.reentry&&duoCounterTarget(s)===boss.id&&s.duoReset);
  assert.ok(rejoined.end-rejoined.start>=1.42-.001);
  if(withdraw)assert.ok(redirected,'a late return can redirect a step before the next warning');
  return {layouts,normal};
 };
 const near=stage===4?'cross':slot===0?'slam':'wave';
 const far=stage===4?'lanes':slot===0?'rails':'trail';
 const alternate=stage===4?'slant':slot===0?'crossrails':'spread';
 const steady=rounds(false),retreat=rounds(true);
 const regular=['reentry','reentry','reentry','reentry'];
 assert.deepEqual(steady.layouts,[near,alternate,...regular]);
 assert.deepEqual(retreat.layouts,[near,far,...regular]);
 assert.deepEqual(rounds(true,true).layouts,[near,far,...regular]);
 assert.ok(new Set(retreat.normal.slice(1)).size>1,'post-return moves still respond to the player');
}

for(const covered of [false,true])for(const postRelayUltimate of [false,true]){
 const {s,bosses:[rail]}=dualArena(5);
 s.duoTactics=true;s.enemies=[rail];s.pois=[];
 s.obstacles=covered?[{x:0,z:13,r:2.5,structure:'rail'}]:[];
 Object.assign(rail,{x:0,z:0,yaw:0,attackCooldown:0,regularSolo:true,postRelayUltimate,ultimateUsed:postRelayUltimate});
 Object.assign(s.player,{x:0,z:28});
 tick(s,postRelayUltimate?.72:.02);
 assert.equal(warnings(s)[0]?.bossMove,covered?'clamp':'ram');
 assert.equal(warnings(s)[0]?.bossIntercept,undefined);
}

{
 const {s,bosses:[rail]}=dualArena(5);
 s.duoTactics=true;s.enemies=[rail];s.obstacles=[];s.pois=[];
 Object.assign(s.player,{x:0,z:8});
 Object.assign(rail,{x:0,z:0,attackCooldown:0,lastBossMove:'clamp',repeatedBossMove:1});
 tick(s,.02);
 assert.equal(warnings(s)[0]?.bossMove,'railSlam');
 assert.equal(warnings(s)[0]?.attack,'ring');
}
console.log('PASS sustained solo combat returns to normal, redirects on re-entry and keeps complete counters');

for(const dt of [.02,.05])for(const stage of [4,5])for(const slot of [0,1]){
 const {s,bosses}=dualArena(stage),boss=bosses[slot],other=bosses[1-slot];
 s.obstacles=[];s.pois=[];
 Object.assign(boss,{x:0,z:0,yaw:0,attackCooldown:10,regularSolo:true,soloBasicAt:99});
 Object.assign(other,{x:25,z:25,attackCooldown:10});
 Object.assign(s.player,{x:0,z:stage===4?17:8});
 projectile(s,other,other.hp*3);
 step(s,{},dt);s.pickups=[];
 const until=(fn,advance=()=>step(s,{},dt))=>{
  for(let i=0;i<650;i++){const result=fn();if(result)return result;advance();}
  assert.fail(`missing solo phase for ${stage}/${slot}/${dt}/${s.mode}`);
 };
 const cast=()=>warnings(s).find(e=>e.owner===boss.id&&e.bossCast);
 const geometry=()=>warnings(s).map(e=>[e.id,e.x,e.z,e.tx,e.tz,e.width,e.radius]);
 const finish=e=>until(()=>s.duoReset?.move===e.bossMove&&duoCounterTarget(s)===boss.id&&s.duoReset);
 let active=until(cast);
 assert.equal(active.bossUltimate,undefined);
 const first=geometry(),history=[...boss.soloBossMoves];
 projectile(s,boss,boss.maxHp*.56);step(s,{},dt);
 assert.equal(boss.enraged,true);
 assert.deepEqual(geometry(),first,'crossing half health preserves the active attack');
 const counter=finish(active);
 const wideFault=stage===5&&slot===1;
 const circle=(reset,distance)=>{
  const yaw=reset.yaw+Math.PI+(s.time-reset.start)*5.25;
  Object.assign(s.player,{x:boss.x+Math.sin(yaw)*distance,z:boss.z+Math.cos(yaw)*distance});
  if(s.time<reset.end-.001)assert.equal(duoCounterTarget(s),boss.id);
  step(s,{},dt);
 };
 active=until(cast,()=>circle(counter,wideFault?28:11));
 assert.ok(s.time>=counter.end-.001&&s.time<=counter.end+1.12);
 assert.equal(active.bossMove,stage===4?(slot===0?'lens':'eclipse'):(slot===0?'overdrive':'fault'));
 assert.ok(active.bossUltimate);
 assert.deepEqual(boss.soloBossMoves,history,'the phase change retains regular attack history');
 if(wideFault){
  assert.equal(warnings(s).length,2);
  assert.ok(Math.hypot(warnings(s)[1].x-boss.x,warnings(s)[1].z-boss.z)>12);
 }
 const locked=geometry(),heading=boss.yaw;
 for(let i=0;i<3;i++)circle(counter,21);
 assert.deepEqual(geometry(),locked);
 assert.equal(boss.yaw,heading);
 assert.equal(duoCounterTarget(s),null);
 let reset=finish(active);
 assert.ok(reset.ultimate&&reset.end-reset.start>=1.82-.001);
 const moves=[];
 for(const distance of [8,29,9]){
  active=until(cast,()=>circle(reset,distance));
  assert.ok(s.time>=reset.end-.001&&s.time<=reset.end+1.3);
  assert.equal(active.bossUltimate,undefined);
  assert.equal(active.bossIntercept,undefined);
  assert.equal(boss.regularSolo,true);
  moves.push(active.bossMove);
  reset=finish(active);
 }
 assert.ok(new Set(moves).size>1,'the first post-ultimate rounds still vary by position');
}
console.log('PASS solo half-health priority, close and extended fault, locked warnings and live post-phase selection');

for(const dt of [.02,.05])for(const stage of [4,5])for(const slot of [0,1]){
 const modes=stage===5&&slot===0?['windup','between','counter','caster']:['windup','counter','caster'];
 for(const mode of modes)for(const route of ['close','far']){
  const {s,bosses}=dualArena(stage),caster=bosses[slot],other=bosses[1-slot];
  s.duoTactics=true;s.obstacles=[];s.pois=[];
  Object.assign(caster,{x:0,z:0,yaw:0,attackCooldown:4});
  Object.assign(other,{x:26,z:-12,yaw:0,attackCooldown:9,basicCooldown:9});
  Object.assign(s.player,{x:0,z:16});
  const until=(fn,advance=()=>step(s,{},dt))=>{
   for(let i=0;i<500;i++){const result=fn();if(result)return result;advance();}
   assert.fail(`missing half-health handoff for ${stage}/${slot}/${mode}/${route}/${dt}`);
  };
  projectile(s,caster,caster.hp*.56);step(s,{},dt);
  const active=until(()=>warnings(s).find(e=>e.bossUltimate));
  if(mode==='between')until(()=>warnings(s).some(e=>e.ultimateBeat===2)&&warnings(s).every(e=>e.ultimateBeat!==1));
  if(mode==='counter')until(()=>duoCounterTarget(s)===caster.id);
  const clock=s.duoReset?.start;
  const shape=()=>warnings(s).map(e=>[e.id,e.x,e.z,e.tx,e.tz,e.width,e.radius,e.castFacing]);
  const locked=shape(),facing=caster.yaw;
  const fallen=mode==='caster'?caster:other,survivor=fallen===caster?other:caster;
  const defeats=s.tile.bossKills;
  projectile(s,fallen,fallen.maxHp*2);step(s,{},dt);s.pickups=[];
  assert.equal(s.tile.bossKills,defeats);
  assert.deepEqual(warnings(s).filter(e=>e.owner===fallen.id),[]);
  const rest=()=>{
   const range=route==='far'?29:7;
   const angle=facing+Math.PI+(s.time-(clock??0))*6;
   Object.assign(s.player,{x:survivor.x+Math.sin(angle)*range,z:survivor.z+Math.cos(angle)*range});
   step(s,{},dt);
  };
  let ready;
  if(fallen===caster){
   assert.equal(duoCounterTarget(s),null);
   assert.equal(s.bossTakeover?.owner,survivor.id);
   ready=s.bossTakeover.end;
  }else{
   if(locked.length){
    assert.deepEqual(shape(),locked,'the surviving cast retains all of its remaining lanes');
    for(let i=0;i<2;i++)rest();
    assert.deepEqual(shape(),locked);
    assert.equal(caster.yaw,facing);
    assert.equal(duoCounterTarget(s),null);
   }
   const reset=until(()=>duoCounterTarget(s)===caster.id&&s.duoReset?.ultimate&&s.duoReset);
   if(clock!=null)assert.equal(reset.start,clock,'the existing counter clock is not restarted');
   assert.ok(reset.end-reset.start>=1.82-.001);
   const stance=[survivor.x,survivor.z,survivor.yaw];
   for(;s.time+dt<reset.end-.001;rest()){
    assert.ok(Math.hypot(survivor.x-stance[0],survivor.z-stance[1])<.02&&Math.abs(survivor.yaw-stance[2])<.02,
      'the counter target holds its stance through the final recovery');
    assert.equal(duoCounterTarget(s),survivor.id);
   }
   ready=reset.end;
  }
  const next=until(()=>warnings(s).find(e=>e.owner===survivor.id&&e.bossCast!==active.bossCast),rest);
  assert.ok(s.time>=ready&&s.time<=ready+1.10,'live footwork can reconnect without an additional idle gap');
  assert.ok(next.bossReentry&&next.bossCast,'transition into a full regular attack without a snap turn');
  assert.equal(next.bossIntercept,undefined);
  const expected=survivor.bossKind==='prism'?(route==='far'?'refraction':'scan')
   :survivor.bossKind==='orbit'?(route==='far'?'orbitCross':'sweep')
   :survivor.bossKind==='rail'?(route==='far'?'ram':'railSlam')
   :route==='far'?'slag':'rustWave';
  assert.equal(next.bossMove,expected,`${stage}/${slot}/${mode}/${route}/${dt}`);
  const restore=createGame({campaign:createCampaign(JSON.parse(JSON.stringify(s.campaign)))});
  assert.deepEqual(restore.enemies.filter(e=>e.lair).map(e=>e.bossKind),[survivor.bossKind]);
 }
}
console.log('PASS partner loss during half-health casts, remaining lanes, planted counters and distinct live re-entry');

for(const dt of [.02,.05])for(const stage of [4,5])for(const slot of [0,1]){
 for(const route of ['close','far','rear','reentry','late']){
  const {s,bosses}=dualArena(stage),boss=bosses[slot],fallen=bosses[1-slot];
  s.obstacles=[];s.pois=[];s.duoTactics=true;
  Object.assign(fallen,{x:-16,z:5,yaw:0,attackCooldown:4});
  Object.assign(boss,{x:0,z:0,yaw:0,attackCooldown:9,basicCooldown:9});
  Object.assign(s.player,{x:0,z:16});
  const advance=()=>{step(s,{},dt);s.pickups=[];};
  const caseName=`${stage}/${slot}/${route}/${dt}`;
  const until=(condition,next=advance)=>{
   for(let i=0;i<500;i++){const result=condition();if(result)return result;next();}
   assert.fail(`missing second ultimate in ${caseName}`);
  };
  const epic=()=>warnings(s).find(e=>e.bossUltimate);
  projectile(s,fallen,fallen.maxHp*.55);advance();
  until(()=>epic()?.life<1.02);
  if(stage===5&&slot===1)until(()=>epic()?.ultimateBeat===2);
  if(route!=='late'){projectile(s,boss,boss.maxHp*.55);advance();}
  assert.equal(epic()?.owner,fallen.id);
  projectile(s,fallen,fallen.maxHp*2);advance();
  const start=s.time,position=[boss.x,boss.z],face=boss.yaw;
  assert.equal(duoCounterTarget(s),null);
  assert.deepEqual(warnings(s),[]);
  const move=()=>{
   const elapsed=s.time-start;
   const returned=route==='reentry'&&elapsed>1.15;
   const range=route==='close'||returned?7:route==='rear'?16:30;
   const angle=face+(route==='rear'?Math.PI+elapsed*4:returned?2.1:-.14);
   Object.assign(s.player,{x:boss.x+Math.sin(angle)*range,z:boss.z+Math.cos(angle)*range});
   advance();
  };
  if(route==='late'){
   until(()=>s.time-start>=1.16,move);
   assert.equal(epic(),undefined);
   projectile(s,boss,boss.maxHp*.55);advance();
  }
  const half=s.time;
  const minimum=stage===4?1.90:2.10;
  until(()=>s.time+dt>=start+minimum-.001,()=>{
   assert.deepEqual(warnings(s),[],'the survivor finishes moving into position first');
   move();
  });
  const attack=until(epic,move);
  assert.equal(attack.owner,boss.id);
  assert.equal(attack.bossMove,stage===4?(slot===0?'lens':'eclipse'):(slot===0?'overdrive':'fault'));
  assert.ok(s.time-start>=minimum-.001&&s.time-start<=minimum+dt+.001,caseName);
  if(route==='late')assert.ok(s.time-half>=.55-.001);
  assert.ok(Math.hypot(boss.x-position[0],boss.z-position[1])>.40,'look for visible movement before the telegraph');
  const commitYaw=Math.atan2(s.player.x-boss.x,s.player.z-boss.z);
  assert.ok(Math.cos(attack.reentryYaw-commitYaw)>1-1e-10,'the telegraph uses the current player bearing');
  const locked=()=>warnings(s).map(e=>[e.id,e.x,e.z,e.tx,e.tz,e.width,e.radius]);
  if(attack.bossMove==='fault')assert.equal(locked().length,route==='far'||route==='late'?2:1);
  if(attack.bossMove==='overdrive'){
   assert.ok(Math.hypot((attack.x+attack.tx)/2-s.player.x,(attack.z+attack.tz)/2-s.player.z)<.001);
  }
  const geometry=locked(),yaw=boss.yaw;
  for(let i=0;i<3;i++){
   move();
   assert.deepEqual(locked(),geometry,'dodging after the warning does not change the marked lanes');
   assert.equal(boss.yaw,yaw);
   assert.equal(duoCounterTarget(s),null);
  }
  const reset=until(()=>{
   if(warnings(s).some(e=>e.bossCast===attack.bossCast)){assert.equal(duoCounterTarget(s),null);return null;}
   return duoCounterTarget(s)===boss.id&&s.duoReset;
  });
  assert.ok(Math.abs(s.time-reset.start)<.001&&reset.end-reset.start>=1.82-.001);
  const stance=[boss.x,boss.z,boss.yaw];
  while(s.time+dt<reset.end-.001){
   move();
   assert.deepEqual([boss.x,boss.z,boss.yaw],stance);
   assert.equal(duoCounterTarget(s),boss.id);
  }
  const restored=createGame({campaign:createCampaign(JSON.parse(JSON.stringify(s.campaign)))});
  assert.deepEqual(restored.enemies.filter(e=>e.lair).map(e=>e.bossKind),[boss.bossKind]);
  if(route!=='reentry')continue;
  let previous=reset;
  const forms=[];
  let firstStraight;
  for(const approach of ['far','double','arc','close','weave','edge','arc','far']){
   const finished=previous;
   const relay=s.bossRelayTurns/6;
   let travel=0,redirects=0,lastRedirect=0;
   const relation=()=>{
    const elapsed=s.time-finished.end;
    const shifted=elapsed>=.11,returned=elapsed>=.34;
    const weaving=Math.floor(Math.max(0,elapsed)/.16)%2===1;
    const range=approach==='far'?29:approach==='close'?7:approach==='arc'?16:
      approach==='weave'?weaving?16:29:returned?7:shifted?(approach==='edge'?46:16):29;
    const angle=approach==='edge'&&shifted&&!returned?Math.atan2(-boss.x,-boss.z):
      finished.yaw+(approach==='double'?(returned?1.8:shifted?2.9:.12):
      approach==='arc'?(returned?-2:shifted?2.8:.12):approach==='weave'&&weaving?2.9:approach==='close'?1.86:.12);
    Object.assign(s.player,{x:boss.x+Math.sin(angle)*range,z:boss.z+Math.cos(angle)*range});
    const stepping=boss.soloFootwork,x=boss.x,z=boss.z;
    advance();
    travel+=Math.hypot(boss.x-x,boss.z-z);
    if(boss.soloFootwork?.redirected&&boss.soloFootwork!==stepping){
     redirects++;
     lastRedirect=boss.soloFootwork.redirectedAt;
    }
   };
   const pose=[boss.x,boss.z,boss.yaw];
   const next=until(()=>warnings(s).find(e=>e.bossCast!==attack.bossCast&&e.owner===boss.id),()=>{
    if(s.time<finished.end-.001){
     assert.equal(duoCounterTarget(s),boss.id);
     assert.deepEqual([boss.x,boss.z,boss.yaw],pose,'the counter target holds until the reaction step');
    }
    relation();
   });
   const recovered=s.time-finished.end;
   const stepTime=stage===4?.36+.12*relay:.44+.14*relay;
   const deadline=stage===4?.88:1.0;
   assert.ok(recovered>=stepTime-.001&&recovered<=deadline+dt*2+.001,`footwork timing ${caseName}/${approach}: ${recovered}`);
   if(approach==='far'){
    if(firstStraight==null)firstStraight=recovered;
    else assert.ok(recovered<=firstStraight-.06,'the next ordinary windup follows a shorter step after the relay tapers');
   }
   assert.equal(next.bossUltimate,undefined);
   assert.equal(next.bossIntercept,undefined);
   assert.ok(travel>.20,`visible step ${caseName}/${approach}: ${travel}`);
   const layout=boss.lastRegularLayout;
   if(approach==='arc'){
    assert.equal(next.bossMove,stage===4?(slot===0?'scan':'orbitCross'):(slot===0?'clamp':'slag'));
    assert.equal(layout,stage===4?'slant':slot===0?'crossrails':'spread');
   }
   if(approach==='double'||approach==='edge'){
    const closeMove=stage===4?(slot===0?'scan':'sweep'):(slot===0?'railSlam':'rustWave');
    assert.ok(next.bossMove===closeMove||stage===5&&next.bossMove==='bossStrike',
      `the return to close range changes the attack ${caseName}/${approach}: ${next.bossMove}`);
   }
   if(approach==='double'||approach==='arc'||approach==='edge'){
    assert.equal(redirects,2,`both changes are read before lighting the warning ${caseName}/${approach}`);
    assert.ok(s.time-lastRedirect>=(stage===4?.18:.22)-.001);
   }
   const fixed=locked();
   for(let i=0;i<3;i++){
    Object.assign(s.player,{x:boss.x+24,z:boss.z-15});
    advance();
    assert.deepEqual(locked(),fixed);
    assert.equal(duoCounterTarget(s),null);
   }
   previous=until(()=>{
    if(warnings(s).length||boss.rush||s.effects.some(e=>e.type==='groundWave')){
     assert.equal(duoCounterTarget(s),null);
     return null;
    }
    return duoCounterTarget(s)===boss.id&&s.duoReset;
   });
   const floor=next.bossBasic?1.1:stage===4?1.46:1.52;
   assert.ok(previous.end-previous.start>=floor-.001);
   forms.push(next.bossMove+'/'+(layout??'standard'));
  }
  assert.ok(new Set(forms).size>=3,caseName);
 }
}
console.log('PASS both half-health, position before second ultimate, locked lanes and complete counter windows');
console.log('PASS eight rounds after the relay ultimate, repeated redirects, shorter regular steps and stable counters');

for(const dt of [.02,.05])for(const stage of [4,5])for(const slot of [0,1]){
 for(const route of ['open','glance','covered','peek','lost']){
  const {s,bosses}=dualArena(stage),boss=bosses[slot];
  s.enemies=[boss];s.pois=[];s.duoTactics=true;
  Object.assign(boss,{x:0,z:0,yaw:0,attackCooldown:1.30,regularSolo:true,postRelayUltimate:true,ultimateUsed:true});
  const move=stage===4?(slot===0?'scan':'orbitCross'):(slot===0?'clamp':'slag');
  s.lastDuoAttacker=boss.id;s.dualAttackReadyAt=1.10;
  s.duoReset=s.bossLastHeading={owner:boss.id,move,start:0,end:1.10,hold:.4,x:0,z:0,yaw:0,relayWeight:0,reentry:true};
  const hasCover=route!=='open'&&route!=='glance';
  s.obstacles=hasCover?[{x:0,z:stage===4?9:12,h:4,r:stage===4?2.8:2.4,structure:stage===4?'prism':'rail'}]:[];
  const stamp=`${stage}/${slot}/${route}/${dt}`;
  const reads=[];
  const until=(fn,advance=()=>step(s,{},dt))=>{
   for(let i=0;i<500;i++){const result=fn();if(result)return result;advance();}
   assert.fail(`no committed attack ${stamp}`);
  };
  const placed=()=>{
   const offset=s.time-1.10;
   const plan=boss.soloFootwork;
   const glancing=route==='glance'&&plan&&s.time+dt>=plan.start+(stage===4?.36:.44)-.001;
   const peeked=route==='peek'&&offset>=.18||route==='lost'&&offset<.18;
   const range=stage===4?18:hasCover?22:6.4;
   const x=glancing?Math.sin(boss.yaw+.23)*range:peeked?(stage===4?11:17):0;
   const z=glancing?Math.cos(boss.yaw+.23)*range:peeked&&stage===5?20:range;
   Object.assign(s.player,{x:boss.x+x,z:boss.z+z});
   step(s,{},dt);
   const foot=boss.soloFootwork;
   if(foot&&foot!==plan)reads.push(foot.lineOpen);
  };
  const active=until(()=>warnings(s).find(e=>e.bossCast),placed);
  if(route==='open'||route==='glance'){
   assert.equal(active.bossMove,stage===4?'bossShot':'bossStrike',stamp);
   assert.ok(Number.isFinite(active.reentryYaw));
   if(route==='glance')assert.ok(Math.abs(active.reentryYaw-active.castFacing)>.07,stamp);
  }
  if(route==='covered'||route==='lost'){
   assert.equal(active.bossMove,move,stamp);
   assert.equal(boss.lastRegularLayout,stage===4?'slant':slot===0?'crossrails':'spread',stamp);
  }
  if(route==='peek'){
   assert.equal(reads[0],false,stamp);
   assert.ok(reads.includes(true),`the lane opens before the warning ${stamp}`);
   if(stage===5&&slot===0){assert.equal(active.bossMove,'ram',stamp);assert.equal(active.hitsCrate,false,stamp);}
  }
  if(route==='lost'){
   assert.equal(reads[0],true,stamp);
   assert.ok(reads.includes(false),`occlusion changes the movement plan ${stamp}`);
  }
  const shape=()=>warnings(s).map(e=>[e.id,e.x,e.z,e.tx,e.tz,e.radius,e.width,e.reentryYaw]);
  const fixed=shape(),yaw=boss.yaw;
  Object.assign(s.player,{x:boss.x+15,z:boss.z-8});
  step(s,{},dt);
  assert.deepEqual(shape(),fixed);
  assert.equal(boss.yaw,yaw,stamp);
  const counter=until(()=>duoCounterTarget(s)===boss.id&&s.duoReset);
  assert.ok(counter.end-counter.start>=(active.bossBasic?1.10:stage===4?1.46:1.52)-.001);
 }
}
console.log('PASS regular openings respect cover, clear crate lanes, smooth basic aiming, locked warnings and full counters');

for(const dt of [.02,.05])for(const stage of [4,5])for(const slot of [0,1])for(const weaving of [false,true]){
 const {s,bosses}=dualArena(stage),boss=bosses[slot];
 s.enemies=[boss];s.pois=[];s.duoTactics=true;
 Object.assign(boss,{x:0,z:0,yaw:0,attackCooldown:1.30,regularSolo:true,postRelayUltimate:true,ultimateUsed:true});
 const cover={x:0,z:boss.radius+3.38,h:4,r:3,structure:stage===4?'prism':'rail'};
 s.obstacles=[cover];
 const expected=stage===4?(slot===0?'scan':'orbitCross'):(slot===0?'clamp':'slag');
 s.lastDuoAttacker=boss.id;s.dualAttackReadyAt=1.10;
 s.duoReset=s.bossLastHeading={owner:boss.id,move:expected,start:0,end:1.10,hold:.4,x:0,z:0,yaw:0,relayWeight:0,reentry:true};
 const stamp=`${stage}/${slot}/${dt}/${weaving}`;
 const until=(fn,next=()=>step(s,{},dt))=>{
  for(let i=0;i<500;i++){const value=fn();if(value)return value;next();}
  assert.fail(`stuck at the edge of cover ${stamp}`);
 };
 const forms=[];
 for(let round=0;round<5;round++){
  const end=s.duoReset.end;
  let direction=0,travel=0;
  const reposition=()=>{
   const elapsed=Math.max(0,s.time-end);
   const peek=weaving&&elapsed>=.15&&elapsed<.32;
   const returning=weaving&&elapsed>=.32&&elapsed<.49;
   const side=round%2?1:-1;
   Object.assign(s.player,{x:peek?side*22:returning?side*4:0,z:peek?cover.z-3:cover.z+(returning?5:16)});
   const x=boss.x,z=boss.z;
   step(s,{},dt);
   assert.ok(Math.hypot(boss.x-cover.x,boss.z-cover.z)>=boss.radius+cover.r-.001,stamp);
   if(s.time<end)return;
   travel+=Math.hypot(boss.x-x,boss.z-z);
   const from=Math.atan2(x-cover.x,z-cover.z),to=Math.atan2(boss.x-cover.x,boss.z-cover.z);
   const turn=Math.atan2(Math.sin(to-from),Math.cos(to-from));
   if(Math.abs(turn)>.0007){
    assert.ok(!direction||Math.sign(turn)===direction,`footwork reversed around the same cover ${stamp}/${round}`);
    direction=Math.sign(turn);
   }
  };
  const active=until(()=>warnings(s).find(e=>e.bossCast),reposition);
  assert.ok(s.time-end<=(stage===4?.88:1)+dt*2+.001&&travel>.25,stamp);
  if(!weaving)assert.equal(active.bossMove,expected,stamp);
  forms.push(active.bossMove+'/'+boss.lastRegularLayout);
  const shape=()=>warnings(s).map(e=>[e.id,e.x,e.z,e.tx,e.tz,e.radius,e.width]);
  const fixed=shape(),yaw=boss.yaw;
  Object.assign(s.player,{x:boss.x+16,z:boss.z-8});
  step(s,{},dt);
  assert.deepEqual(shape(),fixed);
  assert.equal(boss.yaw,yaw);
  const counter=until(()=>duoCounterTarget(s)===boss.id&&s.duoReset);
  assert.ok(counter.end-counter.start>=(active.bossBasic?1.10:stage===4?1.46:1.52)-.001);
 }
 assert.ok(new Set(forms).size>=3,`repeat holds at least three distinct shapes ${stamp}`);
}
console.log('PASS five rounds close to cover, no same-cover turnbacks, varied fallback lanes and locked warning geometry');

for(const dt of [.02,.05])for(const stage of [4,5])for(const slot of [0,1])for(const route of ['cross','outside','throat']){
 const {s,bosses}=dualArena(stage),boss=bosses[slot];
 s.enemies=[boss];s.pois=[];s.duoTactics=true;
 Object.assign(boss,{x:0,z:0,yaw:0,attackCooldown:1.30,regularSolo:true,postRelayUltimate:true,ultimateUsed:true});
 const r=3.1,clearance=boss.radius+r,half=clearance*.58,z=Math.sqrt(clearance**2-half**2)+.05;
 s.obstacles=[-1,1].map(side=>({x:half*side,z,r,h:4,structure:stage===4?'prism':'rail'}));
 s.lastDuoAttacker=boss.id;s.dualAttackReadyAt=1.10;
 s.duoReset=s.bossLastHeading={owner:boss.id,move:'clamp',start:0,end:1.10,hold:.4,x:0,z:0,yaw:0,relayWeight:0,reentry:true};
 const stamp=`${stage}/${slot}/${route}/${dt}`,forms=[];
 const until=(fn,next=()=>step(s,{},dt))=>{
  for(let i=0;i<550;i++){const value=fn();if(value)return value;next();}
  assert.fail(`missing attack around a tight opening ${stamp}`);
 };
 let exit=null,total=0,bypassed=false;
 for(let round=0;round<(route==='throat'?1:5);round++){
  const end=s.duoReset.end;
  const place=()=>{
   const elapsed=s.time-end,side=round%2?1:-1;
   const far=route==='outside'&&elapsed>=.11&&elapsed<1.30;
   const near=route==='outside'&&elapsed>=1.30;
   const x=route==='throat'?0:side*(elapsed>=.22?-1:1)*(near?5:far?15:19);
   Object.assign(s.player,{x,z:near?z+7:far?50:z+20});
   const ox=boss.x,oz=boss.z;
   step(s,{},dt);
   assert.ok(Number.isFinite(boss.x)&&Number.isFinite(boss.z),stamp);
   for(const cover of s.obstacles)assert.ok(Math.hypot(boss.x-cover.x,boss.z-cover.z)>=clearance-.001,stamp);
   if(s.time<end)return;
   total+=Math.hypot(boss.x-ox,boss.z-oz);
   if(boss.soloFootwork?.detour){
    if(!exit)exit=boss.coverStep.exit;
    if(!bypassed)assert.equal(boss.coverStep.exit,exit,'the same outside exit survives a blocker change');
   }else if(exit)bypassed=true;
   if(far&&Math.hypot(s.player.x-boss.x,s.player.z-boss.z)>=43)assert.equal(warnings(s).length,0,stamp);
  };
  const active=until(()=>warnings(s).find(e=>e.bossCast),place);
  assert.ok(s.time-end<=(route==='outside'?2.4:1.10),stamp);
  forms.push(active.bossMove+'/'+boss.lastRegularLayout);
  const shape=()=>warnings(s).map(e=>[e.id,e.x,e.z,e.tx,e.tz,e.width,e.radius]);
  const geometry=shape(),yaw=boss.yaw;
  Object.assign(s.player,{x:boss.x-16,z:boss.z+5});
  step(s,{},dt);
  assert.deepEqual(shape(),geometry);
  assert.equal(boss.yaw,yaw);
  const counter=until(()=>duoCounterTarget(s)===boss.id&&s.duoReset);
  assert.ok(counter.end-counter.start>=(active.bossBasic?1.10:stage===4?1.46:1.52)-.001);
 }
 assert.ok(exit&&total>.3,stamp);
 if(route==='cross')assert.ok(Math.abs(boss.x)>2.3&&new Set(forms).size>=3,stamp);
 if(route==='outside')assert.ok(bypassed,stamp);
}
console.log('PASS paired obstacles, through-gap sight, safe outside motion, retreat and re-entry, fixed warnings and complete counters');
