import {createBattleMusic,SFX_MUSIC_RATIO} from './battle-music.mjs?v=score-1';
import {COMBAT_SAMPLE_URL,combatCueSamples} from './combat-samples.mjs?v=defeat-foley-7';
import {playRoleVoice} from './role-audio.mjs?v=2';
import {DEFEAT_PROFILES,defeatProfile} from './defeat-feedback.mjs';

// Fallback when the local samples are still loading or audio decoding fails.
// Waveform, start/end pitch, duration, gain, optional delay. Noise uses a swept filter.
const voices = {
  click: [['sine',710,420,.045,.09]],
  upgrade: [['sine',520,530,.12,.16],['sine',660,670,.14,.14,.08],['sine',880,890,.22,.13,.16]],
  pickup: [['sine',590,805,.07,.09],['sine',960,1110,.10,.085,.035]],
  lance: [['triangle',970,240,.18,.25],['sine',520,88,.23,.18],['noise',2350,520,.12,.11]],
  beam: [['triangle',1270,210,.13,.19],['sine',460,95,.19,.15],['noise',3000,450,.09,.09]],
  nova: [['triangle',780,125,.28,.23],['sine',145,57,.32,.25],['noise',1550,290,.23,.22]],
  missile: [['noise',440,1950,.26,.27],['triangle',128,75,.10,.20]],
  blast: [['noise',1950,200,.39,.40],['sine',115,47,.40,.37],['noise',3900,660,.17,.15,.05]],
  blade: [['noise',690,4300,.18,.23],['triangle',1370,890,.26,.095,.042]],
  storm: [['noise',790,4200,.23,.24],['sawtooth',290,810,.11,.09,.055],['triangle',1370,675,.29,.12,.085]],
  arc: [['sawtooth',780,270,.047,.14],['noise',4500,950,.13,.21],['sawtooth',1360,370,.065,.09,.071]],
  drone: [['triangle',860,540,.064,.105],['sine',1420,760,.055,.085,.04]],
  jump: [['triangle',260,165,.105,.085],['noise',640,320,.09,.065]],
  impact: [['noise',1750,460,.13,.17],['triangle',250,114,.17,.13]],
  weakHit: [['triangle',1050,1560,.068,.15],['triangle',475,250,.101,.15,.014]],
  armorBreak: [['triangle',740,1120,.055,.16],['noise',2350,560,.075,.13,.012]],
  heavyBreak: [['noise',2020,470,.147,.25],['triangle',222,70,.24,.22,.018]],
  eliteBreak: [['noise',2540,560,.17,.24],['triangle',438,109,.20,.24,.012]],
  disabledBreak: [['noise',1580,330,.14,.22],['triangle',330,59,.24,.25],['sawtooth',860,150,.09,.05,.04]],
  bossBreak: [['noise',1850,440,.13,.31],['triangle',205,66,.25,.34,.012],['noise',980,250,.19,.21,.043]],
  hurt: [['noise',2300,530,.18,.29],['triangle',146,53,.28,.27],['noise',3650,880,.17,.15,.052]],
  block: [['triangle',1460,960,.23,.16],['sine',2220,1930,.20,.105],['noise',3100,850,.16,.23]],
  guard: [['triangle',225,435,.18,.15],['sine',630,795,.17,.12,.04]],
  frameCharge: [['triangle',200,510,.22,.11],['sine',585,825,.19,.09,.05]],
  salvo: [['triangle',620,150,.17,.23],['noise',2500,430,.19,.25],['sine',153,69,.22,.22]],
  charged: [['triangle',1190,140,.33,.25],['sine',170,48,.41,.33],['noise',3150,630,.30,.26]],
  heavy: [['noise',1050,255,.26,.30],['triangle',270,81,.22,.24],['sine',125,47,.34,.34]],
  ultimate: [['triangle',128,265,.43,.19],['sine',280,560,.38,.16,.14],['sine',690,985,.30,.105,.32]],
  attack: [['noise',2100,160,.40,.31],['sine',145,45,.51,.41],['triangle',590,190,.32,.19]],
  shield: [['triangle',240,440,.29,.18],['sine',520,760,.35,.18,.055],['sine',920,790,.38,.14,.10]],
  heal: [['sine',392,494,.22,.18],['sine',523,659,.29,.16,.08],['sine',784,880,.36,.14,.16]],
  sniper: [['sawtooth',890,172,.14,.13],['sine',210,49,.35,.26],['noise',3700,920,.21,.26]],
  bossLock: [['triangle',475,475,.095,.19],['triangle',687,621,.14,.17,.09]],
  bossLand: [['triangle',119,51,.29,.47],['noise',480,112,.31,.38],['noise',1280,420,.09,.17,.04]],
  bossBurrow: [['noise',420,125,.29,.27],['sine',83,36,.31,.32],['noise',1840,680,.11,.09,.07]],
  prismContact: [['triangle',1470,420,.14,.21],['noise',2900,720,.16,.18]],
  railContact: [['triangle',182,57,.21,.34],['noise',940,160,.17,.31]],
  railBrake: [['noise',1900,356,.23,.17],['triangle',141,55,.31,.26],['sine',96,40,.29,.15,.035]],
};
const contact = new Set(['blast','impact','plateHit','plateHeavyHit','weakHit','armorBreak','heavyBreak','eliteBreak','bossBreak','disabledBreak','hurt','block','allyHull','allyShield','attack','shield','heal','sniper','prismContact','railContact']);
voices['melee-hit']=voices.impact;voices['heavy-hit']=voices.heavy;
voices.allyHull=voices.hurt;voices.allyShield=voices.block;
voices.plateHit=voices.impact;voices.plateHeavyHit=voices['heavy-hit'];
const limits = {'melee-hit':.09,'heavy-hit':.11,impact:.13,plateHit:.13,plateHeavyHit:.11,weakHit:.11,armorBreak:.12,heavyBreak:.18,eliteBreak:.24,bossBreak:.28,blast:.10,pickup:.16,beam:.075,drone:.09,block:.12,allyHull:.22,allyShield:.22,'warn:nextBeat':.12};
const ELITE_MIN_SOUND_GAP=.22;
const ELITE_MAX_SOUND_DELAY=.275;
const ELITE_THREAT_LOOKAHEAD=.09;
const ELITE_DROP_CLEARANCE=.025;
const ELITE_DROP_JUMP_WINDOW=.52;
const WAVE_JUMP_LEAD=.44;
const frameRelease = {refractor:'charged',breaker:'heavy',bulwark:'heavy',weissritter:'charged',lancer:'salvo'};

// The exhaust is a short pressure pulse layered with a low, falling rumble.
const engines = {
  lancer:     {rumble:104,exhaust:515,landing:183,actuator:510,weight:1},
  weissritter:{rumble:126,exhaust:630,landing:255,actuator:990,weight:.9},
  refractor:  {rumble:119,exhaust:605,landing:201,actuator:780,weight:.87},
  breaker:    {rumble:92,exhaust:420,landing:107,actuator:303,weight:1.27},
  bulwark:    {rumble:84,exhaust:385,landing:83,actuator:275,weight:1.48},
  wisp:       {rumble:145,exhaust:730,landing:321,actuator:1430,weight:.70},
  seraph:     {rumble:115,exhaust:570,landing:218,actuator:725,weight:.84},
};
for(const [id,{rumble,exhaust,landing,actuator,weight}] of Object.entries(engines)){
  voices['dash:'+id]=[
    ['noise',exhaust*1.40,exhaust*.42,.20*weight,.24],
    ['triangle',rumble,rumble*.55,.24*weight,.23,.012],
    ['noise',exhaust*.58,exhaust*.24,.19*weight,.11,.06],
  ];
  voices['land:'+id]=[['triangle',landing,landing*.49,.19*weight,.26],['noise',actuator*1.8,landing,.14*weight,.22],
    ['sine',actuator,actuator*.86,.12,.09,.045*weight]];
  if(id==='bulwark')voices['land:'+id].push(['triangle',115,53,.20,.15,.09]);
}

// Windup notes carry the warning rhythm; release layers follow the actual strike.
const bossSkills = {
  fault:      [[210,158,118],[['noise',830,140,.44,.37],['sine',122,39,.53,.44],['triangle',300,76,.29,.25]]],
  rustWave:   [[180,212],[['noise',460,1180,.28,.25],['triangle',149,65,.38,.35]]],
  slag:       [[245,205,245],[['noise',2000,530,.23,.27],['triangle',372,110,.23,.30]]],
  water:      [[360,515],[['sine',382,710,.17,.24],['noise',730,230,.24,.27,.045]]],
  maelstrom:  [[290,430,620],[['noise',430,1730,.39,.42],['sine',159,47,.50,.39],['sine',523,275,.34,.18,.07]]],
  sweep:      [[460,390,330],[['noise',1620,430,.20,.24],['triangle',990,230,.24,.28]]],
  orbitCross: [[340,560],[['triangle',1050,350,.26,.26],['triangle',440,1080,.23,.21,.042]]],
  eclipse:    [[196,295,462],[['sawtooth',760,166,.33,.21],['triangle',1310,520,.36,.25],['sine',159,51,.45,.41]]],
  meteor:     [[270,205],[['noise',2640,370,.26,.34],['sine',193,62,.29,.29]]],
  kiln:       [[185,275],[['noise',630,3900,.27,.30],['triangle',520,175,.28,.25,.035]]],
  caldera:    [[174,248,348],[['noise',3260,180,.46,.42],['sine',147,43,.56,.42],['noise',4700,870,.24,.24,.08]]],
  refraction: [[605,915],[['sine',1180,805,.29,.25],['triangle',710,225,.24,.23]]],
  scan:       [[740,510,740],[['triangle',1360,560,.15,.26],['sine',540,1090,.20,.19,.09]]],
  lens:       [[494,740,1110],[['sine',1670,1090,.36,.24],['triangle',880,310,.32,.27],['sine',220,62,.38,.31]]],
  ram:        [[142,190,284],[['noise',370,1350,.32,.28],['sawtooth',111,224,.34,.28]]],
  clamp:      [[295,380],[['triangle',890,190,.23,.29],['noise',2180,430,.22,.30,.045]]],
  railSlam:   [[230,168],[['triangle',160,48,.27,.27],['noise',1100,260,.21,.20]]],
  overdrive:  [[225,225,415],[['sawtooth',243,82,.30,.31],['noise',2250,360,.40,.35],['sine',127,46,.50,.36]]],
  hatch:      [[440,550,663],[['sine',235,500,.14,.24],['sine',511,280,.18,.21,.09],['noise',1100,480,.22,.25]]],
  spore:      [[569,427],[['noise',2840,780,.32,.31],['sine',278,190,.22,.18]]],
  bloom:      [[319,469,645],[['sine',260,555,.22,.30],['noise',820,3380,.40,.39],['sine',139,53,.50,.35,.08]]],
  bossStrike: [[330,248],[['noise',1250,250,.18,.24],['triangle',242,96,.19,.25]]],
  bossShot:   [[520],[['triangle',820,240,.15,.22],['noise',1900,460,.11,.14]]],
  ramCrash:   [[],[['noise',3800,530,.34,.35],['triangle',212,76,.37,.34]]],
};
for(const [move,[notes,impact]] of Object.entries(bossSkills)){
  voices['warn:'+move]=notes.map((hz,i)=>[i===0?'triangle':'sine',hz,hz*1.11,.17,.32-i*.03,i*.095]);
  voices['strike:'+move]=impact;
}
voices.bossShot=[['triangle',580,165,.15,.17],['noise',1230,500,.12,.13]];
voices['warn:elite']=[['triangle',424,493,.105,.26],['triangle',626,607,.13,.23,.09]];
voices['warn:mine']=[['triangle',880,650,.085,.25],['triangle',880,650,.085,.21,.12]];
voices['warn:waveJump']=[['triangle',415,545,.10,.26],['triangle',675,860,.14,.21,.08]];
voices['warn:imminent']=[['triangle',655,805,.083,.39],['sine',950,1120,.114,.36,.079]];
voices['warn:nextBeat']=[['triangle',760,1040,.105,.44]];
export const BOSS_FINAL_WARNING=.30;
export const isBossWindup=event=>event?.type==='telegraph'&&!!event.bossMove&&!event.bossBasic;
export function bossWarningLead(event) {
  if(!isBossWindup(event)||event.lockAt!=null)return 0;
  const window=event.bossBeatWindow??event.maxLife;
  if(window>=.68)return BOSS_FINAL_WARNING;
  return (event.sweepStep>1||event.slagStep>1)&&window>=.36?Math.min(.24,window*.46):0;
}

function closestAttackPoint(event,player){
  if(event.attack!=='line'&&event.type!=='beam')return event;
  const dx=event.tx-event.x,dz=event.tz-event.z;
  const length=dx*dx+dz*dz;
  if(!length)return event;
  const projected=((player.x-event.x)*dx+(player.z-event.z)*dz)/length;
  const t=Math.max(0,Math.min(1,projected));
  return {x:event.x+dx*t,z:event.z+dz*t};
}

export const DEFAULT_SOUND_VOLUME = 55;
const volumeGain=percent=>.74*Math.max(0,Math.min(1,percent/100));

export function createCombatAudio(context, initialVolume=DEFAULT_SOUND_VOLUME) {
  const master=context.createGain(), field=context.createGain(), cue=context.createGain();
  const hits=context.createGain(), routine=context.createGain(), bossBreak=context.createGain();
  const frameReleaseBus=context.createGain();
  const compressor=context.createDynamicsCompressor();
  compressor.threshold.value=-13;
  compressor.ratio.value=7;
  compressor.attack.value=.003;
  compressor.release.value=.13;
  master.gain.value=volumeGain(initialVolume);
  field.gain.value=.72;
  cue.gain.value=.88;
  hits.gain.value=bossBreak.gain.value=.72;
  routine.connect(compressor);
  bossBreak.connect(compressor);
  frameReleaseBus.connect(field);
  field.connect(routine);
  hits.connect(routine);
  compressor.connect(master).connect(context.destination);
  cue.connect(master);
  const music=createBattleMusic(context,master,.72/SFX_MUSIC_RATIO);
  let sampleBuffer;
  fetch(COMBAT_SAMPLE_URL).then(response=>{
    if(!response.ok)throw new Error('Combat audio unavailable');
    return response.arrayBuffer();
  }).then(bytes=>context.decodeAudioData(bytes)).then(buffer=>{sampleBuffer=buffer;}).catch(()=>{});
  const recent=new Map();
  let noiseBuffer, warningActive=false, priorityUntil=0;
  function noise() {
    if(noiseBuffer)return noiseBuffer;
    noiseBuffer=context.createBuffer(1,Math.ceil(context.sampleRate*.7),context.sampleRate);
    const samples=noiseBuffer.getChannelData(0);
    let seed=17331;
    for(let i=0;i<samples.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      samples[i]=seed/2147483648-1;
    }
    return noiseBuffer;
  }
  function holdGain(gain,at){
    if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(at);
    else {
      const previous=gain.value;
      gain.cancelScheduledValues(at);
      gain.setValueAtTime(previous,at);
    }
  }
  function duckGain(gain,at,target,hold){
    holdGain(gain,at);
    gain.setTargetAtTime(target,at,.008);
    gain.setTargetAtTime(1,at+hold,.065);
  }
  function balanceCombat(at){
    const held=priorityUntil>at;
    for(const [bus,duck,steady] of [[field,.24,.49],[hits,.38,.61],[bossBreak,.38,.61]]){
      const gain=bus.gain, settled=warningActive?steady:.72;
      holdGain(gain,at);
      if(held)gain.setTargetAtTime(duck,at,.016);
      gain.setTargetAtTime(settled,held?priorityUntil:at,held||!warningActive?.115:.032);
    }
  }
  function setWarning(active,at=context.currentTime){
    if(active===warningActive)return;
    warningActive=active;
    music.setWarning(active);
    balanceCombat(at);
  }
  function play(name,{pan=0,volume=1,pitch=1,variant,ownFrameRelease=false,duckFrameRelease=false,staggerElite=false,at=context.currentTime}={}) {
    const layers=voices[name];
    const clips=combatCueSamples(name);
    if(!clips&&!layers)return false;
    const spacing=limits[name]??.045;
    const previous=recent.get(name);
    if(at-(previous?.at??-Infinity)<spacing||volume<=0)return false;
    const count=clips?.length??1;
    const index=variant==null?((previous?.index??-1)+1)%count:Math.min(variant,count-1);
    const sample=sampleBuffer&&clips?.[index];
    let startAt=at;
    if(sample&&staggerElite){
      const clearAt=priorityUntil>at&&index===1?priorityUntil+ELITE_DROP_CLEARANCE:priorityUntil;
      const afterLastBurst=(previous?.startAt??-Infinity)+ELITE_MIN_SOUND_GAP;
      startAt=Math.min(at+ELITE_MAX_SOUND_DELAY,Math.max(at,clearAt,afterLastBurst));
    }
    recent.set(name,{at,index,startAt});
    const output=context.createGain();
    output.gain.value=volume;
    const warning=name.startsWith('warn:')||name==='bossLock';
    const heavyStrike=name.startsWith('strike:')&&name!=='strike:bossStrike'&&name!=='strike:bossShot';
    const priority=warning||heavyStrike;
    const isBossBreak=name==='bossBreak';
    const isHit=contact.has(name)||name.endsWith('-hit')||name.startsWith('strike:');
    const bus=priority?cue:isBossBreak?bossBreak:ownFrameRelease?frameReleaseBus:isHit?hits:field;
    let panner;
    if(context.createStereoPanner&&Math.abs(pan)>.01){
      panner=context.createStereoPanner();
      panner.pan.value=Math.max(-1,Math.min(1,pan));
      output.connect(panner).connect(bus);
    }else output.connect(bus);
    if(priority){
      const hold=name==='warn:nextBeat'?.14:name==='warn:imminent'?.195:.25;
      priorityUntil=Math.max(priorityUntil,at+hold);
      balanceCombat(at);
    }
    if(warning||name.endsWith('-hit')||name==='plateHeavyHit'||name==='blast')music.duck();
    if(sample){
      if(isBossBreak&&variant===0){
        // Lower the other combat sounds during the first burst, including active tails.
        duckGain(routine.gain,at,.42,.15);
      }
      if(duckFrameRelease)duckGain(frameReleaseBus.gain,at,.22,.16);
      const [offset,length]=sample;
      const source=context.createBufferSource();source.buffer=sampleBuffer;
      source.playbackRate.value=Math.max(.70,Math.min(1.23,pitch));
      source.connect(output);
      source.onended=()=>{source.disconnect();output.disconnect();panner?.disconnect();};
      source.start(startAt,offset,length);
      return true;
    }
    if(!layers){
      const release=()=>{output.disconnect();panner?.disconnect();};
      const played=playRoleVoice(context,name,at,output,3.6,release);
      if(!played)release();
      return played;
    }
    let active=layers.length;
    for(const [type,from,to,duration,level,delay=0] of layers){
      const start=at+delay,end=start+duration;
      const gain=context.createGain();
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(level,start+Math.min(.022,duration*.22));
      gain.gain.exponentialRampToValueAtTime(level*.24,start+duration*.57);
      gain.gain.exponentialRampToValueAtTime(.0001,end);
      const source=type==='noise'?context.createBufferSource():context.createOscillator();
      let filter;
      if(type==='noise'){
        source.buffer=noise();
        filter=context.createBiquadFilter();
        filter.type='bandpass';filter.Q.value=.63;
        filter.frequency.setValueAtTime(from*pitch,start);
        filter.frequency.exponentialRampToValueAtTime(to*pitch,end);
        source.connect(filter).connect(gain);
      }else{
        source.type=type;
        source.frequency.setValueAtTime(from*pitch,start);
        source.frequency.exponentialRampToValueAtTime(to*pitch,end);
        source.connect(gain);
      }
      gain.connect(output);
      source.onended=()=>{
        source.disconnect();filter?.disconnect();gain.disconnect();
        if(--active===0){output.disconnect();panner?.disconnect();}
      };
      source.start(start);source.stop(end);
    }
    return true;
  }
  function setVolume(percent) {
    const now=context.currentTime;
    holdGain(master.gain,now);
    master.gain.linearRampToValueAtTime(volumeGain(percent),now+.025);
  }
  return {play,setWarning,setVolume,music};
}

export function createCombatSoundEvents(emit,setWarning=()=>{}) {
  let state, lastId=0, lastUltimate, lastScrap, lastLevel, land;
  let missileCues=new WeakMap(),droneVolleys=new WeakMap(),defeatBeats=new WeakMap();
  const heardLock=new WeakSet(),heardRush=new WeakSet(),heardMine=new WeakSet(),heardWave=new WeakSet(),heardFinal=new WeakSet();
  let lastWarnedCast=0;
  return (game,yaw=0,{defeatOnly=false,reducedMotion=false,defeatPoints}={})=>{
    const player=game.player;
    if(state!==game){
      state=game;lastId=0;lastUltimate=undefined;lastScrap=player.scrap;lastLevel=player.level;
      missileCues=new WeakMap();droneVolleys=new WeakMap();defeatBeats=new WeakMap();
      lastWarnedCast=0;land=undefined;
    }
    function play(name,event=player,{volume=1,range=42,pitch=1,variant,...mix}={}){
      const dx=event.x-player.x,dz=event.z-player.z;
      const distance=Math.hypot(dx,dz);
      if(distance>range)return;
      const pan=Math.max(-.78,Math.min(.78,(dx*Math.cos(yaw)-dz*Math.sin(yaw))/26));
      emit(name,{volume:volume*(1-.76*distance/range),pan,pitch,variant,...mix});
    }
    let eliteBursts;
    function playEliteBursts(){
      if(eliteBursts)for(const [name,point,options] of eliteBursts)play(name,point,options);
    }
    function playDefeats(threatAboutToSound=false,jumpCueSoon=false){
      for(const event of game.effects){
        if(event.soundOnly)continue;
        const profile=defeatProfile(event);
        if(!profile)continue;
        const count=reducedMotion?1:profile.bursts.length;
        let next=defeatBeats.get(event)||0;
        if(next>=count)continue;
        const age=event.maxLife-event.life;
        const staggerElite=profile===DEFEAT_PROFILES.elite;
        const gain=event.sourceId===player.id?(event.bossDestroyed?.96:1):event.bossDestroyed?.67:.57;
        const points=defeatPoints?.get(event);
        const skillFinish=event.skillHit&&event.sourceId===player.id&&(profile.cue==='heavyBreak'||profile.cue==='eliteBreak');
        while(next<count&&age+1e-8>=profile.bursts[next].start){
          const {start,volume,pitch}=profile.bursts[next];
          if(staggerElite&&threatAboutToSound&&age<start+ELITE_THREAT_LOOKAHEAD)break;
          if(staggerElite&&next===1&&jumpCueSoon&&age<start+ELITE_DROP_JUMP_WINDOW)break;
          const point=points?.[next]??event;
          const options={
            volume:volume*gain,range:profile.range,pitch,variant:next,duckFrameRelease:next===0&&Boolean(skillFinish),
          };
          if(staggerElite)(eliteBursts??=[]).push([profile.cue,point,{...options,staggerElite}]);
          else play(profile.cue,point,options);
          next++;
        }
        defeatBeats.set(event,next);
      }
    }
    if(defeatOnly){playDefeats();playEliteBursts();return;}
    const landing=game.flightSound?.land;
    const near=[];
    for(const e of game.effects){
      if(e.type!=='telegraph'||!(e.bossMove||e.bossBasic||e.release||e.control))continue;
      const point=closestAttackPoint(e,player);
      if(Math.hypot(point.x-player.x,point.z-player.z)<=42)near.push(e);
    }
    const mine=game.enemies.find(e=>e.trap&&e.hp>0&&e.fuseUntil&&Math.hypot(e.x-player.x,e.z-player.z)<=6);
    const wave=game.effects.find(e=>e.type==='groundWave'&&e.approaching?.has(player.id)
      &&Math.hypot(e.x-player.x,e.z-player.z)<=e.radius);
    const pendingJump=wave&&!heardWave.has(wave);
    const untilJump=pendingJump?(Math.hypot(wave.x-player.x,wave.z-player.z)-wave.front)/wave.radius*wave.maxLife-WAVE_JUMP_LEAD:Infinity;
    setWarning(near.length>0||!!mine||!!wave);
    const threatAboutToSound=near.some(event=>{
      if(!isBossWindup(event)||event.life<=0)return false;
      if(event.life<=ELITE_THREAT_LOOKAHEAD)return true;
      const lead=bossWarningLead(event);
      const untilWarning=event.life-lead;
      return lead>0&&!heardFinal.has(event)&&untilWarning>0&&untilWarning<=ELITE_THREAT_LOOKAHEAD;
    });
    playDefeats(threatAboutToSound,untilJump>0&&untilJump<=ELITE_DROP_JUMP_WINDOW);
    for(const event of near){
      if(event.bossCast){
        if(event.bossCast<=lastWarnedCast)continue;
        lastWarnedCast=event.bossCast;
      }else if(event.id<=lastId)continue;
      const move=event.bossMove||(event.bossBasic?(event.attack==='line'?'bossShot':'bossStrike'):'elite');
      play('warn:'+move,closestAttackPoint(event,player),{volume:event.bossUltimate?1:.87,range:56});
    }
    const lock=near.find(e=>e.targetId===player.id&&e.lockAt!=null&&e.life<=e.lockAt&&!heardLock.has(e));
    if(lock){heardLock.add(lock);play('bossLock');}
    const imminent=near.find(e=>e.life>0&&e.life<=bossWarningLead(e)&&!heardFinal.has(e));
    if(imminent){
      heardFinal.add(imminent);
      if(imminent.bossCast!=null)for(const event of game.effects){
        if(event.bossCast===imminent.bossCast&&event.bossBeat===imminent.bossBeat)heardFinal.add(event);
      }
      const nextBeat=bossWarningLead(imminent)<BOSS_FINAL_WARNING;
      play(nextBeat?'warn:nextBeat':'warn:imminent',closestAttackPoint(imminent,player),{
        volume:1.06,range:56,pitch:nextBeat&&imminent.bossBeat>2?1.09:1,
      });
    }
    if(mine&&!heardMine.has(mine)){heardMine.add(mine);play('warn:mine',mine,{volume:.95,range:14});}
    if(untilJump<=0){heardWave.add(wave);play('warn:waveJump');}
    for(const enemy of game.enemies){
      if(enemy.rush&&!heardRush.has(enemy.rush)){
        heardRush.add(enemy.rush);
        play('strike:ram',enemy,{volume:.94,range:54});
      }
    }
    if(landing&&landing!==land){
      land=landing;
      play('land:'+player.chassis,player,{volume:.16+land.strength*.30});
    }
    if(game.ultimateEvent&&game.ultimateEvent!==lastUltimate){
      lastUltimate=game.ultimateEvent;play('ultimate');
    }
    const armorHit=game.effects.find(e=>e.id>lastId&&e.type==='armorArc'&&e.sourceId===player.id&&!e.shielded);
    const guardHit=game.effects.find(e=>e.id>lastId&&e.type==='shieldContact'&&e.sourceId===player.id);
    const duoHit=game.effects.find(e=>e.id>lastId&&e.bossContact&&e.sourceId===player.id&&!e.shielded);
    if(guardHit)play('block');
    else if(duoHit)play(duoHit.bossContact==='ram'?'railContact':'prismContact');
    else if(armorHit)play('hurt');
    const strikes=new Map();
    for(const event of game.effects){
      if(event.id<=lastId)continue;
      const own=event.sourceId===player.id;
      const gain=own?1:.57;
      const pitch=1-((event.level||1)-1)*.018+(event.id%5-2)*.018;
      if(event.type!=='telegraph'&&(event.bossMove||event.bossBasic)){
        const point=closestAttackPoint(event,player);
        const distance=Math.hypot(point.x-player.x,point.z-player.z);
        const key=event.bossCast?event.bossCast+':'+event.bossBeat:event.id;
        if(!strikes.has(key)||strikes.get(key).distance>distance)strikes.set(key,{event,point,distance});
      }else if(event.type==='bossArrivalImpact'){
        play(event.variant==='drop'?'bossLand':'bossBurrow',event,{volume:(near.length||wave||mine) ? .48 : .84,range:48});
      }else if(event.type==='railRushFx'&&event.variant==='brake'&&!event.crash){
        play('railBrake',event,{volume:(near.length||wave||mine) ? .41 : .57,range:42});
      }else if(event.type==='dashWake')play('dash:'+player.chassis,player,{volume:.78});
      else if(event.type==='ultimateBurst')play(event.pilot==='engineer'?'arc':event.pilot==='raider'?'salvo':event.kind);
      else if(event.type==='missileBlast')play('blast',event,{volume:event.nova?1.12:1,pitch});
      else if(event.type==='explosion'&&event.variant==='armorBreak'){
        if(event.breakup)continue;
        play(event.bossDestroyed?'bossBreak':'armorBreak',event,{volume:(event.bossDestroyed?.95:.72)*gain,range:48,pitch});
      }
      else if(event.type==='weaponMuzzle'||event.type==='weaponSlash'||event.type==='arc'&&event.weapon==='arc'){
        play(event.weapon,event,{volume:gain,pitch});
      }else if(typeof event.roleCue==='string')play(event.roleCue,event,{volume:gain,ownFrameRelease:own&&event.roleCue==='hunt'});
      else if(event.type==='frameMuzzle'||event.type==='frameSlash'){
        play(frameRelease[event.chassis]||'salvo',event,{volume:gain,pitch,ownFrameRelease:own});
      }else if(own&&(event.type==='frameGuard'||event.type==='frameCharge')){
        play(event.type==='frameGuard'?'guard':'frameCharge',event,{volume:.74});
      }else if(event.targetClass==='ally'&&!own){
        play(event.contactStyle==='shield'?'allyShield':'allyHull',event,{volume:.40,range:22,pitch});
      }else if(event.variant==='mineClear'||event.variant==='hatchClear'||event.outcome==='guard'){
        play('impact',event,{volume:gain*.5,range:38,pitch:event.outcome==='guard'?pitch*1.55:pitch*1.15});
      }else if(event.type==='frameImpact'&&(event.outcome==='exposed'||event.outcome==='counter')){
        play('weakHit',event,{volume:gain*.82,range:52,pitch});
      }else if(event.type==='frameImpact'&&event.material==='plate'&&event.outcome==='hit'
        &&(event.heavyHit||event.skillHit||['beam','shot','arc'].includes(event.contactStyle))){
        const heavy=event.heavyHit||event.skillHit;
        play(heavy?'plateHeavyHit':'plateHit',event,{volume:gain*(heavy?.96:.84),range:heavy?52:46});
      }else if(event.type==='frameImpact'&&event.confirmedImpact){
        play(event.skillHit?'heavy-hit':'melee-hit',event,{volume:own?1:.52,range:event.skillHit?48:28,pitch});
      }else if(event.type==='frameImpact'&&event.variant==='beamContact'){
        play('impact', event, {volume: (event.heavyHit ? .68 : .52) * gain, range: 48, pitch});
      }else if(event.type==='frameImpact'&&(event.contactStyle==='shot'||event.contactStyle==='arc')){
        play('impact',event,{volume:gain*.46,range:34,pitch:event.contactStyle==='arc'?pitch*1.3:pitch});
      }else if(event.type==='frameImpact'&&event.heavyHit){
        play('impact',event,{volume:.68,range:28,pitch});
      }
    }
    for(const {event,point} of strikes.values()){
      const name=event.bossMove?'strike:'+event.bossMove:event.type==='frameImpact'?'bossShot':'strike:bossStrike';
      const followUp=event.bossBeat>1;
      play(name,point,{volume:followUp?.72:event.bossUltimate?1.1:.92,range:56,pitch:followUp?1.09:1});
    }
    // Let this frame's threat cues claim their audio window before the elite bursts.
    playEliteBursts();
    for(const actor of [player,...game.allies]){
      if(actor.missileCue&&actor.missileCue!==missileCues.get(actor)){
        missileCues.set(actor,actor.missileCue);
        play('missile',actor,{volume:actor===player?1:.56});
      }
      if(actor.droneVolley&&actor.droneVolley!==droneVolleys.get(actor)){
        droneVolleys.set(actor,actor.droneVolley);
        play('drone',actor,{volume:actor===player?1:.56});
      }
    }
    if(player.scrap>lastScrap)play('pickup',player,{volume:.7});
    if(player.level>lastLevel)play('upgrade');
    lastScrap=player.scrap;
    lastLevel=player.level;
    lastId=game.nextId;
  };
}
