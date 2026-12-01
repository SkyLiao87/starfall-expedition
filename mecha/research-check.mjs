import assert from 'node:assert/strict';
import {acceptScientist, assignCrew, chassisDismantleQuote, createCampaign, researchDesign, sortieLoadout} from './campaign.mjs';
import {createGame, deploy, frameSkill, interact, returnToBase, stats, step} from './engine.mjs';
import {plotMissionRoute} from './mission-route.mjs';

const old={pilots:['ace','ward'],team:[{pilot:'ace',chassis:'weissritter'},{pilot:'ward',chassis:'bulwark'},null],
  resources:36,materials:{attack:4,armor:4},pilotXP:{ward:30},
  progress:{level:10,weapons:[{id:'beam',level:7},{id:'missile',level:4}]},
  world:{current:'2,0',tiles:{'2,0':{visited:true,biome:4,bossKills:1,returnUnlocked:true}}}};
const copy=c=>createCampaign(JSON.parse(JSON.stringify(c)));
const design={role:'defense',weapon:'missile',skill:'bulwark'};
let c=createCampaign(old),s=createGame({campaign:c});
const capsule=()=>s.pois.find(p=>p.type==='scientist');
const portal=()=>s.pois.find(p=>p.type==='basePortal');
const advance=(seconds)=>{for(let n=0;n<Math.round(seconds/.05);n++)step(s,{},.05);};
assert.equal(researchDesign(c,design),null);
assert.equal(capsule(),undefined);
assert.ok(acceptScientist(c));
assert.equal(acceptScientist(c),false);
assert.ok(returnToBase(s));
assert.ok(deploy(s,'2,0'));
assert.ok(plotMissionRoute(s,capsule(),2.2)?.length);
Object.assign(s.player,{x:capsule().x,z:capsule().z});
step(s);
assert.equal(c.research.rescue,'accepted','proximity alone never collects the scientist');
assert.ok(interact(s));
assert.equal(c.research.rescue,'carrying');
assert.equal(interact(s),false);
assert.equal(researchDesign(c,design),null);
c=copy(c);s=createGame({campaign:c});
assert.equal(c.research.rescue,'carrying');
assert.equal(capsule(),undefined);
Object.assign(s.player,{x:portal().x,z:portal().z});
s.portalGrace=0;
step(s);
assert.equal(c.research.rescue,'rescued');
assert.equal(s.mode,'base');
assert.equal(researchDesign(c,{...design,weapon:'lance'}),null);
const built=researchDesign(c,design);
assert.deepEqual([built.resources,built.materials.attack,built.materials.armor],[12,2,2]);
assert.equal(c.resources,36,'prepare a new state prior to writing the save');
assert.deepEqual(researchDesign(copy(built),design),copy(built),'refitting never reconstructs or charges for the same chassis');
assert.deepEqual(copy(built).pilotXP,{ward:30});
assert.ok(chassisDismantleQuote(built,'research')?.fits);
assert.ok(assignCrew(built,0,'ace','research'));
s=createGame({campaign:copy(built)});
assert.equal(stats(s).maxHp,145);
assert.equal(stats(s).armor,.08);
assert.deepEqual(sortieLoadout(s.campaign,'research',s.player.weapons).map(w=>[w.id,w.level]),[['missile',7],['beam',4]]);
assert.ok(frameSkill(s));
assert.equal(s.player.frameCast.chassis,'bulwark');
assert.equal(s.player.frameCooldown,14);

const support=researchDesign(built,{role:'repair',weapon:'arc',skill:'seraph'});
assert.ok(assignCrew(support,1,'ward','research'));
s=createGame({campaign:copy(support)});
const ally=s.allies[0];
assert.equal(ally.maxHp,120);
s.pois=[];s.enemies=[];s.obstacles=[];s.spawnTimer=999;ally.frameCooldown=0;ally.roleCooldown=999;
assert.ok(frameSkill(s,ally));
advance(.3);
assert.equal(s.player.shield,40.5);

const lostCampaign=createCampaign(old);
assert.ok(acceptScientist(lostCampaign));
s=createGame({campaign:lostCampaign});
Object.assign(s.player,{x:capsule().x,z:capsule().z});
assert.ok(interact(s));
s.player.invulnerable=0;
s.bullets.push({id:++s.nextId,x:s.player.x,z:s.player.z,y:1,life:2,size:.4,enemy:true,damage:10000,vx:0,vz:0});
step(s);
assert.equal(s.mode,'lost');
assert.equal(copy(lostCampaign).research.rescue,'accepted');

console.log('PASS: optional manual pickup, carry/reload/return, once-only build, free refit, saved roster, configured weapons and skills for player and ally.');
