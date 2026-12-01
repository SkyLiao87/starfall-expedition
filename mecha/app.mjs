import {applyDocumentLanguage,language,setMarkup,switchLanguage,t} from './language.mjs?v=1';
import {weaponUpgradeLabel} from './armament.mjs?v=boss-arsenal-2';
import {BOSS_DEFEAT_REDUCED} from './boss-defeat.mjs';
import {defeatProfile} from './defeat-feedback.mjs';
import {bindStick,bindQuickActions,isDirectPointer,TOUCH_DRAG_DISTANCE} from './touch-input.mjs?v=touch-7';
import {createCombatAudio,createCombatSoundEvents,DEFAULT_SOUND_VOLUME,BOSS_FINAL_WARNING,isBossWindup,bossWarningLead} from './combat-audio.mjs?v=elite-jump-spacing-10';
import {ULTIMATE_PALETTES} from './special-fx.mjs?v=boss-arsenal-2';
import {createGame,advanceManualFrame,choose,interact,requestSkill,skillInputAvailability,controlTime,dash,jump,nearestPOI,reroll,skipChoice,deploy,configureTeam,returnToBase,saveProgress,MAP_HALF,STAGES,WEAPONS,weaponBaseStats,FUSIONS,MODS,ITEMS,withdrawFreight,syncFreightEntrance,syncArchiveTerminal,syncScientistRescue,FREIGHT_RAILS,frameSkillCooldown,frameRange,MINE_BLAST_RADIUS,inPrismGap,duoCounterTarget,ULTIMATE_WINDUP,bossArriving,fragmentGuardianDirection} from './engine.mjs?v=expedition-flow-1';
import {BOSS_REWARDS,weaponBlueprint,armamentUpgradeCost,upgradeArmament,chassisUpgradeCost,upgradeChassis,CHASSIS,PILOTS,FRAME_SKILLS,frameSkillKey,scientistSector,acceptScientist,researchDesign,RESEARCH_COST,RESEARCH_ROLES,RESEARCH_SKILLS,RESEARCH_WEAPONS,pilotGrowth,pilotUltimateText,pilotLinkText,createCampaign,assemble,recycle,recommendFragmentRecycle,refine,MATERIALS,chassisDismantleQuote,dismantleChassis,upgradeBuilding,upgradeEquipment,assignCrew,buildingCost,equipmentCost,assemblyCost,recycleRate,freightSector,acceptFreight,breakerWork,buildOrUpgradeBreaker,BREAKER_BUILD,BREAKER_UPGRADES,archiveSector,archiveBlueprint,REFRACTOR_BUILD,REFRACTOR_UPGRADES,refractorWork,buildOrUpgradeRefractor,CRAFTED_WEAPONS,REFINE_PRICE,FREIGHT_PAY,ARCHIVE_PAY,WEAPON_SALVAGE_PAY,craftWeapon,mountWeapon,sortieLoadout,mountedWeapon} from './campaign.mjs?v=expedition-flow-1';
import {missionWaypoints,nextMissionGate,plotMissionRoute} from './mission-route.mjs?v=boss-cover-passage-1';
import {WorldView} from './view.mjs?v=weissritter-tip-pitch-9';
import {RETURN_GATE_COLORS,RETURN_GATE_PATH,returnGateStatus} from './return-gate.mjs?v=boss-cover-passage-1';
import {BOSS_ENTRANCE_CUE} from './arrival-fx.mjs?v=boss-cover-passage-1';
import {LAIRS,clearedLairs,sectorBiome} from './sectors.mjs?v=expedition-flow-1';
import {difficultyAt} from './difficulty.mjs?v=expedition-flow-1';

const $=id=>document.getElementById(id);
function updatePageLanguage(){
 applyDocumentLanguage();
 document.title=t('星骸远征 · STARFALL');
 for(const node of document.querySelectorAll('[data-copy]')) node.textContent=t(node.dataset.copy);
 for(const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label',t(node.dataset.label));
}
updatePageLanguage();

function languageControl(){
 const english=language==='en';
 return `<button type="button" class="text-button language-control" data-action="language" aria-label="${english?'Switch language to Chinese':'切换为英文'}"><span lang="${english?'zh-CN':'en'}">${english?'中文':'English'}</span></button>`;
}
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const returnGlyph=`<svg aria-hidden="true" viewBox="0 0 18 18"><path d="${RETURN_GATE_PATH}"/></svg>`;
const mapReturnGlyph=new Path2D(RETURN_GATE_PATH);
const fmt=t=>`${String(Math.floor(t/60)).padStart(2,'0')}:${String(Math.floor(t%60)).padStart(2,'0')}`;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const ICONS={lance:'⌁',beam:'⌁',missile:'↟',blade:'⟋',drone:'❖',arc:'ϟ',nova:'✦',storm:'✳'};
const PILOT_ORDER=['ace','ward','medic','sniper'];
const ROLES={attack:'攻击',defense:'防护',repair:'维修'};
const DIRECTIONS={n:'北',e:'东',s:'南',w:'西'};
const BUILDINGS={forge:{name:'回收熔炉',description:'每级增加每片碎片的资源产出。'},infirmary:{name:'维修中枢',description:'提升全队维修效率与持续作战能力。'},command:{name:'战术指挥台',description:'为全队提供攻击增益。'}};
const EQUIPMENT={attack:{name:'火控组件',description:'提升玩家与僚机火力。'},armor:{name:'装甲组件',description:'提升全队耐久与防护。'},repair:{name:'纳米组件',description:'提升驾驶员的维修能力。'}};
const local=new URLSearchParams(location.search);
const loopback=['127.0.0.1','localhost'].includes(location.hostname);
const freightHandoff = loopback && local.get('freight')==='1';
const archiveHandoff = loopback && local.get('archive')==='1';
const salvageHandoff = loopback && local.get('salvage')==='1';
const dismantleHandoff = loopback && local.get('dismantle')==='1';
const pilotHandoff = loopback && ['1','ward'].includes(local.get('pilots'));
const wardHandoff = pilotHandoff && local.get('pilots')==='ward';
const researchHandoff = loopback && local.get('research')==='1';
const touchHandoff = loopback && local.get('touch')==='1';
const SAVE_KEY = touchHandoff ? 'starfall.touch.local' : researchHandoff ? 'starfall.research.local' : pilotHandoff ? (wardHandoff?'starfall.pilots.ward.local':'starfall.pilots.local') : dismantleHandoff ? 'starfall.dismantle.local' : salvageHandoff ? 'starfall.salvage.local' : archiveHandoff ? 'starfall.archive.local' : freightHandoff ? 'starfall.freight.local' : 'starfall.campaign.v2';
const LEGACY_KEY='starfall.expedition.v1';
const SOUND_VOLUME_KEY='starfall.sound.volume';
const CONTROLS_KEY=touchHandoff?'starfall.touch.local.controls':'starfall.controls';
const CONTROL_LABELS={auto:'自动',touch:'触屏',desktop:'键鼠'};
const touchDevice=matchMedia('(any-pointer: coarse)');
const finePointer=matchMedia('(any-pointer: fine)');
const iPhone=/iPhone|iPod/.test(`${navigator.platform} ${navigator.userAgent}`);
const hasTouch=()=>touchDevice.matches||iPhone||(navigator.maxTouchPoints>0&&!finePointer.matches);
let controlMode=touchHandoff?'touch':'auto',lastTouch=hasTouch(),groundMode=false;
try{const saved=localStorage.getItem(CONTROLS_KEY);if(Object.hasOwn(CONTROL_LABELS,saved))controlMode=saved;}catch{}
const effectiveControlMode=()=>controlMode==='desktop'&&iPhone&&!finePointer.matches?'auto':controlMode;
function updateControls(){
 const mode=effectiveControlMode();
 document.body.dataset.controls=mode==='auto'?(lastTouch?'touch':'desktop'):mode;
}
updateControls();
for(const pointer of [touchDevice,finePointer])pointer.addEventListener('change',()=>{lastTouch=hasTouch();updateControls();});
document.addEventListener('pointerdown',e=>{
 if(isDirectPointer(e)){lastTouch=true;updateControls();}
},true);
document.addEventListener('keydown',e=>{
 if(e.target===document.body||e.target?.id==='world'){
  if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
   lastTouch=false;updateControls();
  }
 }
},true);
function cycleControls(){
 const modes=iPhone&&!finePointer.matches?['auto','touch']:Object.keys(CONTROL_LABELS);
 controlMode=modes[(modes.indexOf(effectiveControlMode())+1)%modes.length];
 try{localStorage.setItem(CONTROLS_KEY,controlMode);}catch{}
 groundMode=false;document.querySelector('#touch [data-action=ground]')?.setAttribute('aria-pressed','false');resetStick();updateControls();renderUI();
}
const inspectionPage=location.pathname.endsWith('/review.html');
const encounterPage=/\/encounter-play(?:\.html)?\/?$/.test(location.pathname);
let saveAvailable=true,saveBlocked=inspectionPage||encounterPage,legacy=null,raw=null,storedSave=null;
try{if(!encounterPage&&!freightHandoff&&!archiveHandoff&&!salvageHandoff&&!dismantleHandoff&&!pilotHandoff&&!researchHandoff&&!touchHandoff)legacy=JSON.parse(localStorage.getItem(LEGACY_KEY)||'null');}catch{}
try{if(!encounterPage){storedSave=localStorage.getItem(SAVE_KEY);raw=JSON.parse(storedSave||'null');}}catch{saveAvailable=false;saveBlocked=true;}
const freightFixture = {
 resources: 0, pilots: ['ace','ward','sniper'],
 team: [{pilot:'ace',chassis:'weissritter'},{pilot:'ward',chassis:'bulwark'},null],
 world: { current: '0,-2', tiles: {'0,-2': {visited:true,biome:5,bossKills:1,lairDefeats:['rail','rust'],returnUnlocked:true,gates:{s:true}}} },
 progress: {level:8,weapons:[{id:'beam',level:5},{id:'missile',level:3}]},
};
const archiveFixture = {
 resources: 105, materials: {attack:11,armor:3}, pilots:['ace','ward','sniper'],
 team:[{pilot:'sniper',chassis:'weissritter'},{pilot:'ward',chassis:'bulwark'},null],
 world:{current:'2,0',tiles:{
  '2,0':{visited:true,biome:4,bossKills:1,lairDefeats:['prism','orbit'],returnUnlocked:true,gates:{w:true}},
  '1,0':{visited:true,biome:0,gates:{e:true,w:true},returnUnlocked:true},
  '0,0':{visited:true,biome:0,gates:{e:true},returnUnlocked:true},
 }},
 progress:{level:12,weapons:[{id:'beam',level:7},{id:'missile',level:4}]},
};
const salvageFixture = {
 resources:23, materials:{attack:2}, buildings:{forge:1}, archive:{accepted:true,calibrated:true},
 pilots:archiveFixture.pilots, team:archiveFixture.team,
 world:{current:'2,0',tiles:{...archiveFixture.world.tiles,'2,0':{...archiveFixture.world.tiles['2,0'],usedPois:['chest-0']}}},
 progress:{...archiveFixture.progress,xp:45,weapons:[{id:'beam',level:10},{id:'missile',level:4}]},
};
const dismantleFixture = {
 ...archiveFixture, owned:['wisp','breaker'], resources:23, materials:{attack:3}, buildings:{forge:1},
 archive:{accepted:true,calibrated:true}, freight:{uploaded:true,blueprint:true,delivered:true,upgrade:1},
 armaments:{intercept:{built:true,chassis:'wisp'}},
};
const pilotTeam=[{pilot:'sniper',chassis:'refractor'},{pilot:'ward',chassis:'breaker'},null];
const pilotFixture = {
 ...archiveFixture, owned:['breaker','refractor'], pilotXP:{sniper:11,ward:11},
 team:wardHandoff?[pilotTeam[1],pilotTeam[0],null]:pilotTeam,
 freight:{blueprint:true,delivered:true}, archive:{accepted:true,calibrated:true,upgrade:2},
 world:{current:wardHandoff?'1,0':'2,0',tiles:{...archiveFixture.world.tiles,
  '1,0':{visited:true,biome:0,gates:{w:true},returnUnlocked:true,usedPois:['chest-0','chest-1','chest-2']},
  '2,0':{...archiveFixture.world.tiles['2,0'],bossKills:0,lairDefeats:[],usedPois:['chest-0']},
 }},
 progress:{...archiveFixture.progress,energy:100},
};
const researchFixture={...archiveFixture,world:{...archiveFixture.world,tiles:{...archiveFixture.world.tiles,
 '2,0':{...archiveFixture.world.tiles['2,0'],usedPois:['chest-0']},
}}};
const touchFixture={
 ...pilotFixture, team:[{pilot:'sniper',chassis:'refractor'},{pilot:'ward',chassis:'breaker'},null],
 world:{...pilotFixture.world,current:'2,0'}, equipment:{armor:2},
};
let campaign=createCampaign(raw ?? (touchHandoff ? touchFixture : researchHandoff ? researchFixture : pilotHandoff ? pilotFixture : dismantleHandoff ? dismantleFixture : salvageHandoff ? salvageFixture : archiveHandoff ? archiveFixture : freightHandoff ? freightFixture : null),legacy);
const meta=Object.fromEntries(['hull','reactor','salvage'].map(k=>[k,clamp(Math.floor(Number(legacy?.[k])||0),0,3)]));
let game=createGame({seed:Date.now()>>>0,meta,campaign}),selected=campaign.team[0].chassis,screen='base',baseTab='hangar',lastMode='',lastChoices='',sceneError=false,inspectionFrozen=false,inspectionProfiling=false,inspectionDriver=null;
// Direct handoff keeps carried loot intact; a refresh must not count as a voluntary return.
const resumePaused=(local.get('resume')==='paused'||campaign.research.rescue==='carrying')
 &&!saveBlocked&&!!raw?.progress&&!raw.progress.docked;
const directBase=inspectionPage||encounterPage||freightHandoff||archiveHandoff||salvageHandoff||dismantleHandoff||pilotHandoff||researchHandoff||touchHandoff;
if(resumePaused||game.freight||game.mode==='lost'){screen='game';selected=game.chassis;if(game.mode==='playing')game.mode='paused';}
else if(directBase){returnToBase(game);if(researchHandoff)baseTab=campaign.research.rescue==='rescued'?'research':'freight';else if(pilotHandoff)baseTab='squad';else if(dismantleHandoff)baseTab='forge';else if(freightHandoff||archiveHandoff||campaign.freight.report)baseTab='freight';game.chassis=selected;game.player.chassis=selected;}
else screen='title';
let dismantleSelection=null,researchDraft={...campaign.research.design};
let freightSupport=campaign.freight.support,freightEntrance=campaign.freight.entrance, missionRoute=null;
let workshopMapTarget=null;
const RECIPE_RETURN_KEY=`${SAVE_KEY}.recipe-return`;
let recipeReturn=readRecipeReturn();
let recycleDraft=new Map();
let mapSelection=campaign.world.current||'0,0',previousScreen='base',lastNotice='',lastPromotion=null,toastUntil=0,world,lastUltimate=0,lastTile=game.tile?.key,lastFreight=!!game.freight,lastSavedProgress=null;
let renderWakeUntil=0,bastionOpen=false;
const wakeRender=()=>{renderWakeUntil=performance.now()+750;};
const keys=new Set();let resetStick=()=>{},resetQuickActions=()=>{},waitingModels=false;const bootStarted=performance.now();let joystick={x:0,z:0},dragging=false,orbitPointer=null,orbitStarted=false,oldX=0,oldY=0;
function showLoading(title, ids, context=''){
 const loading=$('loading'), meter=$('load-meter');
 $('ui').inert=true;
 $('world').inert=true;
 loading.hidden=false;put('load-title',title);
 put('load-context',context);
 if(meter)meter.hidden=!ids.length;
 world.onAssetProgress=()=>{
  const count=ids.filter(id=>world.loadedAssets.has(id)).length;
  if(meter&&ids.length){meter.max=ids.length;meter.value=count;}
  put('load-progress',ids.length?`${count} / ${ids.length} 项就绪`:'');
 };
 world.onAssetProgress();
}
function showLoadError(title,detail,retry=false){
 const loading=$('loading');
 $('ui').inert=true;
 $('world').inert=true;
 loading.hidden=false;
 setMarkup(loading.querySelector('.dock-console')||loading,`<p role="alert">${title}</p><p class="subtle">${detail}</p>${retry?'<button class="primary" id="reconnect">重新连接 ↗</button>':''}`);
 if(retry){$('reconnect').onclick=()=>location.reload();$('reconnect').focus({preventScroll:true});}
}
function loadFailure(error){console.error(error);showLoadError('连接暂时中断','请检查网络后重新连接，已保存的远征进度会保留。',true);}
function dismissLoading(){
 $('loading').hidden=true;
 $('ui').inert=false;
 $('world').inert=bastionOpen||screen==='title'||screen==='ending'||game.mode==='lost';
 document.querySelector('.screen-overlay button:not(:disabled)')?.focus({preventScroll:true});
}
async function withModels(ids,ready,title='正在整备出击机体',context=CHASSIS[selected].name){
 if(waitingModels||!world)return;waitingModels=true;keys.clear();resetStick();
 if(ids.some(id=>!world.loadedAssets.has(id)))showLoading(title,ids,context);
 try{await world.loadAssets(ids);dismissLoading();ready();}catch(error){loadFailure(error);}finally{waitingModels=false;world.onAssetProgress=null;}
}
try{
 const initialChassis=inspectionPage||encounterPage||screen==='game'?null:selected;
 world=new WorldView($('world'),{initialChassis});
 const loadTitle=game.mode==='lost'?'正在接入回收频道':screen==='game'?'正在恢复远征航线':'正在接入方舟舰桥';
 const loadContext=screen==='game'?STAGES[game.stage].name:CHASSIS[selected].name;
 showLoading(loadTitle,initialChassis?world.assetIds.filter(id=>id===initialChassis):world.assetIds,loadContext);
}catch(error){sceneError=true;showLoadError('三维画面未能启动','请使用支持 WebGL 的浏览器，并开启图形加速后重新打开。');console.error(error);}

function save(nextCampaign=campaign){
 if(inspectionFrozen||saveBlocked)return false;
 lastSavedProgress=nextCampaign.progress;
 try{
  if(localStorage.getItem(SAVE_KEY)!==storedSave){
   saveAvailable=false;saveBlocked=true;
   toast('此存档已在其他标签更新 · 刷新后继续');
   return false;
  }
  const next=JSON.stringify(nextCampaign);
  localStorage.setItem(SAVE_KEY,next);storedSave=next;saveAvailable=true;
  return true;
 }catch{saveAvailable=false;return false;}
}
let audioContext,mixer;
function readSoundVolume(){
 try{
  const saved=localStorage.getItem(SOUND_VOLUME_KEY);
  if(saved!==null&&saved.trim()&&Number.isFinite(Number(saved)))return clamp(Math.round(Number(saved)),0,100);
 }catch{}
 return DEFAULT_SOUND_VOLUME;
}
let soundVolume=readSoundVolume();
const soundVolumeText=()=>soundVolume===0?'静音':soundVolume+'%';
function soundControl(place){
 const panel='sound-panel-'+place;
 const button=place==='base'?'sound-button-base':place==='hud'?'sound-button':'sound-button-pause';
 return `<div class="sound-control">
  <button class="text-button" type="button" id="${button}" data-action="sound" aria-expanded="false" aria-controls="${panel}">${place==='base'?'♫ 配乐':'音量'} <span data-sound-value>${soundVolumeText()}</span></button>
  <div class="sound-panel" id="${panel}" hidden>
   <label for="${panel}-volume">${place==='base'?'方舟配乐 · 整体音量':'整体音量'}</label><output for="${panel}-volume" data-sound-value>${soundVolumeText()}</output>
   <input id="${panel}-volume" type="range" min="0" max="100" step="1" value="${soundVolume}" aria-valuetext="${soundVolumeText()}" data-sound-volume>
  </div>
 </div>`;
}
function closeSoundControl(control,restoreFocus=false){
 if(!control)return;
 const button=control.querySelector('[data-action="sound"]');
 control.querySelector('.sound-panel').hidden=true;
 button.setAttribute('aria-expanded','false');
 if(restoreFocus){
  const destination=screen==='game'&&game.mode==='playing'?$('world'):button;
  destination.focus({preventScroll:true});
 }
}
function toggleSoundControl(button){
 const control=button?.closest('.sound-control');
 if(!control)return;
 const panel=control.querySelector('.sound-panel');
 if(!panel.hidden)return closeSoundControl(control,true);
 keys.clear();
 resetStick();
 panel.hidden=false;
 button.setAttribute('aria-expanded','true');
 panel.querySelector('input').focus({preventScroll:true});
}
function changeSoundVolume(value){
 if(!Number.isFinite(value))return;
 soundVolume=clamp(Math.round(value),0,100);
 try{localStorage.setItem(SOUND_VOLUME_KEY,String(soundVolume));}catch{}
 mixer?.setVolume(soundVolume);
 const text=t(soundVolumeText());
 for(const label of document.querySelectorAll('[data-sound-value]'))label.textContent=text;
 for(const slider of document.querySelectorAll('[data-sound-volume]')){
  slider.value=soundVolume;
  slider.setAttribute('aria-valuetext',text);
 }
}
function unlockAudio(event){
 if(!event.isTrusted||(soundVolume===0&&!event.target?.closest?.('.sound-control')))return;
 try{
  if(!audioContext){
   const Context=window.AudioContext||window.webkitAudioContext;
   if(!Context)return;
   audioContext=new Context();
   mixer=createCombatAudio(audioContext,soundVolume);
  }
  if(audioContext.state==='suspended'||audioContext.state==='interrupted')audioContext.resume().catch(()=>{});
 }catch{}
}
for(const event of ['pointerdown','pointerup','keydown','click'])window.addEventListener(event,unlockAudio,true);
function sound(kind='click',options){
 if(soundVolume>0&&audioContext?.state==='running'&&!document.hidden)mixer?.play(kind,options);
}
function updateCombatMix(warning){
 if(audioContext?.state==='running')mixer?.setWarning(warning);
}
const playCombatEvents=createCombatSoundEvents(sound,updateCombatMix);
let toastMessage='';
function toast(message){if(!message)return;toastMessage=message;$('toast').textContent=t(message);$('toast').classList.add('visible');toastUntil=performance.now()+3800;}
function portrait(id,extra=''){
 const pilot=PILOTS[id];
 if(pilot&&!PILOT_ORDER.includes(id))return `<div class="portrait pilot-insignia ${extra}" style="--pilot-accent:${pilot.color}" role="img" aria-label="${pilot.name} · ${pilot.label}"><b>${pilot.name}</b></div>`;
 return `<div class="portrait ${extra}" style="--portrait:${PILOT_ORDER.indexOf(id)}" role="img" aria-label="${escape(pilot?.name||'驾驶员')}的立绘"></div>`;
}
function brand(){return '<div class="brand"><span class="mark" aria-hidden="true">✦</span><div><b>STARFALL</b><small>THE ARK / 星骸方舟</small></div></div>';}
function freightReport(){
 const r=campaign.freight.report;
 if(!r)return '';
 if(r.core)return '破阵核心 ×1 已入库。可前往工坊制造断轨破阵型。';
 if(r.blueprint)return '图纸与上传报酬已保留。可接核心回收委托。';
 if(r.uploaded)return '上传报酬已入库。可直接接押运悬赏。';
 return '黑匣子未上传。本次委托无报酬，可重新出击。';
}

function acceptMission(){
 if(saveBlocked || !acceptFreight(campaign,freightSupport,freightEntrance))return;
 syncFreightEntrance(game);
 save();renderUI();
 toast('已接取货港委托 · 可随时从任务清单寻路');
}

function missionMenu(){
 const f=campaign.freight, key=freightSector(campaign);
 const options=missionWaypoints(game);
 const reachable=game.freight || game.tile.key===key || nextMissionGate(game,key);
 const status=f.delivered?'已完成':f.accepted?'已接取':'待接取';
 return `<div class="screen-overlay"><section class="modal narrow" role="dialog" aria-modal="true">
  ${modalHead('方舟指挥站','任务清单')}
  ${scientistEntry(false)}
  ${archiveEntry()}
  ${key?`<article class="mission-entry"><h3>黑匣子回收</h3><p class="subtle">${status} · 断轨货港 [${escape(key)}]</p>
  ${f.delivered?'<p>破阵核心已入库。</p>':f.accepted?`
   <p>可随时继续探索。到达目标后可以手动行动。</p>
   ${reachable?options.filter(item=>item.point||item.id==='entrance').map(item=>
    `<button class="text-button" data-mission-route="${item.id}">自动寻路 · ${item.label}</button>`).join('')
    :'<p>当前没有已开放的航路。可回基地，从航图部署到断轨货港。</p>'}`
   :'<p>回基地的「委托」接取任务并选择支援。</p>'}</article>`:''}
  <div class="modal-bottom"><button class="primary" data-action="close">继续探索 ↗</button></div>
 </section></div>`;
}

function archiveWaypoint(){
 const terminal=game.pois.find(p=>p.type==='archiveTerminal'&&!p.used);
 if(terminal)return {point:terminal,label:'折光分析终端'};
 const boss=game.enemies.find(e=>e.lair&&e.bossKind==='prism'&&e.hp>0)
  ||game.enemies.find(e=>e.lair&&e.hp>0);
 return boss?{point:boss,label:boss.name,reach:18}:null;
}

function scientistWaypoint(extraction){
 const point=game.pois.find(p=>extraction ? p.type==='basePortal'&&p.open : p.type==='scientist'&&!p.used);
 return point&&{point,reach:extraction?1.1:2.2};
}

function scientistEntry(base){
 const key=scientistSector(campaign);
 if(!key)return '';
 const {rescue}=campaign.research;
 const states={available:'待接取',accepted:'已接取',carrying:'已登机',rescued:'已安全返航'};
 const canReach=!game.freight&&(game.tile.key===key?scientistWaypoint(false):nextMissionGate(game,key));
 const instruction=rescue==='carrying'?'带顾博士穿过归航黑门，回基地开放研究院。'
  :rescue==='rescued'?'顾博士已入驻，可在研究院配置并制造方舟实验机。':'到档案库的救援舱接顾博士登机，再安全返航。';
 let controls='';
 if(rescue==='available'&&base)controls='<button class="primary" data-action="scientist-accept">接取救援</button>';
 if(rescue==='accepted')controls=base?'<button class="primary" data-action="scientist-travel">前往档案库并寻路 ↗</button>'
  :canReach?'<button class="text-button" data-mission-route="scientist">自动寻路 · 救援舱</button>':'<p class="subtle">可从基地出发，或沿已开放的航道前往档案库。</p>';
 if(rescue==='carrying')controls=base?'<button class="primary" data-action="start">继续远征 ↗</button>'
  :scientistWaypoint(true)?'<button class="text-button" data-mission-route="scientist-return">自动寻路 · 归航黑门</button>':'';
 if(rescue==='rescued'&&base)controls='<button class="primary" data-tab="research">进入研究院 ↗</button>';
 return `<${base?'section':'article'} ${base?'id="contract-scientist"':''} class="${base?'base-panel freight-board scientist-board':'mission-entry'}">
   <${base?'h2 tabindex="-1"':'h3'}>顾博士救援</${base?'h2':'h3'}>
   <p class="subtle">${states[rescue]} · 棱镜档案库 [${escape(key)}]</p><p>${instruction}</p>${controls}
 </${base?'section':'article'}>`;
}

function researchPanel(){
 const {role,weapon,skill}=researchDraft;
 const owned=campaign.owned.includes('research'), costs=RESEARCH_COST;
 const ready=owned||workshopCanAfford(costs);
 const field=(key,label,options,value)=>`<label>${label}<select data-research-field="${key}">${options.map(([id,name])=>
  `<option value="${id}" ${id===value?'selected':''}>${name}</option>`).join('')}</select></label>`;
 return `<section id="research-recipe" class="base-panel research-panel"><div class="section-heading"><div><div class="eyebrow">AX-08</div><h2>方舟研究院</h2></div><span class="status-chip ${!owned&&ready?'forge-ready':''}">${owned?'机体已入库':ready?'可制造':'顾博士 · 已入驻'}</span></div>
  <h3 tabindex="-1">方舟实验机</h3><div class="research-options">
   ${field('role','机体定位',Object.entries(RESEARCH_ROLES).map(([id,data])=>[id,data.label]),role)}
   ${field('weapon','主武器',RESEARCH_WEAPONS.map(id=>[id,WEAPONS[id].name]),weapon)}
   ${field('skill','机体技 / E',RESEARCH_SKILLS.map(id=>[id,FRAME_SKILLS[id].name]),skill)}
  </div><div class="research-specs">
   <p><b>${RESEARCH_ROLES[role].label}</b> · ${RESEARCH_ROLES[role].description}</p>
   <p><b>${WEAPONS[weapon].name}</b> · ${WEAPONS[weapon].description} 沿用第一格武器等级。</p>
   <p><b>${FRAME_SKILLS[skill].name}</b> · ${FRAME_SKILLS[skill].description} 冷却 ${FRAME_SKILLS[skill].cooldown} 秒。</p>
  </div>${owned?'':workshopCosts(costs)}<div class="research-actions"><small>${owned?'回基地可免费调整配置':'缺少材料时可在工坊精炼。'}</small>
   <button class="primary" data-action="research-build" ${ready&&!saveBlocked?'':'disabled'}>${owned?'保存配置':'制造方舟实验机'}</button>
   ${owned?'<button class="text-button" data-tab="squad">前往编队 ↗</button>':''}</div>
 </section>`;
}

function commitResearch(){
 if(screen!=='base'||baseTab!=='research'||saveBlocked)return;
 const owned=campaign.owned.includes('research');
 const next=researchDesign(campaign,researchDraft);
 if(!next||!save(next)){toast('配置未保存 · 请检查材料或刷新后重试');return;}
 campaign=game.campaign=next;
 configureTeam(game);
 selected=campaign.team[0].chassis;
 renderUI();sound('upgrade');
 toast(owned?'方舟实验机配置已保存':'方舟实验机已交付 · 可前往编队');
}

function archiveEntry(){
 const key=archiveSector(campaign);
 if(!key)return '';
 const a=campaign.archive, reachable=!game.freight&&(game.tile.key===key||nextMissionGate(game,key));
 const waypoint=archiveWaypoint();
 const hint=a.calibrated?'分析完成 · 制造材料已入库。':archiveBlueprint(campaign)
  ?'图纸已登记。战区解封后，在分析终端读取折光数据。'
  :'击败折光主机登记图纸，解封战区后前往分析终端。';
 return `<article class="mission-entry"><h3>折光核心分析</h3>
  <p class="subtle">${a.calibrated?'已完成':a.accepted?'已接取':'待接取'} · 棱镜档案库 [${escape(key)}]</p>
  <p>${hint}</p>
  ${a.accepted&&!a.calibrated?(reachable&&(game.tile.key!==key||waypoint)
   ?`<button class="text-button" data-mission-route="archive">自动寻路 · ${game.tile.key===key?escape(waypoint.label):'棱镜档案库'}</button>`
   :'<p class="subtle">可从基地航图部署到棱镜档案库。</p>'):''}
 </article>`;
}

function archiveBoard(){
 const key=archiveSector(campaign);
 if(!key)return '';
 const a=campaign.archive;
 return `<section id="contract-archive" class="base-panel freight-board archive-board">
  <div class="section-heading"><div><div class="eyebrow">棱镜档案库 [${escape(key)}]</div><h2 tabindex="-1">折光核心分析</h2></div></div>
  <div class="freight-brief"><p>${a.calibrated?'折光数据已归档，可在工坊制造或升级折光狙击型。':archiveBlueprint(campaign)?'折光狙击型图纸已登记。前往终端完成分析，解锁首造。':'击败折光主机登记图纸，击破档案库双首领后启用分析终端。'}</p>
   <p class="subtle">${a.calibrated?'已完成':a.accepted?'已接取 · 可随时出击':'待接取 · 任意时候都可去'} · 分析报酬 39 建造资源与 3 火控合金</p></div>
  <div class="freight-launch">
   ${a.calibrated?'<button class="primary" data-tab="forge">前往工坊 ↗</button>':a.accepted
    ?'<button class="primary" data-action="archive-travel">前往档案库并寻路 ↗</button>'
    :'<button class="primary" data-action="archive-accept">接取委托</button>'}
  </div></section>`;
}

function visibleChassis(){
 return Object.entries(CHASSIS).filter(([id])=>campaign.owned.includes(id)||Number.isFinite(assemblyCost(id))
  ||id==='breaker'&&campaign.freight.blueprint||id==='refractor'&&archiveBlueprint(campaign));
}

function dismantleYield(quote){
 return `${quote.resources} 建造资源${quote.quantity ? ` · ${quote.quantity} ${MATERIALS[quote.material].name}` : ''}${quote.armor ? ` · ${quote.armor} 重铸钢板` : ''}${quote.repair ? ` · ${quote.repair} 纳米凝胶` : ''}${quote.core ? ' · 1 破阵核心' : ''}`;
}

function dismantleWorkshop(){
 return `<section class="dismantle-workshop" aria-labelledby="dismantle-heading">
  <div class="forge-heading"><h3 id="dismantle-heading" tabindex="-1">机甲拆解</h3><span>材料可用于制造与强化</span></div>
  ${campaign.owned.map(id=>{
   const assignment=campaign.team.find(crew=>crew?.chassis===id);
   const quote=chassisDismantleQuote(campaign,id);
   return `<article class="workshop-row"><div><h4>${CHASSIS[id].name}${quote?.rank?`<small>强化 ${quote.rank} / 3</small>`:''}</h4>
    <p>${assignment?`编队中 · ${PILOTS[assignment.pilot].name}`:dismantleYield(quote)+(quote.fits?'':' · 仓库容量不足')}</p></div>
    <button class="text-button" type="button" data-dismantle="${id}" aria-label="拆解${CHASSIS[id].name}" ${!quote?.fits||saveBlocked?'disabled':''}>${assignment?'编队保护':'拆解'}</button></article>`;
  }).join('')}</section>`;
}

function dismantleConfirmation(id){
 const quote=chassisDismantleQuote(campaign,id);
 return `<div class="screen-overlay"><section role="dialog" aria-modal="true" aria-labelledby="dismantle-title" class="modal narrow dismantle-modal">
  <h2 id="dismantle-title">拆解${CHASSIS[id].name}</h2>
  <p class="dismantle-yield">${dismantleYield(quote)}</p>
  <p class="subtle">拆解后机体将移出机库，重新使用需再${Number.isFinite(assemblyCost(id))?'组装':'制造'}。${quote.rank?'已强化的等级将清零。':''}${Object.values(campaign.armaments).some(part=>part.chassis===id)?'装配的武器会卸回工坊。':''}</p>
  <div class="modal-bottom"><button class="text-button" data-action="cancel-dismantle">取消</button><button class="text-button dismantle-confirm" data-action="confirm-dismantle">确认拆解</button></div>
 </section></div>`;
}

function closeDismantle(restoreFocus=false){
 const id=dismantleSelection;
 dismantleSelection=null;
 renderUI();
 if(restoreFocus&&id)document.querySelector(`[data-dismantle="${id}"]`)?.focus({preventScroll:true});
}

function confirmDismantle(){
 if(screen!=='base'||baseTab!=='forge'||!dismantleSelection)return;
 const id=dismantleSelection;
 const quote=chassisDismantleQuote(campaign,id);
 const next=dismantleChassis(campaign,id);
 if(!next||!save(next)){
  closeDismantle(true);
  toast(next?'存档未写入 · 请刷新后重试':'机体当前无法拆解');
  return;
 }
 campaign=game.campaign=next;
 selected=campaign.team[0].chassis;
 configureTeam(game);
 closeDismantle();
 $('dismantle-heading')?.focus({preventScroll:true});
 sound('upgrade');
 toast(`拆解完成 · ${dismantleYield(quote)}已入库`);
}

const WORKSHOP_CONTRACTS = {
 freight: { sector:freightSector, biome:5, label:'货港委托', hint:'击败断轨货港双首领后，基地委托板开放。' },
 archive: { sector:archiveSector, biome:4, label:'折光核心分析', hint:'先探索棱镜档案库，再到基地委托板查看折光核心分析。' },
 scientist: { sector:scientistSector, biome:4, label:'顾博士救援', hint:'清理棱镜档案库双首领后，基地委托板开放顾博士救援。' },
};

const workshopStock=id=>id==='resources'?campaign.resources:id==='core'?campaign.freight.core:campaign.materials[id];
const workshopCanAfford=cost=>!saveBlocked&&Object.entries(cost).every(([id,count])=>workshopStock(id)>=count);

function workshopRecipeMaterials(recipeId){
 const c=campaign;
 if(recipeId==='research-recipe'||recipeId==='recipe-research')return c.owned.includes('research')?null:RESEARCH_COST;
 const id=recipeId?.slice('recipe-'.length);
 if(id==='breaker'||id==='refractor'){
  const owned=c.owned.includes(id), breaker=id==='breaker', material=breaker?'armor':'attack';
  const cost=breaker
   ?(owned?BREAKER_UPGRADES[c.freight.upgrade]:BREAKER_BUILD)
   :(owned?REFRACTOR_UPGRADES[c.archive.upgrade]:REFRACTOR_BUILD);
  return cost?{resources:cost.resources,[material]:cost[material],...(!owned&&breaker?{core:1}:{})}:null;
 }
 if(Object.hasOwn(CRAFTED_WEAPONS,id)){
  const cost=c.armaments[id]?armamentUpgradeCost(c,id):CRAFTED_WEAPONS[id];
  return cost?{resources:cost.resources,[cost.material]:cost.quantity}:null;
 }
 if(recipeId?.startsWith('recipe-chassis-')){
  const cost=chassisUpgradeCost(c,recipeId.slice('recipe-chassis-'.length));
  return cost?{resources:cost.resources,[cost.material]:cost.quantity}:null;
 }
 const material=recipeId?.startsWith('recipe-equipment-')?recipeId.slice('recipe-equipment-'.length):null;
 return Object.hasOwn(MATERIALS,material)&&c.equipment[material]<8?{[material]:equipmentCost(c,material)}:null;
}

function workshopRefineQuote(){
 if(!recipeReturn||!Object.hasOwn(MATERIALS,recipeReturn.material))return null;
 const cost=workshopRecipeMaterials(recipeReturn.id);
 if(!cost)return null;
 const materials=Object.keys(MATERIALS).map(id=>[id,Math.max(0,(cost[id]||0)-workshopStock(id))])
  .filter(([,missing])=>missing>0);
 const total=materials.reduce((sum,[,missing])=>sum+missing*REFINE_PRICE,0);
 return {
  materials,total,
  shortage:Math.max(0,total-campaign.resources),
  recipeShortage:Math.max(0,(cost.resources||0)+total-campaign.resources),
 };
}

function workshopCosts(cost){
 const labels={resources:'建造资源',core:'破阵核心'};
 return `<ul class="forge-costs" aria-label="库存与所需材料">${Object.entries(cost).map(([id,amount])=>{
  const stock=workshopStock(id),missing=Math.max(0,amount-stock);
  const label=labels[id]||MATERIALS[id].name;
  const counts=`<span>${label}</span><b>${stock} / ${amount}</b>`;
  if(!missing)return `<li>${counts}<small>已齐</small></li>`;
  const target=id==='core'?'data-workshop-contract="freight"':`data-forge-jump="material-${id}"`;
  const action=id==='core'?'查找货港来源':id==='resources'?'查看资源来源':'前往精炼';
  return `<li><button class="forge-deficit" ${target} aria-label="${label}缺 ${missing}，${action}">${counts}<small class="forge-short">缺 ${missing} ↗</small></button></li>`;
 }).join('')}</ul>`;
}

function workshopSector(biome){
 return (biome===4?archiveSector(campaign):freightSector(campaign))
  ||Object.entries(campaign.world.tiles).find(([,tile])=>tile.visited&&tile.biome===biome)?.[0]
  ||(biome===4?'2,0':'0,-2');
}

function workshopRegion(biome){
 return `${STAGES[biome].name} [${escape(workshopSector(biome))}]`;
}

function workshopSectorButton(key,label,note,className='text-button'){
 return `<button class="${className}" data-workshop-sector="${escape(key)}" data-workshop-note="${escape(note)}">${escape(label)} ↗</button>`;
}

function workshopContractButton(id){
 const { sector,label,biome }=WORKSHOP_CONTRACTS[id];
 return `<button class="text-button" data-workshop-contract="${id}">${sector(campaign)?label:STAGES[biome].name+'航图'} ↗</button>`;
}

function archiveFragmentSource(){
 const tiles=campaign.world.tiles;
 const uncleared=Object.entries(tiles).find(([,tile])=>tile.visited&&tile.biome===4&&!tile.bossKills&&!tile.lairDefeats?.includes('prism'));
 if(uncleared)return uncleared[0];
 const unvisited=['2,0','0,2'].find(key=>!tiles[key]?.visited);
 if(unvisited)return unvisited;
 for(let x=3;;x++)if(sectorBiome(x,0)===4&&!tiles[`${x},0`]?.visited)return `${x},0`;
}

function forgeUnlock(recipeResources){
 if(campaign.buildings.forge>=1)return '';
 const price=buildingCost(campaign,'forge');
 const total=price+recipeResources;
 return `<p class="forge-gate">工坊升到 1 级需 ${price} 资源。与制造合计 ${total} 资源${campaign.resources<total?`，共缺 ${total-campaign.resources}`:''}。</p>`;
}

function blueprintFrame(id){
 const c=campaign, breaker=id==='breaker', owned=c.owned.includes(id), chassis=CHASSIS[id];
 const ranks=breaker?BREAKER_UPGRADES:REFRACTOR_UPGRADES, material=breaker?'armor':'attack', recipeId=`recipe-${id}`;
 const rank=breaker?c.freight.upgrade:c.archive.upgrade;
 const build=breaker?BREAKER_BUILD:REFRACTOR_BUILD;
 const cost=owned?ranks[rank]:build;
 const quote=(breaker?breakerWork:refractorWork)(c,owned?rank:null);
 const materials=workshopRecipeMaterials(recipeId);
 const ready=quote&&workshopCanAfford(materials);
 const location=workshopRegion(breaker?5:4);
 const blueprint=breaker?c.freight.blueprint:archiveBlueprint(c);
 const prerequisite=breaker?Boolean(c.freight.core):c.archive.calibrated;
 const status=owned?`强化 ${rank} / ${ranks.length}${ready?' · 可强化':''}`:ready?'可制造':!blueprint?'等待图纸':!prerequisite?(breaker?'等待核心入库':'等待终端校准'):c.buildings.forge<1?'需要 1 级工坊':'图纸与任务已齐';
 const guide=breaker
  ?(blueprint?'在货港委托拾取破阵核心，带回方舟入库。':'击败货港双首领开放委托。上传黑匣子后挑战押运精英，再带核心返航。')
  :(blueprint?'清完双首领后，在分析终端校准折光数据。':'击败折光主机登记图纸，清完双首领后到分析终端校准。');
 return `<article class="forge-recipe" id="${recipeId}">
  <header><h4 tabindex="-1" data-recipe-name="${escape(chassis.name)}">${chassis.name}</h4><span class="${ready?'forge-ready':''}">${status}</span></header>
  <p class="forge-effect">${owned?cost?`下一档 · ${cost.benefit}`:'已完成全部强化':`${chassis.hp} 基础装甲 · ${FRAME_SKILLS[id].name}`}</p>
  ${!owned?`${!blueprint||!prerequisite?`<p class="forge-source"><b>${location}</b><br>${guide}</p>`:''}${forgeUnlock(build.resources)}`:''}
  ${materials?workshopCosts(materials):''}
  <div class="forge-actions">
   ${cost?`<button class="primary" data-${id}="${owned?rank:'build'}" ${ready?'':'disabled'}>${owned?cost.name:'制造机体'}</button>`:''}
   ${!owned&&c.buildings.forge<1?`<button class="text-button" data-building="forge" ${c.resources<buildingCost(c,'forge')||saveBlocked?'disabled':''}>升 1 级工坊</button>`:''}
   ${owned?'<button class="text-button" data-tab="squad">查看编队</button>':!blueprint||!prerequisite?workshopContractButton(breaker?'freight':'archive'):''}
  </div>
  <details class="forge-detail"><summary>制造与三档强化明细</summary>
   <p>首造 · ${build.resources} 资源 / ${build[material]} ${MATERIALS[material].name}${breaker?' / 1 破阵核心':''}</p>
   <ol>${ranks.map(tier=>`<li><b>${tier.name}</b> · ${tier.resources} 资源 / ${tier[material]} ${MATERIALS[material].name}<br>${tier.benefit}</li>`).join('')}</ol>
  </details>
 </article>`;
}

function researchWorkshop(){
 const rescued=campaign.research.rescue==='rescued', owned=campaign.owned.includes('research');
 const ready=rescued&&!owned&&workshopCanAfford(RESEARCH_COST);
 const place=campaign.research.sector?`棱镜档案库 [${escape(campaign.research.sector)}]`:workshopRegion(4);
 return `<article class="forge-recipe" id="recipe-research">
  <header><h4 tabindex="-1" data-recipe-name="方舟实验机">方舟实验机</h4><span class="${ready?'forge-ready':''}">${owned?'已制造':ready?'可制造':rescued?'研究院已开放':'等待顾博士'}</span></header>
  <p class="forge-effect">${owned?'回基地可免费重配定位、主武器和机体技。':'机体定位、首槽武器和机体技可单独配置。'}</p>
  ${!rescued?`<p class="forge-source"><b>${place}</b><br>${campaign.research.rescue==='carrying'?'顾博士已登机，穿过归航黑门即可开放研究院。':'清理档案库首领后，在救援舱接顾博士登机，再带回方舟。'}</p>`:''}
  ${owned?'':workshopCosts(RESEARCH_COST)}
  <div class="forge-actions">${rescued?'<button class="primary" data-tab="research">进入研究院</button>':workshopContractButton('scientist')}</div>
 </article>`;
}

function weaponStatPreview(id,level,next){
 const current=weaponBaseStats(id,level), future=weaponBaseStats(id,next);
 const field=(key,label,unit='')=>{
  const a=+current[key].toFixed(3), b=+future[key].toFixed(3);
  return `<span>${label} <b>${a===b?a:`${a} → ${b}`}${unit}</b></span>`;
 };
 return `<div class="forge-weapon-stats" aria-label="基础性能">
  ${field('damage',id==='arc'?'首跳伤害':id==='missile'||id==='drone'?'每发伤害':'基础伤害')}
  ${field('interval','攻击间隔',' 秒')}
  ${current.shots?field('shots','齐射数量',' 发'):''}
  ${current.targets&&id!=='nova'?field('targets','最多目标'):''}
  ${current.radius?field('radius',id==='missile'?'爆炸半径':'斩击半径',' 米'):''}
  ${current.secondaryDamage?field('secondaryDamage',id==='nova'?'导弹直击':'电弧首跳'):''}
 </div>`;
}

function weaponWorkshop(){
 const c=campaign, saved=game.player.weapons;
 const weapons=sortieLoadout(c,c.team[0].chassis,saved);
 return `<section class="forge-section" id="forge-weapons">
  <div class="forge-heading"><h3 tabindex="-1">武器与升级</h3><span>当前主机 · ${CHASSIS[c.team[0].chassis].name}</span></div>
  <p class="forge-source">出击收集数据，升级时选对应武器卡，每次升 1～2 级，最高 10 级。首领武装继承首槽等级，工坊的 3 档强化另用同系零件，二者可叠加。实验机装配首领主武器后会使用该武器，收纳后恢复研究院配置。</p>
  <div class="forge-catalog">${weapons.map(({id,level,armamentId,tuning},slot)=>{
   const next=Math.min(level+1,WEAPONS[id].maxLevel);
   const from=saved[slot]?.id;
   return `<article class="forge-recipe">
    <header><h4>${CRAFTED_WEAPONS[armamentId]?.name||WEAPONS[id].name}</h4><span>${level===next?'已满级':`Lv.${level} → ${next}`}</span></header>
    ${armamentId?`<p class="forge-effect">首领武装强化 ${tuning||0} / 3 · 伤害加成 +${(tuning||0)*8}%</p>`:''}
    ${from&&from!==id&&level<next?`<p class="forge-effect">升下一档时选「${WEAPONS[from].name}」卡，提升这个槽位的等级。</p>`:''}
    ${weaponStatPreview(id,level,next)}
   </article>`;
  }).join('')}</div>
  <details class="forge-detail forge-brief"><summary>新武器、融合与满级回收</summary>
   <p>有空槽时，可在升级选卡中安装 1 级新武器。僚机武器随远征等级自动提升，每升 3 级提升 1 级。</p>
   <p>两件指定武器各达 8 级后，去战区内的融合工坊合成。融合消耗原武器，得到 1 级合成武器。</p>
   <ul>${FUSIONS.map(fusion=>`<li>${fusion.ingredients.map(id=>WEAPONS[id].name).join(' + ')} → ${fusion.name}</li>`).join('')}</ul>
   <p>任一武器满级后，选回收卡可入库 ${WEAPON_SALVAGE_PAY.resources} 建造资源与 ${WEAPON_SALVAGE_PAY.attack} 火控合金，手上武器保留。</p>
  </details>
  <div class="forge-heading"><h3>首领武装</h3><span>主武器 + 副手盾</span></div>
  ${game.returnReport?.bossWeapons?.length?`<p class="forge-ready">本次返航已入库 · ${game.returnReport.bossWeapons.map(drop=>CRAFTED_WEAPONS[BOSS_REWARDS[drop.kind].weapon].name).join('、')}</p>`:''}
  <p class="forge-source">首领必掉对应武装，收入货舱后返航入库。已有武装重复获得时转为 1 个同系零件。每台机体可装 1 件首槽武装与 1 面副手盾。</p>
  <div class="forge-catalog forge-catalog-pair">${Object.entries(CRAFTED_WEAPONS).map(([id,recipe])=>{
   const part=c.armaments[id],blueprint=weaponBlueprint(c,id),rank=part?.rank||0;
   const cost=part?armamentUpgradeCost(c,id):null,materials=workshopRecipeMaterials(`recipe-${id}`);
   const parts=c.bossParts?.[recipe.boss]||0;
   const ready=!part&&c.buildings.forge>=1&&blueprint&&workshopCanAfford(materials);
   const upgradeReady=cost&&workshopCanAfford(materials)&&parts>=cost.parts;
   const shield=recipe.slot==='shield';
   const gain=shield?`拦截间隔 ${8-rank} → ${7-rank} 秒`:`武器伤害加成 +${rank*8}% → +${(rank+1)*8}%`;
   return `<article class="forge-recipe" id="recipe-${id}"><header><h4 tabindex="-1" data-recipe-name="${escape(recipe.name)}">${recipe.name}</h4><span class="${ready||upgradeReady?'forge-ready':''}">${part?rank>=3?'强化完成':`强化 ${rank} / 3`:ready?'可制造':blueprint?'可制造图纸已解锁':'等待首领武装'}</span></header>
    <p class="forge-effect">${recipe.description}</p>
    <p class="forge-source">源自${BOSS_REWARDS[recipe.boss].name} · 配套${CHASSIS[BOSS_REWARDS[recipe.boss].chassis].name} · ${shield?'副手盾，可与任意主武器组合':'主武器，继承首槽等级和升级卡进度'}。</p>
    ${part&&cost?`<p class="forge-effect">下一档 · ${gain}</p>`:''}
    ${materials?workshopCosts(materials):''}
    ${cost?`<p class="forge-parts">${BOSS_REWARDS[recipe.boss].name}零件 <b>${parts} / ${cost.parts}</b>${parts<cost.parts?` · 缺 ${cost.parts-parts}`:' · 已齐'}</p>`:''}
    ${bossSourceButton(recipe.boss)}
    ${part?`<label class="forge-mount">装配机体 <select data-mount-weapon="${id}"><option value="">收纳</option>${c.owned.map(chassis=>
      `<option value="${chassis}" ${part.chassis===chassis?'selected':''}>${CHASSIS[chassis].name}</option>`).join('')}</select></label>
      ${cost?`<button class="primary" data-armament-upgrade="${id}" data-rank="${rank}" ${upgradeReady?'':'disabled'}>强化${recipe.name}</button>`:''}`
     :`${forgeUnlock(recipe.resources)}<button class="primary" data-craft="${id}" ${ready?'':'disabled'}>制造${recipe.name}</button>`}</article>`;
  }).join('')}</div>
 </section>`;
}

function bossSourceButton(kind){
 const stage={prism:4,rail:5,hive:6}[kind];
 const key=stage!==undefined?Object.keys(campaign.world.tiles).find(key=>campaign.world.tiles[key].biome===stage)||{4:'2,0',5:'0,-2',6:'-2,0'}[stage]:fragmentSource(BOSS_REWARDS[kind].chassis).key;
 return workshopSectorButton(key,`定位${BOSS_REWARDS[kind].name}`,`击败后必定取得对应武装，返航后入库；重复武装转为强化零件。`);
}

function chassisWorkshop(){
 return `<div class="forge-heading"><h3>机体强化</h3><span>装甲与武器伤害</span></div><div class="forge-catalog">${campaign.owned.filter(id=>!['breaker','refractor'].includes(id)).map(id=>{
  const cost=chassisUpgradeCost(campaign,id),rank=campaign.chassisRanks?.[id]||0;
  const materials=workshopRecipeMaterials(`recipe-chassis-${id}`),ready=cost&&workshopCanAfford(materials);
  const hp=id==='research'?RESEARCH_ROLES[campaign.research.design.role].hp:CHASSIS[id].hp;
  return `<article class="forge-recipe" id="recipe-chassis-${id}"><header><h4 tabindex="-1" data-recipe-name="${escape(CHASSIS[id].name)}">${CHASSIS[id].name}</h4><span class="${ready?'forge-ready':''}">${cost?`强化 ${rank} / 3`:'强化完成'}</span></header>
   <p class="forge-effect">${cost?`下一档 · 基础装甲 ${hp+rank*8} → ${hp+(rank+1)*8} · 武器伤害加成 +${rank*4}% → +${(rank+1)*4}%`:`基础装甲 ${hp+24} · 武器伤害加成 +12%`}</p>
   ${cost?`${workshopCosts(materials)}<button class="primary" data-chassis-upgrade="${id}" data-rank="${rank}" ${ready?'':'disabled'}>强化机体</button>`:''}</article>`;
 }).join('')}</div>`;
}

function missionInput(frameDt){
 const id=missionRoute.id, archive=id==='archive', rescue=id==='scientist', extraction=id==='scientist-return';
 const key=rescue?scientistSector(campaign):archive?archiveSector(campaign):freightSector(campaign);
 const waypoint=rescue||extraction?scientistWaypoint(extraction):archive?archiveWaypoint():missionWaypoints(game).find(item=>item.id===id);
 const crossing=(id==='entrance'||archive||rescue)&&game.tile.key!==key;
 const goal=crossing?nextMissionGate(game,key):waypoint?.point;
 if(!goal){missionRoute=null;return {};}
 const p=game.player, reach=waypoint?.reach??(crossing?1.7:2.2);
 const distance=Math.hypot(goal.x-p.x,goal.z-p.z);
 if(distance<=reach){
  if(!crossing){
   missionRoute=null;
   if(rescue||id==='entrance'||id==='crate'||archive&&goal.type==='archiveTerminal')toast(document.body.dataset.controls==='touch'?'已到达 · 点击确认':'已到达 · 可按 F 或点击确认');
  }
  return {};
 }
 if(missionRoute.position && Math.hypot(missionRoute.position.x-p.x,missionRoute.position.z-p.z)<.08){
  missionRoute.stalled=(missionRoute.stalled||0)+Math.min(frameDt,.15);
  if(missionRoute.stalled>1.2){
   missionRoute=null;toast('自动寻路已停下 · 可手动绕行');return {};
  }
 }else{
  missionRoute.position={x:p.x,z:p.z};
  missionRoute.stalled=0;
 }
 const previous=missionRoute.goal;
 if(missionRoute.tile!==game.mapRevision||!previous||Math.hypot(previous.x-goal.x,previous.z-goal.z)>2.5){
  const path=plotMissionRoute(game,goal,reach);
  if(!path?.length){
   missionRoute=null;toast('前方暂无可通行的路线，可手动绕行');return {};
  }
  Object.assign(missionRoute,{tile:game.mapRevision,goal:{x:goal.x,z:goal.z},path});
 }
 const path=missionRoute.path;
 while(path.length&&Math.hypot(path[0].x-p.x,path[0].z-p.z)<.75)path.shift();
 if(!path.length){
  missionRoute.goal=null;
  return {};
 }
 const {x,z}=path[0], remaining=Math.hypot(x-p.x,z-p.z);
 const scale=Math.min(1,remaining/Math.max(.75,Math.min(frameDt,.15)*10));
 return {x:(x-p.x)/remaining*scale,z:(z-p.z)/remaining*scale};
}

function drawMissionRoute(ctx,xy){
 if(!missionRoute?.path?.length)return;
 const [x,z]=xy(game.player);
 ctx.save();ctx.beginPath();ctx.moveTo(x,z);ctx.setLineDash([4,3]);ctx.strokeStyle='#82f0d0';ctx.lineWidth=2;
 for(const point of missionRoute.path)ctx.lineTo(...xy(point));
 ctx.stroke();ctx.restore();
}

function freightBoard(){
 const c=campaign.freight, location=freightSector(campaign);
 const title=c.delivered?'黑匣子回收已完成':c.blueprint?'追回破阵核心':c.uploaded?'押运精英悬赏':'黑匣子回收';
 const detail=c.blueprint?'图纸已登记。取回货柜旁的核心，穿过归航黑门。'
  :c.uploaded?'开启密封货柜，击败押运精英取得图纸，再带核心返航。'
  :'穿过货港回收列车黑匣子。上传后可直接返航，也可打开密封货柜挑战押运精英。';
 return `<section id="contract-freight" class="base-panel freight-board">
  <div class="section-heading"><div><div class="eyebrow">断轨货港</div><h2 tabindex="-1">${title}</h2></div></div>
  <div class="freight-brief"><p class="subtle">${c.delivered?'已完成':c.accepted?'已接取 · 随时可去':'可接取'} · 断轨货港 [${escape(location)}]</p><p>${c.delivered?'图纸已解锁，破阵核心已交割。':detail}</p>
   <p class="subtle">首次上传 · 36 建造资源与 2 重铸钢板<br>首次击破 · 断轨破阵型图纸<br>存活返航 · 破阵核心入库</p>
  </div>
  ${c.report?`<p class="freight-report" role="status">${freightReport()}</p>`:''}
  ${c.delivered?`<button class="primary" data-tab="forge">前往工坊 <span>↗</span></button>`:`
   <div class="freight-options">
    <fieldset><legend>基地支援</legend>
     <button class="text-button" data-freight-support="scan" aria-pressed="${freightSupport==='scan'}"><b>轨道扫描</b><span>显示通电倒计时与巡逻方向</span></button>
     <button class="text-button" data-freight-support="repair" aria-pressed="${freightSupport==='repair'}"><b>应急补给</b><span>交接站可取一次修理包，恢复主机 30% 装甲</span></button>
    </fieldset>
    <fieldset><legend>进场路线</legend>
     <button class="text-button" data-freight-entrance="main" aria-pressed="${freightEntrance==='main'}"><b>主轨快线</b><span>两段间歇通电的轨道，射界开阔</span></button>
     <button class="text-button" data-freight-entrance="service" aria-pressed="${freightEntrance==='service'}"><b>货柜检修线</b><span>沿货柜掩护，清理伏兵与两台干扰器</span></button>
    </fieldset>
   </div>
   <div class="freight-launch"><button class="${c.accepted?'text-button':'primary'}" data-action="freight-accept">${c.accepted?'保存支援与入口偏好':'接取委托'}</button>
   ${c.accepted?'<button class="primary" data-action="freight-travel">前往货港并寻路 ↗</button>':''}<button class="text-button" data-tab="squad">调整编队</button>
   <p class="subtle">${campaign.team.filter(Boolean).map(t=>PILOTS[t.pilot].name+' / '+CHASSIS[t.chassis].name).join(' · ')}</p></div>`}
 </section>`;
}

function updateFreightHUD(elite){
 const m=game.freight, p=game.player;
 const jammer=game.enemies.filter(e=>e.jammer&&e.hp>0).length;
 const labels={search:'回收黑匣子',upload:'前往交接台上传',hunt:'返航或打开密封货柜',fight:'击败押运精英',
  core:m.carrying?'携核心穿过归航黑门':'拾取破阵核心',recover:m.carrying?'携核心穿过归航黑门':'清理巡逻队，追回核心'};
 const detail=m.phase==='search'?(m.service&&jammer?`检修线 · 尚有 ${jammer} 台干扰器`:`靠近残骸提取 · ${m.extracted.toFixed(1)} / 2.0 秒`)
  :m.phase==='hunt'?'黑门已开 · 继续深入可夺取图纸和核心'
  :m.carrying?'核心在货舱 · 穿过黑门入库':'在小地图查看目标位置';
 put('mission',labels[m.phase]);
 put('mission-note',detail);
 const scan=m.support==='scan'&&['search','upload','core','recover'].includes(m.phase);
 const railStatus=rail=>{
  const cycle=(game.stageTime+rail.offset)%5.2;
  return cycle<4?` ${(4-cycle).toFixed(1)}秒后通电`:` 通电 ${(5.2-cycle).toFixed(1)}秒`;
 };
 put('return-timer',scan?FREIGHT_RAILS.map((rail,i)=>`轨段 ${i+1}${railStatus(rail)}`).join(' · '):'');
 updateBossWindup($('boss-hud'),game.effects.find(e=>e.owner===elite?.id&&isBossWindup(e)));
 if(elite){
  put('boss-kind','货港押运精英'); put('boss-name',elite.name); fill('boss-fill',elite.hp/elite.maxHp);
  $('boss-tracks').classList.remove('has-pair'); $('boss-partner').hidden=true;
  $('boss-intent').hidden=false;
  put('boss-intent',elite.rush?'押运冲锋中 · 离开轨道':elite.exposedTime>0?'撞停 · 趁动力部位暴露反击':elite.intent||'留意锁轨冲锋');
 }
 const nearby=nearestPOI(game);
 const close=nearby&&nearby.distance<=3.1;
 const action=close&&game.mode==='playing'&&(nearby.type==='freightCrate'||nearby.type==='freightRepair'&&p.hp<p.maxHp);
 $('interact-prompt').hidden=game.mode!=='playing'||!nearby||nearby.type==='basePortal';
 put('interact-label',nearby?.label||'');
 const button=$('freight-interact');
 button.hidden=!action;
 put('freight-interact',nearby?.type==='freightCrate'?'开启货柜 · 挑战押运精英':'使用应急修理包');
}

function drawFreightMap(ctx,xy){
 const m=game.freight;
 if(m.support!=='scan'||!['search','upload','core','recover'].includes(m.phase))return;
 ctx.lineWidth=2;
 for(const rail of FREIGHT_RAILS){
  const cycle=(game.stageTime+rail.offset)%5.2, x=0;
  const [start,y]=xy({x:x-8,z:rail.z}),[end]=xy({x:x+8,z:rail.z});
  ctx.strokeStyle=cycle>=4?'#ff6b68':cycle>=2.9?'#ffcd77':'#82ddc8';
  ctx.beginPath();ctx.moveTo(start,y);ctx.lineTo(end,y);ctx.stroke();
 }
 for(const enemy of game.enemies){
  if(enemy.hp<=0||enemy.jammer)continue;
  const [x,z]=xy(enemy),[endX,endZ]=xy({x:enemy.x+Math.sin(enemy.yaw)*5,z:enemy.z+Math.cos(enemy.yaw)*5});
  ctx.strokeStyle='#ffba88';ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(endX,endZ);ctx.stroke();
 }
}
function baseHeader(){
 const label=recipeReturn?.recycling&&workshopRefineQuote()?'返回精炼报价':'返回配方';
 return `<header class="topbar">${brand()}<div class="base-wallet"><span>建造资源 <b>${campaign.resources}</b></span><span>已救援 <b>${campaign.pilots.length}</b></span>${recipeReturn?`<button class="text-button recipe-return" data-action="recipe-return" aria-label="${label} · ${escape(recipeReturn.name)}" title="${escape(recipeReturn.name)}">${label}<span class="recipe-return-name"> · ${escape(recipeReturn.name)}</span></button>`:''}${soundControl('base')}${languageControl()}<button class="text-button" data-action="guide">作战手册</button></div></header><nav class="base-nav" aria-label="基地功能">${[['hangar','01','机库'],['squad','02','驾驶员'],['forge','03','工坊'],['map','04','航图'],...(campaign.research.rescue==='rescued'?[['research','06','研究院']]:[]),...((freightSector(campaign)||archiveSector(campaign))?[['freight','05','委托']]:[])].map(([id,n,name])=>`<button data-tab="${id}" aria-current="${baseTab===id?'page':'false'}"><small>${n}</small>${name}</button>`).join('')}</nav>`;}
const phoneLandscapeHint='<p class="phone-landscape-hint">横过手机，获得更宽的作战视野</p>';
const heroStills={
 lancer:'assets/cinematics/lancer-hero.webp',
 bulwark:'assets/cinematics/bulwark-hero.webp',
 weissritter:'assets/cinematics/weissritter-cover.webp',
};
function storyScreen(kind,{eyebrow,title,description,detail='',actions,frame}){
 const still=heroStills[frame];
 const cutout=frame==='weissritter';
 const mechArt=still?`<div class="story-mech${cutout?' story-mech-cutout':''}" aria-hidden="true">
  <img src="${still}" alt="" width="${cutout?998:840}" height="${cutout?1576:980}"></div>`:'';
 return `<div class="screen-overlay story-overlay" data-story="${kind}">
  <section class="story-screen" ${kind==='title'?'role="main"':'role="dialog" aria-modal="true"'} aria-labelledby="story-title">
   ${mechArt}
   <div class="story-copy"><p class="story-eyebrow">${eyebrow}</p><h1 id="story-title">${title}</h1>
    <p class="story-description">${description}</p>${detail}
    <div class="story-actions">${actions}</div>
   </div>
  </section></div>`;
}
function canResumeFromTitle(){
 const progress=raw?.progress;
 return !saveBlocked&&progress&&!progress.docked&&(progress.time>0||progress.pendingChoice||raw.stats?.sorties>0);
}
function titleScreen(){
 const lead=campaign.team[0];
 const resumable=canResumeFromTitle();
 return storyScreen('title',{
  eyebrow:'方舟舰桥',title:'星骸远征',frame:lead.chassis,
  description:'方舟穿过最后一片星骸，等待机甲离港。寻找失联驾驶员，夺回通往深层的航道。',
  detail:`<p class="story-identity"><span>当前主机</span><strong>${escape(CHASSIS[lead.chassis].name)}</strong></p>`,
  actions:`<button class="story-primary" data-action="${resumable?'title-resume':'title-base'}">${resumable?'继续远征':raw?'进入方舟':'开始远征'}<span aria-hidden="true">↗</span></button>
   ${resumable?'<button class="story-secondary" data-action="title-base">返回方舟</button>':''}
   ${clearedLairs(campaign.world).length===LAIRS.length?'<button class="story-secondary" data-action="ending-replay">重看归航结局</button>':''}
   ${languageControl()}`,
 });
}
function storyStats(pairs){
 return `<dl class="story-stats">${pairs.map(([name,value])=>`<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}
function endingScreen(){
 const cleared=clearedLairs(campaign.world);
 const deepest=Object.entries(campaign.world.tiles).reduce((peak,[key,tile])=>{
  if(!tile.visited)return peak;
  return Math.max(peak,difficultyAt(...key.split(',').map(Number)).layer);
 },1);
 return storyScreen('ending',{
  eyebrow:'远征结局 · 方舟归航',title:'航道重开',
  description:'三处据点的航标重新亮起。方舟收到归航信号，下一批机甲已可以驶入更深的星环。',
  detail:`<ul class="story-clearance" aria-label="已攻克据点">${cleared.map(lair=>`<li>${escape(lair.name)}</li>`).join('')}</ul>`
   +storyStats([['攻克据点',`${cleared.length} / ${LAIRS.length}`],['最深航区',`第 ${deepest} 层`],['累计击破',game.player.kills]]),
  actions:'<button class="story-primary" data-action="ending-continue">返回方舟 <span aria-hidden="true">↗</span></button>',
 });
}
function hangar(){const c=CHASSIS[selected],p=PILOTS[campaign.team[0].pilot];const start=`<button class="primary" data-action="start">${game.player.kills>0||game.time>0?'继续远征':'离港出击'} <span>↗</span></button>`;return `<section class="hangar-content"><div class="eyebrow">RETURN TO THE STARS</div><h1>星骸远征</h1><div class="landscape-entry">${start}</div><p class="intro">把散落的钢铁，拼成下一次远征。<br>向每一条尚未打开的航道进发。</p><div class="pilot-command">${portrait(campaign.team[0].pilot)}<div><small>当前操纵 / ${ROLES[p.role]}</small><h3>${escape(p.name)} <span>× ${escape(CHASSIS[campaign.team[0].chassis].name)}</span></h3><p>${escape(p.description)}</p></div></div><div class="fleet-summary">${campaign.team.map((t,i)=>`<button data-tab="squad"><small>${i===0?'PLAYER':`ALLY 0${i}`}</small><strong>${t?escape(PILOTS[t.pilot].name):'等待驾驶员'}</strong><span>${t?escape(CHASSIS[t.chassis].name):'救援后编入队伍'}</span></button>`).join('')}</div>${phoneLandscapeHint}<div class="deploy-actions">${selected!==campaign.team[0].chassis&&campaign.owned.includes(selected)?'<button class="secondary" data-action="equip-viewed">驾驶当前机体</button>':''}${start}<button class="text-button" data-tab="map">选择航道</button><button class="text-button bastion-entry" data-action="bastion-open">机甲典藏 <span>查看机体与分件 ↗</span></button><a class="text-button encounter-link" href="encounter-compare.html" target="_blank" rel="noopener">敌群对照 ↗</a></div>${FRAME_SKILLS[frameSkillKey(campaign,selected)]?`<div class="skill-brief hangar-skill"><b>E / ${escape(FRAME_SKILLS[frameSkillKey(campaign,selected)].name)}</b><p>${escape(frameDescription(selected))}</p><small>冷却 ${frameSkillCooldown(game,selected)} 秒 · ${FRAME_SKILLS[frameSkillKey(campaign,selected)].playerOnly?'主机主动释放':'僚机自动使用'}</small></div>`:""}<div class="base-facts"><span>成长 <b>LV ${game.player.level}</b></span><span>机体 <b>${campaign.owned.length}/${visibleChassis().length}</b></span><span>已探索 <b>${Object.values(campaign.world.tiles).filter(t=>t.visited).length}</b></span></div></section><div class="chassis-picker${freightSector(campaign)?' freight-roster':''}" aria-label="查看机体">${visibleChassis().map(([id,c],i)=>`<button data-chassis="${id}" aria-pressed="${selected===id}"><small>FRAME 0${i+1}</small><strong>${escape(c.name)}</strong><span>${campaign.owned.includes(id)?'已组装':id==='breaker'?'货港图纸制造':id==='refractor'?'档案库图纸制造':`碎片 ${campaign.fragments[id]}/${assemblyCost(campaign,id)}`}</span></button>`).join('')}</div><aside class="model-label"><div><strong>${escape(c.name)}</strong><small>${escape(c.subtitle||c.description||c.role)}</small></div><span class="number">0${Object.keys(CHASSIS).indexOf(selected)+1}</span></aside>`;}
function crewGrowth(pid,cid,slot){
 const growth=pilotGrowth(campaign,pid),pilot=PILOTS[pid],link=pilotLinkText(campaign,pid,cid);
 return `<div class="pilot-growth">
  <div class="pilot-growth-header"><strong>驾驶员 Lv. ${growth.level}</strong><span>${growth.next===null?'已满级':`${growth.xp} / ${growth.next} 经验`}</span></div>
  <progress aria-label="${pilot.name}的驾驶员经验" value="${growth.xp}" max="${growth.next??growth.xp}"></progress>
  <p><b>${slot?'':'Q / '}${pilot.ultimateName}</b> · ${pilotUltimateText(campaign,pid)}</p>
  ${link?`<p class="pilot-link"><b>联动</b> · ${link}</p>`:''}
 </div>`;
}
function squad(){return `<section class="base-panel"><div class="section-heading"><div><div class="eyebrow">CREW & CHASSIS</div><h2>驾驶员编队</h2></div><span class="status-chip">${campaign.pilots.length} 位驾驶员</span></div><p class="subtle">击破敌人时，仍在场的驾驶员各自获得经验。驾驶员升级强化大招，换乘机体后等级随驾驶员保留。第一机位可主动释放大招。</p><div class="crew-grid">${campaign.team.map((t,i)=>{const pid=t?.pilot||'',cid=t?.chassis||'',pilot=PILOTS[pid];return `<article class="crew-card"><div class="crew-art">${pilot?portrait(pid):'<div class="empty-crew">＋<small>等待同伴</small></div>'}<span class="crew-slot">${i===0?'01 / 玩家操纵':`0${i+1} / 自主僚机`}</span></div><div class="crew-body"><label>驾驶员<select data-crew-pilot="${i}">${i?'<option value="">空置机位</option>':''}${campaign.pilots.map(id=>`<option value="${id}" ${id===pid?'selected':''}>${PILOTS[id].name} · Lv. ${pilotGrowth(campaign,id).level}</option>`).join('')}</select></label><label>机甲<select data-crew-chassis="${i}" ${!t?'disabled':''}>${campaign.owned.map(id=>`<option value="${id}" ${id===cid?'selected':''}>${CHASSIS[id].name}</option>`).join('')}</select></label><p>${pilot?escape(pilot.description):'在战场靠近救援舱，带回新的驾驶员。'}</p>${pilot?crewGrowth(pid,cid,i):''}${FRAME_SKILLS[frameSkillKey(campaign,cid)]&&(!i||(!FRAME_SKILLS[frameSkillKey(campaign,cid)].playerOnly||cid==='research'))?`<div class="crew-skill">E / ${escape(FRAME_SKILLS[frameSkillKey(campaign,cid)].name)}</div>`:''}</div></article>`;}).join('')}</div>${pilotHandoff?'<button class="primary pilot-deploy" data-action="start">出击 ↗</button>':''}<div class="locked-pilots">${Object.entries(PILOTS).filter(([id])=>!campaign.pilots.includes(id)).map(([id,p])=>`<div>${portrait(id)}<span><b>${p.name} / ${ROLES[p.role]}</b><small>${escape(p.rescueHint||'等待战场救援')}</small></span></div>`).join('')}</div></section>`;}
const FRAME_FRAGMENT_SOURCES={
 lancer:'熔炉暴君',bulwark:'重锈巨像',wisp:'轨道裁决者',seraph:'海渊统领',
};

function fragmentSource(id){
 if(id==='weissritter')return {
  key:archiveFragmentSource(),note:'在棱镜档案库击败折光主机，拾取纯白骑士碎片后返航。',
 };
 const tiles=campaign.world.tiles, current=campaign.world.current;
 const guardian=key=>{
  const tile=tiles[key];
  if(!tile?.visited)return null;
  const dir=fragmentGuardianDirection(tile.biome,id);
  return dir&&!tile.gates?.[dir]?dir:null;
 };
 const key=guardian(current)?current:Object.keys(tiles).find(guardian);
 if(key)return {key,note:`击败${DIRECTIONS[guardian(key)]}向守卫${FRAME_FRAGMENT_SOURCES[id]}可获得${CHASSIS[id].name}碎片。也可拾取普通与精英敌人随机掉落的碎片。`};
 const regular=tiles[current]?.biome<4?current:Object.keys(tiles).find(key=>tiles[key].visited&&tiles[key].biome<4)||'0,0';
 return {key:regular,note:`在战区拾取普通与精英敌人掉落的${CHASSIS[id].name}碎片，再从黑门返航入库。`};
}

function fragmentWorkshop(){
 const refineQuote=recipeReturn?.recycling?workshopRefineQuote():null;
 return `<div class="forge-heading"><h3 tabindex="-1">碎片组装</h3><span>回收价 ${recycleRate(campaign)} 资源 / 片</span></div>
 ${refineQuote?refineRecyclePanel(refineQuote):''}
 <div class="forge-catalog">${Object.entries(CHASSIS).filter(([id])=>Number.isFinite(assemblyCost(id)))
  .sort(([a],[b])=>Number(campaign.owned.includes(a))-Number(campaign.owned.includes(b)))
  .map(([id,chassis])=>{
   const count=campaign.fragments[id],owned=campaign.owned.includes(id),cost=assemblyCost(id),missing=Math.max(0,cost-count);
   const source=!owned&&missing?fragmentSource(id):null;
   const ready=!owned&&!missing&&!saveBlocked;
   return `<article class="forge-recipe fragment-recipe" id="recipe-${id}">
    <header><h4 tabindex="-1" data-recipe-name="${escape(chassis.name)}">${chassis.name}</h4>${source?workshopSectorButton(source.key,`缺 ${missing} 片`,source.note,'forge-fragment-link'):`<span class="${ready?'forge-ready':''}">${owned?'已组装':ready?'可组装':'材料已齐'}</span>`}</header>
    <p class="forge-effect">${owned?`库存 ${count} 枚碎片`:`库存 ${count} / ${cost} 碎片`}${owned?'':` · ${chassis.hp} 基础装甲`}</p>
    ${owned?'':`<p class="forge-source">${id==='weissritter'?'棱镜档案库 · 折光主机掉落。':`普通与精英敌人随机掉落，也可击败${FRAME_FRAGMENT_SOURCES[id]}取得指定碎片。`}拾取后从黑门返航入库。</p>`}
    <div class="forge-actions">${owned?'':`<button class="primary" data-assemble="${id}" ${ready?'':'disabled'}>组装机甲</button>`}
    ${refineQuote?'':`<button class="text-button" data-recycle="${id}" ${count<1||saveBlocked?'disabled':''}>回收 1 片</button>`}</div>
   </article>`;
  }).join('')}</div>`;
}

function recycleLine(id){
 const stock=campaign.fragments[id]||0, amount=recycleDraft.get(id)??0, cost=assemblyCost(id);
 const valid=Number.isFinite(cost)&&Number.isSafeInteger(amount)&&amount>=0&&amount<=stock;
 const remaining=stock-amount;
 const warns=valid&&amount>0&&!campaign.owned.includes(id)&&remaining<cost;
 const impact=warns?(stock>=cost?`原可组装，回收后缺 ${cost-remaining} 片`:`组装缺口 ${cost-stock} → ${cost-remaining} 片`):'';
 return {stock,amount,valid,warns,detail:valid?`回收后余 ${remaining} 片${impact?' · '+impact:''}`:`请输入 0 至 ${stock} 的整数`};
}

function recycleOrder(){
 const lines=[...recycleDraft].filter(([,amount])=>amount!==0);
 if(!lines.length)return {};
 if(lines.some(([id])=>!recycleLine(id).valid))return {error:'请修正标出的片数。'};
 const next={...campaign,fragments:{...campaign.fragments}};
 if(!lines.every(([id,amount])=>recycle(next,id,amount)))return {error:'回收后将超过资源库存上限，请减少片数。'};
 return {next,amount:lines.reduce((sum,[,amount])=>sum+amount,0),proceeds:next.resources-campaign.resources};
}

function recyclePreview(quote,order,recommended=false){
 if(order.error)return order.error;
 if(!order.next)return recommended
  ?`可回收的余量为 0 片。精炼仍差 ${quote.shortage} 建造资源，可手动填写片数。`
  :'填写要回收的片数，或使用推荐组合。';
 const missing=Math.max(0,quote.shortage-order.proceeds);
 const balance=missing?`精炼仍差 ${missing} 建造资源。`:'回收后可补足精炼差额。';
 const hint=recommended&&missing?'已保留组装所需碎片，可手动调整片数。':'';
 return `合计回收 ${order.amount} 片，换得 ${order.proceeds} 建造资源。${balance}${hint}`;
}

function refineRecyclePanel(quote){
 const available=Object.entries(CHASSIS).filter(([id])=>Number.isFinite(assemblyCost(id))&&campaign.fragments[id]>0);
 const order=recycleOrder();
 return `<section id="forge-fragment-recycle" class="forge-recipe forge-section recycle-panel" aria-labelledby="recycle-heading">
  <header><h4 id="recycle-heading" tabindex="-1">碎片回收</h4><span>${escape(recipeReturn.name)}</span></header>
  <p class="forge-effect">${quote.shortage?`精炼还差 ${quote.shortage} 建造资源`:'精炼所需资源已齐'}</p>
  ${quote.shortage&&available.length?`
   <div class="recycle-fields">${available.map(([id,chassis])=>{
    const {stock,amount,valid,warns,detail}=recycleLine(id);
    return `<div class="recycle-line">
     <label for="recycle-amount-${id}"><strong>${escape(chassis.name)}</strong><small>库存 ${stock} 片</small></label>
     <input id="recycle-amount-${id}" type="number" inputmode="numeric" min="0" max="${stock}" step="1" placeholder="0" data-recycle-amount="${id}" value="${Number.isFinite(amount)&&amount!==0?amount:''}" aria-label="${escape(chassis.name)}回收片数" aria-describedby="recycle-left-${id}" aria-invalid="${!valid}">
     <output id="recycle-left-${id}" class="recycle-left${warns||!valid?' recycle-warning':''}">${detail}</output>
    </div>`;
   }).join('')}</div>
   <div class="recycle-review">
    <output id="recycle-preview" aria-live="polite">${recyclePreview(quote,order)}</output>
    <div class="recycle-actions">
     <button class="text-button" data-action="recommend-refine-recycle">推荐组合</button>
     <button class="primary" data-action="confirm-refine-recycle" ${order.next&&!saveBlocked?'':'disabled'}>确认回收</button>
    </div>
   </div>`:quote.shortage?'<p class="forge-source">库存里没有可回收的机甲碎片。</p>':'<p class="forge-source">返回精炼报价后，可确认补齐材料。</p>'}
 </section>`;
}

const BUILDING_GAIN={
 forge:'每片碎片回收价 +1 建造资源',
 infirmary:'全队维修强度 +1.5',
 command:'指挥伤害加成 +6 个百分点',
};
const EQUIPMENT_GAIN={
 attack:'火控伤害加成 +10 个百分点',
 armor:'装甲加成 +8、减伤 +3.5 个百分点（总减伤最高 68%）',
 repair:'全队维修强度 +2',
};

function workshopUpgrades(){
 const c=campaign;
 return `<section class="forge-section" id="forge-upgrades">
  <div class="forge-heading"><h3 tabindex="-1">基地强化</h3></div>
  <div class="workshop-columns"><div><h4>基地建筑</h4>
  ${Object.entries(BUILDINGS).map(([id,data])=>{
   const rank=c.buildings[id],maxed=rank>=5,cost=buildingCost(c,id);
   const ready=!maxed&&workshopCanAfford({resources:cost});
   return `<article class="forge-recipe forge-upgrade" id="recipe-building-${id}">
    <header><h4 tabindex="-1" data-recipe-name="${escape(data.name)}">${data.name}</h4><span class="${ready?'forge-ready':''}">Lv.${rank} / 5${ready?' · 可强化':''}</span></header>
    <p class="forge-effect">${maxed?'已满级':`Lv.${rank+1} · ${BUILDING_GAIN[id]}`}</p>
    ${maxed?'':workshopCosts({resources:cost})+`<button class="text-button" data-building="${id}" ${ready?'':'disabled'}>升级建筑</button>`}
   </article>`;
  }).join('')}</div><div><h4>全队部件</h4>
  ${Object.entries(EQUIPMENT).map(([id,data])=>{
   const rank=c.equipment[id],materials=workshopRecipeMaterials(`recipe-equipment-${id}`);
   const ready=materials&&workshopCanAfford(materials);
   return `<article class="forge-recipe forge-upgrade" id="recipe-equipment-${id}">
    <header><h4 tabindex="-1" data-recipe-name="${escape(data.name)}">${data.name}</h4><span class="${ready?'forge-ready':''}">Lv.${rank} / 8${ready?' · 可强化':''}</span></header>
    <p class="forge-effect">${materials?`Lv.${rank+1} · ${EQUIPMENT_GAIN[id]}`:'已满级'}</p>
    ${materials?workshopCosts(materials)+`<button class="text-button" data-equipment="${id}" ${ready?'':'disabled'}>强化部件</button>`:''}
   </article>`;
  }).join('')}</div></div>
 </section>`;
}

function workshopMaterials(){
 const c=campaign;
 const quote=workshopRefineQuote();
 const archiveReward=c.archive.calibrated?'档案库材料已领取。':`档案库首次分析奖励 ${ARCHIVE_PAY.attack} 份。`;
 const freightReward=c.freight.uploaded?'货港上传奖励已领取。':`货港黑匣子首次上传奖励 ${FREIGHT_PAY.armor} 份。`;
 const source={
  attack:archiveReward+'满级武器回收卡也可获得。',
  armor:freightReward+'也可拆解符合条件的闲置机体。',
  repair:'可用建造资源精炼。',
 };
 return `<section class="forge-section" id="forge-materials">
  <div class="forge-heading"><h3 tabindex="-1">材料来源</h3><span>${REFINE_PRICE} 建造资源 / 份</span></div>
  <article id="material-resources" class="forge-recipe forge-resource-note forge-section">
   <header><h4 tabindex="-1">建造资源</h4><span>库存 ${c.resources}</span></header>
   <p class="forge-source">回收机甲碎片每片得 ${recycleRate(c)} 资源。拆解闲置机体、选择满级武器回收卡，以及货港和档案库委托的首次报酬也可获取。</p>
   <div class="forge-actions"><button class="text-button" data-forge-jump="forge-fragments">去回收碎片</button>
    ${c.freight.uploaded?'':workshopContractButton('freight')}
    ${c.archive.calibrated?'':workshopContractButton('archive')}</div>
  </article>
  <div class="forge-catalog">${Object.entries(MATERIALS).map(([id,data])=>`<article id="material-${id}" class="forge-recipe forge-section">
   <header><h4 tabindex="-1">${data.name}精炼</h4><span>库存 ${c.materials[id]}</span></header>
   ${quote&&recipeReturn.material===id?`<section class="refine-quote" aria-label="配方精炼">
    <div><strong>${escape(recipeReturn.name)}</strong>
     ${quote.total?`<p>${quote.materials.map(([material,amount])=>`${MATERIALS[material].name} ×${amount}`).join(' · ')}</p>
     <p>将扣 <b>${quote.total}</b> 建造资源 · 库存 ${c.resources}</p>
     ${!quote.shortage&&quote.recipeShortage?`<p class="forge-gate">精炼后，这张配方仍缺 ${quote.recipeShortage} 建造资源。</p>`:''}`:'<p>精炼材料已齐</p>'}
    </div>
    ${quote.total?`<div class="forge-actions">
     <button class="primary" data-action="refine-recipe" ${quote.shortage||saveBlocked?'disabled':''}>确认补齐</button>
     ${quote.shortage?`<button class="text-button" data-action="refine-recycle">还差 ${quote.shortage} 建造资源 ↗</button>`:''}
    </div>`:''}
   </section>`:''}
   <p class="forge-source">${source[id]}</p>
   <div class="forge-actions"><button class="text-button" data-refine="${id}" ${c.resources<REFINE_PRICE||saveBlocked?'disabled':''}>精炼 1 份 · ${REFINE_PRICE} 资源</button>
    ${c.resources<REFINE_PRICE&&!(quote?.shortage&&recipeReturn.material===id)?`<button class="text-button" data-forge-jump="material-resources">缺 ${REFINE_PRICE-c.resources} 建造资源 ↗</button>`:''}
    ${id==='attack'&&!c.archive.calibrated?workshopContractButton('archive'):id==='armor'&&!c.freight.uploaded?workshopContractButton('freight'):''}</div>
  </article>`).join('')}</div>
  ${dismantleWorkshop()}
 </section>`;
}

function forge(){
 return `<section class="base-panel forge-panel">
  <div class="section-heading"><h2>整备工坊</h2><span class="status-chip">${campaign.resources} 建造资源</span></div>
  <nav class="forge-index" aria-label="工坊目录">
   ${[['forge-frames','机甲'],['forge-weapons','武器'],['forge-materials','材料'],['forge-upgrades','强化']].map(([id,label])=>`<button class="text-button" data-forge-jump="${id}">${label}</button>`).join('')}
  </nav>
  <section class="forge-section" id="forge-frames">
   <div class="forge-heading"><h3 tabindex="-1">图纸机甲</h3><span>库存 / 需求</span></div>
   <div class="forge-catalog">${blueprintFrame('breaker')}${blueprintFrame('refractor')}${researchWorkshop()}</div>
   ${chassisWorkshop()}<section class="forge-section" id="forge-fragments">${fragmentWorkshop()}</section>
  </section>
  ${weaponWorkshop()}
  ${workshopMaterials()}
  ${workshopUpgrades()}
 </section>`;
}
function mapMarkup(base=true){
 const tiles=campaign.world.tiles, visited=Object.values(tiles).filter(tile=>tile.visited);
 const [cx,cz]=mapSelection.split(',').map(Number);
 const picked=tiles[mapSelection];
 const selectedStage=STAGES[picked?.biome??sectorBiome(cx,cz)]||STAGES[0];
 const difficulty=difficultyAt(cx,cz);
 const source=base&&workshopMapTarget?.key===mapSelection?workshopMapTarget:null;
 const canDeploy=mapSelection==='0,0'||picked?.visited;
 const current=game.tile?.key||'0,0';
 let cells='';
 for(let z=cz-2;z<=cz+2;z++)for(let x=cx-2;x<=cx+2;x++){
  const key=`${x},${z}`, tile=tiles[key], selected=key===mapSelection, pin=selected&&source;
  if(tile?.visited){
   const stage=STAGES[tile.biome]||STAGES[0];
   cells+=`<button class="map-tile ${selected?'selected':''} ${key===current?'current':''}" data-map="${key}" style="--biome:${stage.color}">
    <small>${x}, ${z}</small><b>${stage.name}</b><span>难度 ${difficultyAt(x,z).layer} 层</span>
    ${Object.entries(tile.gates||{}).map(([dir,open])=>`<i class="edge ${dir} ${open?'open':''}"></i>`).join('')}
    ${pin?'<em>材料来源</em>':key===current?'<em>当前区域</em>':''}</button>`;
  }else if(pin){
   cells+=`<div class="map-tile selected source-pin" aria-label="${selectedStage.name}，未探索" style="--biome:${selectedStage.color}">
    <small>${x}, ${z}</small><b>${selectedStage.name}</b><span>难度 ${difficulty.layer} 层</span><em>未探索</em></div>`;
  }else{
   const near=visited.some(tile=>Math.abs(tile.x-x)+Math.abs(tile.z-z)===1);
   cells+=`<div class="map-tile unknown"><span>${near?'未探索':'·'}</span>${near?`<small>${x}, ${z} · ${difficultyAt(x,z).layer} 层</small>`:''}</div>`;
  }
 }
 const secured=clearedLairs(campaign.world).length;
 const selection=`<div class="map-selection${source?' source-map-target':''}"${source?' id="workshop-map-target"':''}>
  <div><small>${source?'材料来源':'目的地'} [${escape(mapSelection)}] ${!canDeploy?'· 未探索':''}</small>
  <h3 tabindex="-1">${selectedStage.name}</h3>
  <p class="difficulty-summary">难度第 ${difficulty.layer} 层 <span>· 常规敌军基准装甲 ×${difficulty.enemyHealth.toFixed(2)} · 交战越久，敌军威胁越高</span></p>
  <p class="lair-progress">远征目标 · 首领据点 ${secured} / ${LAIRS.length}
   ${secured===LAIRS.length&&base?'<button class="text-button" data-action="ending-replay">重看归航结局</button>':''}
  </p>
  ${source?`<p class="map-source-info">${escape(source.note)}</p>`:''}
  <p class="subtle">${base&&canDeploy?'已探索区域可从基地直接部署。':'打败对应方向守卫后，沿开放航道进入相邻区域。'}</p></div>
  ${base?`<button class="primary" data-action="deploy-selected" ${canDeploy?'':'disabled'}>${canDeploy?'部署队伍 ↗':'探索后可部署'}</button>`:''}</div>`;
 const grid=`<div class="tactical-grid" aria-label="相邻区域航图">${cells}</div>`;
 return source?selection+grid:grid+selection;
}
function mapPanel(){return `<section class="base-panel map-panel"><div class="section-heading"><div><div class="eyebrow">CONNECTED SECTORS</div><h2>星骸航图</h2></div><span class="status-chip">${Object.values(campaign.world.tiles).filter(t=>t.visited).length} 区域已探索</span></div><p class="subtle">从方舟起点的第 1 层出发，每向外深入一圈，难度升一层。返回浅层按当地难度作战。普通战区击破方向守卫开路，首领战区击破全部首领后开放四向。</p>${mapMarkup()}</section>`;}
function repairReport(){
 const report=game.returnReport;
 if(!report?.repairs.length)return '';
 return `<section class="dock-repair" aria-labelledby="repair-title">
  <header><div><h2 id="repair-title">维修完成</h2><p>${report.defeated?'战败返航':'返航整备'} · 费用 0 建造资源</p></div><span>${report.repairs.length} 台机体已整备</span></header>
  <ul>${report.repairs.map(({pilot,chassis,hp,maxHp,disabled})=>`<li>
   <div><strong>${CHASSIS[chassis].name}</strong><small>${PILOTS[pilot].name} · ${disabled?'反应堆已重启':'装甲已修复'}</small></div>
   <div><span class="repair-health">${Math.floor(hp)} <span aria-hidden="true">→</span><span class="sr-only">恢复至</span> <b>${maxHp}</b></span><span class="repair-track" style="--repair-from:${100*hp/maxHp}%" aria-hidden="true"></span></div>
  </li>`).join('')}</ul>
 </section>`;
}
function base(){return `<div class="menu-backdrop base-backdrop"></div>${baseHeader()}<main class="base-main ${baseTab==='hangar'?'hangar-layout':''}">${repairReport()}${baseTab==='hangar'?hangar():baseTab==='squad'?squad():baseTab==='forge'?forge():baseTab==='research'?researchPanel():baseTab==='freight'?scientistEntry(true)+archiveBoard()+(freightSector(campaign)?freightBoard():''):mapPanel()}</main><footer class="base-footer"><span><i class="dot"></i>方舟系统在线</span><span>${saveAvailable?'基地进度自动保存':'当前浏览器无法保存进度'}</span><span>探索 · 救援 · 重构</span></footer>`;}
function modalHead(eyebrow,title,close=true,controls=''){return `<div class="modal-top"><div><div class="eyebrow">${eyebrow}</div><h2>${title}</h2></div>${close?'<button class="close-button" data-action="close">返回 · ESC</button>':''}${controls}</div>`;}
function guide(){return `<div class="screen-overlay"><section role="dialog" aria-modal="true" class="modal narrow guide-modal">${modalHead('FIELD MANUAL','作战手册')}<p class="subtle">武器自动攻击，所有拾取与通路自动触发。你决定移动路线、驾驶员分工与何时深入未知区域。</p><div class="guide-grid"><div><h3>01 / 操纵机甲</h3><p class="touch-guide">触屏：左下摇杆控制推进，右下点击机体技、驾驶员技或闪避；左侧点击跃起，点「贴地」切换巡航姿态。在空白战场拖动可转视角。可边移动边释放技能。闪避中出现「可接技」时，轻点机体技可在闪避结束后接上。</p><p><kbd>WASD</kbd> 或方向键推进巡航，按住 <kbd>C</kbd> 贴地行走<br><kbd>Space</kbd> / <kbd>Shift</kbd> 闪避，<kbd>J</kbd> 跃起<br>中键拖动视角，左键 / <kbd>E</kbd> 释放机体技<br>右键 / <kbd>Q</kbd> 释放驾驶员终极技；闪避可中断机体技<br>闪避结束前轻点左键，可顺势接上机体技<br><kbd>Esc</kbd> 暂停，<kbd>M</kbd> 查看航图</p><p>红色菱形弹头、暗色描边和分段短尾为敌方弹道；红色边界是敌方范围预警，红色射线和冲击也是敌方攻击。我方光束与电弧偏青白，导弹为实体弹身和尾焰。</p></div><div><h3>02 / 开放航道</h3><p>起点为难度第 1 层，向外每深入一圈升一层；敌人装甲、攻击和增援压力逐渐提高。返回浅层按当地难度作战，久留同一区域也会增加增援压力。<br>普通战区接近方向守卫即可开战，击破后开放对应航道。<br>首领战区进场即开战，击破全部首领后开放四向。<br>地雷低空飞越会触发，可跳过或清除。</p></div><div><h3>03 / 救援与组装</h3><p>靠近救援舱救下驾驶员。<br>怪物与守卫掉落不同机甲的碎片。每台首领必掉一件对应武装，重复武装返航后转为同系强化零件。<br>回基地组装机甲，配置 1 名玩家与 2 名僚机。<br>攻击、防护、维修能力跟随驾驶员。<br>机体技跟随机甲，僚机会择机自动释放。</p></div><div><h3>04 / 黑门与成长</h3><p>每区经过 75 秒或击败守卫，中央黑门开启。<br>走入黑门回基地，碎片、驾驶员与首领武装自动入库。<br>碎片 → 建造资源 → 装备材料。<br>等级 5 / 12 突破；后期需要更多高阶敌人。</p></div></div><div class="route-steps"><span>探索救援</span><span>→ 黑门返航</span><span>→ 组装配队</span><span>→ 再次出击</span></div></section></div>`;}
function activeWeapons(){return sortieLoadout(campaign,game.player.chassis,game.player.weapons);}
function weapons(){return activeWeapons().map(w=>`<div class="weapon-slot" title="${escape(CRAFTED_WEAPONS[w.armamentId]?.description||WEAPONS[w.id]?.description)} · ${weaponUpgradeLabel(w.id,w.level)}"><span class="weapon-icon">${ICONS[w.id]||'◇'}</span><span class="weapon-lv">${w.level}/${WEAPONS[w.id].maxLevel}</span><b>${escape(CRAFTED_WEAPONS[w.armamentId]?.name||WEAPONS[w.id]?.name||w.id)}</b><div class="slot-pips" style="grid-template-columns:repeat(${WEAPONS[w.id].maxLevel},1fr)">${Array.from({length:WEAPONS[w.id].maxLevel},(_,i)=>`<i class="${i<w.level?'filled':''}"></i>`).join('')}</div></div>`).concat(Array.from({length:Math.max(0,3-game.player.weapons.length)},()=>'<div class="weapon-slot empty" aria-label="空武器槽">＋</div>')).join('');}
function hud(){const team=campaign.team[0],pilot=PILOTS[team.pilot];return `<div class="hud${game.freight?' freight-hud':''}"><div class="return-gate-marker" id="return-gate-marker" hidden>${returnGlyph}<div><b id="return-gate-title"></b><small id="return-gate-detail"></small></div><span class="gate-edge" aria-hidden="true"></span></div><div class="hud-top"><section class="sector-card"><div class="eyebrow" id="sector-eyebrow"></div><div class="sector-line"><b id="sector-name"></b><span class="difficulty-badge" id="difficulty-layer" aria-live="polite"></span><time id="run-time">00:00</time></div><div class="stats-row"><span><strong id="fragments">0</strong>碎片</span><span><strong id="kills">0</strong>击破</span><span id="evo-label">基础型</span></div></section><div class="hud-buttons"><button class="text-button" data-action="map">航图<span class="nearby-key"> M</span></button>${(freightSector(campaign)||archiveSector(campaign))?'<button class="text-button" data-action="missions">任务</button>':''}${soundControl('hud')}<button class="text-button" data-action="pause">暂停 Ⅱ</button></div></div><aside class="objective"><div class="line"></div><span class="eyebrow">${game.freight?'货港委托':'OPEN EXPEDITION'}</span><strong id="mission"></strong><p id="mission-note"></p><div id="return-timer"></div><p id="mission-route-note" class="mission-route-note" hidden></p></aside><div class="allies-hud" id="allies-hud"></div><div class="minimap-wrap"><canvas id="minimap" width="240" height="240" aria-label="战场地图：青色通路，橙色封锁，拱门图标为归航黑门"></canvas><div class="map-legend">${game.freight?'◇ 目标　<span>◇ 黑门</span>':'◇ 补给　<span>△ 守卫</span>'}</div></div><div class="boss-hud" id="boss-hud" hidden><div class="eyebrow" id="boss-kind">DIRECTION GUARDIAN</div><div class="boss-tracks" id="boss-tracks"><div><b id="boss-name"></b><div class="boss-track"><span id="boss-fill"></span></div></div><div id="boss-partner" hidden><b id="boss-partner-name"></b><div class="boss-track"><span id="boss-partner-fill"></span></div></div></div><div id="boss-intent" hidden></div></div><div class="hint-controls">WASD 巡航　按住 C 贴地　空格闪避　左 / 右键技能</div><div class="nearby-prompt" id="interact-prompt" hidden><span id="interact-label"></span>${game.freight||campaign.freight.accepted||campaign.archive.accepted||campaign.research.rescue==='accepted'?'<button class="text-button" id="freight-interact" data-action="freight-interact" hidden></button>':''}</div><div class="bottom-hud"><section class="pilot-hud"><div class="pilot-title"><span class="level" id="level">LV 1</span><strong id="player-name">${pilot.name} / ${CHASSIS[team.chassis].name}</strong><small>${ROLES[pilot.role]}</small></div><div class="hp-bar" id="hp-bar"><span id="hp-fill"></span></div><div class="hp-text"><span id="hp-text"></span><span id="xp-text"></span></div><div class="xp-bar"><span id="xp-fill"></span></div></section><div class="weapon-row" id="weapon-row">${weapons()}</div><div class="ability-row${FRAME_SKILLS[frameSkillKey(campaign,team.chassis)]?'':' pilot-only'}" role="group" aria-label="作战技能"><button class="ability dash-ability" id="dash-button" data-action="dash"><kbd>SPACE</kbd><strong id="dash-label">闪避</strong><span class="ability-state" id="dash-state">点击闪避</span></button>${FRAME_SKILLS[frameSkillKey(campaign,team.chassis)]?`<button class="ability frame-skill" id="frame-skill-button" data-action="frame-skill" title="${escape(frameDescription(team.chassis))}"><span class="ability-type">机体技能 <kbd>E<span class="mouse-key"> / 左键</span></kbd></span><svg class="ability-symbol" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/></svg><strong id="frame-skill-label">${escape(FRAME_SKILLS[frameSkillKey(campaign,team.chassis)].name)}</strong><span class="ability-state" id="frame-skill-state">点击释放</span><div class="energy-line"><span id="frame-skill-fill"></span></div></button>`:""}<button class="ability ult" id="ultimate-button" data-action="ultimate"><span class="ability-type">驾驶员技能 <kbd>Q<span class="mouse-key"> / 右键</span></kbd></span><svg class="ability-symbol" viewBox="0 0 24 24" aria-hidden="true"><path d="m14 2-9 12h6l-1 8 9-12h-6z"/></svg><strong id="energy-label">${escape(pilot.ultimateName)}</strong><span class="ability-state" id="energy-state">点击释放</span><div class="energy-line"><span id="energy-fill"></span></div></button></div></div></div>`;}
function choices(){if(game.encounterReview)return `<div class="screen-overlay"><section role="dialog" aria-modal="true" class="modal narrow">${modalHead('ARMAMENT SYNC','武装同步',false)}<p class="subtle">${game.choices[0]?.kind==='bundle'?'本批强化合并安装，完成后继续作战。':'确认当前强化后继续。'}</p><div class="cards" style="grid-template-columns:1fr"><button class="choice" data-choice="0"><span class="eyebrow">武装强化 [ 1 ]</span><b>${escape(game.choices[0]?.name)}</b><p>${escape(game.choices[0]?.description)}</p></button></div><p class="subtle">当前等级 ${game.player.level} · 按 1 确认</p></section></div>`;return `<div class="screen-overlay"><section role="dialog" aria-modal="true" class="modal">${modalHead(game.mode==='loot'?'SUPPLY RECOVERED':`LEVEL ${game.player.level} / SYSTEM UPGRADE`,game.mode==='loot'?'选择战利品':'武装升级',false)}<p class="subtle">${game.mode==='loot'?'装备独立叠加，不占用武器与改造槽位。':'时间已暂停。选择一项强化，决定你的战斗方式。'}</p><div class="cards">${game.choices.map((c,i)=>`<button class="choice" data-choice="${i}" data-rarity="${escape(c.rarity||'normal')}"><span class="eyebrow">${c.kind==='salvage'?'SALVAGE / 回收':c.kind==='weapon'?'WEAPON / 武装':c.kind==='mod'?'MODULE / 改造':c.kind==='supply'?'SUPPLY / 补给':'EQUIPMENT / 装备'}</span><span class="key">[ ${i+1} ]</span><span class="choice-icon">${ICONS[c.id]||(c.kind==='mod'?'⌘':'◇')}</span><b>${escape(c.name)}</b><p>${escape(c.description)}</p>${c.kind==='weapon'?`<small class="appearance-note">造型 · ${weaponUpgradeLabel(c.id,Math.min(WEAPONS[c.id].maxLevel,(game.player.weapons.find(w=>w.id===c.id)?.level||0)+(c.amount||1)))}</small>`:''}</button>`).join('')}</div><div class="modal-bottom"><p>武器 ${game.player.weapons.length}/3 · 改造 ${Object.keys(game.player.mods).length}/3<br>等级 5 / 12 解锁机体突破</p><div class="button-group"><button class="text-button" data-action="reroll" ${game.rerolls<=0?'disabled':''}>刷新 · 剩余 ${game.rerolls}</button><button class="text-button" data-action="skip">跳过 · +20 能量</button></div></div></section></div>`;}
function frameDescription(chassis){
 if(chassis==='research')return FRAME_SKILLS[frameSkillKey(campaign,chassis)].description;
 const link=pilotLinkText(campaign,campaign.team[0].pilot,chassis);
 if(chassis==='refractor')return [FRAME_SKILLS.refractor.description,`射程 ${frameRange(game,chassis)} 米。`,link].filter(Boolean).join(' ');
 if(chassis==='breaker'&&link)return '举盾推进，正面伤害减半。 '+link;
 return game.encounterMode==='grouped'&&chassis==='lancer'?'优先密集敌列，逐发校准射界；移动中连续贯穿三次。':FRAME_SKILLS[chassis]?.description||'';}
function inventory(){if(game.encounterReview)return `<p class="subtle">${FRAME_SKILLS[game.chassis]?.name||''} · ${frameDescription(game.chassis)}</p><h3>当前武装</h3>${game.player.weapons.map(w=>`<div class="inventory-row"><span>${WEAPONS[w.id].name}</span><small>LV ${w.level}</small></div>`).join('')}`;const p=game.player,skill=FRAME_SKILLS[frameSkillKey(campaign,p.chassis)];return `${skill?`<div class="skill-brief"><b>E / ${escape(skill.name)}</b><p>${escape(skill.description)}</p><small>冷却 ${frameSkillCooldown(game,p.chassis)} 秒 · 闪避可中断 · 独立于驾驶员Q技</small></div>`:''}<div class="loadout-grid"><div><h3>WEAPONS / 武装</h3>${activeWeapons().map(w=>`<div class="inventory-row"><span>${ICONS[w.id]||'◇'} ${escape(CRAFTED_WEAPONS[w.armamentId]?.name||WEAPONS[w.id]?.name||w.id)}</span><small>LV ${w.level}</small></div>`).join('')}<h3>MODULES / 改造</h3>${Object.entries(p.mods).map(([id,l])=>`<div class="inventory-row"><span>${escape(MODS[id]?.name||id)}</span><small>LV ${l}</small></div>`).join('')||'<p class="subtle">尚未装配</p>'}</div><div><h3>EQUIPMENT / 装备</h3>${Object.entries(p.items).map(([id,n])=>`<div class="inventory-row"><span>${escape(ITEMS[id]?.name||id)}</span><small>× ${n}</small></div>`).join('')||'<p class="subtle">靠近补给舱取得装备。</p>'}<h3>CARGO / 远征货舱</h3>${(game.cargo.bossWeapons||[]).map(drop=>`<div class="inventory-row"><span>${CRAFTED_WEAPONS[BOSS_REWARDS[drop.kind].weapon].name}</span><small>返航入库</small></div>`).join('')}${Object.entries(game.cargo?.fragments||{}).filter(([,n])=>n).map(([id,n])=>`<div class="inventory-row"><span>${CHASSIS[id]?.name}碎片</span><small>× ${n}</small></div>`).join('')||'<p class="subtle">击破敌人收集机甲碎片。</p>'}<p class="subtle">${game.cargo?.rescued?.length?`待入队：${game.cargo.rescued.map(id=>PILOTS[id]?.name).join('、')}`:'返回基地后入库。'}</p></div></div>`;}
function pause(){const resume=`<button class="primary" data-action="resume">继续作战 <span>↗</span></button>`;return `<div class="screen-overlay"><section role="dialog" aria-modal="true" class="modal narrow pause-modal">${modalHead('OPERATION PAUSED','作战整备',false,languageControl())}<p class="subtle">${STAGES[game.stage].name} · 难度第 ${difficultyAt(game.tile.x,game.tile.z).layer} 层 · ${fmt(game.time)} · ${game.player.kills} 击破</p>${phoneLandscapeHint}<div class="landscape-entry">${resume}</div>${inventory()}${game.freight?`<div class="freight-pause"><p>${game.freight.carrying?'破阵核心在货舱。走黑门才能入库。':'紧急撤退会结束本次委托。'}</p><button class="text-button" data-action="freight-withdraw">紧急撤退</button></div>`:''}${game.encounterReview||game.freight?'':`<p class="subtle">8级光束 + 8级导弹 → 超新星阵列；8级刃环 + 8级电弧 → 雷暴剑阵。靠近融合工坊完成融合。</p>`}<div class="modal-bottom">${resume}<div class="button-group">${soundControl('pause')}<button class="text-button" data-action="controls">操作方式 · ${CONTROL_LABELS[effectiveControlMode()]}</button><button class="text-button" data-action="guide">操作</button><button class="text-button" data-action="map">航图</button></div></div></section></div>`;}
function result(){
 if(game.encounterReview&&game.mode==='won')return `<div class="screen-overlay"><section role="dialog" aria-modal="true" class="modal narrow">${modalHead('OPERATION COMPLETE','作战完成',false)}<p>80秒 · ${game.player.kills}击破 · LV${game.player.level}</p><p class="subtle">剩余装甲 ${Math.ceil(game.player.hp)} / ${game.player.maxHp} · 累计损伤 ${game.encounterReview.damage.toFixed(1)}</p>${inventory()}</section></div>`;
 const {tile,stageTime}=game;
 const {layer,tier}=difficultyAt(tile.x,tile.z,stageTime);
 const fragments=Object.values(game.cargo.fragments).reduce((sum,count)=>sum+count,0);
 const description=game.freight
  ?'押运委托中止。回收艇正在接近，返航后可在方舟查看交付结果。'
  :'主机已停止运转。回收艇已锁定信号，返航后维修机体并结算货舱。';
 return storyScreen('defeat',{
  eyebrow:'GAME OVER · 回收程序启动',title:'主机失联',description,
  detail:`<p class="story-identity"><span>${escape(CHASSIS[game.player.chassis].name)}</span><strong>${escape(STAGES[game.stage].name)} · 威胁 ${tier} 级</strong></p>`
   +storyStats([['本次作战',fmt(Math.max(0,game.time-game.runStarted))],['本次击破',Math.max(0,game.player.kills-game.runKills)],['航区难度',`第 ${layer} 层`],['带回碎片',fragments]]),
  actions:'<button class="story-primary" data-action="recover">返回基地维修 <span aria-hidden="true">↗</span></button>',
 });
}
function closeBastion(){bastionOpen=false;$('world').inert=false;renderUI();document.querySelector('[data-action="bastion-open"]')?.focus();}
window.addEventListener('message',event=>{if(bastionOpen&&event.origin===location.origin&&event.source===document.querySelector('#bastion-frame')?.contentWindow&&event.data?.type==='bastion-close')closeBastion();});
function showingDefeatFinish(){
 if(screen!=='game'||!world||inspectionFrozen||!['upgrade','loot','lost','won'].includes(game.mode))return false;
 return game.effects.some(e=>{
  const profile=defeatProfile(e);
  if(!profile||e.soundOnly||e.life<=0)return false;
  const revealAge=world.reducedMotion?BOSS_DEFEAT_REDUCED:profile.settle;
  return e.maxLife-e.life<revealAge&&(e.bossDestroyed||e.targetId===game.player.id||world.isDefeatVisible(e));
 });
}
const defeatAttackTails=new Set(['beam','arc','weaponMuzzle','frameMuzzle','frameSlash','weaponSlash','missileBlast','ultimateBurst']);
function uiMode(){return `${screen}:${game.mode}${showingDefeatFinish()?':defeat-finish':''}`;}
function renderUI(){
 const forgeScroll=document.querySelector('.base-main:has(.forge-panel)')?.scrollTop;
 const openForgeDetails=[...document.querySelectorAll('.forge-panel details[open]')].map(el=>el.closest('article,section').id);
 wakeRender();if(screen==='game'&&game.mode==='playing'&&lastMode!=='game:playing'&&!inspectionDriver)before=performance.now();if(screen!=='game'||game.mode!=='playing')game.skillInput=null;document.body.classList.toggle('playing',screen==='game'&&game.mode==='playing');document.body.classList.toggle('at-base',screen==='base');let html='';
 const story=screen==='title'||screen==='ending';
 if(story||game.mode==='lost')$('toast').classList.remove('visible');
 $('world').inert=story||bastionOpen||!$('loading').hidden||game.mode==='lost';
 if(screen==='title')html=titleScreen();else if(screen==='ending')html=endingScreen();else if(screen==='base')html=dismantleSelection
 ? `<div inert>${base()}</div>${dismantleConfirmation(dismantleSelection)}` : base();else if(screen==='guide')html=(previousScreen==='base'?base():hud())+guide();else if(screen==='missions')html=hud()+missionMenu();else if(screen==='map')html=hud()+`<div class="screen-overlay"><section role="dialog" aria-modal="true" class="modal map-modal">${modalHead('TACTICAL MAP','区域航图')}${mapMarkup(false)}</section></div>`;else{
 const battleHud=hud();
 if(showingDefeatFinish())html=`<div inert>${battleHud}</div>`;
 else{
  html=battleHud;
  if(game.mode==='lost')html=result();
  else if(['upgrade','loot'].includes(game.mode))html+=choices();
  else if(game.mode==='paused')html+=pause();
  else if(game.mode==='won')html+=result();
 }
}if(bastionOpen&&screen==='base')html=`<div inert>${html}</div><section class="bastion-layer" role="dialog" aria-modal="true" aria-label="方舟机甲典藏"><button class="text-button bastion-close" data-action="bastion-close">返回机库 ✕</button><iframe id="bastion-frame" src="bastion.html?frame=${selected}&embedded=1&edition=bilingual-1" title="方舟三维机甲陈列"></iframe></section>`;setMarkup($('ui'),html);if(bastionOpen)document.querySelector('.bastion-close')?.focus();
const forgeMain=document.querySelector('.base-main:has(.forge-panel)');
if(forgeMain&&forgeScroll!==undefined){
 for(const id of openForgeDetails){const details=$(id)?.querySelector('details');if(details)details.open=true;}
 forgeMain.scrollTop=forgeScroll;
}
lastMode=uiMode();lastChoices=JSON.stringify(game.choices);if(screen!=='base')updateHUD();if(screen!=='game'||game.mode!=='playing'){keys.clear();resetStick();releaseOrbit();resetQuickActions();}const modal=document.querySelector('.screen-overlay');if(modal)modal.querySelector('button:not(:disabled)')?.focus({preventScroll:true});}
function put(id,text){
 const node=$(id);
 if(!node)return;
 const label=String(t(text)??'');
 if(node.textContent!==label)node.textContent=label;
}
function fill(id,n){if($(id))$(id).style.width=`${clamp(n,0,1)*100}%`;}
const ELITE_CUES = { bind:'避开束缚线', shock:'侧移躲开麻痹弹', mine:'避开地雷或跳过', barrage:'沿青线之间拉开距离' };
const JUMP_WAVE_CUE = '震波即将到达 · 现在跃起';
const urgentWindup=warning=>isBossWindup(warning)&&warning.life<=(bossWarningLead(warning)||BOSS_FINAL_WARNING);
function updateBossWindup(hud,warning){
  const active=isBossWindup(warning);
  hud.toggleAttribute('data-windup',active);
  hud.toggleAttribute('data-windup-final',urgentWindup(warning));
  if(active){
    const duration=warning.bossBeatWindow||warning.maxLife;
    hud.style.setProperty('--warning-progress',`${clamp(1-warning.life/duration,0,1)*100}%`);
  }else hud.style.removeProperty('--warning-progress');
}
function updateEncounterHUD(player, tile) {
  const bosses = game.enemies.filter(enemy => (enemy.boss || enemy.freightElite) && enemy.hp > 0);
  const [boss, partner] = bosses;
 const entering=bosses.findLast(enemy=>bossArriving(game,enemy)&&game.time>=enemy.arrival.start);
 const impact=entering?.arrival.impactAt;
 const arrivalCue=!entering?'':impact!=null&&game.time>=impact
   ?(entering.arrival.style==='drop'?'触地 · 机体正在回稳':'碎石飞散 · 首领正在就位')
   :BOSS_ENTRANCE_CUE[entering.arrival.style];
 const incoming = game.effects.some(effect => effect.variant === 'eliteArrival');
  const eliteWarning = game.effects.find(effect => effect.type === 'telegraph' && (effect.control || effect.release));
  const nearbyElite = game.enemies.find(enemy => enemy.regionalElite && enemy.hp > 0 && enemy.id === eliteWarning?.owner)
    || game.enemies.find(enemy => enemy.regionalElite && enemy.hp > 0 && Math.hypot(enemy.x-player.x,enemy.z-player.z) < 26);
  const eliteCue = nearbyElite ? `${nearbyElite.bossSupport?'增援 ':''}${nearbyElite.name} LV${nearbyElite.level} · ${ELITE_CUES[nearbyElite.regionalElite.ability]}` : '';
  const bossHud = $('boss-hud');
  bossHud.hidden = !boss;
  if (game.freight) { updateFreightHUD(boss); return; }
  let jumpPrompt=false;
  if (boss) {
    const warning = game.effects.reduce((next,effect)=>{
      if(effect.type!=='telegraph'&&effect.type!=='groundWave')return next;
      if(!bosses.some(enemy=>enemy.id===effect.owner))return next;
      return !next||(effect.bossUltimate&&(!next.bossUltimate||effect.life<next.life))?effect:next;
    },null);
    updateBossWindup(bossHud,warning);
    bossHud.toggleAttribute('data-entrance',!!entering&&!warning);
    const activeBoss = bosses.find(enemy => enemy.id === warning?.owner) || bosses.find(enemy => enemy.rush);
    const isOpener=warning?.bossOpener||activeBoss?.rush?.bossOpener;
    let waveCue='';
    if(warning?.waveDuration||warning?.type==='groundWave'){
      const distance=Math.hypot(warning.x-player.x,warning.z-player.z);
      const traveling=warning.type==='groundWave';
      const timeToPlayer=traveling ? (distance-warning.front)/warning.radius*warning.maxLife
        : warning.life+distance/warning.radius*warning.waveDuration;
      if(traveling&&!warning.approaching.has(player.id))waveCue='震波已通过 · 可继续进攻';
      else if(distance<=warning.radius&&timeToPlayer<=.44)waveCue=JUMP_WAVE_CUE;
      else if(traveling)waveCue='震波外扩 · 留意金色波纹';
    }
    jumpPrompt=waveCue===JUMP_WAVE_CUE;
    const personalSpore = warning?.variant === 'spore'
      ? game.effects.find(e => e.type === 'telegraph' && e.variant === 'spore' && e.targetId === player.id) : null;
    const podClear = game.effects.some(e => e.variant === 'hatchClear') ? '孢囊已击破 · 孵化中断' : '';
    const burst=!warning&&!eliteWarning&&!activeBoss?.rush&&!game.duoReset&&game.effects.find(e=>e.type==='bossBurst'&&bosses.some(b=>b.id===e.owner));
    const exposedOwner=burst&&bosses.find(b=>b.id===burst.owner&&b.exposedTime>0);
    const inSafeGap=warning?.bossMove==='lens'&&game.effects.some(e=>
      e.type==='telegraph'&&e.owner===warning.owner&&e.gap&&inPrismGap(e,player));
    const trackingPlayer=warning?.bossMove==='bloom'&&warning.targetId===player.id;
    const response=inSafeGap?'已进入青色空档 · 保持站位':trackingPlayer
      ? (warning.life<=warning.lockAt?'孢雾已锁定 · 现在闪避':'孢雾正在追踪 · 等待锁定'):'';
    const ultimateCue=(response?`${warning.bossUltimate} · ${response}`:warning?.bossUltimateCue)
      ||(burst?`${burst.bossUltimate} · ${exposedOwner?.intent||'调整站位'}`:'');
    const beat=warning?.ultimateBeats>1?` ${warning.ultimateBeat}/${warning.ultimateBeats}`:'';
    const phase=warning?.ultimateBeat===1?'大招蓄力':'大招余波';
    const attackCue = ultimateCue ? `${phase}${beat} · ${ultimateCue}` : warning?.bossBasic
      ? (warning.attack==='line'?'点射 · 横移离开细线':'近战挥击 · 退出红圈') : waveCue || (activeBoss?.rush || warning?.variant==='ram'
      ? (warning?.hitsCrate?'锁轨冲撞 · 货柜会截停 · 横向闪开':'锁轨冲撞 · 离开箭头轨道') : warning?.variant === 'spore'
      ? (personalSpore ? personalSpore.life <= personalSpore.lockAt ? '孢雾已锁定 · 现在闪避' : '孢雾正在追踪 · 等待锁定' : '僚机孢雾 · 离开红圈')
      : warning?.sweepStep ? `横扫 ${warning.sweepStep}/3 · 先躲亮线`
      : warning?.slagStep ? `${warning.bossLayout==='fork'?'叉形':(warning.bossLayout??warning.bossIntercept)==='spread'?'散射':'连锤'}熔渣 ${warning.slagStep}/3 · 离开落点`
      : warning?.variant === 'hatch' && podClear ? '孢囊已击破 · 继续清理'
      : warning?.gap && inPrismGap(warning,player) ? '双束折射 · 保持在青色空档'
      : activeBoss?.intent);
    const tracks = $('boss-tracks');
    const phaseLead=bosses.find(enemy=>enemy.id===game.bossPhasePrep?.owner);
    const handoffPrep=game.bossTakeover?.preparingUltimate&&game.time<game.bossTakeover.end;
    const takeoverCue = game.time < game.bossTakeoverUntil
      ? `${boss.name}接战 · ${handoffPrep?(game.stage===4?'调整射界，准备大招':'重找进攻路线，准备大招'):phaseLead?'大招蓄势':boss.phaseHandoff?(game.stage===4?'重新拉开交战距离':'重新寻找进攻路线'):'趁机调整站位'}` : '';
    const recoveryCue = game.time < game.dualAttackReadyAt ? '重招间歇 · 调整站位' : '';
    const lead=bosses.find(enemy=>enemy.id===game.bossOpening?.owner);
    const openingCue=lead?`${lead.name}就位 · 留意首招` : '';
    const counter=bosses.find(e=>e.id===duoCounterTarget(game));
    const afterRelay=!!counter&&game.duoReset?.owner===counter.id&&!eliteWarning;
    const openingCounter=counter&&(game.duoOpeningRecovery||afterRelay)&&!eliteWarning;
    const flank=partner&&bosses.find(e=>(activeBoss?e!==activeBoss:afterRelay&&e!==counter)&&!e.exposedTime&&Math.hypot(e.moveX||0,e.moveZ||0)>.16);
    const exposed = boss.exposedTime > 0;
    const hardExposure=bosses.find(e=>e.exposedTime>0);
    bossHud.toggleAttribute('data-priority',!!(ultimateCue || warning || activeBoss?.rush || eliteWarning || podClear || takeoverCue || recoveryCue || exposed || phaseLead || boss.aimingForAttack));
    bossHud.toggleAttribute('data-ultimate',!!ultimateCue);
    bossHud.toggleAttribute('data-duo-arena',boss.lair&&(game.stage===4||game.stage===5));
    bossHud.toggleAttribute('data-ground-warning',!!(warning||activeBoss?.rush));
    bossHud.toggleAttribute('data-opener',!!isOpener&&!ultimateCue);
    bossHud.dataset.relay=afterRelay?'counter':warning?.bossMove??'';
    bossHud.toggleAttribute('data-counter',!!counter&&!ultimateCue&&!eliteWarning&&(!hardExposure||openingCounter));
    bossHud.toggleAttribute('data-opening-counter',!!openingCounter);
    if(ultimateCue)bossHud.style.setProperty('--boss-charge',warning?.bossUltimate?`${clamp(1-warning.life/warning.ultimateBeatWindow,0,1)*100}%`:'100%');
    put('boss-kind',partner?'DUAL BOSS':boss.lair?'SECTOR BOSS':'DIRECTION GUARDIAN');
    put('boss-name',boss.lair?boss.name:`${DIRECTIONS[boss.gateDir]||''}向 · ${boss.name||'巨型守卫'}`);
    fill('boss-fill',boss.hp/boss.maxHp);
    tracks.classList.toggle('has-pair',!!partner);
    tracks.firstElementChild.toggleAttribute('data-casting',activeBoss===boss);
    tracks.firstElementChild.toggleAttribute('data-phase-ready',phaseLead===boss);
    tracks.firstElementChild.toggleAttribute('data-exposed',exposed||counter===boss);
    tracks.firstElementChild.toggleAttribute('data-relay-target',afterRelay&&counter===boss);
    tracks.firstElementChild.toggleAttribute('data-flank',flank===boss);
    $('boss-partner').hidden = !partner;
    $('boss-partner').toggleAttribute('data-casting',!!partner && activeBoss===partner);
    $('boss-partner').toggleAttribute('data-phase-ready',!!partner&&phaseLead===partner);
    $('boss-partner').toggleAttribute('data-exposed',!!partner&&(partner.exposedTime>0||counter===partner));
    $('boss-partner').toggleAttribute('data-relay-target',afterRelay&&counter===partner);
    $('boss-partner').toggleAttribute('data-flank',!!partner&&flank===partner);
    if (partner) {
      put('boss-partner-name',partner.name);
      fill('boss-partner-fill',partner.hp/partner.maxHp);
    }
    $('boss-intent').hidden = !boss.lair && !attackCue && !eliteCue && !arrivalCue;
    const next=partner&&bosses.find(e=>e.id===game.duoFollowUp?.owner);
    const seconds=Math.max(0,game.dualAttackReadyAt-game.time).toFixed(1);
    const counterCue=afterRelay?`反击 ${counter.name} · ${seconds} 秒`
      :openingCounter?`反击 ${seconds} 秒 · ${counter.name}`
      :counter?`反击窗口 · ${next?'搭档准备接棒':counter.name+'收招'}`:'';
    const relayCue=warning?.duoLink&&warning.bossMove==='rustWave'
      ? (waveCue.startsWith('震波')?waveCue:`震波 · ${waveCue||'波纹靠近时跃起'}`):attackCue;
    const prefix=warning?.duoOpeningLink?'第二招 · ':isOpener?'首招 · ':warning?.duoLink?'接力 · ':'';
    const liveThreat=warning||activeBoss?.rush;
    const numberedCue=relayCue?t(prefix)+t(relayCue):'';
    const resetCue=game.duoReset&&flank?`${flank.name}换位 · 留意下一轮`:boss.aimingForAttack
      ?`${boss.name}${boss.regularSolo||boss.interceptStreak>=2?(game.stage===4?'正在调整交战距离':'正在调整进攻路线'):'正在换位'}`:'';
    const phaseCue=phaseLead?`${phaseLead.name} · 大招蓄势`:'';
    put('boss-intent',(liveThreat?numberedCue:'') || (eliteWarning?eliteCue:'') || (openingCounter?counterCue:'') || hardExposure?.intent || counterCue || attackCue || (handoffPrep?takeoverCue:'') || phaseCue || resetCue || podClear || takeoverCue || arrivalCue || openingCue || (incoming?'精英增援即将抵达':'') || recoveryCue || eliteCue || (partner?'击破两台首领以解除封锁':'封锁解除前，击破首领'));
  }
  $('touch').toggleAttribute('data-wave-jump',jumpPrompt);
  const opened = Object.entries(tile.gates||{}).filter(([,open])=>open).map(([dir])=>DIRECTIONS[dir]);
  put('mission',boss?(partner?'击破双首领':boss.lair?'击破战区首领':'击败方向守卫'):opened.length?`${opened.join(' / ')}向航道畅通`:'救援驾驶员，打开新航道');
  put('mission-note',(!boss && eliteCue) || (boss?(boss.lair?STAGES[game.stage].subtitle:'避开地面攻击预警区。击破后仅开放该方向通路。'):(game.stage>=4?'首领封锁已解除，可从任一航道继续探索。':'靠近补给与救援舱自动领取；接近橙色航道迎战守卫。')));
}
function snipeMarkVisible(actor){
 return game.enemies.some(e=>e.hp>0&&e.refractorMarkUntil>game.time
  &&Math.hypot(e.x-actor.x,e.z-actor.z)<=frameRange(game,actor.chassis));
}
function updateHUD(){if(!$('level'))return;const touch=document.body.dataset.controls==='touch',pending=game.skillInput,queued=kind=>pending?.kind===kind||pending?.next===kind;const p=game.player,controlled=controlTime(game),mineWarning=game.enemies.some(e=>e.trap&&e.hp>0&&e.fuseUntil&&Math.hypot(e.x-p.x,e.z-p.z)<=MINE_BLAST_RADIUS+.55),canControl=screen==='game'&&game.mode==='playing'&&!inspectionDriver&&!controlled,tile=game.tile||{key:'0,0',depth:0,gates:{}};put('sector-eyebrow',`航区 [${tile.key}]`);const difficulty=difficultyAt(tile.x,tile.z,game.stageTime);const difficultyLabel=`难度 ${difficulty.layer} 层 · 威胁 ${difficulty.tier}`;if($('difficulty-layer').textContent!==difficultyLabel)put('difficulty-layer',difficultyLabel);put('sector-name',STAGES[game.stage].name);put('run-time',fmt(game.time));put('fragments',Object.values(game.cargo?.fragments||{}).reduce((a,b)=>a+b,0));put('kills',p.kills);put('evo-label',['基础型','突破型','全装型'][p.evolution]||'全装型');put('level',`LV ${p.level}`);put('hp-text',`${Math.ceil(p.hp)} / ${Math.ceil(p.maxHp)} 装甲${controlled?` · ${p.controlKind==='bind'?'定身':'麻痹'}`:mineWarning?' · 地雷将爆':p.shield>0?` · 护盾 ${Math.ceil(p.shield)}`:mountedWeapon(campaign,'intercept',p.chassis)?p.interceptCooldown>0?` · 拦截 ${Math.ceil(p.interceptCooldown)}秒`:' · 拦截就绪':''}`);$('hp-text').classList.toggle('controlled',!!controlled||mineWarning);put('xp-text',`${Math.floor(p.xp)} / ${p.xpNext} 数据`);fill('hp-fill',p.hp/p.maxHp);$('hp-bar')?.classList.toggle('low',p.hp/p.maxHp<.3);fill('xp-fill',p.xp/p.xpNext);fill('energy-fill',p.energy/100);const ultButton=$('ultimate-button'),ultReady=p.energy>=100&&game.cinematic<=0&&canControl&&!queued('ultimate'),ultState=controlled?'控制锁定':queued('ultimate')?'衔接待发':game.cinematic>0?'释放中':p.energy>=100?(inspectionDriver?'固定策略释放':'点击释放'):`能量 ${Math.floor(p.energy)}%`;put('energy-label',(PILOTS[p.pilot]?.ultimateName||'终极技')+` · Lv.${pilotGrowth(campaign,p.pilot).level}`);ultButton.title=t(pilotUltimateText(campaign,p.pilot));put('energy-state',ultState);ultButton.classList.toggle('ready',ultReady);ultButton.toggleAttribute('data-queued',touch&&queued('ultimate'));ultButton.disabled=!canControl||skillInputAvailability(game,'ultimate',touch)==='blocked';ultButton.setAttribute('aria-label',t(`${PILOTS[campaign.team[0].pilot]?.ultimateName||'终极技'}，驾驶员技能，${ultState}`));const dashButton=$('dash-button'),dashState=controlled?'控制锁定':game.cinematic>0?'释放中':p.dashTime>0?'闪避中':p.dashCooldown>0?`${p.dashCooldown.toFixed(1)}秒`:'点击闪避';put('dash-state',dashState);dashButton.disabled=!canControl||game.cinematic>0||p.dashCooldown>0;const skill=FRAME_SKILLS[frameSkillKey(campaign,p.chassis)],skillButton=$('frame-skill-button');if(skillButton&&skill){const active=!!p.frameCast,availability=skillInputAvailability(game,'frame-skill',touch),state=controlled?'控制锁定':queued('frame-skill')?'衔接待发':canControl&&availability==='bufferable'?'可接技':active?(p.chassis==='breaker'?(p.frameCast.pulses?'收招':p.frameCast.counter?'联动就绪':'举盾推进'):p.frameCast.chassis==='bulwark'?(p.frameCast.counter?'强化反击':'举盾 · 反击'):p.frameCast.pulses?({wisp:'围猎中',seraph:'脉冲已释放'}[p.chassis]||'射击中'):'蓄力中'):p.frameCooldown>0?`冷却 ${p.frameCooldown.toFixed(1)}秒`:p.dashTime>0?'闪避中':game.cinematic>0?'释放中':inspectionDriver?'固定策略释放':'点击释放';put('frame-skill-label',skill.name);const marked=p.pilot==='sniper'&&p.chassis==='refractor'&&snipeMarkVisible(p);
 put('frame-skill-state',marked&&state==='点击释放'?'标记就绪 · 点击释放':state);fill('frame-skill-fill',1-(p.frameCooldown||0)/frameSkillCooldown(game,p.chassis));skillButton.disabled=!canControl||availability==='blocked';skillButton.classList.toggle('ready',canControl&&availability==='ready');skillButton.classList.toggle('casting',active);skillButton.toggleAttribute('data-queued',touch&&queued('frame-skill'));skillButton.setAttribute('aria-label',t(`${skill.name}，机体技能，${state}`));} updateEncounterHUD(p,tile);const routeNote=$('mission-route-note');routeNote.hidden=!missionRoute;
 if(missionRoute)put('mission-route-note','自动寻路 · 移动或闪避可接管');
 const missionButton=document.querySelector('.hud [data-action="missions"]');
 if(missionButton)missionButton.textContent=t(missionRoute?'寻路中':'任务');if(!game.freight){const portal=game.pois.find(o=>o.type==='basePortal');put('return-timer',portal?.open?(game.stage>=4?'◉ 归航黑门已开启 · 走入返航':'◉ 中央黑门已开启 · 走入返航'):`◉ 黑门稳定中 · ${fmt(Math.max(0,75-game.stageTime))}`);const nearby=nearestPOI(game);$('interact-prompt').hidden=!nearby||game.mode!=='playing';if(nearby)put('interact-label',nearby.type==='gate'?`${DIRECTIONS[nearby.dir]}向通路 · ${nearby.open?'向前通行':'击败守卫后开启'}`:nearby.type==='basePortal'?(nearby.open?'走入黑门返回基地':'黑门尚未稳定'):nearby.label||'靠近自动交互');const button=$('freight-interact');
 if(button){
  const terminal=nearby?.type==='archiveTerminal',scientist=nearby?.type==='scientist';
  button.hidden=game.mode!=='playing'||(!terminal&&!scientist&&nearby?.type!=='freightEntrance')||nearby.distance>3.1;
  const label=scientist?'接顾博士登机':terminal?'分析折光核心':'进入委托';
  const text=label+(document.body.dataset.controls==='touch'?'':' · F');
  put('freight-interact',text);
  if(campaign.research.rescue==='carrying')put('return-timer','顾博士已登机 · 由归航黑门返回基地');
 }}updateGateHUD();const sig=activeWeapons().map(w=>w.id+w.level+(w.armamentId||'')+(w.tuning||0)).join();if($('weapon-row').dataset.signature!==sig){setMarkup($('weapon-row'),weapons());$('weapon-row').dataset.signature=sig;}const allies=game.allies||[];setMarkup($('allies-hud'),allies.map(a=>`<div class="ally-chip">${portrait(a.pilot)}<div><b>${PILOTS[a.pilot]?.name} <small>${ROLES[a.role]||''}</small></b><span>${CHASSIS[a.chassis]?.name}</span><div class="ally-health"><i style="width:${Math.max(0,a.hp/a.maxHp)*100}%"></i></div></div><small>${a.down?'待修复':`${Math.ceil(a.hp)}`}</small></div>`).join(''));drawMap();}
let gateHUD=null;
const gateClearance='.sector-card,.hud-buttons,.boss-hud:not([hidden]),.minimap-wrap,.ability-row,.pilot-hud,.weapon-row,.allies-hud,#joystick,.touch-actions,#cutin.active,#toast.visible';
function updateGateHUD(){
 const marker=$('return-gate-marker');
 if(!marker)return;
 gateHUD=returnGateStatus(game,missionRoute?.id);
 marker.hidden=!gateHUD||game.mode!=='playing';
 if(marker.hidden)return;
 const {gate,title,detail,state,goal}=gateHUD;
 gateHUD.near=Math.hypot(gate.x-game.player.x,gate.z-game.player.z)<=11;
 marker.dataset.gateState=state;
 marker.style.setProperty('--gate-accent',RETURN_GATE_COLORS[state]);
 put('return-gate-title',title);
 put('return-gate-detail',gateHUD.near?detail:gate.open?(goal?'委托目的地':'已开放 · 可返航'):'未开放');
 gateHUD.clearance=[...document.querySelectorAll(gateClearance)].map(el=>el.getBoundingClientRect()).filter(box=>box.width&&box.height);
 gateHUD.size=[marker.offsetWidth,marker.offsetHeight];
}

function positionGateHUD(){
 const marker=$('return-gate-marker');
 if(!marker||marker.hidden||!gateHUD?.size)return;
 const {gate,goal,near,clearance}=gateHUD;
 const view=$('world'), w=view.clientWidth,h=view.clientHeight;
 const bossHud=$('boss-hud');
 if(w>h&&h<=360&&document.body.dataset.controls==='touch'&&!goal&&!near&&!bossHud.hidden&&bossHud.hasAttribute('data-priority')){
  marker.style.visibility='hidden';return;
 }
 const point=world.projectGate(gate),behind=point.z>1;
 const rawX=(behind?-point.x:point.x)*.5+.5, rawY=.5-point.y*.5;
 const edge=behind||rawX<0||rawX>1||rawY<0||rawY>1;
 if(edge&&!goal&&!near){marker.style.visibility='hidden';return;}
 const x=rawX*w,y=rawY*h;
 const offscreen=rawX<.43?'left':rawX>.57?'right':rawY<.5?'top':'bottom';
 const edgeDirection=edge?offscreen:'';
 if(marker.dataset.edge!==edgeDirection){
  marker.dataset.edge=edgeDirection;
  gateHUD.size=[marker.offsetWidth,marker.offsetHeight];
 }
 const [width,height]=gateHUD.size;
 const edgeX=offscreen==='left'?width/2+48:offscreen==='right'?w-width/2-48:clamp(x,width/2+48,w-width/2-48);
 const edgeY=offscreen==='top'?height+12:offscreen==='bottom'?h-12:clamp(y,height+12,h-12);
 const sx=edge?edgeX:x,sy=edge?edgeY:y-5;
 const offsets=edge?[[0,0],[0,-height-7],[0,height+7],[0,2*height+11]]:[[0,0],[-width*.68,0],[width*.68,0],[0,height+13]];
 const candidate=offsets.map(([dx,dy])=>[
  clamp(sx+dx-width/2,14,Math.max(14,w-width-14)),clamp(sy+dy-height,8,Math.max(8,h-height-8)),
 ]).find(([left,top])=>!clearance.some(box=>left<box.right+5&&left+width>box.left-5&&top<box.bottom+5&&top+height>box.top-5));
 marker.style.visibility=candidate?'visible':'hidden';
 if(candidate)marker.style.transform=`translate3d(${Math.round(candidate[0])}px,${Math.round(candidate[1])}px,0)`;
}

function drawReturnGate(ctx,xy,{gate,state},compact){
 const [x,y]=xy(gate), scale=compact?1.16:.82;
 ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.translate(-9,-9);
 ctx.lineJoin='round';ctx.lineCap='round';
 ctx.strokeStyle='#111e2a';ctx.lineWidth=5;ctx.stroke(mapReturnGlyph);
 ctx.strokeStyle=RETURN_GATE_COLORS[state];ctx.lineWidth=2.2;
 if(!gate.open)ctx.setLineDash([2.4,1.7]);
 ctx.stroke(mapReturnGlyph);ctx.restore();
}

function drawMap(){
 const c=$('minimap');if(!c)return;
 const ctx=c.getContext('2d'),p=game.player;
 const compact=document.body.dataset.controls==='touch'&&c.clientWidth<80;
 const casting=compact?new Set(game.effects.filter(e=>e.type==='telegraph'&&e.bossUltimate).map(e=>e.owner)):null;
 ctx.clearRect(0,0,240,240);
 ctx.strokeStyle=compact?'#8dacb04a':'#8dacb02a';
 for(let i=20;i<240;i+=40){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,240);ctx.moveTo(0,i);ctx.lineTo(240,i);ctx.stroke();}
 const xy=o=>[120+o.x*(104/MAP_HALF),120+o.z*(104/MAP_HALF)];
 if(game.freight)drawFreightMap(ctx,xy);
 drawMissionRoute(ctx,xy);
 if(gateHUD)drawReturnGate(ctx,xy,gateHUD,compact);
 for(const o of game.enemies){
  const [x,y]=xy(o),elite=o.boss||o.freightElite;
  const size=elite?(compact?15:7):(compact?6:3);
  if(elite&&casting?.has(o.id)){
   ctx.beginPath();ctx.arc(x,y,15,0,Math.PI*2);
   ctx.strokeStyle='#fff1ae';ctx.lineWidth=4;ctx.stroke();
  }
  if(compact&&elite){ctx.fillStyle='#10202a';ctx.fillRect(x-size/2-3,y-size/2-3,size+6,size+6);}
  ctx.fillStyle=elite?'#ffc16e':'#ff8b82';
  ctx.fillRect(x-size/2,y-size/2,size,size);
 }
 for(const o of game.pois){
  if(o.used||o.type==='basePortal')continue;
  const [x,y]=xy(o);
  ctx.strokeStyle=(o.type==='archiveTerminal'||o.type==='scientist')?'#74f0d8':o.type.startsWith('freight')?'#f9d28c':o.type==='gate'?(o.open?'#87efce':'#ff9d6b'):o.type==='rescue'?'#fff3ac':'#83e9ee';
  const size=(o.type==='gate'?8:6)+(compact?4:0);
  const offset=compact?size/2:4;
  ctx.lineWidth=compact?3:2;ctx.strokeRect(x-offset,y-offset,size,size);
 }
 for(const a of game.allies||[]){
  const [x,y]=xy(a),size=compact?8:4;
  ctx.fillStyle='#a5d4ff';ctx.fillRect(x-size/2,y-size/2,size,size);
 }
 const [x,y]=xy(p);
 ctx.save();ctx.translate(x,y);ctx.rotate(-p.yaw+Math.PI);
 if(compact)ctx.scale(1.7,1.7);
 ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(4,5);ctx.lineTo(-4,5);ctx.closePath();
 if(compact){ctx.strokeStyle='#101d24';ctx.lineWidth=2;ctx.stroke();}
 ctx.fill();ctx.restore();
 ctx.fillStyle='#c8dddb';ctx.font=compact?'bold 18px sans-serif':'11px sans-serif';ctx.textAlign='center';ctx.fillText('N',120,compact?20:13);
}
function showArrival(label,name,color,kind='sector'){
 const arrival=$('arrival');
 if(!arrival)return;
 arrival.hidden=true;
 $('toast').classList.remove('visible');
 arrival.getBoundingClientRect();
 arrival.dataset.passage=kind;
 arrival.dataset.labelText=label;arrival.dataset.nameText=name;
 arrival.querySelector('p').textContent=t(label);
 arrival.querySelector('strong').textContent=t(name);
 arrival.style.setProperty('--arrival-accent',color);
 arrival.onanimationend=event=>{if(event.target===arrival)arrival.hidden=true;};
 arrival.hidden=false;
}
function showSectorArrival(kind='sector'){
 const stage=STAGES[game.stage];
 const layer=difficultyAt(game.tile.x,game.tile.z).layer;
 const route=game.freight?'委托航线':`航区 ${game.tile.key}`;
 showArrival(`${kind==='launch'?'离港出击 · ':''}${route} · 难度第 ${layer} 层`,stage.name,stage.color,kind);
}
function start(key=campaign.world.current,route=false){return withModels(world.assetIds,()=>{inspectionFrozen=false;configureTeam(game);if(deploy(game,key)===false){toast('这片区域尚未探索。');return;}screen='game';selected=game.chassis;lastNotice='';keys.clear();missionRoute=route?{id:route===true?'entrance':route}:null;workshopMapTarget=null;lastTile=game.tile.key;lastFreight=!!game.freight;save();renderUI();showSectorArrival('launch');$('world').focus();sound('upgrade');});}
function enterBase(arrivalMessage){
 missionRoute=null;workshopMapTarget=null;
 const ending=game.returnReport&&!game.returnReport.defeated&&!campaign.endingSeen&&clearedLairs(campaign.world).length===LAIRS.length;
 screen=ending?'ending':'base';
 baseTab=campaign.research.rescue==='rescued'&&!campaign.owned.includes('research')?'research':campaign.freight.report?'freight':'hangar';
 selected=campaign.team[0].chassis;mapSelection=campaign.world.current;game.chassis=selected;game.player.chassis=selected;
 save();renderUI();
 const report=game.returnReport;
 if(screen==='base'&&!report?.repairs.length){
  const delivered=report&&(Object.keys(report.fragments).length||report.rescued.length||report.bossWeapons?.length);
  showArrival(arrivalMessage||(delivered?'货舱已入库':'机体已进港'),'方舟基地','#7af5cf','return');
 }
}
function pauseGame(){missionRoute=null;if(inspectionFrozen)return;if(screen==='game'&&game.mode==='playing'){game.mode='paused';keys.clear();saveProgress(game);save();renderUI();}}
function close(){if(screen==='guide'){screen=previousScreen;renderUI();}else if(screen==='missions'){screen='game';game.mode='playing';renderUI();$('world').focus();}else if(screen==='map'){screen='game';game.mode='paused';renderUI();}else if(screen==='game'&&game.mode==='paused'){game.mode='playing';renderUI();$('world').focus();}}
function changeLanguage(){
 switchLanguage();
 updatePageLanguage();
 put('toast',toastMessage);
 const arrival=$('arrival');
 if(!arrival.hidden){
  arrival.querySelector('p').textContent=t(arrival.dataset.labelText);
  arrival.querySelector('strong').textContent=t(arrival.dataset.nameText);
 }
 renderUI();
 document.querySelector('.screen-overlay [data-action="language"],.topbar [data-action="language"]')?.focus({preventScroll:true});
}
function action(a,fromTouch=false){if(a==='language')return changeLanguage();if(a==='bastion-close')return closeBastion();if(a==='bastion-open'&&screen==='base'){bastionOpen=true;keys.clear();$('world').inert=true;renderUI();return;}if(!['ultimate','frame-skill','dash','jump'].includes(a))sound();if(inspectionDriver&&['ultimate','frame-skill','dash','jump','start','deploy-selected','recover','equip-viewed'].includes(a))return;if(a==='equip-viewed')return mutate(()=>assignCrew(campaign,0,campaign.team[0].pilot,selected),'已换装当前机体。');if(a==='start')return start();if(a==='freight-accept')return acceptMission();
 if(a==='controls')return cycleControls();
 if(a==='title-base'&&screen==='title'){
  returnToBase(game);
  return enterBase(canResumeFromTitle()?undefined:'登舰许可已确认');
 }
 if(a==='title-resume'&&screen==='title'&&canResumeFromTitle()){
  return withModels(world.assetIds,()=>{
   screen='game';
   if(game.mode==='playing')game.mode='paused';
   renderUI();
  },'正在恢复远征航线');
 }
 if(a==='ending-replay'&&(screen==='title'||screen==='base')&&clearedLairs(campaign.world).length===LAIRS.length){
  screen='ending';return renderUI();
 }
 if(a==='ending-continue'&&screen==='ending'){
  campaign.endingSeen=true;
  returnToBase(game);
  return enterBase();
 }
 if(a==='scientist-accept'){
  if(!saveBlocked&&acceptScientist(campaign)){syncScientistRescue(game);save();renderUI();toast('顾博士救援已加入清单');}
  return;
 }
 if(a==='scientist-travel'&&campaign.research.rescue==='accepted')return start(scientistSector(campaign),'scientist');
 if(a==='research-build')return commitResearch();
 if(a==='archive-accept'){if(saveBlocked||!archiveSector(campaign)||campaign.archive.calibrated)return;campaign.archive.accepted=true;syncArchiveTerminal(game);save();renderUI();toast('档案库委托已加入清单');return;}
 if(a==='archive-travel')return start(archiveSector(campaign),'archive');if(a==='freight-travel')return start(freightSector(campaign),true);if(a==='missions'&&screen==='game'&&game.mode==='playing'){missionRoute=null;screen='missions';game.mode='paused';saveProgress(game);save();return renderUI();}if(a==='stop-mission-route'){missionRoute=null;return close();}if(a==='freight-withdraw'&&withdrawFreight(game))return enterBase();if(a==='freight-interact'){if(!saveBlocked&&interact(game)){missionRoute=null;save();renderUI();$('world').focus();}return;}if(a==='deploy-selected')return start(mapSelection);if(a==='close')return close();if(a==='guide'){missionRoute=null;previousScreen=screen;if(screen==='game'&&game.mode==='playing')game.mode='paused';screen='guide';return renderUI();}if(a==='pause')return pauseGame();if(a==='resume'){game.mode='playing';screen='game';renderUI();$('world').focus();return;}if(a==='map'){missionRoute=null;game.mode='paused';screen='map';mapSelection=game.tile?.key||'0,0';return renderUI();}if(a==='recover'){returnToBase(game);return enterBase();}if(screen!=='game')return;if(a==='reroll'){if(reroll(game))renderUI();return;}if(a==='skip'){if(skipChoice(game))renderUI();return;}if(game.mode!=='playing')return;if(a==='ultimate'||a==='frame-skill')requestSkill(game,a,fromTouch);if(a==='dash'){
 const started=dash(game,fromTouch?movementInput():undefined);
 if(started)missionRoute=null;
 updateHUD();
 return started;
}if(a==='jump'&&jump(game)){missionRoute=null;sound('jump');}if(a==='ultimate'||a==='frame-skill')updateHUD();}
function selectUpgrade(index){
 if(showingDefeatFinish())return;
 const salvage=game.choices[index]?.kind==='salvage';
 if((salvage&&saveBlocked)||!choose(game,index))return;
 if(salvage)save();
 renderUI();sound('upgrade');
}
function mutate(fn,success){
 if(saveBlocked)return;
 const previous=campaign;
 campaign=game.campaign=createCampaign(previous);
 if(!fn()){
  campaign=game.campaign=previous;renderUI();toast('资源不足，或该配置当前不可用。');return;
 }
 if(!save(campaign)){
  campaign=game.campaign=previous;renderUI();if(!saveBlocked)toast('保存未完成，库存与配置已恢复。');return;
 }
 configureTeam(game);selected=campaign.team[0].chassis;renderUI();sound('upgrade');if(success)toast(success);
}
function readRecipeReturn(){
 if(encounterPage)return null;
 try{
  if(!raw){sessionStorage.removeItem(RECIPE_RETURN_KEY);return null;}
  const target=JSON.parse(sessionStorage.getItem(RECIPE_RETURN_KEY));
  if(typeof target?.name==='string'&&typeof target.id==='string'&&(target.id==='research-recipe'||target.id.startsWith('recipe-')))return target;
 }catch{}
 return null;
}
function setRecipeReturn(target){
 recipeReturn=target;
 try{
  if(target)sessionStorage.setItem(RECIPE_RETURN_KEY,JSON.stringify(target));
  else sessionStorage.removeItem(RECIPE_RETURN_KEY);
 }catch{}
}
function rememberRecipe(button){
 const card=button.closest('.forge-recipe[id^="recipe-"],#research-recipe');
 const heading=card?.querySelector('[tabindex="-1"]');
 const name=heading?.dataset.recipeName||heading?.textContent;
 if(name){
  const jump=button.dataset.forgeJump;
  const material=jump?.startsWith('material-')?jump.slice('material-'.length):null;
  setRecipeReturn({id:card.id,name,...(Object.hasOwn(MATERIALS,material)?{material}:{})});
 }
}
function focusBaseTarget(id){
 const target=$(id);
 target?.scrollIntoView({block:'start'});
 target?.querySelector('[tabindex="-1"]')?.focus({preventScroll:true});
}
function openWorkshopMap(key,note){
 workshopMapTarget={key,note};
 mapSelection=key;
 baseTab='map';
 renderUI();
 focusBaseTarget('workshop-map-target');
}
function refineWorkshopRecipe(){
 if(screen!=='base'||baseTab!=='forge'||saveBlocked)return;
 const quote=workshopRefineQuote();
 if(!quote?.total||quote.shortage)return;
 const next={...campaign,materials:{...campaign.materials}};
 if(!quote.materials.every(([id,amount])=>refine(next,id,amount)))return;
 if(save(next)){
  campaign=game.campaign=next;
  sound('upgrade');
  toast(`配方材料已补齐 · 扣除 ${quote.total} 建造资源`);
 }else if(!saveBlocked)toast('精炼未完成 · 请检查存档后重试');
 renderUI();
 focusBaseTarget(`material-${recipeReturn.material}`);
}

function updateRecycleLine(field){
 const id=field.dataset.recycleAmount, {valid,warns,detail}=recycleLine(id);
 field.setAttribute('aria-invalid',String(!valid));
 const line=$(`recycle-left-${id}`);
 line.textContent=t(detail);
 line.classList.toggle('recycle-warning',warns||!valid);
}

function updateRecyclePreview(quote,recommended=false){
 const order=recycleOrder();
 put('recycle-preview',recyclePreview(quote,order,recommended));
 document.querySelector('[data-action="confirm-refine-recycle"]').disabled=!order.next||saveBlocked;
}

function recommendRefineRecycle(){
 const quote=workshopRefineQuote();
 if(screen!=='base'||baseTab!=='forge'||!recipeReturn?.recycling||!quote?.shortage)return;
 recycleDraft=recommendFragmentRecycle(campaign,quote.shortage);
 for(const field of document.querySelectorAll('#forge-fragment-recycle [data-recycle-amount]')){
  field.value=recycleDraft.get(field.dataset.recycleAmount)??'';
  updateRecycleLine(field);
 }
 updateRecyclePreview(quote,true);
}

function confirmRefineRecycle(){
 if(screen!=='base'||baseTab!=='forge'||!recipeReturn?.recycling||saveBlocked||!workshopRefineQuote()?.shortage)return;
 const order=recycleOrder();
 if(!order?.next)return;
 if(save(order.next)){
  campaign=game.campaign=order.next;
  recycleDraft.clear();
  sound('upgrade');
  toast(`已回收 ${order.amount} 片 · 获得 ${order.proceeds} 建造资源`);
 }else if(!saveBlocked)toast('回收未完成 · 请检查存档后重试');
 renderUI();
 focusBaseTarget('forge-fragment-recycle');
}

$('ui').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.dataset.action==='sound')return toggleSoundControl(b);if(b.dataset.missionRoute){missionRoute={id:b.dataset.missionRoute};return close();}
if(b.dataset.action==='refine-recipe')return refineWorkshopRecipe();
if(b.dataset.action==='confirm-refine-recycle')return confirmRefineRecycle();
if(b.dataset.action==='recommend-refine-recycle')return recommendRefineRecycle();
if(b.dataset.action==='refine-recycle'&&screen==='base'&&baseTab==='forge'&&workshopRefineQuote()?.shortage){
 setRecipeReturn({...recipeReturn,recycling:true});
 recycleDraft.clear();
 renderUI();
 focusBaseTarget('forge-fragment-recycle');
 return;
}
if(screen==='base'&&b.dataset.action==='recipe-return'&&recipeReturn){
 const {id,name,material,recycling}=recipeReturn;
 const returnToQuote=recycling&&workshopRefineQuote();
 setRecipeReturn(returnToQuote?{id,name,material}:null);
 const research=id==='research-recipe'&&!returnToQuote;
 baseTab=research&&campaign.research.rescue==='rescued'?'research':'forge';
 renderUI();
 focusBaseTarget(returnToQuote?`material-${material}`:research&&baseTab==='forge'?'recipe-research':id);
 if(!saveBlocked)$('toast').classList.remove('visible');
 return;
}
if(screen==='base'&&b.dataset.forgeJump){
 rememberRecipe(b);
 baseTab='forge';
 renderUI();
 focusBaseTarget(b.dataset.forgeJump);
 return;
}
if(screen==='base'&&b.dataset.workshopContract){
 const id=b.dataset.workshopContract, contract=WORKSHOP_CONTRACTS[id];
 rememberRecipe(b);
 if(!contract.sector(campaign))return openWorkshopMap(workshopSector(contract.biome),contract.hint);
 baseTab='freight';
 renderUI();
 focusBaseTarget(`contract-${id}`);
 return;
}
if(screen==='base'&&b.dataset.workshopSector){
 rememberRecipe(b);
 openWorkshopMap(b.dataset.workshopSector,b.dataset.workshopNote);
 return;
}
if(b.dataset.dismantle!==undefined){
 const id=b.dataset.dismantle;
 if(screen!=='base'||baseTab!=='forge'||saveBlocked||!chassisDismantleQuote(campaign,id)?.fits)return;
 dismantleSelection=id;
 return renderUI();
}
if(b.dataset.action==='cancel-dismantle')return closeDismantle(true);
if(b.dataset.action==='confirm-dismantle')return confirmDismantle();
if(b.dataset.freightSupport){freightSupport=b.dataset.freightSupport;return renderUI();}
if(b.dataset.freightEntrance){freightEntrance=b.dataset.freightEntrance;return renderUI();}
if(b.dataset.refractor!==undefined){
 const rank=b.dataset.refractor==='build'?null:Number(b.dataset.refractor);
 return mutate(()=>buildOrUpgradeRefractor(campaign,rank),rank===null?'折光狙击型已交付。':'折光狙击型已强化。');
}
if(b.dataset.refine){
 const id=b.dataset.refine;
 mutate(()=>refine(campaign,id,1),'装备材料精炼完成。');
 if(recipeReturn){
  focusBaseTarget(`material-${id}`);
  $(`material-${id}`)?.querySelector('[data-refine]:not(:disabled)')?.focus({preventScroll:true});
 }
 return;
}
if(b.dataset.armamentUpgrade)return mutate(()=>upgradeArmament(campaign,b.dataset.armamentUpgrade,Number(b.dataset.rank)),'首领武装已强化。');
if(b.dataset.chassisUpgrade)return mutate(()=>upgradeChassis(campaign,b.dataset.chassisUpgrade,Number(b.dataset.rank)),'机体已强化。');
if(b.dataset.craft)return mutate(()=>craftWeapon(campaign,b.dataset.craft),'武器已制造，可选择装配机体。');
if(b.dataset.breaker!==undefined){
 const rank=b.dataset.breaker==='build'?null:Number(b.dataset.breaker);
 return mutate(()=>buildOrUpgradeBreaker(campaign,rank),rank===null?'断轨破阵型已交付，可在机库或驾驶员页面换装。':'断轨破阵型已强化。');
}
if(b.dataset.tab){baseTab=b.dataset.tab;renderUI();return;}if(b.dataset.chassis)return withModels([b.dataset.chassis==='research'?'lancer':b.dataset.chassis==='breaker'?'bulwark':b.dataset.chassis],()=>{selected=b.dataset.chassis;game.chassis=selected;game.player.chassis=selected;renderUI();},'正在连接机体');if(b.dataset.map){mapSelection=b.dataset.map;if(workshopMapTarget?.key!==mapSelection)workshopMapTarget=null;renderUI();return;}if(b.dataset.choice!==undefined)return selectUpgrade(+b.dataset.choice);if(b.dataset.assemble)return mutate(()=>assemble(campaign,b.dataset.assemble),'新机体已完成组装，可在驾驶员页面配置。');if(b.dataset.recycle)return mutate(()=>recycle(campaign,b.dataset.recycle,1),'碎片已回收为建造资源。');if(b.dataset.building)return mutate(()=>upgradeBuilding(campaign,b.dataset.building),'基地建筑升级完成。');if(b.dataset.equipment)return mutate(()=>upgradeEquipment(campaign,b.dataset.equipment),'装备组件升级完成。');action(b.dataset.action);});
$('ui').addEventListener('input',e=>{
 if(e.target.matches('[data-sound-volume]'))changeSoundVolume(e.target.valueAsNumber);
 if(e.target.matches('[data-recycle-amount]')){
  const quote=workshopRefineQuote();
  if(!quote?.shortage||!recipeReturn?.recycling)return;
  const field=e.target, id=field.dataset.recycleAmount;
  recycleDraft.set(id,field.validity.badInput||field.value!==''?field.valueAsNumber:0);
  updateRecycleLine(field);
  updateRecyclePreview(quote);
 }
});
document.addEventListener('pointerdown',e=>{
 const panel=document.querySelector('.sound-panel:not([hidden])');
 if(panel&&!panel.parentElement.contains(e.target))closeSoundControl(panel.parentElement);
});
$('ui').addEventListener('change',e=>{const s=e.target;
 if(s.dataset.researchField){
 researchDraft={...researchDraft,[s.dataset.researchField]:s.value};
 const field=s.dataset.researchField;renderUI();document.querySelector(`[data-research-field="${field}"]`)?.focus({preventScroll:true});return;
 }if(s.dataset.mountWeapon)return mutate(()=>mountWeapon(campaign,s.dataset.mountWeapon,s.value||null),'武器装配已更新。');if(s.dataset.crewPilot!==undefined){const i=+s.dataset.crewPilot;if(!s.value)return mutate(()=>assignCrew(campaign,i,null,null));const existing=campaign.team[i],free=campaign.owned.find(id=>!campaign.team.some(t=>t?.chassis===id));return mutate(()=>assignCrew(campaign,i,s.value,existing?.chassis||free||campaign.owned[0]));}if(s.dataset.crewChassis!==undefined){const i=+s.dataset.crewChassis;return mutate(()=>assignCrew(campaign,i,campaign.team[i]?.pilot,s.value));}});
const quickActionResets=[bindQuickActions($('ui'),action),bindQuickActions($('touch'),(name,fromTouch)=>{
 if(name!=='ground')return action(name,fromTouch);
 if(screen!=='game'||game.mode!=='playing')return;
 groundMode=!groundMode;
 document.querySelector('#touch [data-action=ground]').setAttribute('aria-pressed',String(groundMode));
})];
resetQuickActions=()=>quickActionResets.forEach(reset=>reset());
window.addEventListener('keydown',e=>{if(bastionOpen){if(e.code==='Escape')closeBastion();return;}const panel=document.querySelector('.sound-panel:not([hidden])');if(e.code==='Escape'&&panel){e.preventDefault();closeSoundControl(panel.parentElement,true);return;}if(e.target?.closest?.('.sound-control')&&e.code!=='Tab')return;const modal=document.querySelector('.screen-overlay');if(e.code==='Tab'&&modal){const f=[...modal.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled)')].filter(el=>!el.closest('[hidden]')&&el.getClientRects().length),first=f[0],last=f.at(-1);if(f.length&&(e.shiftKey&&(document.activeElement===first||!modal.contains(document.activeElement)))){e.preventDefault();last.focus();}else if(f.length&&!e.shiftKey&&(document.activeElement===last||!modal.contains(document.activeElement))){e.preventDefault();first.focus();}return;}if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)&&screen==='game'&&game.mode==='playing')e.preventDefault();if(e.repeat||!$('loading').hidden)return;if(e.code==='Escape'&&dismantleSelection){e.preventDefault();return closeDismantle(true);}if(e.code==='Escape'){if(['guide','map','missions'].includes(screen)||game.mode==='paused')close();else pauseGame();return;}if(['upgrade','loot'].includes(game.mode)&&screen==='game'&&['Digit1','Digit2','Digit3'].includes(e.code)){return selectUpgrade(+e.code.at(-1)-1);}if(screen!=='game'||game.mode!=='playing')return;keys.add(e.code);if(e.code==='KeyQ')action('ultimate');if(e.code==='KeyE')action('frame-skill');if(e.code==='KeyM')action('map');if(e.code==='KeyJ')action('jump');if(e.code==='KeyF'&&$('freight-interact')&&!$('freight-interact').hidden)action('freight-interact');if(['Space','ShiftLeft','ShiftRight'].includes(e.code))action('dash');});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{game.skillInput=null;dragging=false;keys.clear();resetStick();if(!inspectionPage)pauseGame();});window.addEventListener('focus',wakeRender);document.addEventListener('visibilitychange',()=>{mixer?.music.setActive(!document.hidden&&screen==='game'&&game.mode==='playing');wakeRender();if(document.hidden){game.skillInput=null;dragging=false;keys.clear();resetStick();if(!inspectionPage)pauseGame();}});
const canvas=$('world');
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
 const panel=document.querySelector('.sound-panel:not([hidden])');
 if(panel){closeSoundControl(panel.parentElement);return;}
 const touch=isDirectPointer(e);
 if(orbitPointer===null&&(touch||e.button===1)&&(screen==='base'||screen==='game'&&game.mode==='playing')){
  e.preventDefault();dragging=true;orbitPointer=e.pointerId;orbitStarted=!touch;oldX=e.clientX;oldY=e.clientY;canvas.setPointerCapture(e.pointerId);return;
 }
 if(!touch&&screen==='game'&&game.mode==='playing'&&[0,2].includes(e.button)){
  e.preventDefault();canvas.focus({preventScroll:true});action(e.button===0?'frame-skill':'ultimate');
 }
});
canvas.addEventListener('pointermove',e=>{
 if(!dragging||e.pointerId!==orbitPointer||!world)return;
 const dx=e.clientX-oldX,dy=e.clientY-oldY;
 if(!orbitStarted){
  if(Math.hypot(dx,dy)<TOUCH_DRAG_DISTANCE)return;
  orbitStarted=true;oldX=e.clientX;oldY=e.clientY;return;
 }
 wakeRender();world.setOrbit(dx*.006,dy*.004);oldX=e.clientX;oldY=e.clientY;
});
function releaseOrbit(e){
 if(e&&e.pointerId!==orbitPointer)return;
 const id=orbitPointer;
 orbitPointer=null;orbitStarted=false;dragging=false;
 if(id!==null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,releaseOrbit);
window.addEventListener('blur',()=>releaseOrbit());
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseOrbit();});
resetStick=bindStick($('joystick'),value=>{joystick=value;});
function updateCinematic(){
 const event=game.ultimateEvent,active=screen==='game'&&game.mode==='playing'&&game.cinematic>0&&event;
 const el=$('cutin');
 el.classList.toggle('active',!!active);
 if(!active){lastUltimate=null;return;}
 if(lastUltimate!==event){
  lastUltimate=event;
  const p=PILOTS[event.pilot]||PILOTS.ace;
  const kind=event.pilot==='sniper'?'sniper':event.kind;
  const [accent]=ULTIMATE_PALETTES[kind]||ULTIMATE_PALETTES.attack;
  el.style.setProperty('--cutin-accent',accent);
  setMarkup(el,`<div class="cutin-lines" aria-hidden="true"></div><div class="cutin-trace" aria-hidden="true"></div>${portrait(event.pilot,'cutin-art')}<div class="cutin-copy"><div class="eyebrow">${p.name} · ${ROLES[p.role]}</div><h2>${escape(event.name||p.ultimateName)}</h2><p>「${escape(p.quote||'全系统，解放。')}」</p></div>`);
 }
 const progress=Math.max(0,1-game.cinematic/ULTIMATE_WINDUP);
 el.style.setProperty('--charge',progress.toFixed(3));
 el.style.setProperty('--cutin-opacity',Math.min(1,progress*10,(1-progress)*13).toFixed(3));
}
let inspectionMotion=null;
let before=performance.now(),hudClock=0,lastRender=0,lastSweepWarning,lastUltimateWarning,lastBossWindup,lastWindupUrgent=false;
function movementInput(){
 const ix=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))+joystick.x,iz=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'))+joystick.z,yaw=world?.getCameraYaw()||0;
 return {x:ix*Math.cos(yaw)+iz*Math.sin(yaw),z:-ix*Math.sin(yaw)+iz*Math.cos(yaw),walk:keys.has('KeyC')||(groundMode&&document.body.dataset.controls==='touch')};
}
function tick(now){const frameDt=Math.max(0,(now-before)/1000),dt=Math.min(frameDt,.05);before=now;const simulated=screen==='game'&&game.mode==='playing'&&!inspectionFrozen;if(simulated){const pendingInput=game.skillInput,touch=document.body.dataset.controls==='touch',previousSkillAvailability=skillInputAvailability(game,'frame-skill',touch);if(inspectionDriver)inspectionDriver(Math.min(frameDt,.25));else {
 const manual=movementInput();
 if(Math.hypot(manual.x,manual.z)>.015||keys.has('KeyC'))missionRoute=null;
 advanceManualFrame(game,missionRoute?missionInput(frameDt):manual,frameDt);
 }if((pendingInput&&game.skillInput!==pendingInput)||(!inspectionDriver&&previousSkillAvailability!==skillInputAvailability(game,'frame-skill',touch)))updateHUD();if(!document.hidden)playCombatEvents(game,world?.getCameraYaw()||0,{reducedMotion:world?.reducedMotion,defeatPoints:world?.bossBreakPoints});else updateCombatMix(false);}
else updateCombatMix(false);
const presentingDefeat=showingDefeatFinish();
// The dialog already owns the simulation pause. Let the defeat and outgoing shot tails finish.
if(presentingDefeat&&!simulated&&!document.hidden){
 const elapsed=Math.min(frameDt,.10);
 const finishers=game.effects.filter(e=>e.breakup&&!e.soundOnly);
 game.effects=game.effects.filter(e=>{
  const outgoing=!e.enemy&&(defeatAttackTails.has(e.type)
    || (e.type==='frameAim'||e.type==='frameCharge')&&finishers.some(hit=>hit.sourceId===e.sourceId));
  if(!outgoing&&!e.breakup)return true;
  e.life=Math.max(0,e.life-elapsed);
  return e.life>0;
 });
 playCombatEvents(game,world.getCameraYaw(),{defeatOnly:true,reducedMotion:world.reducedMotion,defeatPoints:world.bossBreakPoints});
}
if(screen!=='title'&&campaign.progress!==lastSavedProgress&&!inspectionFrozen)save();if(game.mode==='base'&&screen==='game')enterBase();if(game.tile?.key!==lastTile||!!game.freight!==lastFreight){
 const crossed=game.tile?.key!==lastTile;
 lastTile=game.tile?.key;lastFreight=!!game.freight;
 if(screen==='game'){
  save();
  if(game.mode==='playing'&&!inspectionFrozen&&!inspectionDriver){
   showSectorArrival();
   if(crossed&&game.notice?.startsWith(`${STAGES[game.stage].name} · 坐标`))lastNotice=game.notice;
  }
 }
}
const arrival=$('arrival');
if(arrival&&!arrival.hidden){
 if(screen==='game'&&(game.mode!=='playing'||game.effects.some(effect=>effect.type==='telegraph'||effect.type==='groundWave')
    ||game.enemies.some(enemy=>enemy.boss&&bossArriving(game,enemy)||enemy.trap&&enemy.fuseUntil)))arrival.hidden=true;
 else if(screen!=='game'&&screen!=='base')arrival.hidden=true;
}
if(lastMode!==uiMode()||(['upgrade','loot'].includes(game.mode)&&lastChoices!==JSON.stringify(game.choices)))renderUI();const sweepWarning=screen==='game'?game.effects.find(effect=>effect.type==='telegraph'&&effect.sweepStep):undefined;
const sweepChanged=sweepWarning!==lastSweepWarning;
lastSweepWarning=sweepWarning;
const ultimateWarning=screen==='game'?game.effects.find(effect=>effect.type==='telegraph'&&effect.bossUltimate):undefined;
const ultimateChanged=ultimateWarning!==lastUltimateWarning;
lastUltimateWarning=ultimateWarning;
const bossWindup=screen==='game'?game.effects.find(isBossWindup):undefined;
const windupUrgent=urgentWindup(bossWindup);
const windupChanged=bossWindup!==lastBossWindup||windupUrgent!==lastWindupUrgent;
lastBossWindup=bossWindup;
lastWindupUrgent=windupUrgent;
hudClock+=dt;if(hudClock>.12||sweepChanged||ultimateChanged||windupChanged){hudClock=0;if(screen!=='base')updateHUD();}if(screen==='game'&&game.mode!=='lost'&&game.mode!=='won'&&game.notice&&game.notice!==lastNotice){lastNotice=game.notice;toast(game.notice);}if(screen==='game'&&game.pilotPromotion&&game.pilotPromotion!==lastPromotion){
 lastPromotion=game.pilotPromotion;
 toast(`驾驶员升级 · ${lastPromotion.text}`);
 }if(now>toastUntil)$('toast').classList.remove('visible');updateCinematic();const battleAnimated=screen==='game'&&(game.mode==='playing'||presentingDefeat);const sceneAnimated=screen==='base'||(screen==='guide'&&previousScreen==='base')||battleAnimated;if(world&&!bastionOpen&&!inspectionProfiling&&!document.hidden&&(inspectionFrozen||sceneAnimated||dragging||now<renderWakeUntil)&&(inspectionFrozen?now-lastRender>500:battleAnimated||now-lastRender>50)){world.render(game,Math.min(.1,(now-lastRender)/1000),{menu:screen==='base'||(screen==='guide'&&previousScreen==='base'),returnGateGoal:!!gateHUD?.goal});positionGateHUD();lastRender=now;}const atArk=screen==='base'||screen==='ending'||screen==='guide'&&previousScreen==='base';mixer?.music.update(game,atArk,!document.hidden&&(atArk||screen==='game'&&game.mode==='playing'));requestAnimationFrame(tick);}
export function inspectState(state,{menu=false,chassis='lancer',tab='hangar',viewScreen=null,live=false,zoom=null,motion=null,driver=null,fullEnemyDetail=false}={}){if(driver&&(!encounterPage||state.encounterMode!=='grouped'||!state.encounterReview))throw new Error('Fixed driver requires the isolated B entry');inspectionDriver=driver;inspectionMotion=motion;if(world){world.inspectionZoom=zoom;world.inspectionFullEnemyDetail=inspectionPage&&fullEnemyDetail;}game=state;campaign=state.campaign||campaign;selected=chassis;game.chassis=chassis;game.player.chassis=chassis;screen=viewScreen||(menu?'base':'game');previousScreen=menu?'base':'game';baseTab=tab;mapSelection=game.tile?.key||'0,0';inspectionFrozen=!live;renderUI();}
export async function profileInspection(){
 if(!inspectionPage||!inspectionFrozen)throw new Error('Requires frozen independent review');
 await world.loadAssets();inspectionProfiling=true;
 const samples=[];let calls=0,triangles=0;
 try{for(let i=0;i<120;i++){
   await new Promise(requestAnimationFrame);const start=performance.now();world.render(game,1/60);
   if(i>=30)samples.push(performance.now()-start);
   calls=world.renderer.info.render.calls;triangles=world.renderer.info.render.triangles;
 }}finally{inspectionProfiling=false;}
 samples.sort((a,b)=>a-b);
 const draws={},restore=[];
 const roots=new Map([[world.hero,'player'],[world.scenery,'scenery'],[world.world,'terrain']]);
 for(const [name,map] of [['allies',world.alliedMeshes],['boss',world.enemyMeshes],['projectiles',world.bulletMeshes],['effects',world.effectMeshes],['pickups',world.pickupMeshes],['poi',world.poiMeshes]])for(const o of map.values())roots.set(o,name);
 for(const batch of world.enemyBatches.values()){
   for(const {mesh} of batch.batches)roots.set(mesh,'enemy-batches');
   for(const {mesh} of batch.farBatches||[])roots.set(mesh,'enemy-batches-far');
   for(const {mesh} of batch.eliteBatches||[])roots.set(mesh,'elite-armor');
 }
 for(const mesh of world.hostileShots?.meshes||[])roots.set(mesh,'projectiles');
 roots.set(world.eliteMarks,'elite-marks');
 world.scene.traverse(o=>{if(!o.isMesh&&!o.isPoints&&!o.isSprite)return;let a=o;while(a&&!roots.has(a))a=a.parent;const name=roots.get(a)||'other';
   for(const hook of ['onBeforeRender','onBeforeShadow']){const old=o[hook];o[hook]=function(...args){const key=name+(hook==='onBeforeShadow'?'-shadow':'');draws[key]=(draws[key]||0)+1;return old.apply(this,args);};restore.push(()=>o[hook]=old);}
 });
 try{world.render(game,1/60);}finally{for(const reset of restore)reset();}
 return {draws,scope:'CPU render submission; frozen scene; no GPU timing' ,frames:samples.length,medianMs:samples[Math.floor(samples.length*.5)],p95Ms:samples[Math.floor(samples.length*.95)],calls,triangles,width:world.canvas.clientWidth,height:world.canvas.clientHeight};
}
export async function profileInspectionRoute({fullDetail=false}={}){
 if(!inspectionPage||!inspectionFrozen||inspectionProfiling||game.mode!=='playing')throw new Error('Requires an idle independent battle review');
 const battle=structuredClone(game),startTime=battle.time,samples={frame:[],simulation:[],render:[],triangles:[],calls:[],farUnits:[],gpu:[]};
 const directions=[[.7,-1],[-1,-.2],[0,0],[.7,1],[-1,.4],[0,0]];
 const gl=world.renderer.getContext(),timer=gl.getExtension('EXT_disjoint_timer_query_webgl2'),pending=[];
 const poll=()=>{while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
   const query=pending.shift();samples.gpu.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6);gl.deleteQuery(query);
 }};
 const previousDetail=world.inspectionFullEnemyDetail;
 world.inspectionFullEnemyDetail=fullDetail;
 inspectionProfiling=true;
 try{
  await world.loadAssets();
  let previous=await new Promise(requestAnimationFrame);
  for(let i=0;i<90;i++){
   const now=await new Promise(requestAnimationFrame);
   poll();
   const start=performance.now();
   const [x,z]=directions[Math.floor(i/15)];
   advanceManualFrame(battle,{x,z},1/60);
   const renderStart=performance.now();
   const query=timer&&i>=15&&i%4===0&&pending.length<8?gl.createQuery():null;
   if(query)gl.beginQuery(timer.TIME_ELAPSED_EXT,query);
   try{world.render(battle,1/60);}
   finally{if(query){gl.endQuery(timer.TIME_ELAPSED_EXT);pending.push(query);}}
   if(i>=15){
    samples.frame.push(now-previous);samples.simulation.push(renderStart-start);samples.render.push(performance.now()-renderStart);
    samples.triangles.push(world.renderer.info.render.triangles);samples.calls.push(world.renderer.info.render.calls);
    samples.farUnits.push([...world.enemyBatches.values()].reduce((sum,batch)=>sum+(batch.farBatches?.[0]?.mesh.count||0),0));
   }
   previous=now;
  }
  for(let i=0;i<12&&pending.length;i++){await new Promise(requestAnimationFrame);poll();}
  if(timer&&gl.getParameter(timer.GPU_DISJOINT_EXT))samples.gpu.length=0;
 }finally{
  for(const query of pending)gl.deleteQuery(query);
  world.inspectionFullEnemyDetail=previousDetail;inspectionProfiling=false;
 }
 const stats=Object.fromEntries(Object.entries(samples).map(([key,values])=>{
  values.sort((a,b)=>a-b);return [key,values.length?{samples:values.length,median:values[Math.floor(values.length*.5)],p95:values[Math.floor(values.length*.95)],max:values.at(-1)}:null];
 }));
 return {stats,fullDetail,gpuTimer:!!timer,frames:samples.frame.length,time:battle.time-startTime,position:[battle.player.x,battle.player.z],mode:battle.mode,enemies:battle.enemies.length};
}
export function snapshot(){return{cameraYaw:world?.getCameraYaw(),route:missionRoute?.id,mode:game.mode,tile:game.tile,time:game.time,player:game.player,allies:game.allies,freight:game.freight,enemies:game.enemies.length,pois:game.pois,choices:game.choices,campaign,drones:world?.droneMeshes.size||0,escortVisuals:[...(world?.effectMeshes.values()||[])].filter(o=>o.visible&&o.userData.escortShield).length,
 enemyDetail:Object.fromEntries([...(world?.enemyBatches||[])].filter(([,b])=>b.authored).map(([id,b])=>[id,{full:b.batches[0]?.mesh.count||0,far:b.farBatches[0]?.mesh.count||0}])),
 eliteArmor:Object.fromEntries([...(world?.enemyBatches||[])].filter(([,b])=>b.authored).map(([id,b])=>[id,b.eliteBatches[0]?.mesh.count||0])),
 hostileShots:world?.hostileShots?.meshes[0]?.count||0};}
const portraitViewport=matchMedia('(orientation: portrait)');
let viewportWidth=window.innerWidth,viewportPortrait=portraitViewport.matches;
function syncGestureLayout(){
 const width=window.innerWidth,portrait=portraitViewport.matches;
 if(width===viewportWidth&&portrait===viewportPortrait)return;
 viewportWidth=width;viewportPortrait=portrait;
 resetStick();releaseOrbit();resetQuickActions();
}
// A fresh press may arrive before the queued resize and orientation notifications.
document.addEventListener('pointerdown',syncGestureLayout,true);
portraitViewport.addEventListener('change',syncGestureLayout);
window.screen.orientation?.addEventListener('change',syncGestureLayout);
window.addEventListener('resize',()=>{
 syncGestureLayout();wakeRender();
});
if(world)new ResizeObserver(()=>{world.resize();wakeRender();}).observe(canvas);
window.addEventListener('pagehide',()=>{if(!inspectionFrozen&&!saveBlocked&&screen!=='title'&&screen!=='ending'){saveProgress(game);save();}});
// Keep the existing arrival screen until authored models replace the early fallback geometry.
if(screen!=='title')save();renderUI();if(!sceneError)world.initialReady.then(()=>{if(inspectionMotion){game.inspectionWarmup=true;for(let i=0;i<240&&inspectionMotion(game,1/60);i++)world.render(game,1/60);game.inspectionWarmup=false;game.inspectionPoseFrozen=true;}world.render(game,0,{menu:screen==='base',returnGateGoal:!!gateHUD?.goal});positionGateHUD();world.onAssetProgress=null;dismissLoading();document.body.dataset.initialReadyModels=String(world.loadedAssets.size);document.body.dataset.initialReadyMs=String(Math.round(performance.now()-bootStarted));before=performance.now();lastRender=before;requestAnimationFrame(tick);}).catch(loadFailure);
