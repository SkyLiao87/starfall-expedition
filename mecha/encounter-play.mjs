import {inspectState} from './app.mjs?v=bilingual-1';
import {encounterPhase} from './encounter-schedule.mjs';
import {createEncounterState,buildEncounterPlan,createEncounterReplay} from './encounter-replay.mjs?v=32';

const query=new URLSearchParams(location.search);
const session=query.get('session')||'initial';
const mode=query.get('mode')==='grouped'?'grouped':'classic';
const profile=mode==='grouped'&&['move','skills','backlog'].includes(query.get('profile'))?query.get('profile'):'manual';
const fixed=profile!=='manual';
const chassis=fixed?'lancer':['lancer','bulwark','weissritter'].includes(query.get('chassis'))?query.get('chassis'):'lancer';
const state=createEncounterState(mode,chassis);
const plan=fixed?buildEncounterPlan():null;
const replay=fixed?createEncounterReplay(state,profile,plan):null;
state.mode='paused';
if(fixed)state.notice='固定路线执行中 · 主机技能由策略控制';
const inspect=()=>inspectState(state,{chassis,live:true,driver:replay?.advanceFrame});
inspect();
window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='encounter-control')return;
  if(['pause','resume'].includes(event.data.action)&&['paused','playing'].includes(state.mode)){
    state.mode=event.data.action==='pause'?'paused':'playing';inspect();
  }
});
let auditSent=false;
setInterval(()=>{
  const phase=encounterPhase(state.stageTime);
  parent.postMessage({type:'encounter-status',session,mode,time:state.stageTime,phase:mode==='grouped'?phase.name:'连续增援',remaining:phase.end-state.stageTime%80,
    ready:!!document.body.dataset.initialReadyModels,alive:state.enemies.filter(e=>e.hp>0&&!e.boss).length,spawned:{...state.encounterStats},kills:state.player.kills,level:state.player.level,hp:state.player.hp,state:state.mode,review:{...state.encounterReview},weapons:state.player.weapons.map(w=>`${w.id}:${w.level}`).join(' / '),bosses:state.enemies.filter(e=>e.boss).length,fixed:replay?.progress()||null},location.origin);
  if(replay&&state.mode==='won'&&!auditSent){
    auditSent=true;
    replay.audit().then(audit=>parent.postMessage({type:'encounter-audit',session,mode,audit},location.origin)).catch(error=>{console.error(error);parent.postMessage({type:'encounter-audit',session,mode,audit:{valid:false,error:String(error),policy:profile}},location.origin);});
  }
},500);
