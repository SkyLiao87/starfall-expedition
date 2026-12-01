import {createGame,MAP_HALF,step,choose,frameSkill,ultimate} from './engine.mjs?v=boss-cover-passage-1';
import {createCampaign} from './campaign.mjs?v=armament-48';

export const REPLAY_HZ=60,REPLAY_TICKS=4800;
const H=1/REPLAY_HZ;
export function createEncounterState(mode='grouped',chassis='lancer'){
  const campaign=createCampaign();
  campaign.owned=['lancer','bulwark','weissritter'];campaign.pilots=['ace','ward','medic'];
  campaign.team=[chassis,...campaign.owned.filter(id=>id!==chassis)].map((chassis,i)=>({pilot:['ace','ward','medic'][i],chassis}));
  const state=createGame({seed:426026,chassis,campaign,encounterMode:mode,encounterReview:true});
  state.pois=[];state.rerolls=0;state.encounterStats={};state.notice='保持机动 · 应对敌方增援';state.noticeUntil=7;
  return state;
}
export function replayInput(tick){
  const [x,z]=[[1,0],[0,1],[-1,0],[0,-1]][Math.floor(tick/(5*REPLAY_HZ))%4];
  return {x,z};
}
export async function replayDigest(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
  return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export function buildEncounterPlan(){
  const state=createEncounterState();state.player.invulnerable=1e6;state.allies=[];
  const events=[],route=[],growth=[];let currentTick=0;
  state.encounterCapture=enemy=>events.push({tick:currentTick+1,at:state.stageTime,enemy:{...enemy,id:1000000+events.length}});
  for(;currentTick<REPLAY_TICKS;currentTick++){
    for(const weapon of state.player.weapons)weapon.cooldown=1e9;
    step(state,replayInput(currentTick),H);
    if(state.mode==='upgrade'){while(state.mode==='upgrade')choose(state,0);growth.push([currentTick+1,state.player.level,state.player.weapons.map(w=>[w.id,w.level])]);}
    route.push([currentTick+1,state.player.x,state.player.z]);
    state.enemies=[];state.bullets=[];state.effects=[];
  }
  if(state.mode!=='won'||state.stageTime!==80)throw new Error('Incomplete fixed encounter plan');
  return {id:'b-route-60hz-v2-map2',seed:426026,hz:REPLAY_HZ,ticks:REPLAY_TICKS,chassis:'lancer',events,route,growth};
}
export function createEncounterReplay(state,policy,plan){
  if(state.encounterMode!=='grouped'||!state.encounterReview||state.chassis!=='lancer'||!['move','skills','backlog'].includes(policy))throw new Error('Unsupported fixed comparison configuration');
  const config=structuredClone({seed:plan.seed,mapHalf:MAP_HALF,chassis:state.chassis,team:state.campaign.team,meta:state.meta,equipment:state.campaign.equipment,buildings:state.campaign.buildings,weapons:state.player.weapons.map(w=>[w.id,w.level]),mods:state.player.mods,items:state.player.items,growthTimes:[18,38,58]});
  state.spawnTimer=1e9; // The shared plan supplies births; native damage, AI and growth still run.
  let tick=0,cursor=0,accumulator=0,nextSkill=0,error='',maxRouteError=0,routeMismatches=0,maxBirthTimeError=0;
  let enemySeconds=0,lateEnemySeconds=0,firstClearAfter72=null;
  const route=[],births=[],skills=[],growth=[],samples=[{tick:0,time:0,alive:0,kills:0,hp:state.player.hp,damage:0}],byType={};
  const skillPlan=policy==='skills'?[{tick:1080,kind:'E'},{tick:2280,kind:'E'},{tick:3480,kind:'E'},{tick:3900,kind:'Q'},{tick:4320,kind:'E'}]:[];
  const thresholdPolicy=policy==='backlog'?{E:24,Q:48,maxE:4,maxQ:1}:null;
  const fail=message=>{error=message;state.mode='paused';accumulator=0;};
  state.encounterInject=()=>{
    while(cursor<plan.events.length&&plan.events[cursor].tick===tick+1){
      if(state.enemies.filter(e=>e.hp>0).length>=210){fail('敌群上限触发，本轮不能作为固定对照');return;}
      const event=plan.events[cursor++],enemy=structuredClone(event.enemy);
      state.enemies.push(enemy);
      births.push({tick:tick+1,at:state.stageTime,enemy:structuredClone(enemy)});
      maxBirthTimeError=Math.max(maxBirthTimeError,Math.abs(state.stageTime-event.at));
      byType[enemy.type]=(byType[enemy.type]||0)+1;
      state.encounterStats[enemy.type]=(state.encounterStats[enemy.type]||0)+1;
      state.encounterReview.peak=Math.max(state.encounterReview.peak,state.enemies.filter(e=>e.hp>0&&!e.boss).length);
    }
  };
  function advanceFrame(dt){
    if(state.mode!=='playing'||error)return;
    if(state.encounterReview.confirmations>growth.length)growth.push([tick,state.player.level,state.player.weapons.map(w=>[w.id,w.level])]);
    accumulator+=Math.min(.25,Math.max(0,Number(dt)||0));
    while(accumulator+1e-12>=H&&state.mode==='playing'&&tick<REPLAY_TICKS){
      accumulator=Math.max(0,accumulator-H);
      if(state.cinematic<=0&&nextSkill<skillPlan.length&&skillPlan[nextSkill].tick===tick){
        const action=skillPlan[nextSkill++];
        const accepted=action.kind==='E'?frameSkill(state):ultimate(state);
        skills.push({...action,time:tick/REPLAY_HZ,alive:state.enemies.filter(e=>e.hp>0).length,accepted});
      }
      if(thresholdPolicy&&state.cinematic<=0&&!state.player.frameCast){
        const alive=state.enemies.filter(e=>e.hp>0&&!e.boss).length;
        const count=kind=>skills.filter(a=>a.kind===kind&&a.accepted).length;
        // Same E4/Q1 budget as fixed timing; unmet thresholds never force a release.
        const kind=alive>=thresholdPolicy.Q&&count('Q')<thresholdPolicy.maxQ&&state.player.energy>=100?'Q':alive>=thresholdPolicy.E&&count('E')<thresholdPolicy.maxE?'E':null;
        if(kind){const accepted=kind==='Q'?ultimate(state):frameSkill(state);if(accepted)skills.push({tick,kind,time:tick/REPLAY_HZ,alive,accepted});}
      }
      const before=state.stageTime;
      step(state,replayInput(tick),H);
      if(state.stageTime>before){
        tick++;route.push([tick,state.player.x,state.player.z]);
        const expected=plan.route[tick-1],delta=Math.max(Math.abs(state.player.x-expected[1]),Math.abs(state.player.z-expected[2]));
        maxRouteError=Math.max(maxRouteError,delta);if(delta!==0)routeMismatches++;
        const alive=state.enemies.filter(e=>e.hp>0&&!e.boss).length;
        enemySeconds+=alive*H;if(tick>72*REPLAY_HZ&&alive===0&&firstClearAfter72===null)firstClearAfter72=tick/REPLAY_HZ;
        if(tick>52*REPLAY_HZ)lateEnemySeconds+=alive*H;
        if(tick%REPLAY_HZ===0)samples.push({tick,time:tick/REPLAY_HZ,alive,kills:state.player.kills,hp:state.player.hp,damage:state.encounterReview.damage});
      }
    }
    if(state.mode!=='playing')accumulator=0;
  }
  function progress(){return {policy,tick,births:cursor,plannedBirths:plan.events.length,routeMismatches,maxRouteError,maxBirthTimeError,error};}
  async function audit(){
    const [scheduleHash,spawnHash,expectedRouteHash,routeHash,configHash,growthHash,expectedGrowthHash]=await Promise.all([replayDigest(plan.events),replayDigest(births),replayDigest(plan.route),replayDigest(route),replayDigest(config),replayDigest(growth),replayDigest(plan.growth)]);
    const accepted=kind=>skills.filter(a=>a.kind===kind&&a.accepted).length;
    const valid=!error&&state.mode==='won'&&tick===REPLAY_TICKS&&cursor===plan.events.length&&scheduleHash===spawnHash&&routeHash===expectedRouteHash&&routeMismatches===0&&maxBirthTimeError===0&&growthHash===expectedGrowthHash&&(thresholdPolicy?accepted('E')<=4&&accepted('Q')<=1&&skills.every(a=>a.alive>=thresholdPolicy[a.kind]):skills.length===skillPlan.length)&&skills.every(a=>a.accepted);
    return {valid,scenario:plan.id,policy,seed:plan.seed,hz:REPLAY_HZ,simulatedTicks:tick,seconds:state.stageTime,enemyCount:cursor,byType,config,configHash,growth,growthHash,expectedGrowthHash,scheduleHash,spawnHash,expectedRouteHash,routeHash,routeMismatches,maxRouteError,maxBirthTimeError,
      thresholdPolicy,skills,successfulE:accepted('E'),successfulQ:accepted('Q'),level:state.player.level,weapons:state.player.weapons.map(w=>[w.id,w.level]),kills:state.player.kills,remaining:state.enemies.filter(e=>e.hp>0).length,damage:state.encounterReview.damage,hits:state.encounterReview.hits,hp:state.player.hp,peak:state.encounterReview.peak,meanAlive:enemySeconds/80,meanAlive52to80:lateEnemySeconds/28,enemySeconds52to80:lateEnemySeconds,firstClearAfter72,samples,error};
  }
  return {advanceFrame,progress,audit};
}
