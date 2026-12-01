export const CHASSIS = {
  lancer: { name: '破晓强袭', subtitle: 'AR-01 · 均衡突击', role: 'attack', color: '#f4bd6b', weapon: 'beam', hp: 120, speed: 1, fragmentCost: 8, description: '均衡装甲搭载脉冲光束，适合持续推进与精确射击。', ultimateName: '破晓齐射' },
  bulwark: { name: '山岳重装', subtitle: 'HV-02 · 厚甲防线', role: 'defense', color: '#94baff', weapon: 'blade', hp: 150, speed: 0.9, fragmentCost: 12, description: '厚重装甲与近身刃环构成防线，为队伍争取作战空间。', ultimateName: '山岳壁垒' },
  wisp: { name: '夜莺游击', subtitle: 'FL-03 · 高速游走', role: 'attack', color: '#cfadff', weapon: 'drone', hp: 102, speed: 1.12, fragmentCost: 16, description: '轻量机体协同伴飞浮炮，以速度寻找安全射击角度。', ultimateName: '夜幕突袭' },
  seraph: { name: '白翼支援', subtitle: 'SP-04 · 战地协同', role: 'repair', color: '#9cf0c8', weapon: 'arc', hp: 112, speed: 1.02, fragmentCost: 18, description: '灵活支援平台搭载链式电弧，兼顾自卫与队伍协同。', ultimateName: '白翼回响' },
  weissritter: { name: '纯白骑士', subtitle: 'REIN WEISSRITTER · 长距火力', role: 'attack', color: '#bdd8ff', weapon: 'beam', hp: 120, speed: 1, fragmentCost: 18, description: '四翼机动骨架与长身光束步枪，在高速推进中保持远程火力。', ultimateName: '奥克斯坦长枪' },
  breaker: { name: '断轨破阵型', subtitle: 'RF-06 · 正面破阵', role: 'defense', color: '#ff9965', weapon: 'blade', hp: 138, speed: .94, description: '货港押运机的逆向机型。举盾短推，岚的护盾能强化收招。' },
  refractor: { name: '折光狙击型', subtitle: 'PR-07 · 远距贯穿', role: 'attack', color: '#73f0df', weapon: 'beam', hp: 108, speed: 1.03, description: '档案库折光主机的逆向机型。短暂校准后沿直线贯穿，优先瞄准暴露的弱点。' },
  research: { name: '方舟实验机', subtitle: 'AX-08 · 模块化机体', role: 'attack', color: '#62dfd0', weapon: 'beam', hp: 110, speed: 1.08, description: '研究院开发的模块化机体，定位、主武器和机体技可独立配置。' },
};

export const PILOTS = {
  ace: { name: '隼', role: 'attack', label: '突击驾驶员', color: '#ffc779', description: '擅长短周期爆发，以迅速而连续的进攻打开缺口。', ultimateName: '疾风突击', quote: '抓住空隙，现在出击。' },
  ward: { name: '岚', role: 'defense', label: '防御驾驶员', color: '#9dbfff', description: '为队伍展开护盾，抵挡逼近的火力。', ultimateName: '坚守阵线', quote: '我会守住这里。' },
  medic: { name: '萤', role: 'repair', label: '修复驾驶员', color: '#94f3c0', description: '修复队伍的机体耐久，让受损成员重新投入战斗。', ultimateName: '生命回路', quote: '别掉队，我在你身后。' },
  sniper: { name: '凛', role: 'attack', label: '远射驾驶员', color: '#dfb5ff', description: '保持距离、寻找射界，以远程火力压制敌人。', ultimateName: '寂静裁决', quote: '目标已进入射界。' },
  engineer: { name: '铎', role: 'defense', label: '电磁技师', color: '#78e9e0', description: '每 5.2 秒用电磁探针标记近处敌人 2.2 秒，使其多承受 8% 伤害。大招施加强力标记。', ultimateName: '电磁封锁', quote: '让它们的回路，停在这里。', rescueBiomes:[1,2], rescueDepth:1, rescueHint:'深蓝遗迹或星环残骸 · 探索深度 1 起' },
  raider: { name: '烬', role: 'attack', label: '弹幕驾驶员', color: '#ff9873', description: '每 5.2 秒补射追踪弹，导弹主武器伤害 +10%。大招释放追踪弹幕，擅长压制大型目标。', ultimateName: '焰羽追猎', quote: '路已经封好，接下来交给我。', rescueBiomes:[0,3], rescueDepth:2, rescueHint:'铁锈荒原或零号熔炉 · 探索深度 2 起' },
};

const PILOT_LEVEL_XP = [0, 12, 30, 55, 85];
export function pilotGrowth(campaign, pilot) {
  const xp = count(campaign.pilotXP?.[pilot], PILOT_LEVEL_XP.at(-1));
  const rank = PILOT_LEVEL_XP.findLastIndex(threshold => xp >= threshold);
  return { xp, level:rank+1, next:PILOT_LEVEL_XP[rank+1] ?? null };
}

export function gainPilotXP(campaign, pilot, amount) {
  if (!campaign.pilots.includes(pilot) || !amountOK(amount)) return false;
  const before = pilotGrowth(campaign,pilot);
  const xp = Math.min(before.xp+amount,PILOT_LEVEL_XP.at(-1));
  if (xp<=before.xp) return false;
  (campaign.pilotXP ??= {})[pilot]=xp;
  return pilotGrowth(campaign,pilot).level>before.level;
}

export function pilotUltimateText(campaign,pilot) {
  const bonus=pilotGrowth(campaign,pilot).level-1;
  if (pilot==='engineer') return `14 米电磁脉冲，标记 ${4+bonus*.5} 秒；被标记敌人受到的伤害 +${20+bonus*3}%。清除范围内敌弹。`;
  if (pilot==='raider') return `发射 ${6+Math.floor(bonus/2)} 发追踪弹，每发基础伤害 50 + 机体等级 ×4，等级加成 +${bonus*10}%。`;
  if (pilot==='ward') return `护盾为最大装甲的 ${80+bonus*5}%，持续 ${12+bonus} 秒。`;
  if (pilot==='medic') return `恢复全队 ${70+bonus*5}% 最大装甲，另加维修加成。`;
  return `大招伤害 +${bonus*10}%。`;
}

export function pilotLinkText(campaign,pilot,chassis) {
  const bonus=pilotGrowth(campaign,pilot).level-1;
  if (pilot==='engineer'&&['seraph','research'].includes(chassis)) return '电磁封锁命中后，白翼护航或方舟实验机的机体技能冷却缩短 30%。';
  if (pilot==='raider'&&chassis==='lancer') return '焰羽追猎额外发射 2 发追踪弹。装配熔炉导弹架时，弹幕伤害再提高 15%。';
  if (pilot==='ward'&&chassis==='breaker') return `岚的护盾在盾推中吸收正面伤害，反击额外击退 ${1+bonus*.25} 米${bonus?`、伤害 +${bonus*8}%`:''}。`;
  if (pilot==='sniper'&&chassis==='refractor') return `寂静裁决优先瞄准已暴露的弱点。命中后标记 ${7+bonus} 秒，折光穿针命中标记时额外造成 ${25+bonus*5}% 伤害并消耗标记。`;
  return '';
}

export const FRAME_SKILLS = {
  lancer: { name: '破晓三连射', description: '锁定射界，连续三次贯穿前方敌人；射击时可移动。', cooldown: 10, range: 28, windup: .26, duration: .85, color: '#73e7ff' },
  bulwark: { name: '山岳盾反', description: '展开2.6秒正面防线，拦弹、减轻碰撞伤害并挥剑击退；蓄势时格挡强化反击40%。背后与地面攻击需躲避。', cooldown: 14, range: 7.5, windup: .55, duration: 2.6, color: '#ffd078' },
  wisp: { name: '夜莺围猎', description: '移动中指挥浮炮，依次攻击20米内最多三个不同敌人。', cooldown: 9, range: 20, windup: .18, duration: .57, color: '#cfadff', playerOnly: true },
  seraph: { name: '白翼护航', description: '给自身及11米内未倒下的僚机展开2.6秒护盾；保留耐久更高或持续更久的护盾。', cooldown: 12, range: 11, windup: .24, duration: .64, color: '#9cf0c8', playerOnly: true },
  weissritter: { name: '奥克斯坦贯星', description: '蓄力后贯穿40米射界内的全部目标；四翼推进辅助射击。', cooldown: 12, range: 40, windup: .5, duration: 1, color: '#c6c1ff' },
  breaker: { name: '盾推破阵', description: '举盾推进，正面伤害减半。推进期间岚的护盾吸收正面伤害，收招额外击退1米。', cooldown: 13, range: 7, windup: .18, duration: .84, color: '#ff9965' },
  refractor: { name: '折光穿针', description: '优先锁定已暴露的弱点并沿锁线贯穿。命中暴露目标时，技能额外造成 25% 伤害。', cooldown: 12, range: 44, windup: .64, duration: 1.03, color: '#73f0df' },
};

export const FREIGHT_PAY = { resources: 36, armor: 2 };
export const BREAKER_BUILD = { resources: 26, armor: 2 };
export const BREAKER_UPGRADES = [
  { name: '加固盾架', resources: 12, armor: 2, benefit: '基础装甲 138 → 150' },
  { name: '推进校准', resources: 20, armor: 3, benefit: '推进 5.5 → 6.5 米 · 击退 2 → 2.5 米' },
  { name: '回路优化', resources: 28, armor: 4, benefit: '盾推冷却 13 → 11 秒' },
];
export const ARCHIVE_PAY = { resources: 39, attack: 3 };
export const WEAPON_SALVAGE_PAY = { resources: 6, attack: 1 };
export const REFINE_PRICE = 3;
export const RESEARCH_COST = { resources:24, attack:2, armor:2 };
export const RESEARCH_ROLES = {
  attack:{label:'突击',hp:110,speed:1.08,damage:1.15,armor:0,repair:0,description:'110 装甲 · 移速 +8% · 武器伤害 +15%'},
  defense:{label:'防卫',hp:145,speed:.94,damage:1,armor:.08,repair:0,description:'145 装甲 · 移速 −6% · 减伤 8%'},
  repair:{label:'支援',hp:120,speed:1,damage:1,armor:0,repair:3,description:'120 装甲 · 驾驶员维修强度 +3 · 护航护盾 +8'},
};
export const RESEARCH_WEAPONS = ['beam','missile','blade','arc'];
export const RESEARCH_SKILLS = ['lancer','bulwark','seraph'];
const DEFAULT_RESEARCH_DESIGN = {role:'attack',weapon:'beam',skill:'lancer'};

function validResearchDesign(design) {
  return record(design) && has(RESEARCH_ROLES,design.role) && RESEARCH_WEAPONS.includes(design.weapon) && RESEARCH_SKILLS.includes(design.skill);
}
export const REFRACTOR_BUILD = { resources: 29, attack: 3 };
export const REFRACTOR_UPGRADES = [
  { name: '加固镜架', resources: 12, attack: 2, benefit: '基础装甲 108 → 118' },
  { name: '长距校准', resources: 20, attack: 3, benefit: '折光穿针射程 44 → 50 米' },
  { name: '回路优化', resources: 28, attack: 4, benefit: '折光穿针冷却 12 → 10 秒' },
];
export const CRAFTED_WEAPONS = {
  rustBlade: { name:'锈镰震刃', boss:'rust', weapon:'blade', color:'#ffc779', resources:18, material:'armor', quantity:2, description:'重锈巨像的震刃技术。装配后替换首槽武器，沿用该槽等级，刃环命中附带机械震击。' },
  tidalArc: { name:'深潮放电器', boss:'tide', weapon:'arc', color:'#65dbff', resources:18, material:'attack', quantity:2, description:'海渊统领的导电回路。首槽改为链式电弧，沿用该槽等级，可与重装机甲的盾反组合。' },
  orbitalDrone: { name:'星环浮炮阵', boss:'orbit', weapon:'drone', color:'#ce9bff', resources:20, material:'attack', quantity:3, description:'轨道裁决者的多点火控。首槽改为伴飞浮炮，沿用该槽等级，适合机动和持续压制。' },
  furnaceRack: { name:'熔炉导弹架', boss:'furnace', weapon:'missile', color:'#ff8b66', resources:22, material:'attack', quantity:3, description:'熔炉暴君的热弹发射组件。首槽改为蜂群导弹，沿用该槽等级，与烬的追踪弹幕联动。' },
  sporeArc: { name:'孢核电弧器', boss:'hive', weapon:'arc', color:'#b6e996', resources:20, material:'repair', quantity:3, description:'育巢母机的能量回收回路。首槽改为链式电弧，首次命中恢复驾驶机 1 点装甲，每秒最多一次。' },
  lance: { name: '棱镜长枪', boss:'prism', weapon:'lance', color:'#73f0df', resources: 18, material: 'attack', quantity: 2, description: '替换第一格出击武器，沿用其等级。自动贯穿最多三台，射程 42 米。' },
  intercept: { name: '拦截盾', boss:'rail', slot:'shield', color:'#ff9965', resources: 16, material: 'armor', quantity: 2, description: '每 8 秒拦截一发正面敌弹。装备在副手，可与棱镜长枪同时使用。' },
};

export const BOSS_REWARDS = {
  rust:{name:'重锈巨像',weapon:'rustBlade',chassis:'bulwark'},
  tide:{name:'海渊统领',weapon:'tidalArc',chassis:'seraph'},
  orbit:{name:'轨道裁决者',weapon:'orbitalDrone',chassis:'wisp'},
  furnace:{name:'熔炉暴君',weapon:'furnaceRack',chassis:'lancer'},
  prism:{name:'折光主机',weapon:'lance',chassis:'refractor'},
  rail:{name:'断轨牵引机',weapon:'intercept',chassis:'breaker'},
  hive:{name:'育巢母机',weapon:'sporeArc',chassis:'seraph'},
};

export const MATERIALS = {
  attack: { name: '火控合金', color: '#ffc779' },
  armor: { name: '重铸钢板', color: '#9dbfff' },
  repair: { name: '纳米凝胶', color: '#94f3c0' },
};
export const BUILDINGS = {
  forge: { name: '精炼工坊', description: '每级使每枚碎片额外回收 1 资源。', maxLevel: 5 },
  infirmary: { name: '维修中心', description: '提升整支队伍的修复效率。', maxLevel: 5 },
  command: { name: '作战指挥站', description: '提升整支队伍的武器伤害。', maxLevel: 5 },
};
export const EQUIPMENT = {
  attack: { name: '火控芯片', description: '强化整支队伍的火力。', maxLevel: 8 },
  armor: { name: '复合护甲', description: '强化整支队伍的机体耐久。', maxLevel: 8 },
  repair: { name: '修复导管', description: '强化整支队伍的修复能力。', maxLevel: 8 },
};

const LIMIT = 1_000_000_000;
const STARTER_CHASSIS = ['lancer', 'bulwark', 'weissritter'];
const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value, max = LIMIT) => Number.isFinite(value) ? Math.min(max, Math.max(0, Math.floor(value))) : 0;
const amountOK = value => Number.isSafeInteger(value) && value > 0 && value <= LIMIT;
const has = (catalog, key) => typeof key === 'string' && own(catalog, key);
const uniqueKnown = (values, catalog) => [...new Set(values.filter(id => has(catalog, id)))];
const coordinate = value => typeof value === 'string' && /^-?\d+,-?\d+$/.test(value) && value.split(',').every(n => Number.isSafeInteger(+n) && Math.abs(+n) <= LIMIT);

function copyData(value) {
  try {
    return JSON.parse(JSON.stringify(value, (key, item) => {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) return undefined;
      return typeof item === 'number' && !Number.isFinite(item) ? null : item;
    }));
  } catch { return null; }
}

function validBossDrop(drop) {
  if(!record(drop)||!has(BOSS_REWARDS,drop.kind)||typeof drop.key!=='string')return false;
  const [tile,lane,kind,...extra]=drop.key.split(':');
  return !extra.length&&coordinate(tile)&&['n','e','s','w','lair'].includes(lane)&&kind===drop.kind;
}

export function bossCargoDrops(value) {
  const seen=new Set();
  return (Array.isArray(value)?value:[]).filter(drop=>validBossDrop(drop)&&!seen.has(drop.key)&&seen.add(drop.key))
    .map(({key,kind})=>({key,kind}));
}

export function recordBossVictory(c,cargo,key,kind) {
  const drop={key,kind};
  if(!validBossDrop(drop))return false;
  c.bossBlueprints ||= [];
  if(!c.bossBlueprints.includes(kind))c.bossBlueprints.push(kind);
  if(c.bossClaims?.includes(key)||cargo.bossWeapons?.some(item=>item.key===key))return false;
  (cargo.bossWeapons ||= []).push(drop);
  return true;
}

function bankBossDrops(c,cargo) {
  let credited=false;
  for(const {key,kind} of bossCargoDrops(cargo.bossWeapons)){
    c.bossClaims ||= [];
    if(c.bossClaims.includes(key))continue;
    const id=BOSS_REWARDS[kind].weapon;
    c.armaments ||= {};
    if(!c.armaments[id])c.armaments[id]={built:true,chassis:null};
    else {
      c.bossParts ||= {};
      c.bossParts[kind]=Math.min(LIMIT,(c.bossParts[kind]||0)+1);
    }
    c.bossClaims.push(key);credited=true;
  }
  if(cargo.bossWeapons)cargo.bossWeapons=[];
  return credited;
}

export function weaponBlueprint(c,id) {
  const data=CRAFTED_WEAPONS[id];
  if(!data)return false;
  if(id==='intercept')return true;
  return c.bossBlueprints?.includes(data.boss)||id==='lance'&&archiveBlueprint(c)
    ||Object.values(c.world?.tiles||{}).some(tile=>Array.isArray(tile.lairDefeats)&&tile.lairDefeats.includes(data.boss)||data.boss==='hive'&&tile.biome===6&&tile.bossKills>0);
}

export function armamentUpgradeCost(c,id) {
  const data=CRAFTED_WEAPONS[id],part=c.armaments[id],rank=part?.rank||0;
  if(!data||!part||rank>=3)return null;
  return {resources:12+rank*8,material:data.material,quantity:2+rank,parts:1+rank,boss:data.boss,rank};
}

export function upgradeArmament(c,id,rank) {
  const cost=armamentUpgradeCost(c,id);
  if(!cost||cost.rank!==rank||c.resources<cost.resources||c.materials[cost.material]<cost.quantity||(c.bossParts?.[cost.boss]||0)<cost.parts)return false;
  c.resources-=cost.resources;c.materials[cost.material]-=cost.quantity;c.bossParts[cost.boss]-=cost.parts;
  c.armaments[id].rank=rank+1;
  return true;
}

export function chassisUpgradeCost(c,id) {
  if(!has(CHASSIS,id)||!c.owned.includes(id)||['breaker','refractor'].includes(id))return null;
  const rank=c.chassisRanks?.[id]||0;
  if(rank>=3)return null;
  const material=CHASSIS[id].role==='defense'?'armor':CHASSIS[id].role==='repair'?'repair':'attack';
  return {resources:12+rank*8,material,quantity:2+rank,rank};
}

export function upgradeChassis(c,id,rank) {
  const cost=chassisUpgradeCost(c,id);
  if(!cost||cost.rank!==rank||c.resources<cost.resources||c.materials[cost.material]<cost.quantity)return false;
  c.resources-=cost.resources;c.materials[cost.material]-=cost.quantity;(c.chassisRanks ||= {})[id]=rank+1;
  return true;
}

export function normalizeCampaign(raw, legacyMeta) {
  const source = record(raw) ? raw : {};
  const recognized = source.version === 2 || ['fragments', 'owned', 'team', 'world', 'materials'].some(key => own(source, key));
  const legacy = !recognized && record(legacyMeta) ? legacyMeta : !recognized && own(source, 'credits') ? source : null;
  const fragments = { lancer: 3, bulwark: 2, wisp: 0, seraph: 0, weissritter: 0, breaker: 0, refractor: 0, research: 0 };
  for (const id of Object.keys(fragments)) if (own(source.fragments, id)) fragments[id] = count(source.fragments[id]);
  const removedStarters = Array.isArray(source.removedStarters) ? source.removedStarters : [];
  const owned = uniqueKnown([...STARTER_CHASSIS.filter(id => !removedStarters.includes(id)),
    ...(Array.isArray(source.owned) ? source.owned : [])], CHASSIS);
  if (!owned.length) owned.push('weissritter');
  const storedRemovedStarters = STARTER_CHASSIS.filter(id => !owned.includes(id));
  const pilots = uniqueKnown(['ace', ...(Array.isArray(source.pilots) ? source.pilots : [])], PILOTS);
  const team = [null, null, null], usedPilots = new Set(), usedChassis = new Set();
  for (let slot = 0; slot < team.length; slot++) {
    const crew = source.team?.[slot];
    if (!record(crew) || !pilots.includes(crew.pilot) || !owned.includes(crew.chassis) || usedPilots.has(crew.pilot) || usedChassis.has(crew.chassis)) continue;
    team[slot] = { pilot: crew.pilot, chassis: crew.chassis };
    usedPilots.add(crew.pilot); usedChassis.add(crew.chassis);
  }
  if (!team[0]) {
    const occupied = team.findIndex(Boolean);
    if (occupied > 0) { team[0] = team[occupied]; team[occupied] = null; }
    else team[0] = { pilot: 'ace', chassis: recognized && owned.includes('lancer') ? 'lancer' : owned.includes('weissritter') ? 'weissritter' : owned[0] };
  }
  const tiles = {};
  if (record(source.world?.tiles)) for (const [key, tile] of Object.entries(source.world.tiles)) {
    if (!coordinate(key) || !record(tile)) continue;
    const copy = copyData(tile);
    if (record(copy)) tiles[key] = copy;
  }
  const freight = source.freight || {};
  const delivered = freight.delivered === true;
  const archive = source.archive || {};
  const research = source.research || {};
  const rescue = ['accepted','carrying','rescued'].includes(research.rescue) ? research.rescue : 'available';
  const armaments = Object.fromEntries(Object.keys(CRAFTED_WEAPONS).flatMap(id=>{
    const part=source.armaments?.[id];
    return part?.built===true ? [[id,{built:true,chassis:owned.includes(part.chassis)?part.chassis:null,...(part.rank?{rank:count(part.rank,3)}:{})}]] : [];
  }));
  const primaryMounts=new Set();
  for(const [id,part] of Object.entries(armaments))if(part.chassis&&CRAFTED_WEAPONS[id].slot!=='shield'){
    if(primaryMounts.has(part.chassis))part.chassis=null;
    else primaryMounts.add(part.chassis);
  }
  return {
    version: 2,
    fragments,
    resources: own(source, 'resources') ? count(source.resources) : legacy ? count(legacy.credits) : 12,
    materials: Object.fromEntries(Object.keys(MATERIALS).map(id => [id, count(source.materials?.[id])])),
    owned, pilots, team,
    pilotXP:Object.fromEntries(pilots.filter(pilot=>own(source.pilotXP,pilot)).map(pilot=>[pilot,pilotGrowth(source,pilot).xp])),
    ...(storedRemovedStarters.length ? {removedStarters:storedRemovedStarters} : {}),
    buildings: Object.fromEntries(Object.entries(BUILDINGS).map(([id, data]) => [id, count(source.buildings?.[id], data.maxLevel)])),
    equipment: Object.fromEntries(Object.entries(EQUIPMENT).map(([id, data]) => [id, count(source.equipment?.[id], data.maxLevel)])),
    world: { tiles, current: coordinate(source.world?.current) ? source.world.current : '0,0' },
    freight: {
      accepted: freight.accepted === true || freight.uploaded === true || typeof freight.active === 'string' || !!freight.report,
      support: freight.support === 'repair' ? 'repair' : 'scan',
      entrance: freight.entrance === 'service' ? 'service' : 'main',
      uploaded: freight.uploaded === true,
      blueprint: freight.blueprint === true,
      delivered,
      core: delivered ? count(freight.core, 1) : 0,
      upgrade: owned.includes('breaker') ? count(freight.upgrade, BREAKER_UPGRADES.length) : 0,
      active: typeof freight.active === 'string' ? freight.active : null,
      report: record(freight.report) ? copyData(freight.report) : null,
    },
    archive: { accepted: archive.accepted === true, calibrated: archive.calibrated === true,
      upgrade: owned.includes('refractor') ? count(archive.upgrade, REFRACTOR_UPGRADES.length) : 0 },
    research:{rescue,sector:own(tiles,research.sector)&&tiles[research.sector].biome===4 ? research.sector : null,
      design:validResearchDesign(research.design)?{role:research.design.role,weapon:research.design.weapon,skill:research.design.skill}:{...DEFAULT_RESEARCH_DESIGN}},
    armaments,
    chassisRanks:Object.fromEntries(owned.filter(id=>!['breaker','refractor'].includes(id)).map(id=>[id,count(source.chassisRanks?.[id],3)])),
    bossBlueprints:uniqueKnown(Array.isArray(source.bossBlueprints)?source.bossBlueprints:[],BOSS_REWARDS),
    bossParts:Object.fromEntries(Object.keys(BOSS_REWARDS).map(id=>[id,count(source.bossParts?.[id])])),
    bossClaims:[...new Set((Array.isArray(source.bossClaims)?source.bossClaims:[]).filter(key=>validBossDrop({key,kind:typeof key==='string'?key.split(':').at(-1):''})))],
    progress: record(source.progress) ? copyData(source.progress) : null,
    ...(source.endingSeen === true ? { endingSeen: true } : {}),
    stats: { sorties: count(source.stats?.sorties), bosses: count(source.stats?.bosses) },
  };
}

export function createCampaign(raw, legacyMeta) { return normalizeCampaign(raw, legacyMeta); }
export function assemblyCost(campaignOrId, id) { const key = id ?? campaignOrId; return has(CHASSIS, key) ? CHASSIS[key].fragmentCost ?? Infinity : Infinity; }
export function buildingCost(c, id) { return has(BUILDINGS, id) ? 10 + count(c?.buildings?.[id], 5) * 12 : Infinity; }
export function equipmentCost(c, id) { return has(EQUIPMENT, id) ? 3 + count(c?.equipment?.[id], 8) * 2 : Infinity; }
export function recycleRate(c) { return 3 + count(c?.buildings?.forge, 5); }

export function assemble(c, id) {
  const cost = assemblyCost(id);
  if (!Number.isFinite(cost) || c.owned.includes(id) || c.fragments[id] < cost) return false;
  c.fragments[id] -= cost;
  c.owned.push(id);
  if (c.removedStarters?.includes(id)) {
    c.removedStarters = c.removedStarters.filter(removed => removed !== id);
    if (!c.removedStarters.length) delete c.removedStarters;
  }
  return true;
}

export function chassisDismantleQuote(c, id) {
  if (!has(CHASSIS,id) || !c.owned.includes(id) || c.team.some(crew => crew?.chassis === id)) return null;
  const genericRank=c.chassisRanks?.[id]||0;
  const refundResources=[12,20,28].slice(0,genericRank).reduce((sum,n)=>sum+n,0)/2;
  const refundMaterial=Math.floor([2,3,4].slice(0,genericRank).reduce((sum,n)=>sum+n,0)/2);
  if(id==='research')return {resources:RESEARCH_COST.resources/2+refundResources,material:'attack',quantity:RESEARCH_COST.attack/2+refundMaterial,rank:genericRank,
    armor:RESEARCH_COST.armor/2, fits:c.resources<=LIMIT-RESEARCH_COST.resources/2-refundResources&&c.materials.attack<=LIMIT-RESEARCH_COST.attack/2-refundMaterial&&c.materials.armor<LIMIT};
  const material = CHASSIS[id].role === 'attack' ? 'attack' : 'armor';
  const breaker = id === 'breaker', refractor = id === 'refractor';
  const rank = breaker ? c.freight.upgrade : refractor ? c.archive.upgrade : genericRank;
  let resources, quantity;
  if (breaker || refractor) {
    const costs = breaker ? [BREAKER_BUILD, ...BREAKER_UPGRADES.slice(0,rank)]
      : [REFRACTOR_BUILD, ...REFRACTOR_UPGRADES.slice(0,rank)];
    resources = Math.floor(costs.reduce((total,cost) => total+cost.resources,0)/2);
    quantity = Math.floor(costs.reduce((total,cost) => total+cost[material],0)/2);
  } else {
    const fragments = assemblyCost(id);
    resources = Math.floor(fragments*.75)+refundResources;
    quantity = (fragments < 12 ? 1 : 2)+(CHASSIS[id].role==='repair'?0:refundMaterial);
  }
  const repair=CHASSIS[id].role==='repair'?refundMaterial:0;
  return {
    resources, material, quantity, rank,...(repair?{repair}:{}),core:breaker && c.freight.delivered && !c.freight.core,
    fits:c.resources+resources<=LIMIT && c.materials[material]+quantity<=LIMIT && c.materials.repair+repair<=LIMIT,
  };
}

export function dismantleChassis(c, id) {
  const quote = chassisDismantleQuote(c,id);
  if (!quote?.fits) return null;
  const owned = c.owned.filter(chassis => chassis !== id);
  const removedStarters = STARTER_CHASSIS.filter(chassis => !owned.includes(chassis));
  const {resources,material,quantity,core} = quote;
  const armaments = Object.fromEntries(Object.entries(c.armaments).map(([weapon,part]) =>
    [weapon,part.chassis===id ? {...part,chassis:null} : part]));
  return {
    ...c, owned, armaments,chassisRanks:{...c.chassisRanks,[id]:0},
    ...(removedStarters.length ? {removedStarters} : {}),
    resources:c.resources+resources,
    materials:{...c.materials,[material]:c.materials[material]+quantity,
      ...(quote.armor?{armor:c.materials.armor+quote.armor}:{}),
      ...(quote.repair?{repair:c.materials.repair+quote.repair}:{})},
    ...(id === 'breaker' ? {freight:{...c.freight,upgrade:0,core:core ? 1 : c.freight.core}} : {}),
    ...(id === 'refractor' ? {archive:{...c.archive,upgrade:0}} : {}),
  };
}

export function freightSector(c) {
  return Object.entries(c.world.tiles).find(([, tile]) =>
    tile.visited && tile.biome === 5 && tile.bossKills > 0)?.[0];
}

export function archiveSector(c) {
  const candidates = Object.entries(c.world.tiles).filter(([,tile])=>tile.visited&&tile.biome===4);
  return (candidates.find(([,tile])=>tile.bossKills>0) || candidates[0])?.[0];
}

export function scientistSector(c) {
  return c.research.sector || Object.entries(c.world.tiles).find(([,tile])=>tile.visited&&tile.biome===4&&tile.bossKills>0)?.[0];
}

export function acceptScientist(c) {
  const sector=scientistSector(c);
  if(!sector||c.research.rescue!=='available')return false;
  c.research={...c.research,rescue:'accepted',sector};
  return true;
}

export function researchDesign(c,design) {
  if(c.research.rescue!=='rescued'||!validResearchDesign(design))return null;
  const owned=c.owned.includes('research');
  const {resources,attack,armor}=RESEARCH_COST;
  if(!owned&&(c.resources<resources||c.materials.attack<attack||c.materials.armor<armor))return null;
  return {...c, research:{...c.research,design:{role:design.role,weapon:design.weapon,skill:design.skill}},
    ...(owned?{}:{resources:c.resources-resources,materials:{...c.materials,attack:c.materials.attack-attack,armor:c.materials.armor-armor},owned:[...c.owned,'research']})};
}

export function frameSkillKey(c,chassis) {
  return chassis==='research' ? c.research.design.skill : chassis;
}

export function chassisWeapon(c,chassis) {
  return chassis==='research' ? c.research.design.weapon : CHASSIS[chassis].weapon;
}

export function archiveBlueprint(c) {
  return Object.values(c.world.tiles).some(tile=>tile.visited&&tile.biome===4
    && (tile.bossKills>0 || Array.isArray(tile.lairDefeats)&&tile.lairDefeats.includes('prism')));
}

export function calibrateArchive(c) {
  if (c.archive.calibrated) return false;
  c.resources = Math.min(LIMIT,c.resources+ARCHIVE_PAY.resources);
  c.materials.attack = Math.min(LIMIT,c.materials.attack+ARCHIVE_PAY.attack);
  c.archive.calibrated = true;
  return true;
}

export function creditWeaponSalvage(c) {
  c.resources = Math.min(LIMIT, c.resources + WEAPON_SALVAGE_PAY.resources);
  c.materials.attack = Math.min(LIMIT, c.materials.attack + WEAPON_SALVAGE_PAY.attack);
}

export function refractorWork(c, rank) {
  if (!c.owned.includes('refractor')) return rank===null && c.buildings.forge>=1
    && archiveBlueprint(c) && c.archive.calibrated ? REFRACTOR_BUILD : null;
  return rank===c.archive.upgrade ? REFRACTOR_UPGRADES[rank] || null : null;
}

export function buildOrUpgradeRefractor(c, rank) {
  const cost=refractorWork(c,rank);
  if (!cost || c.resources<cost.resources || c.materials.attack<cost.attack) return false;
  c.resources-=cost.resources;
  c.materials.attack-=cost.attack;
  if (rank===null) c.owned.push('refractor');
  else c.archive.upgrade++;
  return true;
}

export function craftWeapon(c,id) {
  if (!has(CRAFTED_WEAPONS,id) || c.armaments[id] || c.buildings.forge<1 || !weaponBlueprint(c,id))return false;
  const {resources,material,quantity}=CRAFTED_WEAPONS[id];
  if (c.resources<resources||c.materials[material]<quantity)return false;
  c.resources-=resources;
  c.materials[material]-=quantity;
  c.armaments[id]={built:true,chassis:null};
  return true;
}

export function mountWeapon(c,id,chassis) {
  if (!has(CRAFTED_WEAPONS,id) || !c.armaments[id] || chassis!==null&&!c.owned.includes(chassis))return false;
  const primary=CRAFTED_WEAPONS[id].slot!=='shield';
  if(primary&&chassis)for(const [other,part] of Object.entries(c.armaments))if(other!==id&&part.chassis===chassis&&CRAFTED_WEAPONS[other].slot!=='shield')part.chassis=null;
  c.armaments[id].chassis=chassis;
  return true;
}

export function mountedWeapon(c,id,chassis) {
  return !!chassis && c?.armaments?.[id]?.chassis===chassis;
}

export function sortieWeapon(c,chassis,weapon,slot=0) {
  const mounted=slot===0?Object.entries(c.armaments||{}).find(([id,part])=>part.chassis===chassis&&CRAFTED_WEAPONS[id].weapon):null;
  if(mounted)return {...weapon,id:CRAFTED_WEAPONS[mounted[0]].weapon,...(mounted[0]!=='lance'||mounted[1].rank?{armamentId:mounted[0],tuning:mounted[1].rank||0}:{})};
  return slot===0&&chassis==='research'?{...weapon,id:chassisWeapon(c,chassis)}:weapon;
}

export function sortieLoadout(c,chassis,weapons) {
  const equipped=weapons.map((weapon,slot)=>sortieWeapon(c,chassis,weapon,slot));
  if(equipped.length>1){
    const first=equipped[0].id;
    const duplicate=equipped.findIndex((weapon,slot)=>slot>0&&weapon.id===first);
    if(duplicate>0)equipped[duplicate]={...equipped[duplicate],id:weapons[0].id};
  }
  return equipped;
}

export function acceptFreight(c, support, entrance) {
  if (!freightSector(c) || c.freight.delivered || c.freight.active
    || !['scan', 'repair'].includes(support) || !['main', 'service'].includes(entrance)) return false;
  Object.assign(c.freight, { accepted: true, support, entrance });
  return true;
}

export function creditFreightUpload(c) {
  if (c.freight.uploaded) return false;
  c.resources = Math.min(LIMIT, c.resources + FREIGHT_PAY.resources);
  c.materials.armor = Math.min(LIMIT, c.materials.armor + FREIGHT_PAY.armor);
  c.freight.uploaded = true;
  return true;
}

export function breakerWork(c, expectedRank) {
  if (!c.owned.includes('breaker')) {
    if (c.buildings.forge < 1 || !c.freight.blueprint || !c.freight.core) return null;
    return expectedRank == null ? BREAKER_BUILD : null;
  }
  return expectedRank === c.freight.upgrade ? BREAKER_UPGRADES[expectedRank] || null : null;
}

export function buildOrUpgradeBreaker(c, expectedRank) {
  const cost = breakerWork(c, expectedRank);
  if (!cost || c.resources < cost.resources || c.materials.armor < cost.armor) return false;
  c.resources -= cost.resources;
  c.materials.armor -= cost.armor;
  if (expectedRank == null) {
    c.freight.core = 0;
    c.owned.push('breaker');
  } else c.freight.upgrade++;
  return true;
}

export function recommendFragmentRecycle(c, shortage) {
  const rate = recycleRate(c);
  const owned = new Set(c.owned);
  const ids = Object.keys(CHASSIS).filter(id => Number.isFinite(assemblyCost(id)));
  ids.sort((a, b) => Number(owned.has(b)) - Number(owned.has(a)));
  let needed = Math.min(Math.ceil(shortage / rate), Math.floor((LIMIT - c.resources) / rate));
  const recommendation = new Map();
  for (const id of ids) {
    if (needed <= 0) break;
    const reserve = owned.has(id) ? 0 : assemblyCost(id);
    const amount = Math.min(needed, Math.max(0, c.fragments[id] - reserve));
    if (amount > 0) {
      recommendation.set(id, amount);
      needed -= amount;
    }
  }
  return recommendation;
}

export function recycle(c, id, amount = 1) {
  if (!Number.isFinite(assemblyCost(id)) || !amountOK(amount) || c.fragments[id] < amount) return false;
  const proceeds = amount * recycleRate(c);
  if (c.resources + proceeds > LIMIT) return false;
  c.fragments[id] -= amount; c.resources += proceeds; return true;
}

export function refine(c, type, amount = 1) {
  if (!has(MATERIALS, type) || !amountOK(amount) || c.resources < amount * REFINE_PRICE || c.materials[type] + amount > LIMIT) return false;
  c.resources -= amount * REFINE_PRICE; c.materials[type] += amount; return true;
}

export function upgradeBuilding(c, id) {
  if (!has(BUILDINGS, id) || c.buildings[id] >= BUILDINGS[id].maxLevel || c.resources < buildingCost(c, id)) return false;
  c.resources -= buildingCost(c, id); c.buildings[id]++; return true;
}

export function upgradeEquipment(c, id) {
  if (!has(EQUIPMENT, id) || c.equipment[id] >= EQUIPMENT[id].maxLevel || c.materials[id] < equipmentCost(c, id)) return false;
  c.materials[id] -= equipmentCost(c, id); c.equipment[id]++; return true;
}

export function assignCrew(c, slot, pilot, chassis) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 2) return false;
  if (pilot == null && chassis == null) {
    if (slot === 0) return false;
    c.team[slot] = null; return true;
  }
  if (!c.pilots.includes(pilot) || !c.owned.includes(chassis)) return false;
  const next = c.team.map(crew => crew ? { ...crew } : null), previous = next[slot];
  // Pilot and chassis are independent assignments; swap each occupied choice separately.
  for (let i = 0; i < next.length; i++) {
    if (i === slot || !next[i]) continue;
    if (next[i].pilot === pilot) next[i].pilot = previous?.pilot;
    if (next[i].chassis === chassis) next[i].chassis = previous?.chassis;
    if (!next[i].pilot || !next[i].chassis) next[i] = null;
  }
  next[slot] = { pilot, chassis };
  if (!next[0]) return false;
  const crews = next.filter(Boolean);
  if (new Set(crews.map(crew => crew.pilot)).size !== crews.length || new Set(crews.map(crew => crew.chassis)).size !== crews.length) return false;
  c.team = next; return true;
}

export function bankCargo(c, cargo) {
  if (!record(cargo)) return false;
  let changed = false;
  for (const id of Object.keys(CHASSIS)) {
    const quantity = count(cargo.fragments?.[id]);
    if (quantity) { c.fragments[id] = Math.min(LIMIT, c.fragments[id] + quantity); changed = true; }
  }
  if (Array.isArray(cargo.rescued)) for (const pilot of uniqueKnown(cargo.rescued, PILOTS)) {
    if (!c.pilots.includes(pilot)) { c.pilots.push(pilot); changed = true; }
  }
  changed=bankBossDrops(c,cargo)||changed;
  cargo.fragments = {}; cargo.rescued = [];
  return changed;
}
