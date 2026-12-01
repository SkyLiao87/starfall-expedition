const clamp01=value=>Math.min(1,Math.max(0,value));
const ease=value=>value*value*(3-2*value);

export function sampleBossMotion(effects,owner,time,recovery,takeover,rush,phasePrep){
 let warning,release;
 for(const effect of effects){
  if(effect.owner!==owner||!effect.bossMove&&effect.type!=='railRushFx')continue;
  if(effect.type==='telegraph'){
   if(!warning||effect.life<warning.life)warning=effect;
  }else if(['beam','explosion','groundWave','railRushFx'].includes(effect.type)){
   if(!release||effect.id>release.id)release=effect;
  }
 }
 const move=rush?.bossMove||warning?.bossMove||release?.bossMove||(release?.type==='railRushFx'?'ram':recovery?.move);
 const wind=warning?ease(clamp01(1-warning.life/(warning.bossBeatWindow||warning.maxLife))):0;
 const age=release?release.maxLife-release.life:Infinity;
 const strike=release&&(!warning||release.bossMove===warning.bossMove)?1-ease(clamp01(age/.27)):0;
 const rest=recovery?1-ease(clamp01((time-recovery.start)/recovery.hold)):0;
 const handoff=takeover&&!warning&&!rush&&time<takeover.end
  ? (1-ease(clamp01((time-takeover.start-.28)/.84)))*ease(clamp01((time-takeover.start)/.20)):0;
 const ready=phasePrep&&!warning&&!rush?ease(clamp01((time-phasePrep.start)/.38)):0;
 const ground=(move==='rustWave'||move==='fault')&&age<.72
  ? Math.exp(-5.7*age)*Math.cos(13*age)*(move==='fault'?1:.68):0;
 const ultimateRest=recovery?.ultimate?rest:0;
 return {move,warning,release,age,wind,strike,rest,ultimateRest,handoff,ready,ground,aim:warning?.castFacing,windBeat:warning?.bossBeat||1,beat:release?.bossBeat||warning?.bossBeat||1};
}

export function sweepFacing(next,fired,age){
 const direction=Math.sign(next?next.yaw-next.sweepFrom:(fired.yaw-fired.castYaw)||1);
 const follow=fired&&age<.22?.09*direction*(1-ease(clamp01(age/.22))):0;
 if(!next)return fired.yaw+follow;
 const t=clamp01((next.sweepWindup-next.life)/next.sweepWindup);
 const prepare=t<.43?Math.sin(Math.PI*t/.43)*.115*direction:0;
 const turn=ease(clamp01((t-.19)/.79));
 return next.sweepFrom+(next.yaw-next.sweepFrom)*turn-prepare+follow*(1-turn);
}

// Additive rotations (radians) above the authored skinned animation. Each
// tuple describes one joint's wind-up and strike in its own local axes.
const moves={
 bossShot:[['chest',-.06,-.10,0,.10,.06,0],['arm100',-.22,0,.06,.20,0,-.04]],
 bossStrike:[['body',-.07,0,.08,.14,0,-.11],['crab100',-.12,.10,.19,.18,-.15,-.23]],
 sweep:[['body',-.03,-.14,-.04,.08,.15,.08],['chest',0,-.39,-.15,.08,.48,.14],['arm100',-.35,-.19,.24,.27,.29,-.24],['Lance_root',.25,-.25,0,-.42,.46,0],['wing10',0,.05,.21,0,-.12,-.28],['leg10',.13,.09,0,-.12,0,.08]],
 orbitCross:[['chest',-.13,0,0,.23,0,0],['arm100',-.25,0,.29,.17,0,.35],['arm-100',-.25,0,-.29,.17,0,-.35],['wing10',0,0,.43,.18,0,.52],['wing-10',0,0,-.43,.18,0,-.52]],
 eclipse:[['body',-.14,0,0,.16,0,0],['chest',-.31,0,0,.33,0,0],['halo',-.36,0,.44,.18,0,.74],['wing10',.23,0,.62,-.24,0,.69],['wing-10',.23,0,-.62,-.24,0,-.69],['arm100',-.19,0,.28,.10,0,.22],['arm-100',-.19,0,-.28,.10,0,-.22]],
 rustWave:[['body',-.14,0,0,.25,0,0],['cannon1',-.23,0,.06,.25,0,0],['cannon-1',-.23,0,-.06,.25,0,0],['head',-.16,0,0,.20,0,0],['crab100',0,.08,.13,0,-.04,.19],['crab-100',0,-.08,-.13,0,.04,-.19]],
 slag:[['body',-.03,0,.17,.11,0,-.19],['cannon1',-.43,0,0,.33,0,0],['cannon-1',-.43,0,0,.33,0,0],['head',-.08,0,0,.13,0,0]],
 fault:[['body',-.31,0,0,.39,0,0],['cannon1',-.39,0,.19,.31,0,0],['cannon-1',-.39,0,-.19,.31,0,0],['head',-.27,0,0,.27,0,0],['crab100',0,.11,.22,0,-.06,.25],['crab-100',0,-.11,-.22,0,.06,-.25],['crab110',0,.06,.16,0,-.04,.18],['crab-110',0,-.06,-.16,0,.04,-.18]],
 water:[['body',-.14,0,0,.23,0,0],['tentacle0_0',-.35,0,.22,.35,0,-.07],['tentacle1_0',-.32,0,-.25,.36,0,.08]],
 maelstrom:[['body',-.22,0,.16,.24,0,-.21],['tentacle2_0',-.4,0,.24,.43,0,-.33],['tentacle6_0',-.4,0,-.24,.43,0,.33]],
 meteor:[['chest',-.17,0,0,.16,0,0],['arm100',-.34,0,.08,.31,0,.12],['arm-100',-.34,0,-.08,.31,0,-.12]],
 kiln:[['chest',.22,0,0,.28,0,0],['arm110',.23,0,-.17,.30,0,-.14],['arm-110',.23,0,.17,.30,0,.14]],
 caldera:[['chest',-.25,0,0,.24,0,0],['arm100',-.40,0,.32,.31,0,.38],['arm-100',-.40,0,-.32,.31,0,-.38],['arm110',-.27,0,.22,.29,0,.24],['arm-110',-.27,0,-.22,.29,0,-.24]],
};

export function applyBossJointMotion(rig,motion){
 rig.jointOverrides=[];
 if(!motion)return;
 const {move,wind,strike,rest,ultimateRest,handoff,ready,ground,beat,windBeat}=motion;
 const remember=joint=>{
  const basis=rig.jointBasis??=new Map();
  let original=basis.get(joint);
  if(!original){original=[joint,joint.position.clone(),joint.quaternion.clone()];basis.set(joint,original);}
  if(rig.jointOverrides.includes(original))return;
  original[1].copy(joint.position);original[2].copy(joint.quaternion);rig.jointOverrides.push(original);
 };
 const pose=moves[move];
 if(pose&&(wind||strike||rest))for(const [name,wx,wy,wz,sx,sy,sz] of pose){
  const joint=rig.joints.get(name);
  if(!joint)continue;
  remember(joint);
  const cannon=move==='slag'&&name.startsWith('cannon');
  const windWeight=cannon&&(name==='cannon1')!==(windBeat%2===1) ? .24 : 1;
  const strikeWeight=cannon&&(name==='cannon1')!==(beat%2===1) ? .24 : 1;
  const roll=move==='slag'&&name==='body'&&beat%2===0?-1:1;
  const pull=wind*windWeight,recoil=(strike+.22*rest+.18*ultimateRest)*strikeWeight;
  joint.rotateX(wx*pull+sx*recoil);
  joint.rotateY(wy*pull+sy*recoil);
  joint.rotateZ((wz*pull+sz*recoil)*roll);
 }
 const body=rig.joints.get('body');
 if(!body)return;
 if((move==='rustWave'||move==='fault')&&(wind||strike||rest||ground)){
  remember(body);
  body.position.y-=(move==='fault'?.23:.15)*wind+.26*ground+.07*rest;
  body.rotateX(.19*ground);
 }
 if(handoff||ready){remember(body);body.position.y-=.17*handoff+.06*ready;body.rotateX(.17*handoff-.08*ready);}
}
