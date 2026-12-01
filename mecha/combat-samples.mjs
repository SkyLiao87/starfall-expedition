// Offsets and lengths are in seconds. Source files and edits are tracked in assets/audio/manifest.json.
export const COMBAT_SAMPLE_URL='assets/audio/sfx-combat-v7.mp3';
const spans={
  springLaser:[0.06,0.76],
  lance:[0.88,0.3],
  nova:[1.24,0.43],
  missile:[1.73,0.32],
  blade:[2.11,0.23],
  storm:[2.4,0.35],
  arc:[2.81,0.21],
  droneA:[3.08,0.13],
  droneB:[3.27,0.13],
  salvo:[3.46,0.28],
  charged:[3.8,0.48],
  heavy:[4.34,0.32],
  impactA:[4.72,0.14],
  impactB:[4.92,0.16],
  impactC:[5.14,0.14],
  weakHit:[5.34,0.2],
  meleeHit:[5.6,0.22],
  heavyHit:[5.88,0.37],
  hurt:[6.31,0.27],
  shield:[6.64,0.27],
  block:[6.97,0.2],
  blast:[7.23,0.53],
  armorBreak:[7.82,0.23],
  heavyBreak:[30.924,0.46],
  eliteCrack:[31.444,0.264],
  eliteBreak:[9.07,0.54],
  disabledSpark:[9.67,0.26],
  disabledDrop:[9.99,0.45],
  warnMechanical:[12.99,0.34],
  warnWave:[13.39,0.34],
  warnHeat:[13.79,0.35],
  warnSweep:[14.2,0.32],
  warnPrism:[14.58,0.34],
  warnSpore:[14.98,0.32],
  warnElite:[15.36,0.2],
  warnMine:[15.62,0.23],
  jumpAlert:[15.91,0.21],
  imminent:[16.18,0.19],
  nextBeat:[16.43,0.112],
  bossLock:[16.602,0.22],
  strikeSweep:[16.882,0.25],
  strikePrism:[17.192,0.33],
  strikeTitan:[17.582,0.57],
  strikeHeat:[18.212,0.46],
  strikeWater:[18.732,0.44],
  strikeSpore:[19.232,0.43],
  strikeRail:[19.722,0.34],
  bossShot:[20.122,0.18],
  ultimate:[20.362,0.47],
  sniper:[20.892,0.32],
  heal:[21.272,0.37],
  prismContact:[21.702,0.25],
  railContact:[22.012,0.3],
  dashLight:[22.372,0.23],
  dash:[22.662,0.27],
  dashHeavy:[22.992,0.34],
  landLight:[23.392,0.22],
  land:[23.672,0.29],
  landHeavy:[24.022,0.38],
  bossLand:[24.462,0.56],
  bossBurrow:[25.082,0.51],
  railBrake:[25.652,0.34],
  jump:[26.052,0.17],
  charge:[26.282,0.37],
  utility:[26.712,0.28],
  hunt:[27.052,0.24],
  escort:[27.352,0.3],
  click:[27.712,0.089],
  pickup:[27.861,0.14],
  upgrade:[28.061,0.34],
  plateHit:[28.461,0.361],
  plateHeavyHit:[28.882,0.502],
  bossBreak:[29.532,1.242],
};

const cues=new Map(Object.keys(spans).map(name=>[name,[spans[name]]]));
for(const [cue,clips] of Object.entries({
  beam:['springLaser'],
  drone:['droneA','droneB'],
  impact:['impactA','impactB','impactC'],
  'melee-hit':['meleeHit'],
  'heavy-hit':['heavyHit'],
  allyHull:['hurt'],
  allyShield:['block'],
  eliteBreak:['eliteCrack','eliteBreak'],
  disabledBreak:['disabledSpark','disabledDrop'],
  guard:['utility'],
  frameCharge:['charge'],
  attack:['strikeTitan'],
  'warn:elite':['warnElite'],
  'warn:bossStrike':['warnElite'],
  'warn:bossShot':['warnElite'],
  'warn:mine':['warnMine'],
  'warn:waveJump':['jumpAlert'],
  'warn:imminent':['imminent'],
  'warn:nextBeat':['nextBeat'],
  'strike:bossStrike':['strikeRail'],
  'strike:bossShot':['bossShot'],
}))cues.set(cue,clips.map(name=>spans[name]));

for(const [moves,warning,strike] of [
  [['fault','overdrive'],'warnMechanical','strikeTitan'],
  [['rustWave','water','maelstrom'],'warnWave','strikeWater'],
  [['slag','meteor','kiln','caldera'],'warnHeat','strikeHeat'],
  [['sweep','orbitCross','eclipse'],'warnSweep','strikeSweep'],
  [['refraction','scan','lens'],'warnPrism','strikePrism'],
  [['ram','clamp','railSlam','ramCrash'],'warnMechanical','strikeRail'],
  [['hatch','spore','bloom'],'warnSpore','strikeSpore'],
]){
  for(const move of moves){
    cues.set('warn:'+move,[spans[warning]]);
    cues.set('strike:'+move,[spans[strike]]);
  }
}

for(const [frames,dash,land] of [
  [['wisp','refractor','seraph','weissritter'],'dashLight','landLight'],
  [['lancer'],'dash','land'],
  [['breaker','bulwark'],'dashHeavy','landHeavy'],
]){
  for(const frame of frames){
    cues.set('dash:'+frame,[spans[dash]]);
    cues.set('land:'+frame,[spans[land]]);
  }
}
export const combatCueSamples=name=>cues.get(name);
