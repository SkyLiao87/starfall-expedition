import {encounterPhase,encounterFormation} from './encounter-schedule.mjs';
import {difficultyAt} from './difficulty.mjs?v=expedition-flow-1';
import { BOSS_REWARDS, CRAFTED_WEAPONS, bossCargoDrops, recordBossVictory, CHASSIS, PILOTS, FRAME_SKILLS, RESEARCH_ROLES, scientistSector, chassisWeapon, frameSkillKey, pilotGrowth, gainPilotXP, bankCargo, createCampaign, freightSector, creditFreightUpload, archiveBlueprint, calibrateArchive, WEAPON_SALVAGE_PAY, creditWeaponSalvage, mountedWeapon, sortieWeapon, sortieLoadout } from './campaign.mjs?v=expedition-flow-1';
import {LAIRS,NATIVE_ENEMIES,NATIVE_BY_ID,REGIONAL_ELITES,lairFor,sectorBiome,sectorBuildings} from './sectors.mjs?v=expedition-flow-1';
import {DEFEAT_PROFILES,NATIVE_DEFEAT_LOOK} from './defeat-feedback.mjs';

const DUAL_BOSS_RECOVERY = .72;
const DUO_FOLLOW_RECOVERY = .94;
const ARCHIVE_OPENING_RECOVERY = 1.30;
const FREIGHT_OPENING_RECOVERY = 1.44;
const OPENING_FOLLOW_RECOVERY = 1.38;
const TACTICAL_COUNTER = 1.16;
const TACTICAL_RELAY_COUNTER = 1.28;
const SOLO_COUNTER = 1.34;
const SOLO_BASIC_COUNTER = 1.10;
const BOSS_STRIKE_RADIUS = 3.35;
const DUO_ULTIMATE_COUNTER = 1.68;
const SOLO_ULTIMATE_COUNTER = 1.82;
const SOLO_FAULT_RANGE = 18.8;
const SOLO_RESET_AIM = .24;
const POST_ULTIMATE_TURNS = 6;
const DUO_FOLLOW_COUNTER = 1.36;
const SOLO_FOLLOW_COUNTER = 1.48;
const PHASE_PREP = .55;
const RELAY_SETTLE = {refraction:.42,scan:.36,lens:.50,ram:.45,clamp:.40,railSlam:.54,overdrive:.52,
  sweep:.38,orbitCross:.30,eclipse:.50,rustWave:.48,slag:.42,fault:.53,bossStrike:.28,bossShot:.22};
export const RAIL_BUMPER = 4.5;
export const RAIL_RUSH_DURATION = .53;
const RAIL_CRASH_RECOVERY = 1.8;
const ORBIT_SWEEP_SPACING = .43;
const PRISM_BEAM_OFFSET = 5;
const PRISM_BEAM_WIDTH = 3.6;
const PRISM_COUNTER_WINDOW = 2.8;
const LINE_HIT_PADDING = .6;
const BOSS_TAKEOVER_DELAY = 1.35;
const ARCHIVE_ULTIMATE_TAKEOVER = 1.90;
const FREIGHT_ULTIMATE_TAKEOVER = 2.10;
const BOSS_COUNTER_DAMAGE = 1.18;
const GROUND_WAVE_DURATION = .90;
const BREAKER_PUSH_TIME = .42;
const FREIGHT_ENTRANCE = { x: 8, z: 26 };
const INTERCEPT_COOLDOWN = 8;
export const FREIGHT_RAILS = [{ z: 17, offset: 0 }, { z: 4, offset: 2.6 }];
export const ULTIMATE_WINDUP = 1.3;

export const STAGES = [
  { name: '铁锈荒原', subtitle: '锈铁巨像守卫着四方航路', color: '#f3b86c' },
  { name: '深蓝遗迹', subtitle: '潜入海沟，探索失落的机甲工厂', color: '#67dcf5' },
  { name: '星环残骸', subtitle: '穿过破碎轨道，搜寻漂流驾驶员', color: '#b5a0ff' },
  { name: '零号熔炉', subtitle: '熔岩深处仍在铸造新的战争机器', color: '#ff765f' },
  ...LAIRS,
];

export const WEAPONS = {
  beam: { name: '脉冲光束', description: '自动锁定最近敌人。高等级光束可穿透更多目标。', color: '#8cecff', maxLevel: 10 },
  lance: { name: '棱镜长枪', description: '42 米射程，自动贯穿最多三台机体。装备于第一格，沿用原武器等级。', color: '#70ebd6', maxLevel: 10, crafted: true },
  missile: { name: '蜂群导弹', description: '追踪弹在命中时爆炸，对成群敌人有效。', color: '#ffb36b', maxLevel: 10 },
  blade: { name: '回旋刃环', description: '周期性斩击周围敌人，为近身突围打开缺口。', color: '#e5eaff', maxLevel: 10 },
  drone: { name: '伴飞浮炮', description: '高速发射追击弹，升级后增加同时射击数量。', color: '#79f7ba', maxLevel: 10 },
  arc: { name: '链式电弧', description: '电流在相邻目标之间跳跃，敌人越密集越有效。', color: '#c6a1ff', maxLevel: 10 },
  nova: { name: '超新星阵列', description: '光束与导弹的融合。贯穿射线协同追踪爆裂弹，导弹命中时引发范围爆炸。', color: '#ffe290', maxLevel: 10, fused: true },
  storm: { name: '雷暴剑阵', description: '刃环与电弧的融合。大范围斩击同时引发连锁雷击。', color: '#dbb6ff', maxLevel: 10, fused: true },
};

const WEAPON_STATS = {
  beam: level => ({ damage: 17 + level * 6, interval: .98 - level * .03, targets: 1 + Math.floor(level / 3) }),
  lance: level => ({ damage: 31 + level * 8, interval: 1.68 - level * .042, targets: 3 }),
  missile: level => ({ damage: 28 + level * 10, interval: 1.9 - level * .065, shots: level >= 6 ? 2 : 1, radius: 3.4 + level * .18 }),
  blade: level => ({ damage: 18 + level * 7, interval: 1.35 - level * .045, radius: 4.3 + level * .2 }),
  drone: level => ({ damage: 11 + level * 4.4, interval: .68 - level * .023, shots: droneCount(level) }),
  arc: level => ({ damage: 17 + level * 5.5, interval: 1.4 - level * .035, targets: 2 + Math.ceil(level / 2) }),
  nova: level => ({ damage: 64 + level * 15, interval: .85, targets: 20, secondaryDamage: 45 + level * 10 }),
  storm: level => ({ damage: 50 + level * 14, interval: 1.1, radius: 7 + level * .15, secondaryDamage: 38 + level * 8 }),
};
export const weaponBaseStats = (id, level) => WEAPON_STATS[id](level);

export const MODS = {
  power: { name: '过载反应堆', description: '全部武器伤害 +12%。', maxLevel: 10 },
  cooling: { name: '液冷回路', description: '全部武器攻击间隔缩短 5%。', maxLevel: 10 },
  stride: { name: '矢量足部', description: '移动速度 +6%，冲刺恢复更快。', maxLevel: 10 },
  magnet: { name: '磁吸天线', description: '经验与废料吸附范围 +1.25 米。', maxLevel: 10 },
  plating: { name: '复合装甲', description: '受到的伤害降低 5%。', maxLevel: 10 },
  vitality: { name: '备用机心', description: '最大耐久 +12%，立即恢复新增耐久。', maxLevel: 10 },
};

export const ITEMS = {
  life: { name: '生命宝珠', description: '武器伤害 +30%；命中消耗少量耐久，每秒最多消耗 1.6。', maxStacks: 3 },
  leech: { name: '修复纳米群', description: '每次击杀恢复 0.6 耐久。', maxStacks: 5 },
  magnet: { name: '广域磁铁', description: '拾取范围 +2 米。', maxStacks: 4 },
  reactor: { name: '不稳定电池', description: '终极技充能速度 +25%。', maxStacks: 4 },
  salvage: { name: '碎片探测器', description: '普通敌人的额外机甲碎片掉落概率提高 25%。', maxStacks: 4 },
  shield: { name: '应急护盾', description: '每 18 秒抵挡一次伤害；重复获得可缩短恢复时间。', maxStacks: 4 },
  thruster: { name: '轻量推进器', description: '移动速度 +8%。', maxStacks: 4 },
  repair: { name: '维修储液', description: '立即恢复 40% 最大耐久。', maxStacks: 99 },
};

export const FUSIONS = [
  { id: 'nova', ingredients: ['beam', 'missile'], name: '超新星阵列', description: '8级光束 + 8级导弹；贯穿射线与追踪爆裂弹协同打击，合为一槽。' },
  { id: 'storm', ingredients: ['blade', 'arc'], name: '雷暴剑阵', description: '8级刃环 + 8级电弧；合为一槽。' },
];

const DIRECTIONS = {
  n: { x: 0, z: -1, opposite: 's', name: '北' },
  e: { x: 1, z: 0, opposite: 'w', name: '东' },
  s: { x: 0, z: 1, opposite: 'n', name: '南' },
  w: { x: -1, z: 0, opposite: 'e', name: '西' },
};
const BOSSES = {
  rust: { name: '轰鸣·重锈巨像', radius: 5.2, hp: 5000, fragment: 'bulwark',color:'#ffb36b' },
  tide: { name: '深潮·海渊统领', radius: 4.8, hp: 4600, fragment: 'seraph',color:'#65dbff' },
  orbit: { name: '天穹·轨道裁决者', radius: 5.5, hp: 5400, fragment: 'wisp',color:'#ce9bff' },
  furnace: { name: '烬王·熔炉暴君', radius: 6, hp: 5800, fragment: 'lancer',color:'#ff6b4f' },
  ...Object.fromEntries(LAIRS.map(lair=>[lair.kind,{...lair,name:lair.boss}])),
};
const GUARDIAN_KINDS = Object.keys(BOSSES).slice(0, 4);
const guardianKind = (biome, direction) => GUARDIAN_KINDS[(biome + Object.keys(DIRECTIONS).indexOf(direction)) % 4];
export function fragmentGuardianDirection(biome, chassis) {
  if (biome < 0 || biome >= GUARDIAN_KINDS.length) return null;
  return Object.keys(DIRECTIONS).find(dir => BOSSES[guardianKind(biome, dir)]?.fragment === chassis) || null;
}
// Double the walkable area, preserving weapon ranges and combat distances.
export const MAP_SCALE = Math.SQRT2;
export const MAP_HALF = 47 * MAP_SCALE;
const TAU = Math.PI * 2;
export const MINE_FUSE = .92;
export const MINE_BLAST_RADIUS = 4.2;
export const BARRAGE_GAP = 1.5 * TAU / 24;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const known = (catalog, key) => typeof key === 'string' && Object.hasOwn(catalog, key);
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const id = s => ++s.nextId;
const random = s => {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
};
const notice = (s, text, duration = 4) => { s.notice = text; s.noticeUntil = s.time + duration; };

export function heightAt(x, z, stage = 0) {
  if(lairFor(stage))return Math.sin(x*.095+z*.04)*Math.cos(z*.11)*[.06,.12,.22][stage-4];
  if (stage === 3) return Math.sin(x * 0.08) * Math.cos(z * 0.08) * 0.25;
  const scale = stage === 2 ? 0.65 : stage === 1 ? 0.42 : 0.55;
  return (Math.sin(x * 0.1) * Math.cos(z * 0.08) + Math.sin(z * 0.18 + x * 0.07) * 0.35) * scale;
}

export function stats(s, actor = s.player) {
  const p = s.player, m = p.mods, items = p.items;
  const research = actor.chassis === 'research' ? RESEARCH_ROLES[s.campaign.research.design.role] : null;
  const chassis = research || CHASSIS[actor.chassis] || CHASSIS.lancer;
  const equipment = s.campaign?.equipment || {}, buildings = s.campaign?.buildings || {};
  const main = actor === p, role = PILOTS[actor.pilot]?.role || 'attack';
  const pilotDamage = actor.pilot === 'sniper' ? 1.35 : role === 'attack' ? 1.2 : role === 'repair' ? 0.82 : 0.95;
  return {
    damage: (1+(s.campaign.chassisRanks?.[actor.chassis]||0)*.04) * (1 + (s.meta.reactor || 0) * 0.06 + (equipment.attack || 0) * 0.1) * (1 + (m.power || 0) * (main ? 0.12 : 0.09)) * (1 + (main ? items.life || 0 : 0) * 0.3) * (1 + p.evolution * 0.2) * pilotDamage * (research?.damage ?? 1) * (1 + (buildings.command || 0) * 0.06) * (main ? 1 : 1.25),
    cooldown: Math.max(0.4, (1 - (m.cooling || 0) * 0.05) * (actor.pilot === 'ace' ? 0.9 : 1)),
    speed: 7.2 * chassis.speed * (1 + (m.stride || 0) * 0.06 + (items.thruster || 0) * 0.08) * (s.stage === 1 ? 0.89 : 1),
    pickupRange: 5.2 + (m.magnet || 0) * 1.25 + (items.magnet || 0) * 2,
    armor: Math.min(0.68, (m.plating || 0) * 0.05 + (equipment.armor || 0) * 0.035 + (role === 'defense' ? 0.16 : 0) + (research?.armor || 0)),
    maxHp: Math.round((chassis.hp + (s.campaign.chassisRanks?.[actor.chassis]||0)*8 + (actor.chassis === 'breaker' && s.campaign.freight?.upgrade >= 1 ? 12 : 0)
      + (actor.chassis === 'refractor' && s.campaign.archive?.upgrade >= 1 ? 10 : 0)) * (1 + (s.meta.hull || 0) * 0.08 + (equipment.armor || 0) * 0.08) * (1 + (m.vitality || 0) * (main ? 0.12 : 0.08))),
    repair: 4 + (research?.repair || 0) + (equipment.repair || 0) * 2 + (buildings.infirmary || 0) * 1.5,
  };
}

function experienceNeeded(level) {
  return level <= 12 ? 12 + (level - 1) * 3 : Math.round(45 + Math.pow(level - 12, 1.8) * 7);
}

function weaponSalvageChoice(id) {
  if (!known(WEAPONS, id) || WEAPONS[id].crafted) return null;
  return {
    id, kind: 'salvage', name: `回收备用${WEAPONS[id].name}`,
    description: `满级后收取备用武器。获得 ${WEAPON_SALVAGE_PAY.resources} 建造资源和 ${WEAPON_SALVAGE_PAY.attack} 火控合金，当前武器继续使用。`,
    rarity: 'common',
  };
}

function copyPendingChoice(value) {
  if (!value || !['upgrade', 'loot'].includes(value.mode) || !Array.isArray(value.choices)) return null;
  const choices = value.choices.flatMap(c => {
    if (!c) return [];
    if (value.mode === 'upgrade' && c.kind === 'salvage') {
      const salvage = weaponSalvageChoice(c.id);
      return salvage ? [salvage] : [];
    }
    const valid = value.mode === 'loot' ? c.kind === 'item' && known(ITEMS, c.id)
      : c.kind === 'weapon' && known(WEAPONS, c.id) && !WEAPONS[c.id].crafted
        || c.kind === 'mod' && known(MODS, c.id) || c.kind === 'supply' && c.id === 'repair';
    if (!valid) return [];
    return [{ ...c, ...('amount' in c ? { amount: clamp(Math.floor(finite(c.amount, 1)), 1, 2) } : {}) }];
  }).slice(0, 3);
  return choices.length ? { mode: value.mode, choices } : null;
}

export function createGame({ seed = 1, meta = {}, chassis = 'lancer', campaign, encounterMode = 'classic', encounterReview = false } = {}) {
  if (!known(CHASSIS, chassis)) chassis = 'lancer';
  if (!campaign) {
    campaign = createCampaign();
    campaign.team[0] = { pilot: 'ace', chassis };
    if (!campaign.owned.includes(chassis)) campaign.owned.push(chassis);
  }
  campaign.world ||= { tiles: {}, current: '0,0' };
  campaign.world.tiles ||= {};
  const saved = campaign.progress || {};
  const level = clamp(Math.floor(finite(saved.level, 1) || 1), 1, 10000);
  const s = {
    encounterMode: encounterMode === 'grouped' ? 'grouped' : 'classic',
    ...(encounterReview ? {encounterReview:{growthIndex:0,prompts:0,confirmations:0,damage:0,hits:0,peak:0}} : {}),
    mode: 'playing', time: Math.max(0, finite(saved.time)), stageTime: 0, stage: 0, chassis, campaign,
    rng: (saved.rng === undefined ? Number(seed) || 1 : finite(saved.rng, 1)) >>> 0, nextId: 0,
    meta: Object.fromEntries(['hull', 'reactor', 'salvage'].map(k => [k, clamp(Math.floor(Number(meta[k]) || 0), 0, 3)])),
    player: {
      id: 0, x: 0, z: 9, y: 0, vy: 0, yaw: 0, hp: 120, maxHp: 120, energy: clamp(finite(saved.energy), 0, 100),
      level, xp: Math.max(0, finite(saved.xp)), xpNext: experienceNeeded(level), scrap: Math.max(0, finite(saved.scrap)), kills: Math.max(0, finite(saved.kills)), evolution: level >= 12 ? 2 : level >= 5 ? 1 : 0,
      dashCooldown: 0, invulnerable: 1.5, dashTime: 0, dashX: 0, dashZ: 1,
      weapons: Array.isArray(saved.weapons) ? saved.weapons.filter((w, i, all) => w && known(WEAPONS, w.id) && !WEAPONS[w.id].crafted && all.findIndex(other => other?.id === w.id) === i).slice(0, 3).map(w => ({ id: w.id, level: clamp(Math.floor(finite(w.level, 1) || 1), 1, WEAPONS[w.id].maxLevel), cooldown: 0 })) : [],
      mods: Object.fromEntries(Object.entries(saved.mods || {}).filter(([key]) => known(MODS, key)).slice(0, 3).map(([key, value]) => [key, clamp(Math.floor(finite(value, 1) || 1), 1, MODS[key].maxLevel)])),
      items: Object.fromEntries(Object.entries(saved.items || {}).filter(([key]) => known(ITEMS, key)).map(([key, value]) => [key, clamp(Math.floor(finite(value, 1) || 1), 1, ITEMS[key].maxStacks)])),
      chassis, shieldCooldown: 0, shield: 0, shieldTime: 0, roleCooldown: 0,
      frameCooldown: clamp(finite(saved.frameCooldown), 0, 14), frameCast: null, shotCue:null,
      interceptCooldown: clamp(finite(saved.interceptCooldown),0,INTERCEPT_COOLDOWN),
    },
    enemies: [], bullets: [], effects: [], pickups: [], pois: [], obstacles: [], choices: [], allies: [],
    notice: '靠近补给自动领取 · 击败方向守卫，开启下一块地图', noticeUntil: 7,
    bossDefeated: false, bossActive: false, rerolls: Math.max(0, Math.floor(finite(saved.rerolls ?? 2, 2))), reward: 0,
    spawnTimer: 0.8, lifeDrain: 0, damageLog: [], mapRevision: 0,
    pendingChoice: copyPendingChoice(saved.pendingChoice),
    cargo: {
      fragments: Object.fromEntries(Object.entries(saved.cargo?.fragments || {}).filter(([key, value]) => known(CHASSIS, key) && Number.isFinite(value) && value > 0).map(([key, value]) => [key, Math.min(1e9, Math.floor(value))])),
      rescued: [...new Set(Array.isArray(saved.cargo?.rescued) ? saved.cargo.rescued.filter(key => known(PILOTS, key)) : [])],
      ...(bossCargoDrops(saved.cargo?.bossWeapons).length?{bossWeapons:bossCargoDrops(saved.cargo.bossWeapons)}:{}),
    }, cinematic: 0, ultimateEvent: null, portalGrace: 2,
  };
  configureTeam(s);
  const starting = campaign.world.tiles[campaign.world.current]?.visited ? campaign.world.current : '0,0';
  buildTile(s, ensureTile(s, starting));
  s.runStarted = s.time; s.runKills = s.player.kills;
  s.noticeUntil = s.time + 7;
  if (s.pendingChoice) { s.mode = s.pendingChoice.mode; s.choices = s.pendingChoice.choices.map(c => ({ ...c })); }
  if (campaign.freight.active && saved.freightBattle?.tile?.key === campaign.freight.active
    && saved.freightBattle.freight && saved.freightBattle.player && Array.isArray(saved.freightBattle.pois)
    && Array.isArray(saved.freightBattle.enemies) && campaign.world.tiles[campaign.freight.active]?.biome === 5) {
    restoreFreightBattle(s, saved.freightBattle);
  } else {
    campaign.freight.active = null;
    if (saved.sortieDefeat && !s.pendingChoice) {
      s.mode = 'lost';
      s.player.hp = 0;
      s.runStarted = clamp(finite(saved.sortieDefeat.started, s.time), 0, s.time);
      s.runKills = clamp(finite(saved.sortieDefeat.kills, s.player.kills), 0, s.player.kills);
    }
  }
  return s;
}

export function configureTeam(s) {
  const requested = Array.isArray(s.campaign.team) ? s.campaign.team.slice(0, 3) : [];
  const lead = requested[0] || { pilot: 'ace', chassis: s.chassis || 'lancer' };
  s.player.pilot = known(PILOTS, lead.pilot) ? lead.pilot : 'ace';
  s.chassis = s.player.chassis = known(CHASSIS, lead.chassis) ? lead.chassis : 'lancer';
  s.player.role = PILOTS[s.player.pilot].role;
  if (!s.player.weapons.length) s.player.weapons.push({ id: chassisWeapon(s.campaign,s.chassis), level: 1, cooldown: 0 });
  if (s.time === 0 && s.player.level === 1 && s.player.kills === 0 && s.player.weapons.length === 1 && s.player.weapons[0].level === 1) s.player.weapons[0] = { id: chassisWeapon(s.campaign,s.chassis), level: 1, cooldown: 0 };
  s.player.maxHp = stats(s).maxHp;
  s.player.hp = s.player.maxHp;
  s.player.shield = 0; s.player.shieldTime = 0; s.player.blockReact=null;s.player.roleCooldown = 0.5;
  s.player.droneVolley = null;
  const assigned = new Set([s.player.pilot]);
  s.allies = requested.slice(1).filter(member => member && known(PILOTS, member.pilot) && known(CHASSIS, member.chassis) && !assigned.has(member.pilot) && assigned.add(member.pilot)).map((member, index) => {
    const a = { id: id(s), pilot: member.pilot, chassis: member.chassis, role: PILOTS[member.pilot].role, x: s.player.x + (index ? 2.6 : -2.6), z: s.player.z + 3, y: 0, yaw: 0, down: false, invulnerable: 2, shield: 0, shieldTime: 0, roleCooldown: 0.8, attackCooldown: 0.3, slot: index };
    a.hp = a.maxHp = stats(s, a).maxHp; a.frameCooldown = 3 + index; a.frameCast = null;a.shotCue=null;
    return a;
  });
  return true;
}

function validKey(key) {
  if (typeof key !== 'string' || !/^-?\d+,-?\d+$/.test(key)) return false;
  return key.split(',').every(n => Number.isSafeInteger(Number(n)));
}

function ensureTile(s, key) {
  if (!validKey(key)) key = '0,0';
  const [x, z] = key.split(',').map(Number);
  key = `${x},${z}`;
  const tiles = s.campaign.world.tiles;
  if (!tiles[key]) {
    tiles[key] = { key, x, z, depth: Math.abs(x) + Math.abs(z), biome: sectorBiome(x,z), gates: { n: false, e: false, s: false, w: false }, visited: false, usedPois: [], elapsed: 0, returnUnlocked: false, bossKills: 0 };
  }
  const tile = tiles[key];
  tile.key = key; tile.x = x; tile.z = z; tile.depth = Math.abs(x) + Math.abs(z);
  tile.biome = clamp(Math.floor(Number(tile.biome) || 0), 0, STAGES.length-1);
  tile.gates = Object.fromEntries(Object.keys(DIRECTIONS).map(dir => [dir, tile.gates?.[dir] === true]));
  tile.usedPois = Array.isArray(tile.usedPois) ? tile.usedPois.filter(uid => typeof uid === 'string') : [];
  tile.elapsed = Math.max(0, finite(tile.elapsed));
  tile.returnUnlocked = tile.returnUnlocked === true;
  return tile;
}

const BOSS_ARRIVALS={prism:'gate',orbit:'drop',rail:'gate',rust:'burrow',hive:'burrow',tide:'burrow',furnace:'drop'};
const BOSS_ARRIVAL_TIMINGS={gate:{duration:2.28},drop:{duration:1.96,impact:1.10},burrow:{duration:2.08,impact:.62}};
function bossArrival(s,kind,delay=0) {
  const style=BOSS_ARRIVALS[kind], start=s.time+delay;
  const {duration,impact}=BOSS_ARRIVAL_TIMINGS[style];
  return {style,start,end:start+duration,impactAt:impact==null?null:start+impact};
}
export const bossArriving=(s,enemy)=>enemy.arrival?.end>s.time;

function buildTile(s, tile, entrance) {
  const lair=lairFor(tile.biome);
  s.tile = tile; tile.visited = true; s.stage = tile.biome;
  s.campaign.world.current = tile.key;
  s.stageTime = tile.elapsed; s.bossDefeated = Boolean(tile.bossKills); s.bossActive = false; s.spawnTimer = lair?5:.5;
  s.dualAttackReadyAt = s.bossTakeoverUntil = 0;
  s.duoOpeningRecovery=false;
  s.duoTactics=false;
  s.bossTakeover=null;
  s.bossPhasePrep=null;
  s.bossRelayTurns=0;
  s.duoReset=null;
  s.bossLastHeading=null;
  s.bossOpening=null;
  s.lastDuoAttacker = null;
  s.duoFollowUp = null;
  s.duoYieldToElite = false;
  s.regionalEliteTimer = 8;
  s.reinforcements = lair?.support ? { elapsed: 0, waves: 0 } : null;
  s.portalGrace = 2; s.mapRevision++; s.cinematic = 0;
  if(s.skillInput?.afterDash)s.skillInput=null;
  s.enemies = []; s.bullets = []; s.effects = s.effects.filter(e => e.type === 'escortShield'); s.pickups = []; s.obstacles = [];
  const coordinates = lair?[
    ['chest',0,22,'补给舱'],['heal',-16,0,'维修站'],['basePortal',-28,-5,'归航黑门'],
  ]:[
    ['chest', 11, 6, '补给舱'], ['chest', -20, 18, '补给舱'], ['chest', 26, -16, '补给舱'],
    ['heal', -9, -12, '维修站'], ['fusion', -27, -20, '融合工坊'], ['basePortal', 0, 0, '归航黑门'],
  ];
  const known = new Set([...(s.campaign.pilots || ['ace']), ...s.cargo.rescued]);
  if (!Object.hasOwn(PILOTS, tile.rescuePilot) || known.has(tile.rescuePilot)) tile.rescuePilot = Object.keys(PILOTS).find(key => !known.has(key)&&(!PILOTS[key].rescueBiomes||PILOTS[key].rescueBiomes.includes(tile.biome)&&tile.depth>=PILOTS[key].rescueDepth)) || null;
  if (!lair&&tile.rescuePilot) coordinates.push(['rescue', 17, 22, `救援${PILOTS[tile.rescuePilot].name}`]);
  s.pois = coordinates.map(([type, x, z, label], index) => {
    const uid = type === 'chest' ? `chest-${index}` : type;
    return { id: id(s), uid, type, x: x * MAP_SCALE, z: z * MAP_SCALE, used: tile.usedPois.includes(uid), label, ...(type === 'rescue' ? { pilot: tile.rescuePilot } : {}), ...(type === 'basePortal' ? { open: tile.returnUnlocked || tile.elapsed >= 75 } : {}) };
  });
  for (const [dir, vector] of Object.entries(DIRECTIONS)) {
    if(!lair)s.pois.push({ id: id(s), uid: `guardian-${dir}`, type: 'guardian', x: vector.x * 30 * MAP_SCALE, z: vector.z * 30 * MAP_SCALE, used: tile.gates[dir], label: `${vector.name}路守卫`, dir });
    s.pois.push({ id: id(s), uid: `gate-${dir}`, type: 'gate', x: vector.x * 43 * MAP_SCALE, z: vector.z * 43 * MAP_SCALE, used: false, open: tile.gates[dir], label: `${vector.name}向航路`, dir });
  }
  // The scene is regenerated from the coordinate so obstacles never move on revisits.
  const oldRng = s.rng;
  s.rng = (Math.imul(tile.x, 73856093) ^ Math.imul(tile.z, 19349663) ^ 52183) >>> 0;
  for (let i = 0; !lair&&i < 54; i++) {
    const o = { x: (random(s) - 0.5) * 84 * MAP_SCALE, z: (random(s) - 0.5) * 84 * MAP_SCALE, r: 0.8 + random(s) * 1.9, h: 0.65 + random(s) * 1.8 };
    if (Math.abs(o.x) < o.r + 6 || Math.abs(o.z) < o.r + 6 || Math.hypot(o.x, o.z) < 8 || s.pois.some(p => dist(p, o) < o.r + 5)) continue;
    s.obstacles.push(o);
  }
  s.rng = oldRng;
  if(lair)s.obstacles=sectorBuildings(tile.biome);
  const distance=lair?22:35*MAP_SCALE;
  const spawn = entrance ? { x: DIRECTIONS[entrance].x * distance, z: DIRECTIONS[entrance].z * distance } : { x: 0, z: lair?22:9 };
  s.player.x = spawn.x; s.player.z = spawn.z; s.player.y = 0; s.player.vy = 0; s.player.dashTime = 0;
  s.flightSound = null;
  s.player.frameCast = null;
  s.player.controlUntil = s.player.controlImmunityUntil = 0;
  s.player.invulnerable = 2.5;
  s.allies.forEach((ally, i) => { ally.x = spawn.x + (i ? 2 : -2); ally.z = spawn.z + 1; ally.y = 0; ally.invulnerable = 2.5; ally.frameCast = null; });
  if(lair&&!s.bossDefeated){
    const kinds = lair.partner ? [lair.kind, lair.partner] : [lair.kind];
    const defeated = Array.isArray(tile.lairDefeats) ? tile.lairDefeats : [];
    kinds.forEach((kind, index) => {
      if (defeated.includes(kind)) return;
      const partner = index === 1;
      const data = BOSSES[kind];
      const factor = !lair.partner ? 1 : partner ? .61 : .85;
      const maxHp = Math.round(data.hp * factor * difficultyAt(tile.x,tile.z).lairHealth * (1 + clamp(s.player.level-4,0,20)*.075));
      const x = partner ? 9 : lair.partner ? -5 : 0;
      const z = partner ? -7 : -4;
      s.enemies.push({
        id: id(s), type: 'boss', boss: true, lair: true, partner, bossKind: kind,
        name: partner ? lair.partnerName : lair.boss, x, z, y: 0, hp: maxHp, maxHp, radius: data.radius,
        yaw: Math.atan2(spawn.x-x,spawn.z-z), attackCooldown: partner ? 5.1 : 3.2,
        pattern: 0, contactCooldown: 0, hit: 0, level: 1+tile.depth*2,
        arrival: bossArrival(s,kind,s.enemies.length ? .62 : 0),
      });
    });
    s.bossActive = s.enemies.some(e => e.boss);
    if(s.enemies.length===2){
      const readyAt=Math.max(...s.enemies.map(e=>e.arrival.end))+.46;
      s.bossOpening={owner:s.enemies[0].id,readyAt,expires:readyAt+1.10};
    }
    if(lair.partner&&s.enemies.length===1&&tile.lairDefeats?.length)s.duoTactics=true;
  }
  syncFreightEntrance(s);
  syncArchiveTerminal(s);
  syncScientistRescue(s);
}

export function syncScientistRescue(s) {
  if (s.freight || s.encounterReview || s.campaign.research.rescue!=='accepted' || s.tile.key!==scientistSector(s.campaign)
    || s.pois.some(p=>p.type==='scientist')) return;
  freightPoint(s,'scientist',11,17,'顾博士的救援舱');
}

export function syncArchiveTerminal(s) {
  const c=s.campaign;
  if (s.tile.biome!==4 || !c.archive?.accepted || c.archive.calibrated || !s.bossDefeated
      || s.pois.some(p=>p.type==='archiveTerminal')) return;
  freightPoint(s,'archiveTerminal',7,-2,'档案库分析终端');
}

export function syncFreightEntrance(s) {
  const f = s.campaign.freight;
  if (!s.freight && f?.accepted && !f.delivered && s.tile.key === freightSector(s.campaign)
    && !s.pois.some(p => p.type === 'freightEntrance')) {
    freightPoint(s, 'freightEntrance', FREIGHT_ENTRANCE.x, FREIGHT_ENTRANCE.z, '货港委托入口');
  }
}

export function saveProgress(s) {
  const p = s.player;
  if (['upgrade', 'loot'].includes(s.mode)) s.pendingChoice = copyPendingChoice({ mode: s.mode, choices: s.choices });
  s.campaign.progress = { level: p.level, xp: p.xp, xpNext: p.xpNext, evolution: p.evolution, weapons: p.weapons.map(w => ({ id: w.id, level: w.level })), mods: { ...p.mods }, items: { ...p.items }, kills: p.kills, time: s.time, energy: p.energy, scrap: p.scrap, rerolls: s.rerolls, cargo: { fragments: { ...s.cargo.fragments }, rescued: [...s.cargo.rescued],...(s.cargo.bossWeapons?.length?{bossWeapons:bossCargoDrops(s.cargo.bossWeapons)}:{}) } };
  s.campaign.progress.pendingChoice = copyPendingChoice(s.pendingChoice);
  s.campaign.progress.frameCooldown = Math.max(0, p.frameCooldown || 0);
  if (p.interceptCooldown>0) s.campaign.progress.interceptCooldown = p.interceptCooldown;
  s.campaign.progress.rng = s.rng;
  if (s.mode === 'base') s.campaign.progress.docked = true;
  if (s.mode === 'lost') s.campaign.progress.sortieDefeat = { started: s.runStarted, kills: s.runKills };
  if (s.freight) s.campaign.progress.freightBattle = copyFreightBattle(s);
  else if (s.tile) { s.tile.elapsed = s.stageTime; s.campaign.world.current = s.tile.key; }
  return s.campaign.progress;
}

export function returnToBase(s, freightExit = false) {
  if (s.mode === 'base') return false;
  if (s.freight) {
    settleFreight(s, freightExit);
    s.campaign.freight.active = null;
    s.freight = null;
    s.tile = s.campaign.world.tiles[s.tile.key];
    s.stageTime = s.tile.elapsed;
  }
  saveProgress(s);
  s.returnReport = { fragments: { ...s.cargo.fragments }, rescued: [...s.cargo.rescued],...(s.cargo.bossWeapons?.length?{bossWeapons:bossCargoDrops(s.cargo.bossWeapons)}:{}), kills: s.player.kills - s.runKills, duration: s.time - s.runStarted, defeated: s.mode === 'lost' };
  s.returnReport.repairs = [s.player, ...s.allies]
    .filter(actor => actor.down || actor.hp < actor.maxHp)
    .map(({ pilot, chassis, hp, maxHp, down }) => ({
      pilot, chassis, hp: Math.max(0, hp), maxHp, disabled: Boolean(down || hp <= 0),
    }));
  bankCargo(s.campaign, s.cargo);
  s.mode = 'base'; s.choices = []; s.cinematic = 0;
  configureTeam(s);
  s.enemies = []; s.bullets = []; s.effects = []; s.pickups = [];
  saveProgress(s);
  notice(s, '全队已回到基地 · 碎片入库，机体修复完成', 6);
  return true;
}

export function deploy(s, key = s.campaign.world.current) {
  if (s.freight || (s.mode !== 'base' && s.mode !== 'lost')) return false;
  if (!validKey(key) || (key !== '0,0' && !s.campaign.world.tiles[key]?.visited)) return false;
  if (s.mode === 'lost') returnToBase(s);
  configureTeam(s);
  s.returnReport = null;
  s.mode = 'playing'; s.damageLog = []; s.reward = 0;
  s.campaign.stats ||= { sorties: 0, bosses: 0 };
  s.campaign.stats.sorties = (s.campaign.stats.sorties || 0) + 1;
  s.runStarted = s.time; s.runKills = s.player.kills;
  buildTile(s, ensureTile(s, key));
  if (s.pendingChoice) { s.mode = s.pendingChoice.mode; s.choices = s.pendingChoice.choices.map(c => ({ ...c })); }
  saveProgress(s);
  notice(s, `降落于 ${s.tile.key} · ${STAGES[s.stage].name}`, 5);
  return true;
}

// Save the contract's live encounter together with its rewards and the regular expedition progress.
const FREIGHT_BATTLE_FIELDS = [
  'freight', 'tile', 'mode', 'time', 'stageTime', 'nextId', 'player', 'allies', 'pois', 'enemies',
  'bullets', 'effects', 'pickups', 'cinematic', 'ultimateEvent', 'lifeDrain', 'portalGrace',
  'damageLog', 'runKills', 'runStarted', 'notice', 'noticeUntil', 'flightSound',
];
function copyFreightBattle(s) {
  const battle = Object.fromEntries(FREIGHT_BATTLE_FIELDS.map(key => [key, s[key]]));
  return JSON.parse(JSON.stringify(battle, (_, value) =>
    value instanceof Set ? { members: [...value] } : value instanceof Map ? { entries: [...value] } : value));
}
function restoreFreightBattle(s, battle) {
  const data = JSON.parse(JSON.stringify(battle), (_, value) =>
    value && Array.isArray(value.members) ? new Set(value.members)
      : value && Array.isArray(value.entries) ? new Map(value.entries) : value);
  for (const key of FREIGHT_BATTLE_FIELDS) if (data[key] !== undefined) s[key] = data[key];
  s.stage = s.tile.biome;
  s.chassis = s.player.chassis;
  s.obstacles = sectorBuildings(s.stage);
  s.bossDefeated = true;
  s.bossActive = false;
  s.reinforcements = null;
  s.spawnTimer = 6;
  s.regionalEliteTimer = 8;
  s.progressCheckpoint = s.time;
  s.mapRevision++;
}

function freightEnemy(s, type, x, z, options = {}) {
  const health = Math.round(({ fast: 32, ranged: 54, tank: 96 }[type]) * (1 + s.player.level * .05));
  s.enemies.push({
    id: id(s), type, x, z, y: 0, yaw: 0, hp: health, maxHp: health, radius: type === 'tank' ? 1.05 : .65,
    level: s.player.level, attackCooldown: 1.4, contactCooldown: 0, hit: 0, ...options,
  });
}

function freightPoint(s, type, x, z, label, open = true) {
  s.pois.push({ id: id(s), type, x, z, label, open, used: false });
}

export function startFreight(s, support, entrance) {
  const c = s.campaign, key = freightSector(c);
  if (!key || c.freight.delivered || s.freight || !['scan', 'repair'].includes(support)
    || !['main', 'service'].includes(entrance)) return false;
  if (s.mode === 'base') {
    if (!deploy(s, key)) return false;
  } else if (s.mode !== 'playing' || !c.freight.accepted || s.tile.key !== key
    || !s.pois.some(p => p.type === 'freightEntrance' && dist(s.player, p) <= 3.1)) return false;
  Object.assign(c.freight, { accepted: true, support, entrance });
  s.progressCheckpoint = s.time;
  // The contract uses the existing cargo port scenery without spending its exploration points.
  s.tile = { ...s.tile, gates: {}, usedPois: [], elapsed: 0 };
  s.stageTime = 0;
  s.enemies = []; s.pois = []; s.bullets = []; s.pickups = [];
  s.effects = s.effects.filter(e => e.type === 'escortShield');
  s.mapRevision++;
  const phase = c.freight.blueprint ? 'recover' : c.freight.uploaded ? 'hunt' : 'search';
  s.freight = { support, phase, extracted: 0, carrying: false, service: entrance === 'service' };
  c.freight.active = key;
  c.freight.report = null;
  const x = entrance === 'main' ? 0 : -19;
  Object.assign(s.player, { x, z: 30, yaw: Math.PI, dashTime: 0, frameCast: null, y: 0, vy: 0 });
  s.allies.forEach((ally, i) => Object.assign(ally, { x: x + (i ? 2 : -2), z: 31, frameCast: null }));
  freightPoint(s, 'basePortal', -9, 10, '归航黑门', phase !== 'search');
  if (support === 'repair') freightPoint(s, 'freightRepair', -6, -8, '应急修理包 · 恢复 30% 装甲');
  if (phase === 'search') {
    freightPoint(s, 'freightBox', 0, -5, '列车黑匣子');
    freightEnemy(s, 'ranged', 4, 22, { patrol: { min: 2, max: 8, direction: 1 } });
    freightEnemy(s, 'fast', -4, 12, { patrol: { min: -7, max: 1, direction: -1 } });
    freightEnemy(s, 'ranged', -18, 21, { jammer: true });
    freightEnemy(s, 'ranged', -18, 6, { jammer: true });
    freightEnemy(s, 'fast', -20, 10);
  } else if (phase === 'hunt') {
    freightPoint(s, 'freightCrate', 18, -11, '密封货柜');
  } else {
    freightPoint(s, 'freightCore', 18, -11, '破阵核心 · 击败巡逻队后拾取', false);
    freightEnemy(s, 'ranged', 19, -6, { coreGuard: true });
    freightEnemy(s, 'tank', 17, -15, { coreGuard: true, species: 'railcart' });
    freightEnemy(s, 'fast', 22, -12, { coreGuard: true });
  }
  notice(s, phase === 'search' ? '沿主轨或货柜检修道接近列车残骸' : '前往货柜区，归航黑门已开启');
  saveProgress(s);
  return true;
}

function settleFreight(s, extracted, failed = s.mode === 'lost') {
  const c = s.campaign.freight;
  const core = extracted && s.freight.carrying && s.player.hp > 0 && !c.delivered;
  if (core) {
    c.core = 1;
    c.delivered = true;
  }
  if (!s.freight.finished) {
    c.report = { failed, core, uploaded: c.uploaded, blueprint: c.blueprint };
    s.freight.finished = true;
  }
}

export function withdrawFreight(s) {
  if (!s.freight || s.mode !== 'paused') return false;
  return returnToBase(s);
}

function freightInteract(s, poi) {
  const mission = s.freight;
  if (poi.type === 'freightRepair') {
    if (s.player.hp >= s.player.maxHp) return false;
    s.player.hp = Math.min(s.player.maxHp, s.player.hp + s.player.maxHp * .30);
    notice(s, '应急修理包已使用 · 主机装甲恢复');
  } else if (poi.type === 'freightCrate' && mission.phase === 'hunt') {
    const hp = Math.round(560 + s.player.level * 42);
    freightEnemy(s, 'tank', 18, -18, {
      freightElite: true, name: '轨卫·押运精英', bossKind: 'rail', radius: 2.1,
      hp, maxHp: hp, attackCooldown: 1.15, intent: '押运机启动 · 利用货柜撞停',
    });
    mission.phase = 'fight';
    notice(s, '押运精英已启动 · 横闪引它撞向货柜');
  } else return false;
  poi.used = true;
  saveProgress(s);
  return true;
}

function updateFreightRails(s) {
  if (!['search', 'upload', 'core', 'recover'].includes(s.freight.phase)) return;
  for (const [index, rail] of FREIGHT_RAILS.entries()) {
    const cycle = (s.stageTime + rail.offset) % 5.2;
    const x = 0;
    if (cycle >= 2.9 && !s.effects.some(e => e.freightRail === index)) {
      effect(s, 'telegraph', x - 8, rail.z, {
        freightRail: index, attack: 'line', tx: x + 8, tz: rail.z, width: 3.2,
        life: 5.2 - cycle, charged: cycle >= 4,
      });
    }
    if (cycle < 4) continue;
    for (const actor of [s.player, ...s.allies]) {
      if (!actor.down && actor.y < 1.25 && Math.abs(actor.x - x) <= 8.65 && Math.abs(actor.z - rail.z) <= 2.15) {
        hurtActor(s, actor, 16, 'guardian', { x: actor.x, z: rail.z });
        if (s.mode !== 'playing') return;
      }
    }
  }
}

function updateFreightObjective(s, dt) {
  const mission = s.freight, p = s.player;
  const nearby = type => s.pois.find(poi => poi.type === type && !poi.used && dist(p, poi) <= 3.1);
  if (mission.phase === 'search') {
    if (p.x < -14 && p.z > 4 && p.z < 23 && s.enemies.some(e => e.jammer && e.hp > 0)) mission.service = true;
    if (p.x > -7 && p.z > 5) mission.service = false;
    const box = nearby('freightBox');
    if (box && (!mission.service || !s.enemies.some(e => e.jammer && e.hp > 0))) {
      mission.extracted = Math.min(2, mission.extracted + dt);
      if (mission.extracted >= 2 - 1e-8) {
        mission.extracted = 2;
        box.used = true;
        mission.phase = 'upload';
        freightPoint(s, 'freightUpload', -4, -12, '黑匣子交接台');
        notice(s, '黑匣子已提取 · 飞往交接台上传');
        s.freightDirty = true;
      }
    }
  } else if (mission.phase === 'upload') {
    const upload = nearby('freightUpload');
    if (upload) {
      upload.used = true;
      mission.phase = 'hunt';
      creditFreightUpload(s.campaign);
      s.pois.find(poi => poi.type === 'basePortal').open = true;
      freightPoint(s, 'freightCrate', 18, -11, '密封货柜');
      notice(s, '上传完成 · 36 建造资源与 2 钢板已锁定');
      s.freightDirty = true;
    }
  } else if (mission.phase === 'core' || mission.phase === 'recover') {
    const core = s.pois.find(poi => poi.type === 'freightCore');
    if (!core.open && !s.enemies.some(enemy => enemy.coreGuard && enemy.hp > 0)) {
      core.open = true; core.label = '破阵核心 · 靠近拾取';
      s.freightDirty = true;
    }
    if (core.open && !core.used && nearby('freightCore')) {
      core.used = true;
      mission.carrying = true;
      notice(s, '破阵核心已装入货舱 · 存活穿过黑门即可入库');
      s.freightDirty = true;
    }
  }
  if (s.portalGrace <= 0 && nearby('basePortal')?.open) {
    if(s.campaign.research.rescue==='carrying')s.campaign.research.rescue='rescued';
    returnToBase(s,true);
  }
}

function effect(s, type, x, z, options = {}) {
  const life = options.life ?? 0.35;
  const e = { id: id(s), type, x, z, y: 0.7, tx: x, tz: z, radius: 1, color: '#bcefff', ...options, life, maxLife: life };
  s.effects.push(e);
  return e;
}

function finish(s, mode) {
  if (s.mode === 'lost' || s.mode === 'base') return;
  s.mode = mode;
  if(mode==='lost'&&s.campaign.research.rescue==='carrying')s.campaign.research.rescue='accepted';
  s.reward = Math.max(5, Math.floor((s.player.kills - s.runKills) / 5 + (s.time - s.runStarted) / 15));
  s.choices = [];
  if (s.freight && mode === 'lost') {
    s.freight.carrying = false;
    settleFreight(s, false, true);
  }
  saveProgress(s);
  notice(s, '主机体失去战斗能力 · 返回基地修复并调整队伍', 999);
}

function actorBlockFx(s,actor,yaw,force){
  const old=actor.blockReact;
  if(old&&old.elapsed<1e-6){
    old.yaw=Math.atan2(Math.sin(old.yaw)*old.force+Math.sin(yaw)*force,Math.cos(old.yaw)*old.force+Math.cos(yaw)*force);old.force=Math.min(1.5,old.force+force);
  }else{const previous=old?[{elapsed:old.elapsed,yaw:old.yaw,force:old.force},...(old.previous||[])].filter(h=>h.elapsed<.65).slice(0,2):[];actor.blockReact={elapsed:0,yaw,force,previous};}
  s.effects=s.effects.filter(e=>e.type!=='shieldContact'||e.sourceId!==actor.id);
  effect(s,'shieldContact',actor.x,actor.z,{sourceId:actor.id,yaw:actor.blockReact.yaw,color:'#a2f5ff',life:.32});
}
function actorHitFx(s,actor,origin,strength,shielded=false,guarded=false,force=strength,shieldLeak=false){
  const yaw=origin&&Math.hypot(origin.vx||0,origin.vz||0)>.001?Math.atan2(-origin.vx,-origin.vz):origin?Math.atan2(origin.x-actor.x,origin.z-actor.z):actor.yaw;
  actor.hitReact={elapsed:0,yaw,strength,force,shielded:shielded||guarded};
  if(shielded||guarded)actorBlockFx(s,actor,yaw,force);
  s.effects=s.effects.filter(e=>e.type!=='armorArc'||e.sourceId!==actor.id);
  const arc=effect(s,'armorArc',actor.x,actor.z,{sourceId:actor.id,yaw,shielded,radius:.7,color:shielded?'#79f4ff':'#96cfff',life:.7});
  const move=origin?.bossMove||origin?.rush?.bossMove;
  effect(s,'frameImpact',actor.x,actor.z,{
    sourceId:actor.id,targetId:actor.id,armorEvent:arc.id,targetClass:'ally',contactStyle:shielded?'shield':'hull',
    y:(actor.y||0)+2.35,faceYaw:yaw,yaw,reach:.85,radius:(shielded?1.15:1.72)+force*.75,
    color:shielded?'#76e6ff':'#ff9847',life:shielded?.27:.36,
    bossContact:move==='refraction'||move==='ram'?move:undefined,shielded:shielded||guarded,shieldLeak,
  });
}

function hurtActor(s, actor, amount, source, origin) {
  if (actor.invulnerable > 0 || actor.down || actor.hp <= 0 || s.mode !== 'playing') return;
  if (actor === s.player && actor.items.shield && actor.shieldCooldown <= 0) {
    actor.shieldCooldown = Math.max(6, 18 - (actor.items.shield - 1) * 3);
    actor.invulnerable = 0.55;
    actorHitFx(s,actor,origin,.18,true,false,Math.min(1,.25+amount/actor.maxHp*4));
    effect(s, 'ring', actor.x, actor.z, { color: '#8deaff', radius: 2.5, life: 0.5 });
    return;
  }
  const cast = actor.frameCast;
  const breaker = cast?.chassis === 'breaker';
  const directional = origin?.rush || origin?.attack === 'line';
  const guarding = (source !== 'guardian' || (breaker && directional)) && frameGuarding(actor, origin);
  if (guarding && !breaker && cast.pulses === 0) cast.counter = true;
  let actual = Math.max(1, amount * (1 - stats(s, actor).armor)) * (guarding ? breaker ? .5 : .3 : 1);
  const blocked = Math.min(actor.shield || 0, actual);
  if (guarding) {
    if (breaker && blocked > 0 && actor.shieldPilot === 'ward' && !cast.counter) {
      cast.counter = true;
      cast.wardBonus = pilotGrowth(s.campaign,'ward').level-1;
      effect(s, 'ring', actor.x, actor.z, { y: 1.25, radius: 1.7, color: '#8edaff', life: .25 });
      if (actor === s.player) notice(s, '岚的护盾接招 · 盾推联动就绪', 1.4);
    }
    const offset = breaker ? 1.6 : 2.6;
    effect(s, 'frameBlock', actor.x + Math.sin(cast.yaw)*offset, actor.z + Math.cos(cast.yaw)*offset, {
      sourceId: actor.id, yaw: cast.yaw, y: 1.7, radius: .8, color: FRAME_SKILLS[cast.chassis].color, life: breaker ? .25 : .38,
    });
  }
  actor.shield = Math.max(0, (actor.shield || 0) - blocked); actual -= blocked;
  actor.hp = Math.max(0, actor.hp - actual); actor.invulnerable = 0.5;
  if (actor.hp > 0) {
    actorHitFx(s,actor,origin,Math.min(1,.25+actual/actor.maxHp*4),actual===0,guarding,Math.min(1,.25+amount/actor.maxHp*4),blocked>0&&actual>0);
  } else {
    const yaw=actor.yaw||0, height=(actor.y||0)+2.6;
    effect(s,'explosion',actor.x,actor.z,{
      sourceId:actor.id,targetId:actor.id,targetClass:'ally',outcome:'destroyed',contactStyle:'failure',variant:'armorBreak',
      yaw,faceYaw:yaw,y:height,reach:.66,radius:1.76,defeatLook:'disabled',life:DEFEAT_PROFILES.disabled.life,
      breakup:{tier:'disabled',size:1.27,height},
    });
  }
  if (actor === s.player && actor.hp > 0 && actual > 0 && !guarding && origin?.control && (actor.controlImmunityUntil || 0) <= s.time) {
    actor.controlKind = origin.control;
    actor.controlUntil = s.time + (origin.control === 'bind' ? .32 : .44);
    actor.controlImmunityUntil = actor.controlUntil + 1.6;
    s.skillInput = null;
  }
  if (actor === s.player && actual > 0) {
    if (s.encounterReview) { s.encounterReview.damage += actual; s.encounterReview.hits++; }
    s.damageLog.push({ time: s.time, source, damage: Math.round(actual) });
    if (s.damageLog.length > 3) s.damageLog.shift();
    if (actual) effect(s, 'text', actor.x, actor.z, { text: `−${Math.ceil(actual)}`, color: '#ff8d88', life: 0.7 });
    if (actor.hp <= 0) finish(s, 'lost');
  } else if (actor.hp <= 0) {
    actor.down = true;
    notice(s, `${PILOTS[actor.pilot].name}的机体停止作战 · 维修大招或回基地可恢复`, 5);
  }
}

function dropPickup(s, type, value, x, z, fragment) {
  if (s.encounterReview) return; // Fixed review growth is independent of pickup routes.
  const nearby = s.pickups.find(p => p.type === type && p.fragment === fragment && Math.hypot(p.x - x, p.z - z) < 2.7);
  if (nearby) { nearby.value += value; return; }
  if (s.pickups.length >= 220) {
    const same = s.pickups.filter(p => p.type === type && p.fragment === fragment).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    if (same) { same.value += value; return; }
    // A new category still gets a slot: combine two existing drops of one category.
    const seen = new Map();
    for (let i = 0; i < s.pickups.length; i++) {
      const current = s.pickups[i], key = `${current.type}:${current.fragment || ''}`;
      if (seen.has(key)) { seen.get(key).value += current.value; s.pickups.splice(i, 1); break; }
      seen.set(key, current);
    }
  }
  s.pickups.push({ id: id(s), x, z, type, value, ...(fragment ? { fragment, chassis: fragment } : {}) });
}

function unlockGate(s, dir, countVictory=true) {
  const vector = DIRECTIONS[dir];
  if (!vector) return;
  s.tile.gates[dir] = true;
  if(countVictory){
    s.tile.bossKills = (s.tile.bossKills || 0) + 1;
    s.campaign.stats ||= { sorties: 0, bosses: 0 };
    s.campaign.stats.bosses = (s.campaign.stats.bosses || 0) + 1;
  }
  const neighbor = ensureTile(s, `${s.tile.x + vector.x},${s.tile.z + vector.z}`);
  neighbor.gates[vector.opposite] = true;
  for (const poi of s.pois) if (poi.dir === dir) {
    if (poi.type === 'gate') poi.open = true;
    if (poi.type === 'guardian') poi.used = true;
  }
  openBasePortal(s);
}

function enemyContact(s,enemy,owner,source,attack,outcome) {
  const boss=!!enemy.boss, podClear=outcome==='podClear', destroyed=outcome==='destroyed'||podClear;
  const plated=enemy.freightElite||enemy.elite||enemy.type==='tank'||['rustjack','orbiter','splinter','railcart'].includes(enemy.species);
  const targetClass=boss?'boss':plated?'armor':'creature';
  const material=enemy.hatchWarningId!=null||enemy.species==='bud'||enemy.bossKind==='hive'?'spore'
    :enemy.species==='tidefin'||enemy.bossKind==='tide'?'tide':plated||boss?'plate':'shell';
  const from=attack.from||source;
  const dx=enemy.x-from.x,dz=enemy.z-from.z;
  const yaw=(from.vx||from.vz)&&(!from.missile||Math.hypot(dx,dz)<.2)?Math.atan2(from.vx,from.vz):Math.atan2(dx,dz);
  const size=boss?2.05:plated?1.30:1.08;
  const contact={
    sourceId:owner,targetId:enemy.id,targetClass,material,contactStyle:attack.style,outcome,faceYaw:yaw+Math.PI,yaw,
    reach:enemy.radius*.70,y:(enemy.y||0)+(boss?enemy.radius:plated?1.28:1),
    radius:destroyed?(boss?enemy.radius*1.16:size*1.48):size*(outcome==='exposed'||outcome==='counter'?1.46:attack.skillHit?1.18:1),
    color:attack.color,life:destroyed?(boss?.80:.36):boss||attack.skillHit?.32:.23,
    confirmedImpact:attack.skillHit||attack.style==='blade',skillHit:attack.skillHit,heavyHit:attack.heavyHit,
    exposedPoint:enemy.exposedTime>0,
  };
  // The tracer can point at the same surface even when a crowd already fills the visual budget.
  if(attack.trace&&!attack.trace.aimContact)attack.trace.aimContact={...contact,x:enemy.x,z:enemy.z};
  let regular=0,oldestBasic=null,previous=null;
  for(const e of s.effects){
    if(!e.contactStyle)continue;
    if(e.targetId===enemy.id){
      if(!destroyed&&e.sourceId===owner&&e.contactStyle===attack.style&&e.outcome===outcome&&!!e.skillHit===!!attack.skillHit&&e.maxLife-e.life<.075)return;
      if(!e.soundOnly)previous=e;
      continue;
    }
    if(e.soundOnly||e.breakup)continue;
    if(e.targetClass==='armor'||e.targetClass==='creature'){
      regular++;
      if(!e.skillHit&&e.type==='frameImpact'&&!oldestBasic)oldestBasic=e;
    }
  }
  if(destroyed){
    if(previous||podClear||enemy.impact?.previous?.length)s.effects=s.effects.filter(e=>e.targetId!==enemy.id||!e.contactStyle);
    if(podClear)effect(s,'ring',enemy.x,enemy.z,{...contact,variant:'hatchClear',color:'#baff8b',radius:1.5,life:.48});
    else{
      const elite=!!(enemy.elite||enemy.freightElite);
      const hasBossModel=boss||!!enemy.freightElite;
      const tier=boss?'boss':enemy.freightElite?'freight':elite?'elite':enemy.type==='tank'?'heavy':null;
      const profile=DEFEAT_PROFILES[tier];
      const defeatLook=enemy.bossKind==='hive'?'spore':enemy.bossKind||NATIVE_DEFEAT_LOOK[enemy.species]||(enemy.jammer?'prism':null);
      const defeat=hasBossModel&&enemy.bossKind?{
        kind:enemy.bossKind,y:enemy.y||0,yaw:enemy.yaw||0,scale:enemy.freightElite?.53:1,
        duration:profile.bodyEnd,
      }:null;
      const breakup=tier?{
        tier,
        size:boss?enemy.radius*.73:enemy.freightElite?2.35:Math.max(elite?1.64:1.46,enemy.radius*1.52),
        height:boss?(enemy.y||0)+enemy.radius*(enemy.bossKind==='rail'?.51:.87):contact.y,
        body:hasBossModel?null:{
          id:enemy.id,type:enemy.type,species:enemy.species,elite:enemy.elite,x:enemy.x,y:enemy.y,z:enemy.z,
          yaw:enemy.yaw,hit:.13,attackCooldown:enemy.attackCooldown,contactCooldown:enemy.contactCooldown,
        },
      }:null;
      effect(s,'explosion',enemy.x,enemy.z,{
        ...contact,variant:'armorBreak',bossDestroyed:boss,defeat,breakup,defeatLook,
        life:profile?.life??contact.life,
        soundOnly:!breakup&&regular>=16,
      });
    }
    return;
  }
  if(!previous&&!boss&&!enemy.freightElite&&regular>=12){
    if(!attack.skillHit||!oldestBasic)return;
    oldestBasic.soundOnly=true;
  }
  // One visible burst per target. A new pulse can replace the previous one on its own beat.
  const weak=outcome==='exposed'||outcome==='counter';
  const previousWeak=previous?.outcome==='exposed'||previous?.outcome==='counter';
  const keepPrevious=previous&&previous.maxLife-previous.life<.10&&!weak&&(previousWeak||previous.skillHit&&!attack.skillHit);
  if(previous&&!keepPrevious)previous.soundOnly=true;
  effect(s,'frameImpact',enemy.x,enemy.z,{
    ...contact,variant:attack.style==='beam'&&!attack.skillHit?'beamContact':undefined,soundOnly:!!keepPrevious,
  });
}

function damageEnemy(s, enemy, damage, owner = 0, origin = null, attack) {
  if (s.mode !== 'playing' || enemy.hp <= 0 || bossArriving(s,enemy)) return false;
  const counter=enemy.id===s.lastDuoAttacker&&duoCounterTarget(s)===enemy.id;
  const source=origin||[s.player,...s.allies].find(a=>a.id===owner)||s.player;
  const dx = source.x - enemy.x, dz = source.z - enemy.z;
  const front = dx * Math.sin(enemy.yaw) + dz * Math.cos(enemy.yaw);
  const shieldFront = enemy.freightElite && !enemy.exposedTime && front > Math.hypot(dx, dz) * .58;
  const electromagnetic=enemy.empMarkUntil>s.time?1+Math.min(.4,enemy.empMarkBoost||0):1;
  enemy.hp -= damage*electromagnetic*(enemy.exposedTime>0?1.36:counter?BOSS_COUNTER_DAMAGE:shieldFront ? .72 : 1);
  if (enemy.hatchWarningId != null) {
    const warning = s.effects.find(e => e.id === enemy.hatchWarningId);
    if (enemy.hp <= 0) {
      if (warning) s.effects = s.effects.filter(e => e !== warning);
    } else if (warning) warning.podHealth = enemy.hp / enemy.maxHp;
    enemyContact(s,enemy,owner,source,attack,enemy.hp<=0?'podClear':'hit');
    return true;
  }
  if (enemy.trap) {
    if (enemy.hp <= 0) effect(s,'ring',enemy.x,enemy.z,{variant:'mineClear',sourceId:owner,radius:1.55,color:'#88efca',life:.32});
    return true;
  }
  if(enemy.boss&&(enemy.lair||!enemy.ultimateUsed)&&!enemy.enraged&&enemy.hp>0&&enemy.hp<=enemy.maxHp*.5){
    enemy.enraged=true;
    const coordinated=enemy.lair&&lairFor(s.stage)?.partner;
    enemy.attackCooldown=Math.min(enemy.attackCooldown,coordinated?.72:1.25);
    if(coordinated&&!enemy.ultimateUsed){
      enemy.phaseCrossedAt=s.time;
      enemy.phaseReadyAt=s.time+PHASE_PREP;
    }
  }
  enemy.hit = 0.13;
  // Three bounded cosmetic impulses retain a recent hit without moving collision coordinates.
  const old=enemy.impact,previous=old?[{elapsed:old.elapsed,yaw:old.yaw,strength:old.strength,weight:old.weight},...(old.previous||[])].filter(h=>h.elapsed<.45).slice(0,2):[];
  enemy.impact={elapsed:0,yaw:Math.atan2(enemy.x-source.x,enemy.z-source.z),strength:enemy.boss?.10:Math.min(.65,.20+damage/Math.max(1,enemy.maxHp||1)*1.4),weight:clamp(finite(origin?.impactWeight),0,1),previous};
  if (!owner && s.player.items.life) s.lifeDrain = Math.min(1.6 * s.player.items.life, s.lifeDrain + 0.2);
  const outcome=enemy.hp<=0?'destroyed':enemy.exposedTime>0?'exposed':counter?'counter':shieldFront?'guard':'hit';
  enemyContact(s,enemy,owner,source,attack,outcome);
  if (enemy.hp > 0) return true;
  const p = s.player;
  p.kills++;
  if (!s.encounterReview) {
    const xp=enemy.boss ? 8 : enemy.elite || enemy.freightElite || enemy.jammer ? 3 : 1;
    const promoted=[p,...s.allies].filter(actor=>!actor.down&&actor.hp>0&&gainPilotXP(s.campaign,actor.pilot,xp));
    if (promoted.length) {
      s.pilotPromotion={text:promoted.map(actor=>`${PILOTS[actor.pilot].name} Lv.${pilotGrowth(s.campaign,actor.pilot).level}`).join(' · ')};
      s.savePilotXP=true;
    }
  }
  p.energy = Math.min(100, p.energy + (enemy.boss ? 25 : 0.95) * (1 + (p.items.reactor || 0) * 0.25) * (p.pilot === 'ace' ? 1.1 : 1));
  p.hp = Math.min(p.maxHp, p.hp + (p.items.leech || 0) * 0.6);
  if (enemy.freightElite && s.freight?.phase === 'fight') {
    s.campaign.freight.blueprint = true;
    s.freight.phase = 'core';
    s.effects = s.effects.filter(e => e.owner !== enemy.id);
    s.bullets = s.bullets.filter(b => !b.enemy || b.owner !== enemy.id);
    freightPoint(s, 'freightCore', enemy.x, enemy.z, '破阵核心');
    notice(s, '押运精英击破 · 图纸已登记，拾取核心后返航');
    s.freightDirty = true;
    return true;
  }
  if (enemy.jammer) return true;
  const xp = enemy.boss ? 75 + s.tile.depth * 24 : Math.round(({ grunt: 3, fast: 4, tank: 7, ranged: 5 }[enemy.type] || 4) * (1 + (enemy.level - 1 || 0) * 0.16) * (enemy.elite ? 2.5 : 1));
  dropPickup(s, 'xp', xp, enemy.x, enemy.z);
  const fragmentChance = 0.12 * (1 + (p.items.salvage || 0) * 0.25 + s.meta.salvage * 0.1);
  if (enemy.boss || enemy.elite || random(s) < fragmentChance) {
    const fragment = enemy.boss ? BOSSES[enemy.bossKind].fragment : Object.keys(CHASSIS)[Math.floor(random(s) * 4)];
    if(enemy.boss&&!s.encounterReview){
      const amount=6+Math.min(8,s.tile.depth);
      s.cargo.fragments[fragment]=Math.min(1e9,(s.cargo.fragments[fragment]||0)+amount);
      effect(s,'text',enemy.x,enemy.z,{text:`${CHASSIS[fragment].name}碎片 +${amount}`,color:CHASSIS[fragment].color,life:1});
    }else dropPickup(s, 'fragment', enemy.elite ? 2 : 1, enemy.x + 0.4, enemy.z, fragment);
  }
  if (!enemy.boss && random(s) < 0.03) dropPickup(s, 'heal', 8, enemy.x - 0.35, enemy.z);
  if (enemy.boss) {
    if(!s.encounterReview&&BOSS_REWARDS[enemy.bossKind]){
      const key=`${s.tile.key}:${enemy.lair?'lair':enemy.gateDir}:${enemy.bossKind}`;
      recordBossVictory(s.campaign,s.cargo,key,enemy.bossKind);
      effect(s,'ring',enemy.x,enemy.z,{radius:3.2,color:CRAFTED_WEAPONS[BOSS_REWARDS[enemy.bossKind].weapon].color,life:.8});
    }
    const pairedLair=enemy.lair&&lairFor(s.stage)?.partner;
    const phaseInProgress=pairedLair&&(s.duoReset?.ultimate&&s.time<s.duoReset.end||
      s.effects.some(e=>e.bossUltimate&&isAttackWarning(e)));
    s.effects = s.effects.filter(e => e.owner !== enemy.id || (e.type !== 'telegraph' && e.type !== 'groundWave'));
    if (pairedLair) {
      const defeated = Array.isArray(s.tile.lairDefeats) ? s.tile.lairDefeats : [];
      s.tile.lairDefeats = [...new Set([...defeated, enemy.bossKind])];
      const survivor=s.enemies.find(e=>e.boss&&e.lair&&e.hp>0);
      if (survivor) {
        s.duoFollowUp = null;
        s.duoTactics=true;
        if(phaseInProgress){
          survivor.phaseHandoff=true;
          survivor.regularSolo=true;
        }
        const reset=s.duoReset;
        const finishing=reset?.owner===survivor.id&&s.time<reset.end;
        const committed=survivor.rush||s.effects.some(e=>e.owner===survivor.id&&isAttackWarning(e));
        s.duoReset=finishing?reset:null;
        if(s.bossLastHeading?.owner!==survivor.id)s.bossLastHeading=finishing?reset:null;
        s.bossTakeoverUntil=committed||finishing?0:s.time+BOSS_TAKEOVER_DELAY;
        s.bossTakeover=s.bossTakeoverUntil?{owner:survivor.id,start:s.time,end:s.bossTakeoverUntil}:null;
        if(finishing){
          setSoloBossRecovery(s,survivor,reset);
        }else if(!committed){
          s.dualAttackReadyAt=s.bossTakeoverUntil;
          survivor.attackCooldown=Math.min(survivor.attackCooldown,BOSS_TAKEOVER_DELAY);
        }
        s.bullets = s.bullets.filter(b => !b.enemy || b.owner !== enemy.id);
        saveProgress(s);
        notice(s,`${enemy.name}已击破 · 对应武装收入货舱，返航后装配`,5);
        return true;
      }
    }
    s.bossDefeated = true; s.bossActive = false;
    s.portalGrace=Math.max(s.portalGrace,DEFEAT_PROFILES.boss.settle);
    p.energy = 100;
    s.bullets = s.bullets.filter(b => !b.enemy);
    if(enemy.lair){
      Object.keys(DIRECTIONS).forEach((dir,i)=>unlockGate(s,dir,i===0));
      s.effects = s.effects.filter(e => e.variant !== 'eliteArrival');
      s.enemies=s.enemies.filter(e=>e.boss||e.hp<=0);
      syncArchiveTerminal(s);
      saveProgress(s);
      notice(s,`${enemy.name}已击破 · 武装收入货舱，四向航道开启`,7);
    }else{
      unlockGate(s, enemy.gateDir);
      saveProgress(s);
      notice(s, `${DIRECTIONS[enemy.gateDir].name}路守卫已击破 · 武装收入货舱 · 向前穿门继续探索，或走入中央黑门归航`, 7);
    }
  }
  return true;
}

function damageArea(s, x, z, radius, damage, style, color) {
  for (const e of s.enemies) if (e.hp > 0 && Math.hypot(e.x - x, e.z - z) <= radius + e.radius) {
    damageEnemy(s,e,damage,s.player.id,{x,z,impactWeight:1},{style,color,skillHit:true});
  }
}

function nearestEnemy(s, origin, maxRange = 30, except = null, meleeRadius = null) {
  let target = null, best = maxRange, trap = null, trapDistance = maxRange;
  for (const e of s.enemies) {
    if (e.hp <= 0 || bossArriving(s,e) || except?.has(e.id)) continue;
    const d = dist(e, origin);
    if (meleeRadius !== null && d > meleeRadius + e.radius) continue;
    if (e.trap) {
      if (d < trapDistance) { trap = e; trapDistance = d; }
      continue;
    }
    if (d < best) { target = e; best = d; }
  }
  return target || trap;
}

export const droneCount = level => level > 0 ? 1 + Math.floor(level / 4) : 0;
export function droneLaunch(actor, time, slot) {
  const angle = time * 2 + slot * TAU / 3;
  return { id: actor.id, x: actor.x + Math.cos(angle) * 1.6, z: actor.z + Math.sin(angle) * 1.6, y: actor.y + 0.4 };
}

function fireBullet(s, origin, target, options) {
  const dx = target.x - origin.x, dz = target.z - origin.z;
  const d = Math.hypot(dx, dz) || 1;
  const speed = options.speed || 25;
  const bullet={ id: id(s), x: origin.x, z: origin.z, y: (origin.y || 0) + 0.9, vx: dx / d * speed, vz: dz / d * speed, life: 3.5, size: 0.18, color: '#9cf9dd', enemy: false, owner: origin.id || 0, ...options };
  if(bullet.missile){bullet.age=0;bullet.launchX=bullet.x;bullet.launchZ=bullet.z;bullet.trail=[];bullet.trailClock=0;bullet.launchSide=options.launchSide||0;}
  s.bullets.push(bullet);return bullet;
}

function chainArc(s, first, amount, damage, color, radius = 8, origin = s.player, weapon = null) {
  let from = origin, target = first, previousContact;
  const hit = new Set();
  for (let n = 0; target && n < amount; n++) {
    const trace=effect(s, 'arc', from.x, from.z, { tx: target.x, tz: target.z, color, life: 0.28, ...(n===0&&weapon?{sourceId:origin.id,weapon}:{}) });
    if(previousContact)trace.fromContact=previousContact;
    damageEnemy(s,target,damage*Math.max(.35,1-n*.06),origin.id,null,{style:'arc',color,from,trace});
    previousContact=trace.aimContact;
    hit.add(target.id); from = target; target = nearestEnemy(s, from, radius, hit);
  }
}

function fireWeapon(s, w, values, p = s.player) {
  const level = w.level, color = CRAFTED_WEAPONS[w.armamentId]?.color||WEAPONS[w.id].color;
  const { damage, interval, radius, shots, targets, secondaryDamage } = weaponBaseStats(w.id, level);
  const lance = w.id === 'lance';
  const range = lance ? 42 : (w.id === 'arc' ? 16 : 28) + (p.pilot === 'sniper' ? 6 : 0);
  const target = nearestEnemy(s, p, range, null, w.id === 'blade' ? radius : null);
  if (!target) return 0.1;
  const mult = values.damage*(1+(w.tuning||0)*.08)*(p.pilot==='raider'&&w.id==='missile'?1.10:1);
  if (w.id === 'beam' || w.id === 'nova' || lance) {
    const nova = w.id === 'nova';
    const dx = target.x - p.x, dz = target.z - p.z, length = Math.hypot(dx, dz) || 1;
    const ux = dx / length, uz = dz / length;
    p.shotCue={elapsed:0,kind:w.id,yaw:Math.atan2(ux,uz)};
    effect(s,'weaponMuzzle',p.x,p.z,{sourceId:p.id,weapon:w.id,level,yaw:Math.atan2(ux,uz),color,radius:.18+level*.012,life:.22});
    const trace=effect(s, 'beam', p.x, p.z, { sourceId: p.id, y: p.y + 0.9, tx: p.x + ux * range, tz: p.z + uz * range, radius: nova ? 0.45 : 0.12 + level * 0.025, color, life: 0.18, weapon:w.id });
    let pierce = targets;
    const aligned = s.enemies.filter(e => {
      const ex = e.x - p.x, ez = e.z - p.z;
      return e.hp > 0 && ex * ux + ez * uz > 0 && dist(e, p) <= range + (lance ? 0 : 1) && Math.abs(ex * uz - ez * ux) < e.radius + (nova ? 1 : lance ? .19 : .3);
    }).sort((a, b) => Number(!!a.trap) - Number(!!b.trap) || dist(a, p) - dist(b, p));
    for (const e of aligned) {
      if (pierce-- <= 0) break;
      damageEnemy(s,e,damage*mult,p.id,{x:p.x,z:p.z,impactWeight:level/10},{style:'beam',color,heavyHit:level>=7,trace});
    }
    if (nova) {fireBullet(s,p,target,{speed:22,size:.3,color:'#ffbb7a',missile:true,target:target.id,blast:4.4,damage:secondaryDamage*mult,nova:true});p.missileCue={elapsed:0};}
    return interval;
  }
  if (w.id === 'missile') {
    p.missileCue={elapsed:0};
    const enemies = shots > 1 ? s.enemies.filter(e => e.hp > 0 && !e.trap) : [];
    for (let i = 0; i < shots; i++) {
      const chosen = i ? enemies[Math.floor(random(s) * enemies.length)] || target : target;
      fireBullet(s, { id: p.id, x: p.x + i * 0.5, z: p.z, y: p.y }, chosen, { speed: 15, size: 0.3, color, missile: true, launchSide:i%2, target: chosen.id, blast: radius, damage: damage * mult });
    }
    return interval;
  }
  if (w.id === 'blade' || w.id === 'storm') {
    const storm = w.id === 'storm';
    if (dist(target, p) > radius + target.radius && !storm) return 0.12;
    p.shotCue={elapsed:0,kind:'blade',yaw:p.yaw};
    effect(s, 'weaponSlash', p.x, p.z, { sourceId:p.id,weapon:w.id,level,radius,color,life:.35,yaw:p.yaw });
    for (const e of s.enemies) if (e.hp > 0 && dist(e, p) < radius + e.radius) {
      damageEnemy(s,e,damage*mult,p.id,{x:p.x,z:p.z,impactWeight:Math.max(.5,level/10)},{style:'blade',color,heavyHit:level>=7});
    }
    if (storm) chainArc(s, nearestEnemy(s, p, 18), 6 + level, secondaryDamage * mult, color, 10, p, 'storm');
    return interval;
  }
  if (w.id === 'drone') {
    const available = s.enemies.filter(e => e.hp > 0 && (target.trap || !e.trap) && dist(e, p) < range).sort((a, b) => dist(a, p) - dist(b, p));
    const headings = [];
    for (let i = 0; i < shots; i++) {
      const bullet = fireBullet(s, droneLaunch(p, s.time, i), available[i % available.length] || target, { color, speed: 31, damage: damage * mult });
      headings.push(Math.atan2(bullet.vx, bullet.vz));
    }
    p.droneVolley = { time: s.time, headings };
    return interval;
  }
  if (w.id === 'arc') {
    const healthBefore=target.hp;
    chainArc(s, target, targets, damage * mult, color, 8, p, 'arc');
    if(w.armamentId==='sporeArc'&&!target.trap&&target.hp<healthBefore&&s.time>=(p.sporeHealAt||0)){
      p.hp=Math.min(p.maxHp,p.hp+1);p.sporeHealAt=s.time+1;
    }
    return interval;
  }
  return 1;
}

function choiceCandidates(s, loot = false) {
  const p = s.player, candidates = [];
  if (loot) {
    for (const [key, item] of Object.entries(ITEMS)) if ((p.items[key] || 0) < item.maxStacks) {
      candidates.push({ id: key, kind: 'item', name: item.name, description: item.description, rarity: key === 'life' ? 'rare' : 'common' });
    }
    return candidates;
  }
  for (const [key, weapon] of Object.entries(WEAPONS)) {
    if (weapon.crafted) continue;
    const owned = p.weapons.find(w => w.id === key);
    if ((!owned && (weapon.fused || p.weapons.length >= 3)) || (owned && owned.level >= weapon.maxLevel)) continue;
    const amount = owned && random(s) < 0.18 ? Math.min(2, weapon.maxLevel - owned.level) : 1;
    const next = (owned?.level || 0) + amount;
    candidates.push({ id: key, kind: 'weapon', amount, name: weapon.name, description: `${owned ? `升至 ${next} 级` : '装备新武器 · 1 级'}。${weapon.description}`, rarity: amount === 2 ? 'rare' : 'common', weight: owned ? 4 : 5 });
  }
  for (const [key, mod] of Object.entries(MODS)) {
    const level = p.mods[key] || 0;
    if ((level === 0 && Object.keys(p.mods).length >= 3) || level >= mod.maxLevel) continue;
    candidates.push({ id: key, kind: 'mod', amount: 1, name: mod.name, description: `${level ? `升至 ${level + 1} 级` : '安装新改装 · 1 级'}。${mod.description}`, rarity: 'common', weight: 1.3 });
  }
  candidates.push({ id: 'repair', kind: 'supply', name: '快速整备', description: '恢复 35% 最大耐久，并补充 25 点核心能量。', rarity: 'common', weight: 0.2 });
  return candidates;
}

function reviewReward(level) {
  const id = ['arc','blade','beam'][(level - 2) % 3];
  return {id,kind:'weapon',amount:1,name:WEAPONS[id].name,description:`${WEAPONS[id].name}强化1级`,rarity:'common'};
}

function dealChoices(s, loot = false) {
  if (s.encounterReview && !loot) {
    s.choices = [reviewReward(s.player.level)];
    s.pendingChoice = copyPendingChoice({mode:'upgrade',choices:s.choices});
    return;
  }
  const pool = choiceCandidates(s, loot);
  const capped = loot ? [] : s.player.weapons.filter(({id,level}) => level >= WEAPONS[id].maxLevel && !WEAPONS[id].crafted);
  const normalSlots = capped.length ? 2 : 3;
  s.choices = [];
  while (s.choices.length < normalSlots && pool.length) {
    let n = random(s) * pool.reduce((sum, c) => sum + (c.weight || 1), 0), index = 0;
    while (index < pool.length - 1 && (n -= pool[index].weight || 1) > 0) index++;
    s.choices.push(pool.splice(index, 1)[0]);
  }
  if (capped.length) s.choices.push(weaponSalvageChoice(capped[Math.floor(random(s) * capped.length)].id));
  s.pendingChoice = copyPendingChoice({ mode: loot ? 'loot' : 'upgrade', choices: s.choices });
}

function advanceLevel(s) {
  const p=s.player;
  p.xp -= p.xpNext; p.level++; p.xpNext = experienceNeeded(p.level);
  if (p.level === 5 || p.level === 12) {
    p.evolution++; p.hp = p.maxHp;
    for (const ally of s.allies) if (!ally.down) ally.hp = ally.maxHp;
    effect(s, 'ring', p.x, p.z, { radius: 7, color: '#f3e2aa', life: 1.2 });
    notice(s, p.level === 5 ? '第一次突破 · 全武器伤害提升，耐久全满' : '第二次突破 · 机体完全觉醒，耐久全满', 5);
  }
}

function levelUp(s) {
  const p = s.player;
  if (s.mode !== 'playing' || p.xp < p.xpNext) return;
  if (s.encounterReview && s.encounterMode === 'grouped') {
    const rewards=[];
    while (p.xp >= p.xpNext) { advanceLevel(s); rewards.push(reviewReward(p.level)); }
    s.choices=[{id:'batch',kind:'bundle',name:`安装 ${rewards.length} 项强化`,description:rewards.map(r=>r.name+' +1').join(' · '),rewards}];
    s.mode='upgrade';
  } else {
    advanceLevel(s);
    s.mode = 'upgrade'; dealChoices(s);
  }
  if (s.encounterReview) s.encounterReview.prompts++;
  saveProgress(s);
}

function applyUpgrade(s,choice) {
  const p=s.player;
  if (choice.kind === 'salvage') {
    if (!p.weapons.some(w => w.id === choice.id && w.level >= WEAPONS[w.id].maxLevel)) return false;
    creditWeaponSalvage(s.campaign);
    notice(s, `备用武器已回收 · ${WEAPON_SALVAGE_PAY.resources} 建造资源、${WEAPON_SALVAGE_PAY.attack} 火控合金已入库`, 5);
  } else if (choice.kind === 'weapon') {
    const owned = p.weapons.find(w => w.id === choice.id);
    if (owned) owned.level = Math.min(WEAPONS[choice.id].maxLevel, owned.level + choice.amount);
    else if (p.weapons.length < 3 && !WEAPONS[choice.id].fused) p.weapons.push({ id: choice.id, level: 1, cooldown: 0 });
    else return false;
  } else if (choice.kind === 'mod') {
    if (!p.mods[choice.id] && Object.keys(p.mods).length >= 3) return false;
    const before = p.maxHp;
    p.mods[choice.id] = Math.min(MODS[choice.id].maxLevel, (p.mods[choice.id] || 0) + choice.amount);
    p.maxHp = stats(s).maxHp;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp - before);
    for (const ally of s.allies) {
      const oldMax = ally.maxHp; ally.maxHp = stats(s, ally).maxHp;
      if (!ally.down) ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp - oldMax);
    }
  } else if (choice.kind === 'item') {
    if (choice.id === 'repair') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.4);
    else p.items[choice.id] = Math.min(ITEMS[choice.id].maxStacks, (p.items[choice.id] || 0) + 1);
  } else { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35); p.energy = Math.min(100, p.energy + 25); }
  return true;
}

export function choose(s, index) {
  if (!['upgrade', 'loot'].includes(s.mode) || !Number.isInteger(index) || !s.choices[index]) return false;
  const choice=s.choices[index];
  if (choice.kind === 'bundle' && s.encounterReview) {
    for (const reward of choice.rewards) if (!applyUpgrade(s,reward)) return false;
  } else if (!applyUpgrade(s,choice)) return false;
  if (s.encounterReview) s.encounterReview.confirmations++;
  s.choices = []; s.pendingChoice = null; s.mode = 'playing';
  levelUp(s);
  saveProgress(s);
  return true;
}

export function reroll(s) {
  if (s.encounterReview) return false;
  if (!['upgrade', 'loot'].includes(s.mode) || s.rerolls <= 0) return false;
  s.rerolls--; dealChoices(s, s.mode === 'loot'); saveProgress(s); return true;
}

export function skipChoice(s) {
  if (s.encounterReview) return false;
  if (!['upgrade', 'loot'].includes(s.mode)) return false;
  s.player.energy = Math.min(100, s.player.energy + 20); s.choices = []; s.pendingChoice = null; s.mode = 'playing'; levelUp(s); saveProgress(s); return true;
}

export function nearestPOI(s) {
  let nearest = null, closest = 4.8;
  for (const poi of s.pois) {
    const distance = dist(poi, s.player);
    if (!poi.used && distance <= closest) { nearest = { ...poi, distance }; closest = distance; }
  }
  return nearest;
}

export function interact(s) {
  if (s.mode !== 'playing' || s.cinematic > 0) return false;
  const nearby = nearestPOI(s);
  if (!nearby) return false;
  if (nearby.type==='scientist' && nearby.distance<=3.1 && s.campaign.research.rescue==='accepted') {
    s.campaign.research.rescue='carrying';
    s.pois.find(p=>p.id===nearby.id).used=true;
    notice(s,'顾博士已登机 · 通过归航黑门返回基地',6);
    saveProgress(s);
    return true;
  }
  if (nearby.type==='archiveTerminal' && nearby.distance<=3.1 && s.bossDefeated
      && s.campaign.archive.accepted && archiveBlueprint(s.campaign) && calibrateArchive(s.campaign)) {
    s.pois.find(p=>p.id===nearby.id).used=true;
    notice(s,'分析完成 · 39 建造资源与 3 火控合金已入库，可在工坊制造折光狙击型',6);
    saveProgress(s);
    return true;
  }
  if (nearby.type === 'freightEntrance' && nearby.distance <= 3.1) {
    const f = s.campaign.freight;
    return startFreight(s, f.support, f.entrance);
  }
  if (s.freight) return dist(s.player, nearby) <= 3.1 && freightInteract(s, s.pois.find(p => p.id === nearby.id));
  return activatePOI(s, s.pois.find(p => p.id === nearby.id), true);
}

function markUsed(s, poi) {
  poi.used = true;
  if (!s.tile.usedPois.includes(poi.uid)) s.tile.usedPois.push(poi.uid);
}

function fusionRecipe(s) {
  return FUSIONS.find(f => !s.player.weapons.some(w => w.id === f.id) && f.ingredients.every(key => s.player.weapons.some(w => w.id === key && w.level >= 8)));
}

function openBasePortal(s) {
  if (s.tile.returnUnlocked) return;
  s.tile.returnUnlocked = true;
  s.portalGrace = Math.max(s.portalGrace, 2);
  const portal = s.pois.find(p => p.type === 'basePortal');
  if (portal) { portal.open = true; portal.label = '归航黑门'; }
}

function wakeGuardian(s, poi) {
  if (s.bossActive || s.tile.gates[poi.dir]) return false;
  const kind = guardianKind(s.stage, poi.dir), data = BOSSES[kind], vector = DIRECTIONS[poi.dir];
  const maxHp = Math.round(data.hp * difficultyAt(s.tile.x,s.tile.z).guardianHealth);
  poi.used = true; s.bossActive = true;
  s.enemies.push({ id: id(s), type: 'boss', bossKind: kind, name: data.name, gateDir: poi.dir, x: vector.x * 37 * MAP_SCALE, z: vector.z * 37 * MAP_SCALE, y: 0, hp: maxHp, maxHp, radius: data.radius, boss: true, yaw: Math.atan2(-vector.x, -vector.z), attackCooldown: 2.4, pattern: 0, contactCooldown: 0, hit: 0, level: 1 + s.tile.depth * 2, arrival: bossArrival(s,kind) });
  notice(s, `${DIRECTIONS[poi.dir].name}路守卫 · ${data.name}苏醒`, 6);
  return true;
}

function activatePOI(s, poi, manual = false) {
  if (s.encounterReview) return false;
  const p = s.player;
  if (!poi || poi.used) return false;
  if (poi.type === 'chest') {
    markUsed(s, poi); s.mode = 'loot'; dealChoices(s, true); saveProgress(s);
  } else if (poi.type === 'heal') {
    const team = [p, ...s.allies];
    if (team.every(a => a.hp >= a.maxHp)) { if (manual) notice(s, '全队耐久完好，维修站为你保留'); return false; }
    for (const actor of team) { actor.hp = Math.min(actor.maxHp, actor.hp + actor.maxHp * 0.65); actor.down = false; }
    markUsed(s, poi);
    effect(s, 'ring', p.x, p.z, { radius: 3, color: '#88ffb7', life: 0.6 });
    notice(s, '全队维修完成 · 恢复 65% 最大耐久');
  } else if (poi.type === 'rescue' || poi.type === 'support') {
    const pilot = poi.pilot || s.tile.rescuePilot;
    if (pilot && !s.campaign.pilots.includes(pilot) && !s.cargo.rescued.includes(pilot)) s.cargo.rescued.push(pilot);
    markUsed(s, poi);
    notice(s, `${PILOTS[pilot]?.name || '驾驶员'}已获救 · 回基地后可编入队伍`, 6);
  } else if (poi.type === 'fusion') {
    const fusion = fusionRecipe(s);
    if (!fusion) {
      if (manual) notice(s, '融合需要同组两把武器均达 8 级：光束与导弹，或刃环与电弧', 6);
      return false;
    }
    p.weapons = p.weapons.filter(w => !fusion.ingredients.includes(w.id));
    p.weapons.push({ id: fusion.id, level: 1, cooldown: 0 });
    markUsed(s, poi); effect(s, 'ring', p.x, p.z, { radius: 8, color: WEAPONS[fusion.id].color, life: 1 });
    notice(s, `${fusion.name}已装配 · 腾出一个武器槽`, 6);
  } else if (poi.type === 'guardian') {
    return wakeGuardian(s, poi);
  } else if (poi.type === 'gate') {
    if (!s.tile.gates[poi.dir]) { if (manual) notice(s, `先击败${DIRECTIONS[poi.dir].name}路守卫，才能穿过这条航路`); return false; }
    if (s.portalGrace > 0) return false;
    const vector = DIRECTIONS[poi.dir];
    s.tile.elapsed = s.stageTime;
    const target = ensureTile(s, `${s.tile.x + vector.x},${s.tile.z + vector.z}`);
    buildTile(s, target, vector.opposite);
    saveProgress(s);
    notice(s, `${STAGES[s.stage].name} · 坐标 ${s.tile.key} · 难度第 ${difficultyAt(s.tile.x,s.tile.z).layer} 层`, 5);
  } else if (poi.type === 'basePortal') {
    if (!s.tile.returnUnlocked && s.stageTime < 75) { if (manual) notice(s, `归航黑门还需 ${Math.ceil(75 - s.stageTime)} 秒，击败任一守卫可立即开启`); return false; }
    if (s.portalGrace > 0) return false;
    const research=s.campaign.research;
    if (research.rescue==='carrying') {
      research.rescue='rescued';
      const returned=returnToBase(s);
      notice(s,'顾博士安全返航 · 研究院已开放',6);
      return returned;
    }
    return returnToBase(s);
  }
  return true;
}

function automaticInteractions(s) {
  if (s.encounterReview || s.freight) return;
  if (s.stageTime >= 75) openBasePortal(s);
  const portal = s.pois.find(poi => poi.type === 'basePortal');
  if (portal && !portal.open) portal.label = `归航黑门 · ${Math.max(0, Math.ceil(75 - s.stageTime))} 秒`;
  for (const poi of s.pois) {
    if (poi.used) continue;
    const range = poi.type === 'guardian' ? 9 : poi.type === 'gate' ? 3.6 : 3.1;
    if (dist(s.player, poi) > range) continue;
    const revision = s.mapRevision;
    activatePOI(s, poi);
    if (s.mode !== 'playing' || s.mapRevision !== revision) return;
  }
}

export function controlTime(s) {
  return Math.max(0, (s.player.controlUntil || 0) - s.time);
}

export function dash(s, direction) {
  const p = s.player;
  if (s.mode !== 'playing' || s.cinematic > 0 || p.dashCooldown > 0 || controlTime(s) > 0) return false;
  p.dashCooldown = Math.max(1.6, 3.2 - (p.mods.stride || 0) * 0.12);
  p.dashTime = 0.23; p.invulnerable = Math.max(p.invulnerable, 0.42);
  if(direction&&Math.hypot(direction.x,direction.z)>.015)p.yaw=Math.atan2(direction.x,direction.z);
  s.skillInput = null;
  p.frameCast = null;
  s.effects = s.effects.filter(e => e.sourceId !== p.id || !['frameAim', 'frameCharge', 'frameGuard'].includes(e.type));
  p.dashX = Math.sin(p.yaw); p.dashZ = Math.cos(p.yaw);
  effect(s, 'dashWake', p.x, p.z, {
    y:p.y,yaw:p.yaw,color:CHASSIS[p.chassis].color,life:.54,
    path:[{x:p.x,y:p.y,z:p.z}],
  });
  return true;
}

export function jump(s) {
  const p = s.player;
  if (s.mode !== 'playing' || s.cinematic > 0 || p.y > 0.04 || p.vy > 0 || controlTime(s) > 0) return false;
  p.vy = s.stage === 2 ? 7.4 : s.stage === 1 ? 6.7 : 8.3;
  return true;
}

function frameGuarding(actor, origin) {
  const cast = actor.frameCast;
  if (actor.down || !origin || (cast?.chassis !== 'bulwark' && (cast?.chassis !== 'breaker' || cast.pulses))) return false;
  const dx = origin.x - actor.x, dz = origin.z - actor.z, d = Math.hypot(dx, dz);
  return d < .001 || (dx * Math.sin(cast.yaw) + dz * Math.cos(cast.yaw)) / d >= Math.cos(cast.chassis === 'breaker' ? Math.PI * 50 / 180 : .9);
}

function volleyYaw(s, actor, fallback) {
  if(s.encounterMode!=='grouped'||actor!==s.player||actor.chassis!=='lancer')return fallback;
  const range=FRAME_SKILLS.lancer.range;
  const enemies=s.enemies.filter(e=>e.hp>0&&dist(e,actor)<=range);
  let yaw=fallback,best=0,nearest=Infinity;
  // At most 210 enemies; evaluate existing three-target firing lanes only on each pulse.
  for(const target of enemies){
    const angle=Math.atan2(target.x-actor.x,target.z-actor.z),ux=Math.sin(angle),uz=Math.cos(angle);
    let hits=0;
    for(const e of enemies){const dx=e.x-actor.x,dz=e.z-actor.z,along=dx*ux+dz*uz;if(along>=0&&along<=range+e.radius&&Math.abs(dx*uz-dz*ux)<=e.radius+.6&&++hits===3)break;}
    const distance=dist(target,actor);
    if(hits>best||(hits===best&&distance<nearest)){best=hits;nearest=distance;yaw=angle;}
  }
  return yaw;
}

export function frameSkillCooldown(s, chassis) {
  if (chassis==='refractor' && s.campaign.archive?.upgrade>=3) return 10;
  return chassis === 'breaker' && s.campaign.freight?.upgrade >= 3 ? 11 : FRAME_SKILLS[frameSkillKey(s.campaign,chassis)]?.cooldown || 0;
}

export function frameRange(s, chassis) {
  return chassis==='refractor'&&s.campaign.archive?.upgrade>=2 ? 50 : FRAME_SKILLS[frameSkillKey(s.campaign,chassis)].range;
}

function refractorTarget(s,actor,range,includeMark){
  return s.enemies.filter(e=>e.hp>0&&!e.trap&&!e.hatchWarningId&&dist(e,actor)<=range
    && (e.exposedTime>0 || includeMark && e.refractorMarkUntil>s.time))
    .sort((a,b)=>Number(includeMark&&b.refractorMarkUntil>s.time)-Number(includeMark&&a.refractorMarkUntil>s.time)
      || dist(a,actor)-dist(b,actor))[0];
}

export function frameSkill(s, actor = s.player) {
  const frame = frameSkillKey(s.campaign,actor.chassis);
  const skill = FRAME_SKILLS[frame];
  if (!skill || (skill.playerOnly && actor !== s.player && actor.chassis!=='research') || s.mode !== 'playing' || s.cinematic > 0 || actor.down || actor.hp <= 0 || actor.frameCooldown > 0 || actor.frameCast || actor.dashTime > 0) return false;
  if (actor === s.player && controlTime(s) > 0) return false;
  const support = frame === 'seraph', hunt = frame === 'wisp';
  const refractor=frame==='refractor', range=frameRange(s,actor.chassis);
  const weak = refractor ? refractorTarget(s,actor,range,actor.pilot==='sniper') : null;
  const target = support ? null : weak || nearestEnemy(s, actor, range);
  const breaker = frame === 'breaker';
  if (!target && !support && frame !== 'bulwark' && !breaker) {
    if (actor === s.player) notice(s, '射程内没有目标 · 靠近敌人再释放机体技', 2);
    return false;
  }
  const aim = target && !hunt && (!breaker || actor !== s.player);
  const yaw = volleyYaw(s,actor,aim ? Math.atan2(target.x - actor.x, target.z - actor.z) : actor.yaw);
  actor.frameCast = { chassis: frame, yaw, elapsed: 0, pulses: 0, lastPulse: -1, pulseTimes: [] };
  if (hunt) {
    actor.frameCast.hunted = new Set();
    actor.frameCast.huntBearing = Math.atan2(target.x - actor.x, target.z - actor.z);
  }
  actor.frameCooldown = frameSkillCooldown(s, actor.chassis);
  if (frame === 'bulwark') effect(s, 'frameGuard', actor.x, actor.z, { sourceId: actor.id, yaw, y: (actor.y || 0) + 1.7, radius: 2.6, color: skill.color, life: skill.duration });
  else if (breaker) effect(s, 'frameGuard', actor.x, actor.z, { sourceId:actor.id, yaw, radius:1.45, color:skill.color, life:skill.windup + BREAKER_PUSH_TIME });
  else if (!skill.playerOnly) {
    effect(s, 'frameAim', actor.x, actor.z, { sourceId: actor.id, yaw, range, width: frame === 'weissritter' ? 2.4 : refractor ? 1 : 1.2, color: skill.color, life: skill.windup });
    effect(s, 'frameCharge', actor.x, actor.z, { chassis:frame, sourceId: actor.id, yaw, radius: frame === 'weissritter' ? 1.05 : .65, color: skill.color, life: skill.windup });
  }
  else effect(s, 'frameCharge', actor.x, actor.z, { chassis:frame, sourceId: actor.id, yaw, radius: .48, color: skill.color, life: skill.windup });
  if (actor === s.player) { notice(s, `${skill.name} · ${support ? '护航系统充能' : hunt ? '浮炮出击' : frame === 'bulwark' || breaker ? '正面防线展开' : s.encounterMode==='grouped'&&actor.chassis==='lancer'?'逐发校准射界':'射界已锁定'}`, 2); saveProgress(s); }
  return true;
}

function advanceBreaker(s, actor, cast, dt) {
  const windup = FRAME_SKILLS.breaker.windup;
  const before = clamp(cast.elapsed - windup, 0, BREAKER_PUSH_TIME);
  cast.elapsed += dt;
  if (cast.pulses) {
    if (cast.elapsed >= Math.max(FRAME_SKILLS.breaker.duration, cast.lastPulse + .24)) actor.frameCast = null;
    return;
  }
  actor.yaw = cast.yaw;
  const elapsed = clamp(cast.elapsed - windup, 0, BREAKER_PUSH_TIME);
  if (elapsed <= before) return;
  const x = actor.x, z = actor.z, sx = Math.sin(cast.yaw), sz = Math.cos(cast.yaw);
  let distance = (s.campaign.freight.upgrade >= 2 ? 6.5 : 5.5) * (elapsed - before) / BREAKER_PUSH_TIME;
  for (const enemy of s.enemies) {
    if (enemy.hp <= 0 || (!enemy.boss && !enemy.freightElite && enemy.type !== 'tank')) continue;
    const dx = enemy.x - x, dz = enemy.z - z, radius = enemy.radius + .76;
    const ahead = dx * sx + dz * sz, across = dx * sz - dz * sx;
    if (ahead >= 0 && Math.abs(across) < radius) {
      const edge = ahead - Math.sqrt(radius ** 2 - across ** 2);
      if (edge <= distance) { distance = Math.max(0, edge); cast.strike = true; }
    }
  }
  actor.x += sx * distance; actor.z += sz * distance;
  resolveRocks(s, actor, .65);
  if (Math.hypot(actor.x - x - sx * distance, actor.z - z - sz * distance) > 1e-5) {
    actor.x = x; actor.z = z; cast.strike = true;
  }
  if (elapsed >= BREAKER_PUSH_TIME - 1e-8) cast.strike = true;
}

function releaseBreaker(s, actor) {
  const cast = actor.frameCast;
  if (cast?.chassis !== 'breaker' || !cast.strike || cast.pulses || actor.down) return;
  cast.pulses = 1;
  cast.lastPulse = cast.elapsed;
  cast.pulseTimes = [cast.elapsed];
  const sx = Math.sin(cast.yaw), sz = Math.cos(cast.yaw);
  const wardBonus = cast.wardBonus || 0;
  const push = (s.campaign.freight.upgrade >= 2 ? 2.5 : 2) + (cast.counter ? 1+wardBonus*.25 : 0);
  const color = cast.counter ? '#8edaff' : FRAME_SKILLS.breaker.color;
  const damage = (90 + 10 * s.player.level) * stats(s, actor).damage * (1+wardBonus*.08);
  effect(s, 'frameSlash', actor.x, actor.z, { chassis: 'breaker', sourceId: actor.id, yaw: cast.yaw, radius: 3.1, color, counter: !!cast.counter, life: .32 });
  for (const enemy of s.enemies) {
    const dx = enemy.x - actor.x, dz = enemy.z - actor.z, distance = Math.hypot(dx, dz);
    if (enemy.hp <= 0 || distance > 3.1 + enemy.radius || dx * sx + dz * sz < distance * .45) continue;
    const covered = s.obstacles.some(obstacle => {
      if (actor.y > obstacle.h) return false;
      const ox = obstacle.x - actor.x, oz = obstacle.z - actor.z;
      const along = (ox * dx + oz * dz) / Math.max(.001, distance);
      return along > 0 && along < distance && Math.abs(ox * dz - oz * dx) < obstacle.r * distance;
    });
    if (covered) continue;
    damageEnemy(s,enemy,damage,actor.id,{x:actor.x,z:actor.z,impactWeight:1},{style:'blast',color,skillHit:true});
    if (!enemy.boss && !enemy.elite && !enemy.freightElite) {
      enemy.x += sx * push; enemy.z += sz * push;
      resolveRocks(s, enemy, enemy.radius);
    }
  }
}

function updateFrameSkill(s, actor, dt) {
  const cast = actor.frameCast;
  if (!cast) return;
  if (actor.down || actor.hp <= 0) { actor.frameCast = null; return; }
  if (cast.chassis === 'breaker') return advanceBreaker(s, actor, cast, dt);
  const skill = FRAME_SKILLS[cast.chassis], heavy = cast.chassis === 'bulwark', knight = cast.chassis === 'weissritter';
  cast.elapsed += dt;
  const hunt = cast.chassis === 'wisp', support = cast.chassis === 'seraph';
  const pulseCount = cast.chassis === 'lancer' || hunt ? 3 : 1;
  while (cast.pulses < pulseCount && cast.elapsed + 1e-6 >= skill.windup + cast.pulses * (hunt ? .095 : .14)) {
    cast.yaw=volleyYaw(s,actor,cast.yaw);
    const ux = Math.sin(cast.yaw), uz = Math.cos(cast.yaw), mult = stats(s, actor).damage;
    cast.pulses++; cast.lastPulse = cast.elapsed;(cast.pulseTimes||=[]).push(cast.elapsed);
    if (hunt) {
      const e = nearestEnemy(s, actor, skill.range, cast.hunted);
      if (!e) continue;
      const lead = cast.hunted.size === 0;
      cast.hunted.add(e.id);
      const trace=effect(s, 'arc', actor.x, actor.z, { chassis:cast.chassis, sourceId:actor.id, y:(actor.y || 0)+1.55, tx:e.x, tz:e.z, color:skill.color, life:.14, roleCue:lead?'hunt':true });
      damageEnemy(s,e,(30+s.player.level*1.7)*mult,actor.id,null,{style:'arc',color:skill.color,skillHit:true,trace});
    } else if (support) {
      const strength = 26 + s.player.level * .65 + (actor.chassis==='research'&&s.campaign.research.design.role==='repair'?8:0), duration = 2.6;
      let linked = 0;
      for (const friend of [s.player, ...s.allies]) {
        if (friend.down || friend.hp <= 0 || dist(friend, actor) > skill.range) continue;
        if (friend.shield > 0 && (friend.shield >= strength || friend.shieldTime >= duration)) continue;
        friend.shield = strength; friend.shieldTime = duration; friend.shieldPilot = null;
        linked++;
        effect(s, 'escortShield', friend.x, friend.z, {
          recipientId:friend.id,sourceId:actor.id,shieldStrength:strength,color:skill.color,life:duration,
        });
      }
      effect(s, 'ring', actor.x, actor.z, { chassis:cast.chassis, sourceId:actor.id, y:.12, radius:skill.range, color:skill.color, life:.43, roleCue:linked?'escort':true });
      if(actor===s.player)notice(s, linked ? `护航护盾已展开 · ${linked} 台机体` : '现有护盾更强或持续更久 · 已保留', 2);
    } else if (heavy) {
      effect(s, 'frameSlash', actor.x, actor.z, {
        sourceId:actor.id,chassis:cast.chassis,yaw:cast.yaw,radius:skill.range,color:skill.color,life:.4,
        counter:!!cast.counter,
      });
      for (const e of s.enemies) {
        const dx = e.x - actor.x, dz = e.z - actor.z, d = Math.hypot(dx, dz);
        if (e.hp <= 0 || d > skill.range + e.radius || (dx * ux + dz * uz) < -e.radius || (dx * ux + dz * uz) / Math.max(.01, d) < .25) continue;
        damageEnemy(s,e,(54+s.player.level*2.8)*mult*(cast.counter?1.4:1),actor.id,{x:actor.x,z:actor.z,impactWeight:1},{style:'blade',color:skill.color,skillHit:true});
        const push = e.boss ? .3 : 2.6;
        e.x += dx / Math.max(.01, d) * push; e.z += dz / Math.max(.01, d) * push; resolveRocks(s, e, e.radius);
      }
    } else {
      const refractor=cast.chassis==='refractor', range=frameRange(s,cast.chassis);
      const width = knight ? 1.2 : refractor ? .50 : .6;
      const trace=effect(s, 'beam', actor.x, actor.z, { chassis:cast.chassis, sourceId: actor.id, yaw:cast.yaw, y: (actor.y || 0) + 2.6, tx: actor.x + ux * range, tz:actor.z+uz*range, radius:knight?.65:.23,color:skill.color,life:knight?.26:.16,frameShot:true,pulse:cast.pulses });
      const aligned = s.enemies.filter(e => { const dx = e.x - actor.x, dz = e.z - actor.z, along = dx * ux + dz * uz; return e.hp > 0 && along >= 0 && along <= range + e.radius && Math.abs(dx * uz - dz * ux) <= e.radius + width; }).sort((a, b) => dist(a, actor) - dist(b, actor));
      const hits=knight||refractor?aligned:aligned.slice(0,3);
      for (const e of hits) {
        const damage=refractor ? (100+s.player.level*5.4)*(e.exposedTime>0?1.25:1) : knight ? 95+s.player.level*5 : 24+s.player.level*1.6;
        const marked=refractor&&actor.pilot==='sniper'&&e.refractorMarkUntil>s.time;
        const bonus=marked ? .25+(pilotGrowth(s.campaign,'sniper').level-1)*.05 : 0;
        damageEnemy(s,e,damage*mult*(1+bonus),actor.id,{x:actor.x,z:actor.z,impactWeight:knight||refractor?1:.55},{style:'beam',color:skill.color,skillHit:true,trace});
        if(marked){
          delete e.refractorMarkUntil;
          if(actor===s.player)notice(s,'折光联动 · 穿针命中狙击标记',2);
        }
      }
      effect(s,'frameMuzzle',actor.x,actor.z,{sourceId:actor.id,chassis:cast.chassis,yaw:cast.yaw,y:(actor.y||0)+2.6,radius:knight?1.15:.65,color:skill.color,life:knight?.34:.18});
    }
  }
  if (cast.elapsed >= skill.duration) actor.frameCast = null;
}

export function ultimate(s) {
  const p = s.player;
  if (s.mode !== 'playing' || s.cinematic > 0 || p.energy < 100 || controlTime(s) > 0) return false;
  p.energy = 0;
  p.dashTime = 0;s.skillInput = null;
  for (const actor of [p, ...s.allies]) actor.frameCast = null;
  s.effects = s.effects.filter(e => !['frameAim', 'frameCharge', 'frameGuard'].includes(e.type));
  const role = PILOTS[p.pilot]?.role || 'attack';
  s.ultimateEvent = { id: id(s), pilot: p.pilot, chassis: p.chassis, name: PILOTS[p.pilot]?.ultimateName || '核心解放', kind: p.pilot==='engineer'?'emp':p.pilot==='raider'?'barrage':role === 'repair' ? 'heal' : role === 'defense' ? 'shield' : 'attack', time: s.time };
  s.cinematic = ULTIMATE_WINDUP;
  return true;
}

function skillInputBlock(s,kind,afterDash=false){
  const p=s.player;
  const cast=p.frameCast?Math.max(afterDash?.001:0,(FRAME_SKILLS[p.frameCast.chassis]?.duration??Infinity)-p.frameCast.elapsed):0;
  if(kind==='ultimate')return p.energy>=100?Math.max(0,s.cinematic,afterDash?Math.max(p.dashTime,cast):0):Infinity;
  const skill=FRAME_SKILLS[frameSkillKey(s.campaign,p.chassis)];if(!skill||p.down||p.hp<=0)return Infinity;
  // Gameplay timers stop during the pilot cut-in, so these waits are sequential.
  return Math.max(0,s.cinematic)+Math.max(0,p.dashTime,p.frameCooldown,cast);
}

export function skillInputAvailability(s,kind,afterDash=false){
  if(s.mode!=='playing'||(kind!=='frame-skill'&&kind!=='ultimate'))return 'blocked';
  if(controlTime(s)>0)return 'blocked';
  const blocked=skillInputBlock(s,kind,afterDash);
  if(afterDash){
    if(s.player.down||s.player.hp<=0||!Number.isFinite(blocked)||(kind==='frame-skill'&&s.player.frameCooldown>.24))return 'blocked';
    return blocked>0||s.skillInput?.afterDash?'bufferable':'ready';
  }
  return blocked===0?'ready':blocked<=.24?'bufferable':'blocked';
}

// Touch can chain one of each skill. Keyboard and mouse retain their single-input behavior.
export function requestSkill(s,kind,afterDash=false){
  const availability=skillInputAvailability(s,kind,afterDash);
  if(afterDash){
    if(availability==='blocked')return false;
    const pending=s.skillInput?.afterDash?s.skillInput:null;
    if(pending){
      if(pending.kind!==kind&&!pending.next)pending.next=kind;
      return 'buffered';
    }
  }
  s.skillInput=null;
  if(availability==='ready')return (kind==='ultimate'?ultimate(s):frameSkill(s))?'released':false;
  if(availability==='bufferable'){
    s.skillInput={kind,life:.30+(afterDash?skillInputBlock(s,kind,true):0),afterDash};
    return 'buffered';
  }
  return false;
}

function updateSkillInput(s,dt){
  const pending=s.skillInput;if(!pending)return;
  if(s.mode!=='playing'||(pending.afterDash&&controlTime(s)>0)||(pending.life-=dt)<-1e-8){s.skillInput=null;return;}
  if(skillInputBlock(s,pending.kind,pending.afterDash)>0)return;
  s.skillInput=null;
  if(pending.kind==='ultimate')ultimate(s);else frameSkill(s);
  if(pending.next)requestSkill(s,pending.next,true);
}

function applyUltimate(s) {
  const p = s.player, event = s.ultimateEvent, team = [p, ...s.allies];
  if (!event) return;
  const pilotBonus=pilotGrowth(s.campaign,p.pilot).level-1;
  const visual={pilot:p.pilot,kind:p.pilot==='sniper'?'sniper':event.kind,y:p.y,yaw:p.yaw,life:1.15};
  if(p.pilot==='engineer'){
    damageArea(s,p.x,p.z,14,(45+p.level*5)*stats(s).damage,'arc','#78e9e0');
    for(const enemy of s.enemies)if(enemy.hp>0&&!enemy.trap&&dist(enemy,p)<=14+enemy.radius){
      enemy.empMarkUntil=s.time+4+pilotBonus*.5;enemy.empMarkBoost=.20+pilotBonus*.03;
      effect(s,'arc',p.x,p.z,{sourceId:p.id,tx:enemy.x,tz:enemy.z,color:'#78e9e0',life:.32});
    }
    if(['seraph','research'].includes(p.chassis))p.frameCooldown*=.70;
    visual.radius=14;p.invulnerable=1.8;
  }else if(p.pilot==='raider'){
    const targets=s.enemies.filter(e=>e.hp>0&&!e.trap&&!bossArriving(s,e)&&dist(e,p)<48).sort((a,b)=>dist(a,p)-dist(b,p));
    const count=6+Math.floor(pilotBonus/2)+(p.chassis==='lancer'?2:0);
    const linked=mountedWeapon(s.campaign,'furnaceRack',p.chassis);
    for(let i=0;targets.length&&i<count;i++)fireBullet(s,{id:p.id,x:p.x+(i%2?-.7:.7),z:p.z,y:p.y},targets[i%targets.length],{
      speed:18,size:.32,color:'#ff9873',missile:true,launchSide:i%2,target:targets[i%targets.length].id,blast:3.5,
      damage:(50+p.level*4)*stats(s).damage*(1+pilotBonus*.10)*(linked?1.15:1),
    });
    if(targets.length)p.missileCue={elapsed:0};
    visual.radius=8;p.invulnerable=1.8;
  }else if (event.kind === 'heal') {
    for (const actor of team) {
      actor.hp = Math.min(actor.maxHp, actor.hp + actor.maxHp * (.7+pilotBonus*.05) + stats(s).repair * 3);
      actor.down = false; actor.invulnerable = 1.6;
    }
    visual.radius=21;
  } else if (event.kind === 'shield') {
    for (const actor of team) if (!actor.down) {
      actor.shield = actor.maxHp * (.8+pilotBonus*.05); actor.shieldTime = 12+pilotBonus; actor.invulnerable = 3.2; actor.shieldPilot = p.pilot;
    }
    visual.radius=15;
    damageArea(s,p.x,p.z,15,(120+p.level*12)*stats(s).damage,'blast','#8edaff');
  } else if (p.pilot === 'sniper') {
    const link=p.chassis==='refractor';
    const target = (link && refractorTarget(s,p,52,false)) || nearestEnemy(s, p, 48);
    const yaw = target ? Math.atan2(target.x - p.x, target.z - p.z) : p.yaw;
    const ux = Math.sin(yaw), uz = Math.cos(yaw);
    Object.assign(visual,{yaw,radius:2.5,length:52});
    for (const e of s.enemies) {
      const dx = e.x - p.x, dz = e.z - p.z;
      if (dx * ux + dz * uz < 0 || dx * ux + dz * uz > 52 || Math.abs(dx * uz - dz * ux) > e.radius + 2.5) continue;
      const hit=damageEnemy(s,e,(390+p.level*27)*stats(s).damage*(1+pilotBonus*.10),p.id,{x:p.x,z:p.z,impactWeight:1},{style:'beam',color:'#bcefff',skillHit:true});
      if(hit&&link&&e===target&&e.hp>0&&!e.trap&&!e.hatchWarningId){
        e.refractorMarkUntil=s.time+7+pilotBonus;
        effect(s,'ring',e.x,e.z,{radius:e.radius+1,color:'#73f0df',life:.55});
        visual.marked=true;
      }
    }
    p.invulnerable = 1.8;
  } else {
    p.invulnerable = 1.8;
    const radius = 20 + p.evolution * 3;
    visual.radius=radius;
    damageArea(s,p.x,p.z,radius,(190+p.level*18)*stats(s).damage*(1+pilotBonus*.10),'blast','#ffb873');
  }
  if(visual.kind==='heal'||visual.kind==='shield'){
    visual.targets=team.filter(actor=>!actor.down).map(({x,y,z})=>({x,y,z}));
  }
  effect(s,'ultimateBurst',p.x,p.z,visual);
  s.bullets = s.bullets.filter(b => !b.enemy||p.pilot==='engineer'&&dist(b,p)>14);
  notice(s, `${event.name} · ${p.pilot==='engineer'?'电磁标记已施加，接技能集中火力':p.pilot==='raider'?'追踪弹幕已释放':visual.marked?'已标记目标，接折光穿针':event.kind === 'heal' ? '全队耐久恢复，失能机体重新启动' : event.kind === 'shield' ? '全队护盾展开' : '核心火力全开'}`, 3);
}

function updateRole(s, actor, dt) {
  if (actor.down) return;
  actor.roleCooldown -= dt;
  if (actor.roleCooldown > 0) return;
  actor.roleCooldown = actor.role === 'repair' ? 3.4 : 5.2;
  const friends = [s.player, ...s.allies].filter(a => !a.down && dist(a, actor) <= 15);
  if(actor.pilot==='engineer'){
    const target=nearestEnemy(s,actor,15);
    if(target){
      const marked=target.empMarkUntil>s.time;
      target.empMarkBoost=marked?Math.max(target.empMarkBoost||0,.08):.08;
      target.empMarkUntil=Math.max(marked?target.empMarkUntil:0,s.time+2.2);
      effect(s,'arc',actor.x,actor.z,{tx:target.x,tz:target.z,color:'#78e9e0',life:.26});
    }
  }else if(actor.pilot==='raider'){
    const target=nearestEnemy(s,actor,24);
    if(target){
      fireBullet(s,actor,target,{speed:18,size:.25,color:'#ff9873',missile:true,target:target.id,blast:2,damage:(14+s.player.level*1.5)*stats(s,actor).damage});
      actor.missileCue={elapsed:0};
    }
  }else if (actor.role === 'repair') {
    let repaired = false;
    for (const friend of friends) if (friend.hp < friend.maxHp) {
      friend.hp = Math.min(friend.maxHp, friend.hp + stats(s, actor).repair + s.player.level * 0.25);
      effect(s, 'arc', actor.x, actor.z, { tx: friend.x, tz: friend.z, color: '#83ffb8', life: 0.45 });
      repaired = true;
    }
    if (repaired) effect(s, 'ring', actor.x, actor.z, { radius: 4, color: '#83ffb8', life: 0.45 });
  } else if (actor.role === 'defense') {
    for (const friend of friends) {
      const strength = 14 + s.player.level * 1.3 + (s.campaign.equipment?.armor || 0) * 3;
      if (strength > (friend.shield || 0)) {
        friend.shield = strength;
        friend.shieldPilot = actor.pilot;
      }
      friend.shieldTime = Math.max(friend.shieldTime || 0, 6);
    }
    effect(s, 'ring', actor.x, actor.z, { radius: 5, color: '#80baff', life: 0.45 });
  }
}

function updateAllies(s, dt) {
  updateRole(s, s.player, dt);
  for (const ally of s.allies) {
    if (ally.down) continue;
    ally.locomotion=s.player.locomotion||'flight';
    const weapon=sortieWeapon(s.campaign,ally.chassis,{id:chassisWeapon(s.campaign,ally.chassis),level:Math.min(10,1+Math.floor((s.player.level-1)/3))});
    const weaponId=weapon.id, target=nearestEnemy(s,ally,weaponId==='lance'?42:30);
    const behind = s.player.yaw + Math.PI, side = ally.slot ? 1 : -1;
    let tx = s.player.x + Math.sin(behind) * 3.5 + Math.cos(behind) * side * 2.8;
    let tz = s.player.z + Math.cos(behind) * 3.5 - Math.sin(behind) * side * 2.8;
    if (target && dist(target, s.player) < 17 && (weaponId === 'blade' || ally.role === 'defense')) {
      const d = dist(target, ally) || 1;
      tx = target.x + (ally.x - target.x) / d * (target.radius + 2.5);
      tz = target.z + (ally.z - target.z) / d * (target.radius + 2.5);
    }
    const d = Math.hypot(tx - ally.x, tz - ally.z);
    const pushing = ally.frameCast?.chassis === 'breaker' && !ally.frameCast.pulses;
    if (d > 1 && !pushing) {
      const speed = Math.min(d / dt, stats(s, ally).speed * (dist(ally, s.player) > 10 ? 1.8 : 1.05));
      ally.x += (tx - ally.x) / d * speed * dt; ally.z += (tz - ally.z) / d * speed * dt;
      ally.yaw = Math.atan2(tx - ally.x, tz - ally.z);
      resolveRocks(s, ally, 0.65);
    }
    if (dist(ally, s.player) > 27) {
      ally.x = s.player.x + side * 3; ally.z = s.player.z + 2;
      resolveRocks(s, ally, 0.65);
    }
    if (target) ally.yaw = Math.atan2(target.x - ally.x, target.z - ally.z);
    const allySkill=frameSkillKey(s.campaign,ally.chassis);
    const skill = FRAME_SKILLS[allySkill];
    if (skill && (!skill.playerOnly||ally.chassis==='research') && !ally.frameCast && ally.frameCooldown <= 0) {
      const closeSkill = allySkill === 'bulwark' || allySkill === 'breaker';
      const nearby = s.enemies.filter(e => e.hp > 0 && dist(e, ally) < (closeSkill ? skill.range : 20));
      if (nearby.length >= (closeSkill ? 1 : 2) || nearby.some(e => e.boss)
          || ally.chassis==='refractor'&&target&&dist(ally,target)<=frameRange(s,ally.chassis)) frameSkill(s, ally);
    }
    ally.attackCooldown -= dt;
    if (ally.attackCooldown <= 0 && !ally.frameCast) {
      ally.attackCooldown = fireWeapon(s, weapon, stats(s, ally), ally) * stats(s, ally).cooldown;
    }
    updateRole(s, ally, dt);
  }
}

function resolveRocks(s, entity, radius) {
  for (const o of s.obstacles) {
    if (entity.y > o.h) continue;
    const dx = entity.x - o.x, dz = entity.z - o.z, d = Math.hypot(dx, dz), minimum = o.r + radius;
    if (d < minimum) {
      const angle = d < 0.001 ? entity.yaw || 0 : Math.atan2(dx, dz);
      entity.x = o.x + Math.sin(angle) * minimum;
      entity.z = o.z + Math.cos(angle) * minimum;
    }
  }
  entity.x = clamp(entity.x, -MAP_HALF, MAP_HALF); entity.z = clamp(entity.z, -MAP_HALF, MAP_HALF);
}

function spawnEnemy(s, forcedType, formation) {
  if (s.enemies.filter(e => !e.boss && !e.trap && e.hp > 0).length >= 210) return;
  const angleRoll = random(s), distanceRoll = random(s);
  const angle = formation ? formation.angle + (angleRoll-.5)*.32 : angleRoll*TAU;
  const distance = formation ? formation.distance + distanceRoll*(formation.spread??3) : 20+distanceRoll*12;
  const roll = random(s), baseType = forcedType || (roll < 0.17 ? 'fast' : roll < 0.29 ? 'tank' : roll < 0.41 ? 'ranged' : 'grunt');
  const native=formation?.species?NATIVE_BY_ID[formation.species]:!forcedType&&!s.encounterReview&&(s.stage===0?roll>=.41&&roll<.70:roll<.46)?NATIVE_ENEMIES[s.stage]:null;
  const type=native?.role||baseType;
  const difficulty = difficultyAt(s.tile.x,s.tile.z,s.stageTime);
  const elite = random(s) < difficulty.eliteChance;
  const level = difficulty.enemyLevel;
  const base = { grunt: 24, fast: 17, tank: 64, ranged: 28 }[type];
  const maxHp = Math.round(base * difficulty.enemyHealth * (elite ? 2.6 : 1));
  const radius = (type === 'tank' ? 1.05 : type === 'fast' ? 0.5 : 0.7) * (elite ? 1.35 : 1);
  const enemy = { id: id(s), type, x: clamp(s.player.x + Math.sin(angle) * distance, -MAP_HALF + 1, MAP_HALF - 1), z: clamp(s.player.z + Math.cos(angle) * distance, -MAP_HALF + 1, MAP_HALF - 1), y: 0, hp: maxHp, maxHp, radius, boss: false, elite, level, yaw: 0, attackCooldown: 1.2 + random(s) * 2, contactCooldown: 0, hit: 0 };
  if(native)enemy.species=native.id;
  if(formation?.spawnX!==undefined){enemy.x=formation.spawnX;enemy.z=formation.spawnZ;}
  if(formation?.firstShotAt!==undefined)enemy.attackCooldown=formation.firstShotAt-s.stageTime;
  if(formation?.focusPlayer)enemy.focusPlayer=true;
  resolveRocks(s, enemy, enemy.radius);
  s.enemies.push(enemy);
  if(s.encounterReview&&typeof s.encounterCapture==='function')s.encounterCapture({...enemy});
  if (s.encounterReview) s.encounterReview.peak = Math.max(s.encounterReview.peak,s.enemies.filter(e=>e.hp>0&&!e.boss).length);
  if (s.encounterStats) s.encounterStats[type] = (s.encounterStats[type] || 0) + 1;
  return enemy;
}

function scaleRegionalElite(s, elite) {
  const level = Math.max(difficultyAt(s.tile.x,s.tile.z,s.stageTime).enemyLevel, s.player.level + 2);
  if (elite.level === level && elite.maxHp >= elite.regionalElite.hp) return;
  const healthRatio = elite.hp / elite.maxHp;
  elite.level = level;
  elite.maxHp = Math.round(elite.regionalElite.hp * (1 + (level - 1) * .105));
  elite.hp = elite.maxHp * healthRatio;
}

function spawnRegionalElite(s, formation, bossSupport) {
  const native = NATIVE_ENEMIES[s.stage];
  const elite = spawnEnemy(s, native.role, { ...formation, species: native.id });
  if (!elite) return false;
  elite.regionalElite = REGIONAL_ELITES[s.stage];
  elite.bossSupport = bossSupport;
  elite.elite = true;
  elite.name = elite.regionalElite.name;
  elite.radius = (native.role === 'tank' ? 1.05 : native.role === 'fast' ? .5 : .7) * 1.35;
  elite.abilityAt = s.time + 1.65;
  elite.level = 0;
  scaleRegionalElite(s, elite);
  elite.hp = elite.maxHp;
  return true;
}

function queueReinforcement(s, side) {
  const p = s.player;
  for (const offset of [.46,.93,1.35,.18,2.12,-.46]) {
    const yaw = p.yaw + offset * side;
    const spot = { x:p.x+Math.sin(yaw)*16, z:p.z+Math.cos(yaw)*16 };
    if (Math.max(Math.abs(spot.x),Math.abs(spot.z)) > MAP_HALF - 3) continue;
    if (s.obstacles.some(rock => dist(spot,rock) < rock.r+2)) continue;
    if (s.pois.some(poi => !poi.used && dist(spot,poi)<4)) continue;
    if (s.enemies.some(enemy => enemy.hp > 0 && dist(spot,enemy) < enemy.radius+2)) continue;
    if (s.effects.some(e => e.variant==='eliteArrival' && dist(spot,e)<5)) continue;
    effect(s,'ring',spot.x,spot.z,{ variant:'eliteArrival', y:.12, radius:2.35, color:'#ffd180', life:1.05 });
    return true;
  }
  return false;
}

function updateRegionalElites(s, dt) {
  if (s.encounterReview) return;
  const lair = lairFor(s.stage);
  if (lair && !s.bossActive) return;
  const spec = REGIONAL_ELITES[s.stage];
  const support = s.reinforcements;
  const alive = s.enemies.filter(e => e.regionalElite && e.hp > 0).length;
  if (support) {
    support.elapsed += dt;
    if (s.time < (support.nextPlacementAt || 0)) return;
    const weakened = s.enemies.some(e => e.lair && e.hp / e.maxHp <= .56);
    const first = support.waves === 0 && support.elapsed >= 2.15;
    const second = support.waves === 1 && support.elapsed >= 5.5 && (weakened || support.elapsed >= 14);
    if (!first && !second) return;
    const count = first ? 1 : 2 - alive;
    if (count <= 0) return;
    let queued = false;
    for (let i = 0; i < count; i++) {
      queued = queueReinforcement(s, i === 0 && first ? -1 : i === 0 ? 1 : -1) || queued;
    }
    if (queued) support.waves++;
    else support.nextPlacementAt = s.time + .35;
    return;
  }
  if (s.player.level < spec.unlock || alive >= 2) return;
  s.regionalEliteTimer = Math.max(0, (s.regionalEliteTimer ?? 8) - dt);
  if (s.regionalEliteTimer <= 0 && spawnRegionalElite(s,{ angle:s.player.yaw-1.32,distance:21,spread:3 },false)) {
    s.regionalEliteTimer = 24;
  }
}

function deferDualAttack(s, owner, attack) {
  // Each resolved strike extends the gap, so the last lane in a burst sets the real recovery.
  const paired=owner.lair&&s.enemies.some(e=>e!==owner&&e.lair&&e.hp>0);
  if (owner.lair && (paired || s.bossTakeoverUntil || s.duoTactics)) {
    const opening=paired&&!!attack?.bossOpener, reply=paired&&!!attack?.duoOpeningLink;
    const tactical=s.duoTactics&&!opening&&!reply&&!attack?.bossBasic;
    const soloBasic=!paired&&attack?.bossBasic&&!!attack.bossCast;
    const intercept=!paired&&attack?.bossIntercept;
    const reentry=!paired&&attack?.bossReentry;
    const ultimate=!!attack?.bossUltimate&&!!lairFor(s.stage)?.partner;
    const reentryWindow=owner.postRelayUltimate?(s.stage===4?1.46:1.52):1.42;
    const relayWeight=attack?.relayWeight??0;
    const ordinary=paired?(attack?.duoLink||s.bossLastHeading?TACTICAL_RELAY_COUNTER:TACTICAL_COUNTER):SOLO_COUNTER;
    const full=paired?DUO_FOLLOW_COUNTER:SOLO_FOLLOW_COUNTER;
    const recovery=ultimate?(paired?DUO_ULTIMATE_COUNTER:SOLO_ULTIMATE_COUNTER)
      :attack?.hitsCrate&&attack.bossMove==='ram'&&(tactical||opening)?RAIL_CRASH_RECOVERY
      :opening?(s.stage===4?ARCHIVE_OPENING_RECOVERY:FREIGHT_OPENING_RECOVERY)
      :soloBasic?SOLO_BASIC_COUNTER
      :intercept?(s.stage===4?1.50:1.56)
      :reentry?reentryWindow
      :tactical?ordinary+(full-ordinary)*relayWeight
      :reply?OPENING_FOLLOW_RECOVERY:attack?.duoLink?DUO_FOLLOW_RECOVERY:DUAL_BOSS_RECOVERY;
    s.dualAttackReadyAt = s.time + recovery;
    s.duoOpeningRecovery=opening||reply;
    s.lastDuoAttacker=owner.id;
    const settle=RELAY_SETTLE[attack?.bossMove];
    const hold=ultimate?(attack.bossMove==='fault'?.80:.66):intercept?Math.max(settle,s.stage===4?.46:.56)
      :reentry?Math.max(settle,.42):settle;
    if((ultimate||reply||tactical||soloBasic)&&attack.lastBeat&&hold){
      owner.yaw=attack.yaw??attack.reentryYaw??attack.castYaw??attack.castFacing??owner.yaw;
      s.duoReset={owner:owner.id,move:attack.bossMove,start:s.time,end:s.dualAttackReadyAt,hold,
        ultimate,relayWeight,basic:soloBasic,intercept,reentry,x:owner.x,z:owner.z,
        yaw:attack.reentryYaw??attack.castFacing??attack.castYaw??owner.yaw};
      if(ultimate||!paired||s.bossLastHeading)s.bossLastHeading=s.duoReset;
      if(!paired)setSoloBossRecovery(s,owner,s.duoReset);
    }
    if(attack?.duoLink)s.duoYieldToElite=true;
    if(attack?.lastBeat){
      if(opening)s.duoTactics=true;
      if(ultimate){
        s.duoTactics=true;s.bossRelayTurns=POST_ULTIMATE_TURNS;
        if(!paired)owner.regularSolo=true;
      }
      if(paired)queueDuoFollowUp(s,owner,attack);
    }
  }
}

function setSoloBossRecovery(s,enemy,reset){
  const exposureEnd=s.time+(enemy.exposedTime||0);
  const protectedTime=reset.ultimate?SOLO_ULTIMATE_COUNTER:reset.basic?SOLO_BASIC_COUNTER
    :SOLO_COUNTER+(SOLO_FOLLOW_COUNTER-SOLO_COUNTER)*reset.relayWeight;
  reset.end=Math.max(reset.end,reset.start+protectedTime,exposureEnd);
  s.dualAttackReadyAt=reset.end;
  const aim=SOLO_RESET_AIM+(reset.ultimate||reset.basic||reset.intercept||reset.reentry?0:(1-reset.relayWeight)*.18);
  enemy.attackCooldown=Math.min(enemy.attackCooldown,reset.end-s.time+aim);
}

function queueDuoFollowUp(s, owner, attack){
  const archive=s.stage===4&&owner.bossKind==='prism'&&(attack.bossMove==='refraction'||s.duoTactics&&attack.bossMove==='scan');
  const freight=s.stage===5&&owner.bossKind==='rail'&&(attack.bossMove==='ram'&&(attack.bossOpener||attack.length&&!attack.hitsCrate)||s.duoTactics&&attack.bossMove==='clamp');
  if(!archive&&!freight)return;
  const partner=s.enemies.find(e=>e!==owner&&e.boss&&e.lair&&e.hp>0);
  if(!partner||partner.exposedTime||(!partner.ultimateUsed&&partner.hp<=partner.maxHp*.5))return;
  const range=archive?37:34;
  if((!attack.bossOpener&&partner.attackCooldown>2.5)||dist(partner,s.player)>range)return;
  s.duoFollowUp={
    owner:partner.id, range, archive, beam:archive?attack.duoBeam:null,
    afterOpening:!!attack.bossOpener,
    expires:s.dualAttackReadyAt+.55,
  };
  partner.attackCooldown=Math.min(partner.attackCooldown,DUAL_BOSS_RECOVERY);
}

function chooseDuoFollowUp(followUp, enemy, target, tactical){
  let close=dist(enemy,target)<(followUp.archive?17:15.4);
  if(followUp.beam){
    const {x,z,sx,sz}=followUp.beam;
    const across=Math.abs((target.x-x)*sz-(target.z-z)*sx);
    const outerEdge=PRISM_BEAM_OFFSET+PRISM_BEAM_WIDTH/2+LINE_HIT_PADDING;
    close=across<=outerEdge;
  }
  const choices=followUp.archive?['sweep','orbitCross']:['rustWave','slag'];
  return chooseRecentBossMove(enemy,choices,close,tactical&&!followUp.afterOpening?2:Infinity);
}

function chooseRecentBossMove(enemy,choices,first,limit=2){
  const index=first?0:1;
  return enemy.repeatedBossMove>=limit&&enemy.lastBossMove===choices[index]?choices[1-index]:choices[index];
}

function chooseSoloBossMove(s,enemy,preferred,alternate){
  const sameRead=enemy.lastSoloPreference===preferred;
  enemy.lastSoloPreference=preferred;
  const recent=enemy.soloBossMoves??=[];
  const last=recent.at(-1);
  if(last===recent.at(-2)&&last)return last===preferred?alternate:preferred;
  const next=sameRead&&random(s)<.28?alternate:preferred;
  // A steady target may see the same move twice, but should not fall into A-B-A-B.
  if(recent.length===3&&recent[0]===last&&recent[1]===next&&last!==next)return last;
  return next;
}

function recentBossHeading(s){
  const heading=s.bossLastHeading;
  return heading&&s.time-heading.end<7?heading:null;
}

function bossApproach(heading,target){
  if(!heading)return 'front';
  const dx=target.x-heading.x,dz=target.z-heading.z,sin=Math.sin(heading.yaw),cos=Math.cos(heading.yaw);
  const distance=Math.hypot(dx,dz);
  if(distance>24)return 'far';
  if(dx*sin+dz*cos< -2.5||Math.abs(dx*cos-dz*sin)>7.6)return 'flank';
  return distance<12?'close':'front';
}

function chooseTacticalBossMove(s,enemy,target,paired){
  const distance=dist(enemy,target);
  const previous=recentBossHeading(s);
  const cover=previous&&paired&&previous.owner!==enemy.id;
  const approach=bossApproach(cover||!paired&&previous?.owner===enemy.id?previous:null,target);
  const flank=approach==='flank',withdrew=approach==='far';
  const choose=(first,second,preferFirst)=>{
    const preferred=preferFirst?first:second;
    if(!paired)return chooseSoloBossMove(s,enemy,preferred,preferFirst?second:first);
    const changed=previous&&enemy.lastTacticalPreference!==preferred;
    enemy.lastTacticalPreference=preferred;
    return changed?preferred:chooseRecentBossMove(enemy,[first,second],preferFirst);
  };
  if(enemy.bossKind==='rail'){
    const dx=target.x-enemy.x,dz=target.z-enemy.z;
    const closeMove=!paired&&distance<=10.5
      ?previous?choose('clamp','railSlam',!flank):enemy.lastBossMove==='clamp'?'railSlam':'clamp'
      :'clamp';
    if(distance<9.8||distance>37)return closeMove;
    const lane=railChargeLane(s,enemy,dx/distance,dz/distance);
    if(lane.length<5||lane.length+RAIL_BUMPER<distance+.4)return closeMove;
    if(distance<11.8)return closeMove;
    return choose('ram','clamp',distance>=(previous?11.8:13.5)&&!(flank&&distance<19)
      &&!(approach==='close'&&distance<16));
  }
  if(enemy.bossKind==='prism'){
    const side=Math.abs((target.x-enemy.x)*Math.cos(enemy.yaw)-(target.z-enemy.z)*Math.sin(enemy.yaw));
    return choose('scan','refraction',distance<14||!withdrew&&distance<22&&(side>distance*.63||flank));
  }
  if(enemy.bossKind==='orbit'){
    if(distance>40)return 'orbitCross';
    return choose('sweep','orbitCross',!flank&&(cover?!withdrew&&distance<29:distance<17));
  }
  return choose('rustWave','slag',distance<(withdrew?9.5:approach==='close'&&paired?16.5:flank?9.5:paired?15.4:13.5));
}

function isAttackWarning(e){
  return e.type==='telegraph'||e.type==='groundWave';
}

function pendingBossUltimate(enemy){
  return !enemy.ultimateUsed&&enemy.hp<=enemy.maxHp*.5;
}

function bossSkillRange(s,enemy){
  if(enemy.bossKind==='rust'&&!enemy.partner)return 24;
  return enemy.bossKind==='rail'&&s.bossLastHeading&&!pendingBossUltimate(enemy)?37:43;
}

function chooseBossPhaseLead(s,bosses,opening){
  if(opening||!lairFor(s.stage)?.partner||s.time+.62<Math.max(s.dualAttackReadyAt,s.bossTakeoverUntil)
    ||s.effects.some(isAttackWarning)||bosses.some(e=>e.rush))return null;
  return bosses.reduce((first,e)=>{
    if(!pendingBossUltimate(e)||bossArriving(s,e)||e.exposedTime||dist(e,s.player)>=43
      ||Math.max(e.attackCooldown,(e.phaseReadyAt??0)-s.time)>.62)return first;
    return !first||(e.phaseCrossedAt??s.time)<(first.phaseCrossedAt??s.time)?e:first;
  },null);
}

function chooseBossRelayLead(s,bosses,reset){
  if(!reset||!s.bossLastHeading||!reset.ultimate&&reset.relayWeight===0&&
    (s.duoFollowUp||s.duoYieldToElite&&s.enemies.some(e=>eliteCanCast(s,e))))return null;
  const paired=bosses.length===2;
  const ready=e=>!e.exposedTime&&!e.rush&&dist(e,s.player)<bossSkillRange(s,e);
  const next=bosses.find(e=>(!paired||e.id!==reset.owner)&&ready(e));
  const candidate=next??(paired&&s.time>=reset.end+.24?bosses.find(ready):null);
  if(!candidate)return null;
  const remaining=Math.max(0,reset.end-s.time);
  // Let a partner that just came back into range prepare while the counter is still open.
  if(paired)candidate.attackCooldown=Math.min(candidate.attackCooldown,remaining+(next ? .24 : .14));
  return candidate.attackCooldown<=remaining+.36?candidate:null;
}

export function duoCounterTarget(s){
  if(s.lastDuoAttacker==null||s.time>=s.dualAttackReadyAt||s.time<s.bossTakeoverUntil)return null;
  const living=s.enemies.filter(e=>e.boss&&e.lair&&e.hp>0);
  if(!living.some(e=>e.id===s.lastDuoAttacker))return null;
  if(living.length!==2&&!(s.duoTactics&&s.duoReset?.owner===s.lastDuoAttacker))return null;
  if(s.effects.some(isAttackWarning)||s.enemies.some(e=>e.rush&&e.hp>0))return null;
  return s.lastDuoAttacker;
}

function eliteCanCast(s,enemy){
  if(!enemy.regionalElite||enemy.hp<=0)return false;
  const {ability}=enemy.regionalElite;
  if(dist(enemy,s.player)>(ability==='barrage'?38:26)||s.time<enemy.abilityAt)return false;
  return ability!=='mine'||s.enemies.filter(e=>e.trap&&e.hp>0).length<6;
}

function castEliteAbility(s, enemy) {
  const { ability, interval } = enemy.regionalElite;
  const p = s.player;
  if(!eliteCanCast(s,enemy))return;
  // A reinforcement can take the next turn, after the full counter window.
  const eliteReadyAt = Math.max(s.dualAttackReadyAt, s.bossTakeoverUntil);
  if (s.time < eliteReadyAt || s.duoFollowUp || s.effects.some(isAttackWarning) || s.enemies.some(e => e.rush && e.hp > 0)) return;
  const yaw = Math.atan2(p.x - enemy.x, p.z - enemy.z);
  const common = { owner: enemy.id, damage: 8 + Math.min(44, enemy.level) * .53, color: '#ef96c7' };
  if (ability === 'bind' || ability === 'shock') {
    const length = ability === 'bind' ? 27 : 34;
    effect(s, 'telegraph', enemy.x, enemy.z, {
      ...common, attack: 'line', variant: ability, release: ability === 'shock' ? ability : null,
      tx: enemy.x + Math.sin(yaw) * length, tz: enemy.z + Math.cos(yaw) * length,
      width: ability === 'bind' ? 2.45 : 1.7, life: .9, control: ability,
    });
  } else if (ability === 'mine') {
    if (s.enemies.filter(e => e.trap && e.hp > 0).length >= 6) return;
    const spot = [0,.8,-.8].map(angle => ({
      x: clamp(p.x + Math.sin(p.yaw + angle) * 4.5, -MAP_HALF + 2, MAP_HALF - 2),
      z: clamp(p.z + Math.cos(p.yaw + angle) * 4.5, -MAP_HALF + 2, MAP_HALF - 2),
    })).find(candidate => !s.obstacles.some(rock => dist(candidate,rock) < rock.r + .8)
      && !s.pois.some(poi => !poi.used && dist(candidate,poi) < 2.6)
      && !s.enemies.some(other => other.trap && other.hp > 0 && dist(candidate,other) < 3.4));
    if (!spot) { enemy.abilityAt = s.time + 1; return; }
    effect(s, 'telegraph', spot.x, spot.z, { ...common, attack: 'ring', variant: 'mineDrop', release: 'mine', radius: 1.7, life: .8 });
  } else {
    effect(s, 'telegraph', enemy.x, enemy.z, { ...common, attack: 'ring', variant: 'barrageCharge', release: 'barrage', radius: 3.2, life: 1.15, yaw });
  }
  enemy.abilityAt = s.time + interval;
  s.duoYieldToElite=false;
}

function releaseEliteAbility(s, warning, owner) {
  const damage = warning.damage;
  if (warning.release === 'shock') {
    fireBullet(s, warning, { x: warning.tx, z: warning.tz }, { owner: owner.id, speed: 16, life: 2.2, enemy: true, size: .35, damage, control: 'shock' });
  } else if (warning.release === 'mine') {
    s.enemies.push({
      id: id(s), type: 'mine', trap: true, x: warning.x, z: warning.z, y: 0, radius: .56,
      hp: 35, maxHp: 35, damage: damage + 6, armedAt: s.time + .68, expiresAt: s.time + 22,
    });
  } else {
    // Two empty slots make a visible lane. The gap widens as the wave travels.
    for (let i = 1; i < 23; i++) {
      const yaw = warning.yaw + (i + .5) * TAU / 24;
      const sx = Math.sin(yaw), sz = Math.cos(yaw);
      const origin = { id: owner.id, x: warning.x + sx * 1.2, z: warning.z + sz * 1.2, y: 0 };
      fireBullet(s, origin, { x: origin.x + sx, z: origin.z + sz }, { speed: 12, life: 6.6, size: .28, damage, enemy: true });
    }
  }
}

function updateMine(s, mine) {
  if (!mine.fuseUntil && s.time >= mine.expiresAt) { mine.hp = 0; return; }
  const p = s.player;
  if (!mine.fuseUntil && s.time >= mine.armedAt && p.y <= 1.35 && dist(mine, p) <= 1.7) {
    mine.fuseUntil = s.time + MINE_FUSE;
  }
  if (!mine.fuseUntil || s.time < mine.fuseUntil) return;
  mine.hp = 0;
  const radius = MINE_BLAST_RADIUS;
  for (const actor of [p, ...s.allies]) {
    if (actor.y <= 1.6 && dist(actor, mine) <= radius + .55) hurtActor(s, actor, mine.damage, 'mine', mine);
  }
  effect(s, 'explosion', mine.x, mine.z, { radius, color: '#f6a968', enemy: true, variant: 'mineBlast', life: .48 });
}

function teamTarget(s, enemy) {
  if(enemy.lair)return s.player;
  if(s.encounterMode==='grouped'&&enemy.focusPlayer)return s.player;
  let chosen = s.player, score = dist(enemy, s.player) * (s.player.role === 'defense' ? 0.7 : 1);
  for (const ally of s.allies) {
    if (ally.down) continue;
    const weight = dist(enemy, ally) * (ally.role === 'defense' ? 0.7 : 1);
    if (weight < score) { chosen = ally; score = weight; }
  }
  return chosen;
}

function obstacleLane(s,origin,sx,sz,length,padding){
  let blocker = null;
  for (const obstacle of s.obstacles) {
    const dx = obstacle.x - origin.x, dz = obstacle.z - origin.z;
    const ahead = dx * sx + dz * sz, side = dx * sz - dz * sx;
    const clearance = obstacle.r + padding;
    if (ahead <= 0 || Math.abs(side) >= clearance) continue;
    const entry = ahead - Math.sqrt(clearance * clearance - side * side);
    if (entry >= length) continue;
    length = Math.max(0, entry);
    blocker = obstacle;
  }
  return {length,blocker,hitsCrate:blocker?.structure==='rail'};
}

function railChargeLane(s, enemy, sx, sz) {
  const limit = MAP_HALF - 6;
  let length = 34;
  for (const [position, direction] of [[enemy.x,sx],[enemy.z,sz]]) {
    if (Math.abs(direction) > .0001) {
      length = Math.min(length, (Math.sign(direction) * limit - position) / direction);
    }
  }
  return obstacleLane(s,enemy,sx,sz,length,enemy.radius+.22);
}

function soloAttackLane(s,enemy,target){
  const distance=dist(enemy,target);
  if(distance<.001)return {reach:distance,blocker:null};
  const sx=(target.x-enemy.x)/distance,sz=(target.z-enemy.z)/distance;
  if(enemy.bossKind==='rail'&&distance>=12){
    const {length,blocker}=railChargeLane(s,enemy,sx,sz);
    const reach=length>=5?length+RAIL_BUMPER-.4:0;
    if(blocker&&reach>=distance){
      const sight=obstacleLane(s,enemy,sx,sz,distance,.30);
      if(sight.blocker)return {reach:sight.length,blocker:sight.blocker};
    }
    return {reach,blocker};
  }
  const {length,blocker}=obstacleLane(s,enemy,sx,sz,distance,.30);
  return {reach:length,blocker};
}

export function inPrismGap(lane, actor) {
  const dx = actor.x - lane.x, dz = actor.z - lane.z;
  const along = dx * lane.gap.sx + dz * lane.gap.sz;
  const across = dx * lane.gap.sz - dz * lane.gap.sx + lane.gap.offset;
  return along >= 0 && along <= lane.gap.length && Math.abs(across) < lane.gap.halfWidth;
}

// Normal attacks are separate. The final entry of every kit is its signature ultimate.
const BOSS_KITS = {
  rust:['fault'],
  rustPartner:['rustWave','slag','fault'],
  tide:['water','maelstrom'],
  orbit:['sweep','orbitCross','eclipse'],
  furnace:['meteor','kiln','caldera'],
  prism:['refraction','scan','lens'],
  rail:['ram','clamp','overdrive'],
  hive:['hatch','spore','bloom'],
};
const BOSS_ULTIMATES = {
  fault:['断层崩击','离开近圈，或在落地时跃起'],
  maelstrom:['深潮回涌','离开中心，绕开潮涌线'],
  eclipse:['蚀轨星环','从放射线之间的空档穿过'],
  caldera:['炉心天坠','离开中心，避开后续落点'],
  lens:['棱镜过载','沿青色空档进入，或退到外侧'],
  overdrive:['全轨过载','斜着离开交叉轨道'],
  bloom:['孢海盛放','红圈锁定后闪开，留意外圈落点'],
};

function lairAttack(s,enemy,target,move,yaw,layout){
  const {x,z}=enemy,depth=Math.min(s.tile.depth,9),phase=enemy.hp<=enemy.maxHp*.5;
  const sx=Math.sin(yaw),sz=Math.cos(yaw);
  const common={owner:enemy.id,damage:17+depth*2,color:BOSSES[enemy.bossKind].color};
  const line=(x,z,dx,dz,length,width,life,extra)=>effect(s,'telegraph',x,z,{...common,...extra,attack:'line',tx:x+dx*length,tz:z+dz*length,width,radius:width*.5,life});
  const ring=(x,z,radius,life,extra)=>effect(s,'telegraph',x,z,{...common,...extra,attack:'ring',radius,life});
  if(enemy.bossKind==='prism'){
    const variant='prism';
    if(move==='refraction'){
      const length=43,width=PRISM_BEAM_WIDTH;
      const gap={sx,sz,length,offset:PRISM_BEAM_OFFSET,halfWidth:PRISM_BEAM_OFFSET-width/2-LINE_HIT_PADDING};
      enemy.intent='双束折射 · 进入青色空档';
      line(x+sz*gap.offset,z-sx*gap.offset,sx,sz,length,width,1.45,{variant,expose:true,gap,hitPadding:LINE_HIT_PADDING});
      line(x-sz*gap.offset,z+sx*gap.offset,sx,sz,length,width,1.45,{variant,hitPadding:LINE_HIT_PADDING});
    }else if(layout==='lanes'){
      enemy.intent='并行扫描 · 从两线间撤离';
      const side=Math.sign((target.x-x)*sz-(target.z-z)*sx)||1;
      line(target.x-sx*15,target.z-sz*15,sx,sz,30,3.4,1.34,{variant});
      line(target.x-sx*15+sz*side*6.8,target.z-sz*15-sx*side*6.8,sx,sz,30,3.4,1.52,{variant,expose:true});
    }else if(layout==='slant'){
      enemy.intent='斜交扫描 · 向宽角撤离';
      for(const beat of [-1,1]){
        const a=yaw+beat*Math.PI/6,dx=Math.sin(a),dz=Math.cos(a);
        line(target.x-dx*15,target.z-dz*15,dx,dz,30,3.4,beat<0?1.30:1.54,{variant,expose:beat>0});
      }
    }else{
      enemy.intent='交叉扫描 · 去斜角';
      line(target.x-sx*18,target.z-sz*18,sx,sz,36,3.4,1.3,{variant});
      line(target.x-sz*16,target.z+sx*16,sz,-sx,32,3.4,phase?1.62:1.3,{variant,expose:true});
    }
    enemy.attackCooldown=phase?3.7:4.4;
  }else if(enemy.bossKind==='rail'){
    if(move==='ram'){
      const {length,hitsCrate}=railChargeLane(s,enemy,sx,sz);
      if(length>=5){
        enemy.intent=hitsCrate?'冲向货柜 · 横向闪开':'锁轨冲撞 · 横向闪开';
        line(x,z,sx,sz,length+RAIL_BUMPER,7.4,phase?1.03:1.42,{
          variant:'ram',rushLength:length,sx,sz,hitsCrate,hitPadding:.6,damage:27+depth*2,
        });
      }else{
        enemy.intent='夹钳落地 · 退出近圈';
        ring(x,z,8,1.1,{variant:'shockwave'});
      }
    }else if(move==='railSlam'){
      enemy.intent='夹钳砸地 · 退出近圈';
      ring(x,z,9.9,1.24,{variant:'shockwave',damage:25+depth*2});
    }else if(layout){
      const across=layout==='crossrails',diagonal=layout==='offsetrails';
      const direction=yaw+(across?Math.PI/2:diagonal?Math.PI/4:0);
      const fx=Math.sin(direction),fz=Math.cos(direction);
      const side=Math.sign((target.x-x)*fz-(target.z-z)*fx)||1;
      const half=dist(enemy,target)<11?9:12;
      enemy.intent=across?'横向截轨 · 穿过两线空档':diagonal?'斜向封轨 · 穿过两线空档':'截轨夹击 · 穿过两线空档';
      line(target.x-fx*half,target.z-fz*half,fx,fz,half*2,4.6,1.28,{variant:'clamp'});
      line(target.x-fx*half+fz*side*7,target.z-fz*half-fx*side*7,fx,fz,half*2,4.6,1.46,{variant:'clamp'});
    }else{
      enemy.intent='双侧夹击 · 车身正前方留空';
      for(const side of [-1,1])line(x+sz*side*6,z-sx*side*6,sx,sz,29,5,1.24+(side===1&&phase?.26:0),{variant:'clamp'});
    }
    enemy.attackCooldown=phase?3.45:4.3;
  }else{
    if(move==='hatch'){
      enemy.intent='孢囊正在孵化 · 攻击绿核';
      for(let i=0;i<(phase?3:2);i++){
        const side=(i===0?-1:i===1?1:0),offset=i===2?8:0;
        const pod={id:id(s),x:clamp(target.x+sz*side*6.8+sx*offset,-56,56),z:clamp(target.z-sx*side*6.8+sz*offset,-56,56),y:0,radius:1.1};
        resolveRocks(s,pod,pod.radius+.4);
        const hp=26+Math.min(30,s.player.level)*2+depth;
        const warning=ring(pod.x,pod.z,3.2,1.78+i*.24,{variant:'hatch',podId:pod.id,podHealth:1,damage:11+depth});
        s.enemies.push({...pod,hp,maxHp:hp,hatchWarningId:warning.id});
      }
    }else{
      enemy.intent='追踪孢雾 · 预警停住再闪';
      const team=[s.player,...s.allies.filter(a=>!a.down)];
      for(let i=0;i<team.length;i++){
        const actor=team[i];
        ring(actor.x,actor.z,phase?5:4.1,1.55+i*.16,{variant:'spore',targetId:actor.id,lockAt:.64});
      }
    }
    enemy.attackCooldown=phase?3.75:4.75;
  }
}

function guardianAttack(s, enemy, target, move, followUp, facing, turnFrom, layout) {
  const depth = enemy.partner ? Math.min(9, s.tile.depth) : s.tile.depth;
  const color = BOSSES[enemy.bossKind].color;
  const common = { owner: enemy.id, color, damage: 22 + depth * 3 };
  if (move === 'fault' || move === 'rustWave') {
    const wave=move==='rustWave';
    enemy.intent = followUp?'震波接力 · 波纹靠近时跃起':'重锈震波 · 波纹靠近时跃起';
    const forwardFault=layout==='fault-line';
    effect(s, 'telegraph', enemy.x, enemy.z, {
      ...common, attack:'ring', variant:'shockwave', radius:wave?(followUp?16.2:14.1):forwardFault?10.5:enemy.partner?19:13.5,
      life:wave||!enemy.partner?1.5:1.85, damage:27+depth*3, ...(wave?{waveDuration:GROUND_WAVE_DURATION}:{}),
    });
    if(forwardFault){
      const reach=clamp(dist(enemy,target)-7.5,11,29);
      effect(s,'telegraph',enemy.x+Math.sin(facing)*reach,enemy.z+Math.cos(facing)*reach,{
        ...common,attack:'ring',variant:'shockwave',radius:12.8,life:2.17,damage:27+depth*3,
      });
    }
    enemy.attackCooldown = 4.1;
  } else if (move === 'water') {
    enemy.intent = '潮流锁定 · 红圈停住再闪';
    const team = [s.player, ...s.allies.filter(a => !a.down)];
    for (let n = 0; n < 3; n++) {
      const victim = team[n % team.length], offsetX = (n - 1) * 2.8;
      effect(s, 'telegraph', victim.x + offsetX, victim.z, { ...common, attack: 'ring', variant: 'water', radius: 3.8, targetId: victim.id, offsetX, offsetZ: 0, lockAt: 0.45, life: 1.35 + n * 0.22 });
    }
    enemy.attackCooldown = 4.3;
  } else if (move === 'sweep') {
    const chained = enemy.partner;
    const beat = chained ? .50 : .30;
    const lead = 1.2;
    enemy.intent = '三段横扫 · 先躲亮线';
    for (let n = 0; n < 3; n++) {
      const yaw = facing + (n - 1) * ORBIT_SWEEP_SPACING;
      effect(s, 'telegraph', enemy.x, enemy.z, {
        ...common, attack:'line', variant:'sweep', width:4.8, radius:2.4,
        tx:enemy.x+Math.sin(yaw)*42, tz:enemy.z+Math.cos(yaw)*42,
        yaw, castYaw:facing, life:lead+n*beat, damage:26+depth*3,hitPadding:LINE_HIT_PADDING,
        ...(chained?{sweepStep:n+1,sweepWindup:n===0?lead:beat,sweepFrom:n===0?(turnFrom??facing):yaw-ORBIT_SWEEP_SPACING}:{}),
      });
    }
    enemy.attackCooldown = 4.8;
  } else {
    enemy.intent = '熔火陨雨 · 离开红色落点';
    for (let n = 0; n < 6; n++) {
      const x = n === 0 ? target.x : clamp(target.x + (random(s) - 0.5) * 26, -MAP_HALF + 2, MAP_HALF - 2);
      const z = n === 0 ? target.z : clamp(target.z + (random(s) - 0.5) * 26, -MAP_HALF + 2, MAP_HALF - 2);
      effect(s, 'telegraph', x, z, { ...common, attack: 'ring', variant: 'meteor', radius: 3.3 + (n % 2) * 0.8, life: 1.3 + n * 0.15, damage: 23 + depth * 3 });
    }
    enemy.attackCooldown = 4.8;
  }
}

function signatureAttack(s,enemy,target,move,linked,yaw,layout){
  const {x,z}=enemy, color=BOSSES[enemy.bossKind].color;
  const sx=Math.sin(yaw),sz=Math.cos(yaw);
  const damage=(BOSS_ULTIMATES[move]?28:21)+Math.min(9,s.tile.depth)*2.7;
  const line=(x,z,yaw,length,width,life,extra={})=>effect(s,'telegraph',x,z,{
    owner:enemy.id,color,damage,attack:'line',variant:'sweep',tx:x+Math.sin(yaw)*length,tz:z+Math.cos(yaw)*length,
    width,radius:width*.5,life,...extra,
  });
  const ring=(x,z,radius,life,extra={})=>effect(s,'telegraph',x,z,{
    owner:enemy.id,color,damage,attack:'ring',variant:'meteor',radius,life,...extra,
  });
  const t=(forward,side)=>[target.x+sx*forward+sz*side,target.z+sz*forward-sx*side];
  const cross=(cx,cz,heading,length,width,life)=>{
    for(const a of [heading,heading+Math.PI/2])
      line(cx-Math.sin(a)*length/2,cz-Math.cos(a)*length/2,a,length,width,life);
  };
  enemy.attackCooldown=BOSS_ULTIMATES[move]?5.35:4.25;
  if(move==='slag'){
    const spread=layout==='spread',fork=layout==='fork';
    enemy.intent=fork?'叉形熔渣 · 从落点之间撤开':'熔渣连锤 · 横移离开落点';
    for(let i=-1;i<=1;i++){
      const forward=spread?0:fork?Math.abs(i)*4:i*6;
      ring(...t(forward,spread?i*6:fork?i*5.2:0),3.65,(linked?1.35:1.20)+(i+1)*.21,{slagStep:i+2,castYaw:yaw});
    }
  }else if(move==='orbitCross'){
    if(layout==='lanes'){
      enemy.intent='并行封位 · 从两线间撤离';
      const side=Math.sign((target.x-x)*sz-(target.z-z)*sx)||1;
      for(const [lane,life] of [[0,1.35],[side*6.8,1.54]])
        line(...t(-15,lane),yaw,30,3.6,life,{castYaw:yaw,hitPadding:LINE_HIT_PADDING});
    }else{
      const slant=layout==='slant';
      enemy.intent=slant?'斜交封位 · 向宽角撤离':'交叉封位 · 撤向斜角';
      const headings=slant?[yaw-Math.PI/6,yaw+Math.PI/6]:[yaw+Math.PI/5,yaw+Math.PI/5+Math.PI/2];
      headings.forEach((heading,i)=>{
        const life=slant&&i===1?1.54:linked?1.45:1.35;
        line(target.x-Math.sin(heading)*17,target.z-Math.cos(heading)*17,heading,34,3.6,life,{castYaw:yaw,hitPadding:LINE_HIT_PADDING});
      });
    }
  }else if(move==='kiln'){
    enemy.intent='裂炉双槽 · 两槽中间留空';
    for(const side of [-1,1])line(x+sz*5.1*side,z-sx*5.1*side,yaw,37,4.4,1.35,{variant:'clamp'});
  }else if(move==='maelstrom'){
    ring(target.x,target.z,7.6,1.65,{variant:'water'});
    for(let i=0;i<4;i++){
      const a=yaw+i*Math.PI/2;
      line(target.x+Math.sin(a)*6.8,target.z+Math.cos(a)*6.8,a,13,3.5,2.04);
    }
  }else if(move==='eclipse'){
    const a0=yaw+.1, spokes=6;
    for(let i=0;i<spokes;i++)line(x,z,a0+i*TAU/spokes,39,3.35,1.85);
  }else if(move==='caldera'){
    ring(target.x,target.z,8,1.72);
    for(let i=0;i<6;i++){
      const a=yaw+i*TAU/6;
      ring(target.x+Math.sin(a)*12,target.z+Math.cos(a)*12,3.4,2.15+(i%2)*.22);
    }
  }else if(move==='lens'){
    const length=43,width=4.6,offset=5.9;
    const gap={sx,sz,length,offset,halfWidth:offset-width/2-LINE_HIT_PADDING};
    for(const side of [-1,1])line(x+sz*side*offset,z-sx*side*offset,yaw,length,width,1.86,{
      variant:'prism',...(side===1?{gap,expose:true}:{}),
    });
  }else if(move==='overdrive'){
    cross(target.x,target.z,yaw,43,5.2,1.8);
    for(const side of [-1,1])line(...t(-14,side*6.8),yaw,29,3.2,2.3,{variant:'clamp'});
  }else if(move==='bloom'){
    ring(target.x,target.z,6.3,1.8,{variant:'spore',targetId:target.id,lockAt:.86});
    for(let i=0;i<5;i++){
      const a=yaw+i*TAU/5;
      ring(target.x+Math.sin(a)*10.5,target.z+Math.cos(a)*10.5,3.5,2.13+(i%2)*.18,{variant:'water'});
    }
  }
}

function soloBasicOpportunity(s,enemy,target,distance){
  if(s.time<(enemy.soloBasicAt??0)||distance<.001)return false;
  const recent=enemy.soloBossMoves;
  const last=recent?.at(-1);
  if(last==='bossShot'||last==='bossStrike')return false;
  if(recent?.length===3&&recent[0]===last&&(recent[1]==='bossShot'||recent[1]==='bossStrike'))return false;
  const previous=recentBossHeading(s);
  if(previous?.owner===enemy.id&&(previous.ultimate||bossApproach(previous,target)==='flank'))return false;
  const sx=(target.x-enemy.x)/distance,sz=(target.z-enemy.z)/distance;
  const ahead=sx*Math.sin(enemy.yaw)+sz*Math.cos(enemy.yaw);
  if(s.stage===4)return distance>=9&&distance<=27&&ahead>=.82
    &&(!enemy.postRelayUltimate||soloAttackLane(s,enemy,target).reach>=distance);
  // Use the actual swing reach, and leave cover between the player and the arm.
  if(ahead<.76||distance>enemy.radius*.78+BOSS_STRIKE_RADIUS+.35)return false;
  if(enemy.postRelayUltimate)return soloAttackLane(s,enemy,target).reach>=distance;
  return !s.obstacles.some(o=>{
    const x=o.x-enemy.x,z=o.z-enemy.z;
    const along=x*sx+z*sz;
    return along>0&&along<distance&&Math.abs(x*sz-z*sx)<o.r+.3;
  });
}

function bossAttack(s, enemy, target, followUp, opening=false, paired=false, response=null) {
  const kit=BOSS_KITS[enemy.bossKind==='rust'&&enemy.partner?'rustPartner':enemy.bossKind];
  const phaseCast=!opening&&(!response||response.phase)&&pendingBossUltimate(enemy);
  const tactical=s.duoTactics&&enemy.lair&&!opening;
  const first=s.effects.length;
  const distance=dist(enemy,target);
  const soloBasic=tactical&&!paired&&!phaseCast&&(!response||response.basic)&&soloBasicOpportunity(s,enemy,target,distance)
    ?bossBasicAttack(s,enemy,target,distance,true):null;
  // Ease back into regular spacing across the fifth and sixth skills.
  const relayWeight=tactical&&!phaseCast&&!soloBasic?Math.min(1,s.bossRelayTurns/3):0;
  const next=kit[enemy.pattern%kit.length];
  const tacticalMove=tactical&&!phaseCast&&!soloBasic&&!response&&(!followUp||s.bossLastHeading&&!followUp.afterOpening)
    ?chooseTacticalBossMove(s,enemy,target,paired):null;
  const linkedMove=!phaseCast&&followUp&&(tacticalMove||chooseDuoFollowUp(followUp,enemy,target,tactical));
  const move=phaseCast?kit.at(-1):response?.move||soloBasic||linkedMove||tacticalMove||next;
  const layout=response?.layout;
  const intercept=layout&&!response?.reentry&&!phaseCast;
  const castFacing=response?enemy.yaw:Math.atan2(target.x-enemy.x,target.z-enemy.z);
  const attackFacing=response?.yaw??castFacing;
  if(enemy.lair&&lairFor(s.stage)?.partner)enemy.yaw=castFacing;
  if(relayWeight)s.bossRelayTurns--;
  // Keep the next regular move when the half-health ultimate cuts in early.
  if(move===next)enemy.pattern++;
  if(!BOSS_ULTIMATES[move]){
    if(!soloBasic){
      enemy.repeatedBossMove=enemy.lastBossMove===move?(enemy.repeatedBossMove??0)+1:1;
      enemy.lastBossMove=move;
    }
    if(tactical&&!paired){
      if(soloBasic)enemy.soloBasicAt=s.time+(s.stage===4?5.8:5.45);
      const recent=enemy.soloBossMoves??=[];
      recent.push(move);
      if(recent.length>3)recent.shift();
    }
  }
  if(!soloBasic){
    if(['refraction','scan','ram','clamp','railSlam','hatch','spore'].includes(move))lairAttack(s,enemy,target,move,attackFacing,layout);
    else if(['rustWave','fault','water','sweep','meteor'].includes(move))guardianAttack(s,enemy,target,move,linkedMove,attackFacing,response?.reentry?castFacing:null,layout);
    else signatureAttack(s,enemy,target,move,linkedMove,attackFacing,layout);
  }
  if(intercept)enemy.lastIntercept=layout;
  if(tactical&&!paired){
    if(!intercept&&(response?.reentry||enemy.interceptStreak>0))enemy.regularSolo=true;
    enemy.interceptStreak=intercept?(enemy.interceptStreak??0)+1:0;
    if(enemy.regularSolo)enemy.lastRegularLayout=layout;
    if(response?.cover){
      const recent=enemy.coverLayouts??=[];
      recent.push(layout);
      if(recent.length>2)recent.shift();
    }
  }
  const ultimate=BOSS_ULTIMATES[move];
  enemy.bossSide=-(enemy.bossSide??(enemy.id%2===0?1:-1));
  if(ultimate){
    enemy.ultimateUsed=true;
    if(paired&&enemy.lair&&lairFor(s.stage)?.partner){
      enemy.lastBossMove=null;
      enemy.repeatedBossMove=0;
      enemy.lastTacticalPreference=null;
      enemy.lastSoloPreference=null;
      enemy.soloBossMoves=[];
    }
    if(!response?.phase)enemy.yaw=Math.atan2(target.x-enemy.x,target.z-enemy.z);
    enemy.intent=layout==='fault-line'?'断层崩击 · 横移离开前方震圈':ultimate.join(' · ');
    enemy.attackCooldown=Math.max(enemy.attackCooldown,5.25);
  }
  const hits=ultimate?new Set():null;
  const warnings=s.effects.slice(first);
  const beats=[...new Set(warnings.map(e=>e.maxLife))].sort((a,b)=>a-b);
  const final=warnings.findLast(e=>e.maxLife===beats.at(-1));
  if(move==='refraction'&&enemy.lair){
    const {gap}=warnings[0];
    final.duoBeam={x:enemy.x,z:enemy.z,sx:gap.sx,sz:gap.sz};
  }
  for(let i=first;i<s.effects.length;i++){
    const e=s.effects[i];
    e.bossMove=move;
    e.bossCast=warnings[0].id;
    e.bossBeat=beats.indexOf(e.maxLife)+1;
    e.bossBeatWindow=e.maxLife-(beats[e.bossBeat-2]??0);
    e.castFacing=castFacing;
    e.lastBeat=e===final;
    if(intercept)e.bossIntercept=layout;
    if(layout)e.bossLayout=layout;
    if(response?.reentry)e.bossReentry=true;
    if(response?.reentry||response?.phase||response?.basic)e.reentryYaw=attackFacing;
    if(relayWeight)e.relayWeight=relayWeight;
    if(opening)e.bossOpener=true;
    if(linkedMove){e.duoLink=true;if(followUp.afterOpening)e.duoOpeningLink=true;}
    if(ultimate){
      e.bossUltimate=ultimate[0];
      e.bossUltimateCue=enemy.intent;
      e.ultimateHits=hits;
      e.ultimateLead=i===first;
      e.ultimateBeat=e.bossBeat;
      e.ultimateBeats=beats.length;
      e.ultimateBeatWindow=e.maxLife-(beats[e.ultimateBeat-2]??0);
    }
  }
}

function bossBasicAttack(s,enemy,target,distance,soloTurn=false){
  const melee=enemy.bossKind==='rust'||enemy.bossKind==='rail';
  if(distance>(melee?enemy.radius+3.8:30))return;
  const heading=Math.atan2(target.x-enemy.x,target.z-enemy.z);
  const advance=melee?enemy.radius*.78:Math.max(0,Math.min(enemy.radius*.78,distance-.7));
  const x=enemy.x+Math.sin(heading)*advance,z=enemy.z+Math.cos(heading)*advance;
  const color=BOSSES[enemy.bossKind].color;
  const damage=melee?12+s.tile.depth*1.2:8+s.tile.depth*1.05;
  enemy.basicCooldown=melee?2.2:2.55;
  if(soloTurn)enemy.attackCooldown=2.10;
  if(melee){
    effect(s,'telegraph',x,z,{owner:enemy.id,color,damage,attack:'ring',variant:'bossStrike',
      bossBasic:true,radius:BOSS_STRIKE_RADIUS,life:soloTurn?.76:.52});
  }else if(soloTurn){
    const length=Math.min(32,distance+4);
    effect(s,'telegraph',x,z,{owner:enemy.id,color,damage,attack:'line',variant:'bossShot',
      tx:x+Math.sin(heading)*length,tz:z+Math.cos(heading)*length,width:2.8,radius:1.4,bossBasic:true,life:.80});
  }else{
    fireBullet(s,{id:enemy.id,x,z,y:.24},target,{speed:17,color,enemy:true,damage,size:.31,life:2.25,bossBasic:true});
    effect(s,'frameImpact',x,z,{y:1.15,yaw:heading,radius:.62,color,life:.22,bossBasic:true});
  }
  return melee?'bossStrike':'bossShot';
}

function updateRailCharge(s, enemy, dt) {
  const rush = enemy.rush;
  const bumper = enemy.freightElite ? enemy.radius : RAIL_BUMPER;
  const previous = Math.hypot(enemy.x - rush.x, enemy.z - rush.z);
  const progress = clamp((rush.elapsed += dt) / RAIL_RUSH_DURATION, 0, 1);
  const travel = rush.length * progress * progress * (3 - 2 * progress);
  enemy.x = rush.x + rush.sx * travel;
  enemy.z = rush.z + rush.sz * travel;
  // Sweep from the last step to the bumper so a fast charge cannot skip a target.
  for (const actor of [s.player, ...s.allies]) {
    if (actor.down || actor.y >= 1.8 || rush.contacts.has(actor.id)) continue;
    const dx = actor.x - rush.x, dz = actor.z - rush.z;
    const along = dx * rush.sx + dz * rush.sz;
    if (along < previous - .5 || along > travel + bumper + .5) continue;
    if (Math.abs(dx * rush.sz - dz * rush.sx) >= rush.halfWidth) continue;
    rush.contacts.add(actor.id);
    hurtActor(s,actor,rush.damage,'guardian',enemy);
  }
  if (progress < 1) return;
  enemy.rush = null;
  deferDualAttack(s,enemy,rush);
  if(enemy.lair&&rush.bossMove==='ram'){
    enemy.intent='牵引机收车 · 趁机反击';
    effect(s,'railRushFx',enemy.x,enemy.z,{variant:'brake',owner:enemy.id,yaw:enemy.yaw,crash:rush.hitsCrate,life:.58});
  }
  if (!rush.hitsCrate) return;
  enemy.exposedTime = RAIL_CRASH_RECOVERY;
  enemy.intent = enemy.freightElite ? '押运精英撞停 · 侧面动力暴露' : '牵引机撞停 · 趁机反击';
  const x = enemy.x + rush.sx * bumper, z = enemy.z + rush.sz * bumper;
  effect(s,'frameImpact',x,z,{y:1.5,yaw:enemy.yaw,radius:1.2,color:'#ffc17c',heavyHit:true,bossMove:'ramCrash',life:.36});
}

// Speed, preferred engagement distance, and strength of the lateral reposition.
const BOSS_MOVEMENT = {
  rust:    [1.78, 0, .28],
  rail:    [1.98, 0, .37],
  tide:    [2.16, 15, .62],
  orbit:   [2.48, 18, .80],
  furnace: [1.92, 14, .40],
  prism:   [2.12, 17, .65],
  hive:    [2.25, 13, .67],
};

function sharedCoverExit(s,enemy,cover,previous){
  let neighbor=null,nearest=Infinity;
  for(const obstacle of s.obstacles){
    if(obstacle===cover)continue;
    const gap=dist(cover,obstacle)-cover.r-obstacle.r;
    const separation=dist(enemy,obstacle)-obstacle.r-enemy.radius;
    if(gap>2*enemy.radius+.55||separation>7||separation>=nearest)continue;
    neighbor=obstacle;
    nearest=separation;
  }
  if(!neighbor)return null;
  const length=dist(cover,neighbor);
  if(length<.001)return null;
  const ux=(neighbor.x-cover.x)/length,uz=(neighbor.z-cover.z)/length;
  const along=(enemy.x-cover.x)*ux+(enemy.z-cover.z)*uz;
  const radius=enemy.radius+Math.max(cover.r,neighbor.r)+.55;
  if(along<-.78*radius||along>length+.78*radius)return null;
  const side=Math.sign((enemy.x-cover.x)*uz-(enemy.z-cover.z)*ux)||1;
  const nx=uz*side,nz=-ux*side;
  const wall=MAP_HALF-enemy.radius;
  const findStep=(exit,sign)=>{
    const tx=clamp(exit.x+ux*radius*sign+nx*radius,-wall,wall);
    const tz=clamp(exit.z+uz*radius*sign+nz*radius,-wall,wall);
    const distance=Math.hypot(tx-enemy.x,tz-enemy.z);
    if(distance<.25)return null;
    const bx=(tx-enemy.x)/distance,bz=(tz-enemy.z)/distance;
    let best=null;
    for(const angle of [0,-.48,.48,-.96,.96,-1.54,1.54]){
      const x=bx*Math.cos(angle)+bz*Math.sin(angle),z=bz*Math.cos(angle)-bx*Math.sin(angle);
      const probe=Math.min(3.6,distance);
      const stride=obstacleLane(s,enemy,x,z,probe,enemy.radius+.04).length;
      if(stride<.32)continue;
      const spot={x:enemy.x+x*stride,z:enemy.z+z*stride,radius:enemy.radius,bossKind:enemy.bossKind};
      if(Math.max(Math.abs(spot.x),Math.abs(spot.z))>wall+.01)continue;
      const lane=soloAttackLane(s,spot,s.player);
      const range=dist(spot,s.player);
      const sight=Math.min(1,lane.reach/Math.max(1,range));
      const angleValue=s.stage===4?sight*1.3+.35*(1-clamp(Math.abs(range-18)/22,0,1)):sight*1.7;
      const score=stride*(.35+.65*Math.cos(angle))+angleValue;
      if(!best||score>best.score)best={x,z,exit,score};
    }
    return best;
  };
  // The same opening is still the exit when the player swaps which cover blocks the shot.
  const first=findStep(cover,-1),second=findStep(neighbor,1);
  const held=previous?.exit===cover?first:previous?.exit===neighbor?second:null;
  return held||(!first||second&&second.score>first.score?second:first);
}

function startSoloFootwork(s,enemy,facing,distance,lane=null,stalled=false){
  const yaw=enemy.yaw;
  const toward=Math.sign(Math.sin(facing-yaw))||enemy.bossSide||1;
  let side=s.stage===4?-toward:toward;
  const lineOpen=lane?lane.reach>=distance:null;
  const previous=enemy.coverStep;
  const nearPrevious=lane&&previous&&s.obstacles.includes(previous.cover)
    &&dist(enemy,previous.cover)<enemy.radius+previous.cover.r+5;
  const cover=(lineOpen===false&&lane.blocker)||(nearPrevious?previous.cover:null);
  // A beam can pass through a gap narrower than the hull.
  const anchor=cover??(lane?obstacleLane(s,enemy,Math.sin(facing),Math.cos(facing),Math.min(distance,9.5),enemy.radius+.04).blocker:null);
  const route=anchor&&sharedCoverExit(s,enemy,anchor,previous);
  if(route){
    enemy.coverStep={cover:anchor,exit:route.exit};
    return {start:s.time,distance,facing,lineOpen,x:route.x,z:route.z,cover:anchor,detour:true};
  }
  if(cover){
    const range=Math.max(.001,dist(enemy,cover));
    const x=(enemy.z-cover.z)/range,z=(cover.x-enemy.x)/range;
    side=Math.sign((x*Math.cos(yaw)-z*Math.sin(yaw))*side)||1;
    const reach=sign=>{
      const stride=obstacleLane(s,enemy,x*sign,z*sign,2.8,enemy.radius).length;
      const spot={x:enemy.x+x*sign*stride,z:enemy.z+z*sign*stride,radius:enemy.radius,bossKind:enemy.bossKind};
      if(stride<.40||Math.max(Math.abs(spot.x),Math.abs(spot.z))>MAP_HALF-enemy.radius)return -1;
      return Math.min(1,soloAttackLane(s,spot,s.player).reach/Math.max(1,dist(spot,s.player)))+.025*stride;
    };
    const left=reach(-1),right=reach(1);
    if(previous?.cover===cover&&previous.side!=null&&(previous.side>0?right:left)>=0&&!stalled)side=previous.side;
    else if(Math.abs(right-left)>.025)side=Math.sign(right-left);
    enemy.coverStep={cover,side};
    return {start:s.time,distance,facing,lineOpen,x:x*side,z:z*side,cover,coverSide:side};
  }else if(enemy.bossKind==='rail'&&lineOpen==null){
    const sx=Math.sin(facing),sz=Math.cos(facing),x=Math.cos(yaw),z=-Math.sin(yaw);
    const length=sign=>railChargeLane(s,{x:enemy.x+x*sign*2,z:enemy.z+z*sign*2,radius:enemy.radius},sx,sz).length;
    const left=length(-1),right=length(1);
    if(Math.abs(right-left)>.4)side=Math.sign(right-left);
  }
  if(lane)enemy.coverStep=null;
  return {start:s.time,distance,facing,lineOpen,x:Math.cos(yaw)*side,z:-Math.sin(yaw)*side};
}

function updateSoloFootwork(s,enemy,facing,distance,resuming,phaseHandoff,chasing){
  const lane=resuming?soloAttackLane(s,enemy,s.player):null;
  const lineOpen=lane?lane.reach>=distance:null;
  if(chasing&&enemy.soloFootwork?.detour&&s.time>=enemy.soloFootwork.deadline)enemy.soloFootwork=null;
  const step=enemy.soloFootwork??=startSoloFootwork(s,enemy,facing,distance,lane);
  const targetMoved=Math.abs(distance-step.distance)>8||(resuming||phaseHandoff)&&Math.cos(facing-step.facing)<.25;
  const newBlocker=lineOpen===false&&lane.blocker&&lane.blocker!==step.cover;
  const changed=targetMoved||resuming&&(lineOpen!==step.lineOpen||newBlocker||step.stalled);
  if(resuming){
    const ease=s.stage===4?.18:.22;
    const deadline=step.deadline??=step.start+(s.stage===4?.88:1.0);
    const coverRead=targetMoved||step.stalled?null:lineOpen||lane.blocker||false;
    const changeAt=step.coverRead===coverRead?(step.changeAt??s.time):s.time;
    const stableFor=targetMoved||step.stalled?.08:.12;
    const canRedirect=changed&&s.time-(step.redirectedAt??step.start)>=.12
      &&Math.max(s.time,changeAt+stableFor)+ease<=deadline+.001;
    if(!canRedirect)step.changeAt=null;
    else if(s.time-changeAt<stableFor-.001){
      step.changeAt=changeAt;
      step.coverRead=coverRead;
    }
    else{
      // Steer from the current position and keep the original deadline.
      const next=startSoloFootwork(s,enemy,facing,distance,lane,step.stalled);
      if(lineOpen&&!step.lineOpen&&!targetMoved&&!next.cover){next.x=step.x;next.z=step.z;}
      enemy.soloFootwork={...next,start:step.start,deadline,
        redirected:true,redirectedAt:s.time,settledAt:s.time+ease};
    }
  }else if(enemy.regularSolo&&!step.redirected&&s.time-step.start>=.30&&changed){
    enemy.soloFootwork={...startSoloFootwork(s,enemy,facing,distance),start:step.start,redirected:true};
  }
}

function soloIntercept(enemy,distance){
  const last=enemy.lastIntercept;
  if(enemy.bossKind==='prism'||enemy.bossKind==='orbit'){
    const preferred=distance>=22?'lanes':'cross';
    const layout=last!==preferred?preferred:'slant';
    return {move:enemy.bossKind==='prism'?'scan':'orbitCross',layout};
  }
  if(enemy.bossKind==='rail'){
    const close=distance<10.2;
    if(close&&last!=='slam')return {move:'railSlam',layout:'slam'};
    return {move:'clamp',layout:last==='rails'||close?'crossrails':'rails'};
  }
  const close=distance<13.6;
  if(close&&last!=='wave')return {move:'rustWave',layout:'wave'};
  return {move:'slag',layout:last==='trail'||close?'spread':'trail'};
}

function soloReentry(s,enemy,distance,facing){
  const offset=Math.atan2(Math.sin(facing-enemy.yaw),Math.cos(facing-enemy.yaw));
  const yaw=enemy.yaw+offset;
  if(enemy.bossKind==='prism'){
    return {move:distance<12&&enemy.lastIntercept==='lanes'?'scan':'refraction',yaw,reentry:true};
  }
  if(enemy.bossKind==='orbit'){
    return {move:distance>=31?'orbitCross':'sweep',yaw,reentry:true};
  }
  if(enemy.bossKind==='rail'){
    if(distance>=12&&distance<=36){
      const lane=railChargeLane(s,enemy,Math.sin(yaw),Math.cos(yaw));
      if(lane.length>=5&&lane.length+RAIL_BUMPER>=distance+.4)return {move:'ram',yaw,reentry:true};
    }
    if(distance<6.8&&Math.abs(offset)>1.80)return {move:'railSlam',yaw:enemy.yaw,reentry:true};
    return {move:'clamp',yaw,reentry:true};
  }
  if(distance<7.4||distance<12&&enemy.lastIntercept==='trail')
    return {move:'rustWave',yaw:enemy.yaw,reentry:true};
  return {move:'slag',yaw,reentry:true};
}

function soloRegularAttack(s,enemy,target,distance,facing){
  const offset=Math.atan2(Math.sin(facing-enemy.yaw),Math.cos(facing-enemy.yaw));
  const yaw=enemy.yaw+offset;
  const last=enemy.lastBossMove,lastLayout=enemy.lastRegularLayout;
  const previous=recentBossHeading(s);
  const flank=bossApproach(previous,target)==='flank'||Math.abs(offset)>1.05;
  const postRelay=enemy.postRelayUltimate;
  const blocked=postRelay&&soloAttackLane(s,enemy,target).reach<distance;
  const reply=(move,layout)=>({move,yaw,reentry:true,layout});
  const covered=(move,layouts)=>({...reply(move,layouts.find(layout=>!enemy.coverLayouts?.includes(layout))??layouts[0]),cover:true});
  const choose=(first,second,preferFirst)=>{
    const preferred=preferFirst?first:second;
    return previous?.ultimate?preferred:chooseSoloBossMove(s,enemy,preferred,preferFirst?second:first);
  };
  if(enemy.bossKind==='prism'){
    if(blocked)return covered('scan',distance>=20?['lanes','slant','cross']:['slant','cross','lanes']);
    if(postRelay&&distance<13)return reply('scan');
    if(postRelay&&flank&&distance<24)return reply('scan','slant');
    if(distance<5.5)return reply('scan');
    const move=choose('scan','refraction',distance<13||flank&&distance<21);
    return reply(move,postRelay&&move==='scan'?'lanes':undefined);
  }
  if(enemy.bossKind==='orbit'){
    if(blocked)return covered('orbitCross',distance>=24?['lanes','slant','cross']:['slant','cross','lanes']);
    if(postRelay&&distance>=24)return reply('orbitCross','lanes');
    if(postRelay&&flank&&distance>=12)return reply('orbitCross','slant');
    if(distance>=34)return reply('orbitCross');
    return reply(choose('sweep','orbitCross',distance<12||!flank&&distance<=23));
  }
  if(enemy.bossKind==='rail'){
    if(blocked)return covered('clamp',distance>=26&&!flank?['rails','offsetrails','crossrails']:['crossrails','offsetrails','rails']);
    if(distance<10.2){
      if(choose('railSlam','clamp',flank||distance<7.4)==='railSlam')
        return {move:'railSlam',yaw:enemy.yaw,reentry:true};
      return reply('clamp');
    }
    const offTrack=postRelay&&flank&&distance<22;
    if(!offTrack&&distance>=12&&distance<=36&&(postRelay||last!=='ram')){
      if((postRelay||soloAttackLane(s,enemy,target).reach>=distance)&&(!postRelay||choose('ram','clamp',true)==='ram'))
        return reply('ram');
    }
    return reply('clamp',postRelay&&flank?'crossrails':distance>27||last==='clamp'?(lastLayout==='crossrails'?'rails':'crossrails'):null);
  }
  if(blocked)return covered('slag',distance>=26&&!flank?['trail','fork','spread']:['spread','fork','trail']);
  if(distance<13.6&&(postRelay&&distance<9.5||choose('rustWave','slag',distance<9.5||!flank)==='rustWave'))
    return {move:'rustWave',yaw:enemy.yaw,reentry:true};
  if(postRelay)return reply('slag',flank?'spread':'trail');
  return reply('slag',last==='slag'&&lastLayout!=='spread'||flank&&distance<13.6?'spread':null);
}

function moveBoss(s, enemy, dx, dz, distance, dt, flankingPartner, canAttack, pace=1, solo=false) {
  const [speed, preferred, strafe] = BOSS_MOVEMENT[enemy.bossKind]??BOSS_MOVEMENT.rust;
  const sx=dx/distance, sz=dz/distance;
  const range=preferred||enemy.radius+1.9;
  let approach=clamp((distance-range)/(preferred?5:3),preferred?-.64:0,1);
  const side=enemy.bossSide??=(enemy.id%2===0?1:-1);
  const relay=enemy.lair?(s.duoReset?.ultimate?1:s.duoReset?.relayWeight??0):0;
  const heading=enemy.lair&&recentBossHeading(s);
  const read=bossApproach(heading,s.player);
  const far=read==='far',flank=read==='flank',close=read==='close';
  const orbit=1-clamp((distance-range-3)/11,0,1);
  const reposition=enemy.pattern>0||Math.abs(distance-range)<4;
  let lateral=reposition?side*strafe*orbit:0;
  if(flankingPartner&&distance<(heading?43:33)){
    const px=flankingPartner.x-s.player.x,pz=flankingPartner.z-s.player.z;
    const bx=enemy.x-s.player.x,bz=enemy.z-s.player.z;
    const dot=bx*px+bz*pz,cross=bx*pz-bz*px;
    const angle=Math.abs(Math.atan2(cross,dot));
    const flankSide=Math.abs(cross)<.35?side:-Math.sign(cross);
    if(s.stage===4){
      // Spread the beam origins instead of making both sets of lanes parallel.
      const widen=s.duoReset?.owner===enemy.id?0:relay;
      const separation=flank?1.78:far?1.50:1.30+.42*widen;
      lateral=flankSide*clamp((separation-angle)/.90,0,1);
      approach*=1-(flank?.56:far?.18:.42*widen);
      if(close&&enemy.bossKind==='prism'&&distance<13)approach=Math.min(approach,-.56);
    }else if(enemy.bossKind==='rust'){
      // Close behind the charge and arrive at a useful shockwave distance.
      approach=clamp((distance-(close||flank?8.8:10))/5,0,1);
      lateral=flankSide*(flank?.58:.38)*clamp((1.0-angle)/.7,0,1);
      if(far)approach*=.86;
    }else{
      // Take a shallower angle for the next charge while the wave is active.
      lateral=flankSide*.68*clamp(((far?.96:flank?1.42:1.20)-angle)/.90,0,1);
      if(s.duoReset?.owner===flankingPartner.id&&distance<12)approach=-.36*clamp((12-distance)/5,0,1);
    }
  }
  if(heading&&enemy.bossKind==='rail'&&distance<44){
    const steerWeight=Math.max(relay,flank?.82:.58);
    const lane=railChargeLane(s,enemy,sx,sz);
    if(lane.length<5||lane.hitsCrate&&lane.length+RAIL_BUMPER<distance+.4){
      const left=railChargeLane(s,enemy,.94*sx-.34*sz,.94*sz+.34*sx);
      const right=railChargeLane(s,enemy,.94*sx+.34*sz,.94*sz-.34*sx);
      const steer=(right.length===left.length?side:Math.sign(right.length-left.length))*.77;
      lateral+=(steer-lateral)*steerWeight;
      approach*=1-.62*steerWeight;
    }else if(distance<13.5){
      approach+=(-.54*clamp((13.5-distance)/6,0,1)-approach)*steerWeight;
    }
  }
  if(relay&&enemy.bossKind==='rust'){
    approach+=(clamp((distance-11.8)/7,-.36,.86)-approach)*relay;
    lateral*=1-.50*relay;
  }
  const rejoining=solo&&(enemy.regularSolo||enemy.interceptStreak>=2);
  if(solo&&s.stage===4){
    const across=heading?(s.player.x-heading.x)*Math.cos(heading.yaw)-(s.player.z-heading.z)*Math.sin(heading.yaw):0;
    const sidestep=flank&&Math.abs(across)>1.4?-Math.sign(across):side;
    lateral=sidestep*strafe*(flank?.94:orbit*.72);
    if(distance<12)approach=Math.min(approach,-.64);
    if(rejoining)approach=clamp((distance-18)/8,-.88,.76);
  }else if(solo&&distance<12){
    const swingReach=enemy.radius*.78+BOSS_STRIKE_RADIUS;
    if(enemy.bossKind==='rust'||distance<swingReach&&!flank)
      approach=clamp((distance-swingReach+.9)/3,-.30,.76);
    if(flank)lateral+=side*.28;
  }
  if(!preferred&&distance<enemy.radius+1.0){
    approach=0;
    lateral*=.65;
  }
  const boost=1+Math.min(8,s.tile.depth)*.025+(enemy.enraged?.10:0);
  const maxMove=speed*boost*dt;
  let driveX=sx*approach+sz*lateral,driveZ=sz*approach-sx*lateral;
  const closingForFault=solo&&enemy.bossKind==='rust'&&pendingBossUltimate(enemy)&&distance>=SOLO_FAULT_RANGE;
  const footwork=solo&&!closingForFault&&enemy.soloFootwork;
  if(footwork?.detour){
    driveX=footwork.x*.94;
    driveZ=footwork.z*.94;
  }else if(footwork){
    // Keep one sidestep direction while the player crosses the facing. Range still changes the stride.
    const drive=s.stage===4?clamp((distance-(rejoining?18:17))/12,rejoining?-.74:-.52,.68)
      :clamp((distance-(rejoining?(enemy.bossKind==='rail'?12:9.5):8.5))/11,-.18,rejoining?.95:.80);
    const freightReturn=enemy.postRelayUltimate&&enemy.ultimateUsed&&s.stage===5;
    const covered=footwork.lineOpen===false;
    const slide=covered||footwork.cover?(s.stage===4?.90:.72):freightReturn?(enemy.bossKind==='rail'?.54:.34):rejoining?.65:s.stage===4?.88:enemy.bossKind==='rail'?.82:.68;
    let stepX=footwork.x,stepZ=footwork.z,nx=0,nz=0,room=1;
    if(footwork.cover){
      const cover=footwork.cover;
      const radius=Math.max(.001,dist(enemy,cover));
      nx=(enemy.x-cover.x)/radius;
      nz=(enemy.z-cover.z)/radius;
      stepX=nz*footwork.coverSide;
      stepZ=-nx*footwork.coverSide;
      room=clamp((radius-enemy.radius-cover.r)/2,0,1);
    }
    const alongside=(sx*stepX+sz*stepZ)*(freightReturn?.32:1);
    const advance=covered&&drive>0?drive*.46:drive;
    driveX=(sx-stepX*alongside)*advance+stepX*slide;
    driveZ=(sz-stepZ*alongside)*advance+stepZ*slide;
    if(footwork.cover){
      const lateral=Math.max(0,.26-driveX*stepX-driveZ*stepZ);
      driveX+=stepX*lateral;
      driveZ+=stepZ*lateral;
    }
    const inward=Math.min(0,driveX*nx+driveZ*nz)*(1-room);
    driveX-=nx*inward;
    driveZ-=nz*inward;
  }
  const magnitude=Math.max(1,Math.hypot(driveX,driveZ));
  const x=enemy.x,z=enemy.z;
  const settle=Math.min(pace,canAttack?clamp(enemy.attackCooldown/.34,0,1):1);
  const blend=1-Math.exp(-dt*(settle<1?15:6));
  const targetX=driveX*settle/magnitude;
  const targetZ=driveZ*settle/magnitude;
  const vx=enemy.moveX=(enemy.moveX??0)+(targetX-(enemy.moveX??0))*blend;
  const vz=enemy.moveZ=(enemy.moveZ??0)+(targetZ-(enemy.moveZ??0))*blend;
  const speedSquared=vx*vx+vz*vz;
  const length=Math.sqrt(speedSquared);
  const requested=maxMove*length;
  const fraction=footwork?.detour&&requested>0
    ?obstacleLane(s,enemy,vx/length,vz/length,requested,enemy.radius).length/requested:1;
  enemy.x+=vx*maxMove*fraction;
  enemy.z+=vz*maxMove*fraction;
  resolveRocks(s,enemy,enemy.radius);
  // If a crate or arena wall stops the intended move, briefly steer around it.
  const progress=(enemy.x-x)*vx+(enemy.z-z)*vz;
  const stalled=speedSquared>=(footwork?.detour?.001:.16**2)&&progress<maxMove*(footwork?.cover?speedSquared*.24:.09);
  if(footwork?.cover)footwork.stalled=stalled;
  if(!stalled)return;
  if(footwork?.detour){enemy.moveX=enemy.moveZ=0;return;}
  const steer=(enemy.steerUntil??0)>s.time?enemy.steerSide:-side;
  enemy.bossSide=steer;
  enemy.steerSide=steer;
  enemy.steerUntil=s.time+.38;
  enemy.x=x+sz*steer*maxMove*.75;
  enemy.z=z-sx*steer*maxMove*.75;
  resolveRocks(s,enemy,enemy.radius);
}

function updateFreightElite(s, enemy, dx, dz, distance, dt, warning) {
  if (warning || enemy.exposedTime > 0) return;
  const sx = dx / distance, sz = dz / distance;
  if (enemy.attackCooldown <= 0 && distance < 28) {
    const { length, hitsCrate } = railChargeLane(s, enemy, sx, sz);
    if (length >= 3.2) {
      const travel = Math.min(length, 22);
      const stop = hitsCrate && travel === length;
      const reach = travel + enemy.radius;
      enemy.intent = stop ? '冲向货柜 · 横向闪开' : '押运冲锋 · 横向闪开';
      effect(s, 'telegraph', enemy.x, enemy.z, {
        owner: enemy.id, variant: 'ram', attack: 'line', width: 4.4,
        tx: enemy.x + sx * reach, tz: enemy.z + sz * reach,
        rushLength: travel, sx, sz, hitsCrate: stop, bossMove: 'ram',
        damage: 26 + Math.min(24, s.player.level), life: 1.15,
      });
      enemy.attackCooldown = 4.1;
      return;
    }
    enemy.intent = '近身盾击 · 退出红圈';
    effect(s, 'telegraph', enemy.x, enemy.z, {
      owner: enemy.id, attack: 'ring', radius: 4.1, bossBasic: true,
      damage: 17 + Math.min(18, s.player.level), life: .75,
    });
    enemy.attackCooldown = 2.6;
    return;
  }
  if (distance > 4) moveBoss(s, enemy, dx, dz, distance, dt, null, false);
}

function updateEnemies(s, dt) {
  const difficulty = difficultyAt(s.tile.x,s.tile.z,s.stageTime);
  const duo=s.enemies.filter(e=>e.boss&&e.lair&&e.hp>0);
  const paired=duo.length===2;
  const handoff=s.bossTakeover;
  const survivor=duo.length===1?duo[0]:null;
  if(handoff&&!handoff.preparingUltimate&&survivor?.phaseHandoff&&survivor.id===handoff.owner&&pendingBossUltimate(survivor)){
    const duration=s.stage===4?ARCHIVE_ULTIMATE_TAKEOVER:FREIGHT_ULTIMATE_TAKEOVER;
    handoff.preparingUltimate=true;
    // A late half-health hit still leaves time to read the new setup.
    handoff.end=s.bossTakeoverUntil=Math.max(handoff.start+duration,s.time+PHASE_PREP);
    s.dualAttackReadyAt=Math.max(s.dualAttackReadyAt,handoff.end);
  }
  if(s.duoReset&&(!duo.some(e=>e.id===s.duoReset.owner)||s.time>=s.duoReset.end+.8))s.duoReset=null;
  const reset=s.duoReset;
  if(s.bossOpening&&(!paired||s.time>s.bossOpening.expires)){
    s.bossOpening=null;
    if(paired)s.duoTactics=true;
  }
  const opening=s.bossOpening;
  const phaseLead=chooseBossPhaseLead(s,duo,opening);
  if(!phaseLead)s.bossPhasePrep=null;
  else if(s.bossPhasePrep?.owner!==phaseLead.id)s.bossPhasePrep={owner:phaseLead.id,start:s.time};
  if(s.duoFollowUp){
    const {owner,range,expires}=s.duoFollowUp;
    const next=duo.find(e=>e.id===owner);
    if(!paired||!next||s.time>expires||(s.time>=s.dualAttackReadyAt&&dist(next,s.player)>range)){
      s.duoFollowUp=null;
      s.duoYieldToElite=true;
    }
  }
  // After four seconds of waiting, prefer a ready elite at the next free turn.
  // Already announced attacks, linked strikes, ultimates and counters finish first.
  const eliteTurn=paired&&!s.duoFollowUp&&s.enemies.some(e=>eliteCanCast(s,e)
    &&(s.duoYieldToElite||s.time>=e.abilityAt+4));
  const postLead=phaseLead??(eliteTurn?null:chooseBossRelayLead(s,duo,reset));
  const counterTarget=paired||s.duoTactics?duoCounterTarget(s):null;
  const warned=paired?s.effects.find(isAttackWarning):null;
  for (const enemy of s.enemies) {
    if (s.mode !== 'playing') break;
    if (enemy.hp <= 0 || enemy.hatchWarningId != null) continue;
    if(bossArriving(s,enemy)){
      const arrival=enemy.arrival;
      if(arrival.impactAt!=null&&s.time>=arrival.impactAt&&!arrival.impacted){
        arrival.impacted=true;
        effect(s,'bossArrivalImpact',enemy.x,enemy.z,{variant:arrival.style,owner:enemy.id,life:.32});
      }
      continue;
    }
    if (enemy.trap) { updateMine(s, enemy); continue; }
    if (enemy.regionalElite) scaleRegionalElite(s, enemy);
    const target = enemy.freightElite ? s.player : teamTarget(s, enemy), dx = target.x - enemy.x, dz = target.z - enemy.z, d = Math.hypot(dx, dz) || 0.001;
    const warning=(enemy.boss||enemy.regionalElite||enemy.freightElite)&&s.effects.find(e=>isAttackWarning(e)&&e.owner===enemy.id);
    const solo=!paired&&s.duoTactics&&enemy.boss&&enemy.lair;
    const aimedTurn=solo&&(enemy.phaseHandoff||s.bossLastHeading?.owner===enemy.id);
    const cooling=reset?.owner===enemy.id;
    // Keep the exposed survivor in place until the final beat's counter ends.
    const protectedCounter=cooling&&s.time<reset.end&&(enemy.postRelayUltimate||enemy.phaseHandoff&&reset.ultimate);
    const settlesBeforeTurning=cooling&&(reset.basic||reset.intercept||reset.reentry||solo&&reset.ultimate);
    const takeover=s.bossTakeover?.owner===enemy.id&&s.time<s.bossTakeover.end?s.bossTakeover:null;
    const plant=takeover?clamp((s.time-takeover.start-.24)/.70,0,1):1;
    const steady=plant*plant*(3-2*plant);
    const facing=Math.atan2(dx,dz);
    const locked=enemy.lair&&lairFor(s.stage)?.partner&&warning?.bossCast;
    if(!protectedCounter&&!locked&&!warning?.bossUltimate&&warning?.bossMove!=='refraction'&&!(enemy.bossKind==='rail'&&(warning||enemy.rush||enemy.exposedTime>0))){
      if(enemy.lair&&(reset||takeover||(s.duoTactics||paired)&&!warning)){
        const turn=cooling?clamp((s.time-reset.start-reset.hold*(settlesBeforeTurning?1:.55))/(settlesBeforeTurning?.38:.55),0,1):1;
        const yaw=enemy.yaw??facing,angle=Math.atan2(Math.sin(facing-yaw),Math.cos(facing-yaw));
        if(aimedTurn){
          const limit=(s.stage===4?2.90:2.50)*turn*steady*dt;
          enemy.yaw=yaw+clamp(angle,-limit,limit);
        }else enemy.yaw=yaw+clamp(angle*4.5,-1.72,1.72)*turn*steady*dt;
      }else enemy.yaw=facing;
    }
    enemy.hit = Math.max(0, enemy.hit - dt);
    if(enemy.impact){enemy.impact.elapsed+=dt;for(const h of enemy.impact.previous||[])h.elapsed+=dt;enemy.impact.previous=(enemy.impact.previous||[]).filter(h=>h.elapsed<.45);if(enemy.impact.elapsed>.45)enemy.impact=null;}
    enemy.attackCooldown -= dt; enemy.contactCooldown -= dt;
    if(enemy.boss)enemy.basicCooldown=(enemy.basicCooldown??.72)-dt;
    if(enemy.exposedTime>0){
      enemy.exposedTime=Math.max(0,enemy.exposedTime-dt);
      if(!enemy.exposedTime)enemy.prismCounter=false;
    }
    if(enemy.rush){
      updateRailCharge(s,enemy,dt);
      continue;
    }
    if (enemy.freightElite) { updateFreightElite(s, enemy, dx, dz, d, dt, warning); continue; }
    if(enemy.bossKind==='rail'&&enemy.exposedTime>0)continue;
    const native=NATIVE_BY_ID[enemy.species];
    const pendingPhase=enemy.boss&&pendingBossUltimate(enemy);
    const soloPhase=solo&&pendingPhase;
    const phaseHandoff=soloPhase&&handoff?.owner===enemy.id&&handoff.preparingUltimate;
    const skillRange=enemy.boss?bossSkillRange(s,enemy):0;
    const partner=paired&&enemy.boss&&enemy.lair?duo.find(b=>b!==enemy):null;
    const partnerActive=partner&&(partner.rush||warned?.owner===partner.id
      ||s.effects.some(e=>isAttackWarning(e)&&e.owner===partner.id));
    const partnerReady=partner&&partner.attackCooldown<=.42&&!partner.exposedTime
      &&dist(partner,s.player)<bossSkillRange(s,partner);
    const followUp=s.duoFollowUp?.owner===enemy.id?s.duoFollowUp:null;
    const waitingForPartner=paired&&enemy.lair&&s.duoFollowUp&&!followUp;
    const yieldTurn=postLead&&enemy.lair?enemy!==postLead
      :waitingForPartner||(paired&&enemy.lair&&eliteTurn)||(!followUp&&s.lastDuoAttacker===enemy.id&&partnerReady);
    const encounterReady=s.time>=Math.max(s.dualAttackReadyAt,s.bossTakeoverUntil);
    const openingStrike=opening?.owner===enemy.id&&s.time>=opening.readyAt;
    const timeReady=(!enemy.lair||encounterReady)&&(!opening||openingStrike);
    const phaseDelay=enemy.lair&&!openingStrike&&pendingPhase&&s.time<(enemy.phaseReadyAt??0);
    const attackReady=enemy.attackCooldown<=0&&!phaseDelay||openingStrike;
    const aimReady=!aimedTurn||Math.cos(facing-enemy.yaw)>1-1e-10;
    const busy=enemy.boss&&attackReady&&s.effects.some(e=>
      e.type==='telegraph'&&(enemy.lair||e.control||e.release)||enemy.lair&&e.type==='groundWave');
    const otherRush=enemy.lair&&attackReady&&s.enemies.some(e=>e!==enemy&&e.rush&&e.hp>0);
    const canAttack=enemy.boss&&d<skillRange&&timeReady&&!warning&&!warned&&!partnerActive&&!yieldTurn;
    const attackAvailable=canAttack&&attackReady&&!enemy.exposedTime&&!busy&&!otherRush;
    const turnBlocked=attackAvailable&&!aimReady;
    const phaseClosing=(attackAvailable||phaseHandoff)&&soloPhase&&enemy.bossKind==='rust'&&d>=SOLO_FAULT_RANGE;
    const takePosition=phaseHandoff&&!warning&&!enemy.exposedTime&&s.time>=handoff.start+.24;
    const resumeStep=enemy.postRelayUltimate&&timeReady&&!warning&&!enemy.exposedTime&&!busy
      &&enemy.attackCooldown<=.36&&(d<skillRange||s.time<(enemy.soloFootwork?.deadline??0)||enemy.coverStep?.exit);
    const needsStep=turnBlocked||phaseClosing||takePosition||resumeStep;
    if(needsStep)updateSoloFootwork(s,enemy,facing,d,resumeStep,phaseHandoff,d>=skillRange);
    else if(enemy.soloFootwork)enemy.soloFootwork=null;
    const step=enemy.soloFootwork;
    const relay=resumeStep?s.bossRelayTurns/POST_ULTIMATE_TURNS:0;
    const stepTime=resumeStep?(s.stage===4?.36+.12*relay:.44+.14*relay):(s.stage===4?.68:.78);
    const stepReady=step&&(resumeStep&&s.time>=step.deadline||
      step.changeAt==null&&s.time>=Math.max(step.start+stepTime,step.settledAt??0)-.001);
    const readyAfterStep=attackAvailable&&stepReady;
    const aimedBasic=aimReady||resumeStep&&Math.cos(facing-enemy.yaw)>.97;
    const useBasic=attackAvailable&&enemy.regularSolo&&aimedBasic&&!soloPhase&&!enemy.phaseHandoff&&soloBasicOpportunity(s,enemy,target,d);
    let response=null;
    if(attackAvailable&&soloPhase){
      if(phaseHandoff||readyAfterStep||turnBlocked&&!phaseClosing&&enemy.bossKind==='rust'){
        const offset=Math.atan2(Math.sin(facing-enemy.yaw),Math.cos(facing-enemy.yaw));
        response={phase:true,yaw:!phaseHandoff&&enemy.bossKind==='rust'&&!phaseClosing?enemy.yaw:enemy.yaw+offset,
          layout:phaseClosing?'fault-line':undefined};
      }
    }else if(resumeStep&&readyAfterStep&&useBasic){
      const offset=Math.atan2(Math.sin(facing-enemy.yaw),Math.cos(facing-enemy.yaw));
      response={basic:true,yaw:enemy.yaw+offset};
    }else if(attackAvailable&&enemy.regularSolo&&
        (resumeStep?readyAfterStep&&!useBasic:readyAfterStep||aimReady&&!useBasic)){
      response=soloRegularAttack(s,enemy,target,d,facing);
    }else if(readyAfterStep&&!resumeStep){
      response=enemy.interceptStreak>=2?soloReentry(s,enemy,d,facing):soloIntercept(enemy,d);
    }
    const commit=attackAvailable&&(response||aimReady&&!phaseClosing&&(!resumeStep||readyAfterStep));
    if(enemy.boss){
      enemy.aimingForAttack=needsStep&&!response;
      const mayMove=!protectedCounter&&!warning&&!enemy.exposedTime&&(!cooling?enemy.id!==counterTarget:s.time>=reset.start+reset.hold)&&s.time>=(enemy.repositionAt??0);
      if(mayMove&&!commit){
        const preparing=d<skillRange&&(enemy===phaseLead||reset&&(partner||enemy===postLead)&&s.time>reset.end-.31&&enemy.attackCooldown<=.4);
        const rise=settlesBeforeTurning?clamp((s.time-reset.start-reset.hold)/.44,0,1):0;
        const pace=Math.min(steady,turnBlocked||takePosition||resumeStep?.88:settlesBeforeTurning?.32+.46*rise*rise*(3-2*rise):cooling?.48:preparing?.5:1);
        moveBoss(s,enemy,dx,dz,d,dt,partnerActive||followUp?.afterOpening||reset||recentBossHeading(s)?partner:null,canAttack&&aimReady&&!phaseClosing&&!resumeStep,pace,solo);
      }else enemy.moveX=enemy.moveZ=0;
    }else{
      let speed=native?.speed??({grunt:1.95,fast:3.55,tank:1.35,ranged:1.8}[enemy.type]);
      speed*=difficulty.speed;
      if(enemy.patrol&&d>14){
        const patrol=enemy.patrol;
        enemy.x=clamp(enemy.x+patrol.direction*speed*.55*dt,patrol.min,patrol.max);
        if(enemy.x===patrol.max||enemy.x===patrol.min)patrol.direction=enemy.x===patrol.max?-1:1;
        enemy.yaw=patrol.direction*Math.PI/2;
        continue;
      }
      if(warning || enemy.jammer)speed=0;
      if(enemy.type==='ranged'&&d<12)speed=d<7?-speed*.65:0;
      if(d>enemy.radius+.65||speed<0){
        enemy.x+=dx/d*speed*dt;enemy.z+=dz/d*speed*dt;
        resolveRocks(s,enemy,enemy.radius);
      }
    }
    if (!enemy.boss && d < enemy.radius + 0.7 && target.y < 1.4 && enemy.contactCooldown <= 0) {
      const damage = ((enemy.type === 'tank' ? 10 : 5) + s.tile.depth * 1.1 + (enemy.elite ? 3 : 0)) * difficulty.enemyDamage;
      hurtActor(s, target, damage, enemy.type, enemy);
      enemy.contactCooldown = 0.8;
    }
    if (commit) {
      enemy.soloFootwork=null;
      if(phaseHandoff)enemy.postRelayUltimate=true;
      if(enemy.phaseHandoff&&!soloPhase)enemy.phaseHandoff=false;
      if (enemy.lair) {s.bossTakeoverUntil=0;s.bossTakeover=null;s.duoReset=null;}
      if(followUp||enemy===postLead)s.duoFollowUp=null;
      if(enemy===phaseLead)s.bossPhasePrep=null;
      if(openingStrike)s.bossOpening=null;
      bossAttack(s, enemy, target, followUp, openingStrike, paired, response);
    } else if(enemy.boss&&!solo&&enemy.attackCooldown>.82&&enemy.basicCooldown<=0&&!warning&&!enemy.exposedTime
      &&encounterReady&&!opening&&!yieldTurn&&enemy!==postLead
      &&!s.effects.some(e=>e.type==='telegraph'||e.type==='groundWave')&&!s.enemies.some(e=>e.rush&&e.hp>0)){
      if(bossBasicAttack(s,enemy,target,d)&&enemy.lair)s.duoReset=null;
    } else if (!warning && enemy.type === 'ranged' && d < (native?.reach??25) && enemy.attackCooldown <= 0) {
      const damage = (7 + s.tile.depth * 1.6 + (enemy.elite ? 4 : 0)) * difficulty.enemyDamage;
      fireBullet(s, enemy, target, { speed: s.stage === 1 ? 6 : 8, color: '#ff657f', enemy: true, damage, size: 0.25, life: 4 });
      enemy.attackCooldown = native?.fire??3.1;
    }
    if (enemy.regionalElite&&!postLead) castEliteAbility(s, enemy);
  }
}

function updateBullets(s, dt) {
  for (const b of s.bullets) {
    if (s.mode !== 'playing') break;
    b.life -= dt;
    if (b.missile) {
      b.age=(b.age||0)+dt;
      b.trail||=[];b.trailClock=(b.trailClock||0)+dt;if(b.trailClock>=.025){b.trailClock=0;b.trail.unshift({x:b.x,z:b.z,age:b.age-dt});}b.trail=b.trail.filter(p=>b.age-p.age<.45).slice(0,14);
      const locked = s.enemies.find(e => e.id === b.target && e.hp > 0);
      const target = locked && !locked.trap ? locked : nearestEnemy(s, b, 30) || locked;
      if (target) {
        const dx = target.x - b.x, dz = target.z - b.z, d = Math.hypot(dx, dz) || 1;
        b.vx = dx / d * b.speed; b.vz = dz / d * b.speed;
      }
    }
    b.x += b.vx * dt; b.z += b.vz * dt;
    if (b.enemy) {
      const guard = [s.player, ...s.allies].find(a => a.frameCast?.chassis === 'bulwark' && !a.down && a.y < 1.5 && dist(b, a) < 2.6 && frameGuarding(a, b));
      if (guard) { b.life = 0; if(guard.frameCast.pulses === 0) guard.frameCast.counter = true;actorBlockFx(s,guard,Math.atan2(-b.vx,-b.vz),Math.min(1,.25+finite(b.damage)/guard.maxHp*4)); effect(s, 'frameBlock', b.x, b.z, { sourceId:guard.id, yaw:guard.frameCast.yaw, y:b.y??1, radius:.8, color:FRAME_SKILLS.bulwark.color, life:.38 }); continue; }
      const intercept=s.campaign.armaments?.intercept?.chassis && [s.player,...s.allies].find(actor=>{
        if(actor.down || actor.hp<=0 || actor.invulnerable>0 || actor.y>=1.5 || actor.interceptCooldown>0
          || !mountedWeapon(s.campaign,'intercept',actor.chassis) || dist(actor,b)>1.8) return false;
        const yaw=actor.frameCast?.yaw??actor.yaw;
        const dx=b.x-actor.x,dz=b.z-actor.z,sx=Math.sin(yaw),sz=Math.cos(yaw);
        return dx*sx+dz*sz>=Math.hypot(dx,dz)*.5 && (b.vx||b.vz) && dx*b.vx+dz*b.vz<0;
      });
      if(intercept){
        intercept.interceptCooldown=INTERCEPT_COOLDOWN-(s.campaign.armaments.intercept.rank||0);
        b.life=0;
        actorBlockFx(s,intercept,Math.atan2(-b.vx,-b.vz),.56);
        if(intercept===s.player){notice(s,'拦截盾吸收一发正面敌弹 · 8 秒后就绪',1.6);s.saveIntercept=true;}
        continue;
      }
      const actor = [s.player, ...s.allies].find(a => !a.down && dist(b, a) < 0.85 && a.y < 1.5);
      if (actor) { hurtActor(s, actor, b.damage, 'ranged', b); b.life = 0; }
    } else {
      const hit = s.enemies.find(e => e.hp > 0 && !bossArriving(s,e) && dist(e, b) < e.radius + b.size + 0.2);
      if (hit) {
        if (b.missile) {
          effect(s,'missileBlast',b.x,b.z,{y:(b.y??.9)+.4+1.8*Math.exp(-(b.age||0)*3),radius:b.blast,color:b.color,life:.65,nova:b.nova});
          for (const e of s.enemies) {
            if (e.hp <= 0 || dist(e,b) > b.blast + e.radius) continue;
            damageEnemy(s,e,b.damage,b.owner,b,{style:'blast',color:b.color});
          }
        }
        else damageEnemy(s,hit,b.damage,b.owner,b,{style:'shot',color:b.color});
        b.life = 0;
      }
    }
    if (Math.abs(b.x) > MAP_HALF + 8 || Math.abs(b.z) > MAP_HALF + 8) b.life = 0;
    if(b.missile&&b.life<=0&&b.trail?.length)effect(s,'missileWake',b.x,b.z,{missileId:b.id,sourceId:b.owner,y:b.y,age:b.age,launchX:b.launchX,launchZ:b.launchZ,launchSide:b.launchSide,vx:b.vx,vz:b.vz,trail:b.trail.map(p=>({...p})),life:.45});
  }
  s.bullets = s.bullets.filter(b => b.life > 0);
}

function updateGroundWave(s, wave, dt) {
  const oldRadius = wave.front;
  wave.life = Math.max(0,wave.life-dt);
  wave.front = wave.radius*(1-wave.life/wave.maxLife);
  for (const actor of [s.player,...s.allies]) {
    const previous = wave.approaching.get(actor.id);
    if (!previous || actor.down) continue;
    const distance = dist(wave,actor);
    const before = previous.distance-oldRadius, after = distance-wave.front;
    if (after>0) {
      wave.approaching.set(actor.id,{distance,y:actor.y});
      continue;
    }
    // Check altitude at the crossing, including when a single step spans the wavefront.
    wave.approaching.delete(actor.id);
    const portion = before>0 ? before/(before-after) : 0;
    const height = previous.y+(actor.y-previous.y)*portion;
    if (height<1.1) hurtActor(s,actor,wave.damage,'guardian',wave);
  }
  if (wave.life>0) s.effects.push(wave);
  else {
    const owner = s.enemies.find(enemy=>enemy.id===wave.owner&&enemy.hp>0);
    if(owner)deferDualAttack(s,owner,wave);
  }
}

function updateEffects(s, dt) {
  const previous = s.effects;
  s.effects = [];
  for (const e of previous) {
    if(e.breakup?.tier==='disabled'&&s.allies.some(actor=>actor.id===e.targetId&&!actor.down&&actor.hp>0))continue;
    if(e.type==='groundWave'){
      updateGroundWave(s,e,dt);
      continue;
    }
    if (e.variant === 'eliteArrival' && !s.bossActive) continue;
    if (['frameAim', 'frameCharge', 'frameGuard'].includes(e.type)) {
      const source = [s.player, ...s.allies].find(a => a.id === e.sourceId && !a.down && a.frameCast);
      if (!source) continue;
      e.x = source.x; e.z = source.z;
      if (e.type === 'frameGuard') e.y = (source.y || 0) + 1.7;
      if (e.type === 'frameAim') { e.tx = e.x + Math.sin(e.yaw) * e.range; e.tz = e.z + Math.cos(e.yaw) * e.range; }
    }
    if (e.type === 'telegraph' && e.targetId !== undefined && e.life > (e.lockAt || 0.45)) {
      const target = [s.player, ...s.allies].find(a => a.id === e.targetId && !a.down);
      if (target) { e.x = target.x + (e.offsetX || 0); e.z = target.z + (e.offsetZ || 0); e.tx = e.x; e.tz = e.z; }
    }
    e.life -= dt;
    if (e.life > 0) { s.effects.push(e); continue; }
    if (e.variant === 'eliteArrival') {
      if ([s.player,...s.allies].some(actor => !actor.down && dist(actor,e) < 4)) {
        e.retries = (e.retries || 0) + 1;
        if (e.retries <= 4) { e.life = .35; s.effects.push(e); }
      } else if (s.enemies.filter(enemy => enemy.regionalElite && enemy.hp > 0).length < 2) {
        spawnRegionalElite(s,{ angle:0,distance:0,spawnX:e.x,spawnZ:e.z },true);
      }
      continue;
    }
    if (e.type !== 'telegraph')continue;
    const owner=s.enemies.find(enemy=>enemy.id===e.owner&&enemy.hp>0);
    if(!owner)continue;
    if(e.podId!=null){
      const pod=s.enemies.find(enemy=>enemy.id===e.podId&&enemy.hp>0);
      if(!pod)continue;
      pod.hp=0;
    }
    if (e.release) { releaseEliteAbility(s, e, owner); continue; }
    if (e.rushLength != null) {
      if(e.bossReentry)owner.yaw=e.reentryYaw;
      owner.rush = {
        x:e.x,z:e.z,sx:e.sx,sz:e.sz,length:e.rushLength,halfWidth:e.width/2+.6,
        damage:e.damage,hitsCrate:e.hitsCrate,elapsed:0,contacts:new Set(),
        bossMove:e.bossMove,lastBeat:e.lastBeat,bossOpener:e.bossOpener,duoLink:e.duoLink,duoOpeningLink:e.duoOpeningLink,
        castYaw:owner.yaw,relayWeight:e.relayWeight,bossReentry:e.bossReentry,reentryYaw:e.reentryYaw,
      };
      continue;
    }
    if (e.waveDuration) {
      const approaching = new Map([s.player,...s.allies].map(actor=>[actor.id,{distance:dist(e,actor),y:actor.y}]));
      effect(s,'groundWave',e.x,e.z,{
        owner:e.owner,variant:e.variant,enemy:true,radius:e.radius,damage:e.damage,
        life:e.waveDuration,front:0,approaching,
        bossMove:e.bossMove,bossCast:e.bossCast,bossBeat:e.bossBeat,lastBeat:e.lastBeat,duoLink:e.duoLink,duoOpeningLink:e.duoOpeningLink,
        castYaw:e.castFacing,relayWeight:e.relayWeight,bossIntercept:e.bossIntercept,bossReentry:e.bossReentry,reentryYaw:e.reentryYaw,
      });
      continue;
    }
    deferDualAttack(s,owner,e);
    if(owner.boss&&!e.bossBasic){
      owner.basicCooldown=Math.max(owner.basicCooldown||0,.68);
      owner.repositionAt=s.time+.22;
    }
    if(e.ultimateLead){
      const atTarget=e.attack==='ring'&&dist(e,owner)>3;
      effect(s,'bossBurst',atTarget?e.x:owner.x,atTarget?e.z:owner.z,{
        owner:e.owner,kind:owner.bossKind,y:0,color:e.color,life:.94,bossUltimate:e.bossUltimate,
        radius:e.attack==='ring'?Math.min(e.radius,18):Math.min(owner.radius*2.65,12),
      });
    }
    for (const actor of [s.player, ...s.allies]) {
      if (actor.down) continue;
      let hit = false;
      if (e.attack === 'ring') hit = dist(e, actor) < e.radius + 0.6;
      else {
        const dx = e.tx - e.x, dz = e.tz - e.z, length = Math.hypot(dx, dz) || 1;
        const px = actor.x - e.x, pz = actor.z - e.z;
        const along = (px * dx + pz * dz) / length;
        hit = along >= -0.5 && along <= length + 0.5 && Math.abs(px * dz - pz * dx) / length < e.width / 2 + LINE_HIT_PADDING;
      }
      if(hit&&actor.y<(e.variant==='shockwave'?1.1:e.bossBasic?1.4:1.8)&&!e.ultimateHits?.has(actor.id)){
        e.ultimateHits?.add(actor.id);
        hurtActor(s,actor,e.damage,e.bossBasic&&e.attack==='ring'?'melee':e.control?'elite':'guardian',e);
      }
    }
    if(e.expose){
      owner.prismCounter=!!e.gap&&inPrismGap(e,s.player);
      owner.exposedTime=owner.prismCounter?PRISM_COUNTER_WINDOW:2;
      owner.intent=owner.prismCounter?'折光失衡 · 反击时间延长':'透镜裸露 · 趁机反击';
      if(s.duoReset?.owner===owner.id&&!s.enemies.some(a=>a!==owner&&a.lair&&a.hp>0)){
        setSoloBossRecovery(s,owner,s.duoReset);
      }
    }
    if(e.podId!=null&&s.enemies.filter(a=>a.species==='bud'&&a.hp>0).length<10)spawnEnemy(s,'fast',{angle:0,distance:0,spawnX:e.x,spawnZ:e.z,species:'bud'});
    const quickFlash=e.bossIntercept||e.sweepStep||e.bossMove==='orbitCross'||e.bossBasic&&e.bossCast;
    effect(s, e.attack === 'ring' ? 'explosion' : 'beam', e.x, e.z, {
      tx: e.tx, tz: e.tz, radius: e.bossMove==='bossShot'?.38:e.attack==='line'?e.width/2:e.radius,
      color: e.color, life: quickFlash?.24:e.variant==='shockwave'?.65:.45,
      variant: e.variant, owner: e.owner, enemy: true,
      ...(e.bossMove?{bossMove:e.bossMove,bossCast:e.bossCast,bossBeat:e.bossBeat}:{}),
      ...(e.bossIntercept?{bossIntercept:e.bossIntercept}:{}),
      ...(e.bossReentry?{bossReentry:true}:{}),
      ...(Number.isFinite(e.reentryYaw)?{reentryYaw:e.reentryYaw}:{}),
      ...(e.bossBasic?{bossBasic:true}:{}),
      ...(e.bossUltimate?{bossUltimate:e.bossUltimate,ultimateBeat:e.ultimateBeat}:{}),
      ...(e.sweepStep?{sweepStep:e.sweepStep,yaw:e.yaw}:{}),
      ...(e.slagStep?{slagStep:e.slagStep}:{}),
      ...(e.attack === 'line' ? { width: e.width, castYaw: e.castYaw } : {}),
    });
  }
}

function collectPickups(s, dt, values) {
  const p = s.player;
  for (const pickup of s.pickups) {
    const d = dist(pickup, p);
    if (d <= values.pickupRange || pickup.attracted) {
      pickup.attracted = true;
      const travel = Math.min(d, (13 + d * 2) * dt);
      if (d > 0.001) { pickup.x += (p.x - pickup.x) / d * travel; pickup.z += (p.z - pickup.z) / d * travel; }
      if (d < 1 || travel >= d) {
        pickup.used = true;
        if (pickup.type === 'xp') p.xp += pickup.value;
        else if (pickup.type === 'heal') p.hp = Math.min(p.maxHp, p.hp + pickup.value);
        else if (pickup.type === 'fragment' && CHASSIS[pickup.fragment]) {
          s.cargo.fragments[pickup.fragment] = (s.cargo.fragments[pickup.fragment] || 0) + pickup.value;
          effect(s, 'text', p.x, p.z, { text: `+${pickup.value} ${CHASSIS[pickup.fragment].name}碎片`, color: CHASSIS[pickup.fragment].color, life: 0.9 });
        }
        else p.scrap += Math.max(1, Math.round(pickup.value * (1 + s.meta.salvage * 0.1 + (p.items.salvage || 0) * 0.25)));
      }
    }
  }
  s.pickups = s.pickups.filter(pickup => !pickup.used);
}

// Let a late render catch up through at most three normal-sized simulation steps.
// No debt survives this frame, and a modal or sector change ends the catch-up.
export function advanceManualFrame(s, input, elapsed) {
  let remaining = Math.min(Number.isFinite(elapsed) ? elapsed : 0, 0.15);
  const revision = s.mapRevision;
  for (let i = 0; i < 3 && remaining > 1e-9 && s.mode === 'playing' && s.mapRevision === revision; i++) {
    const dt = Math.min(remaining, 0.05);
    step(s, input, dt);
    remaining -= dt;
  }
  return s;
}

function updateLandingSound(s,dt,landingSpeed){
  const p=s.player;
  const motion=s.flightSound??={hover:0};
  const hovering=p.locomotion==='flight';
  const oldHover=motion.hover;
  motion.hover=clamp(oldHover+dt*(hovering?3:-4),0,1);
  const touchDown=!hovering&&oldHover>0&&motion.hover===0&&p.y===0;
  if(landingSpeed>0||touchDown)motion.land={strength:clamp(landingSpeed/9,.34,1)};
}

export function step(s, input = {}, dt = 1 / 60) {
  if (s.mode !== 'playing') {if(s.skillInput)s.skillInput=null;return s;}
  dt = clamp(Number(dt) || 0, 0, 0.05);
  if (s.encounterReview) dt = Math.min(dt,Math.max(0,80-s.stageTime));
  if (!dt) return s;
  if (s.cinematic > 0) {
    s.cinematic = Math.max(0, s.cinematic - dt);
    if (s.cinematic === 0) {
      applyUltimate(s);
      if (!s.encounterReview) saveProgress(s);
    }
    updateSkillInput(s,dt);
    return s;
  }
  const p = s.player, values = stats(s);
  s.time += dt; s.stageTime += dt;
  s.tile.elapsed = s.stageTime;
  s.portalGrace = Math.max(0, s.portalGrace - dt);
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.shieldCooldown = Math.max(0, p.shieldCooldown - dt);
  for (const actor of [p, ...s.allies]) {
    if(actor.interceptCooldown>0)actor.interceptCooldown=Math.max(0,actor.interceptCooldown-dt);
    for(const key of ['hitReact','missileCue','shotCue'])if(actor[key]){actor[key].elapsed+=dt;if(actor[key].elapsed>1)actor[key]=null;}
    if(actor.blockReact){actor.blockReact.elapsed+=dt;for(const h of actor.blockReact.previous||[])h.elapsed+=dt;actor.blockReact.previous=(actor.blockReact.previous||[]).filter(h=>h.elapsed<.65);if(actor.blockReact.elapsed>.65)actor.blockReact=null;}
    actor.frameCooldown = Math.max(0, (actor.frameCooldown || 0) - dt);
    if (actor !== p) actor.invulnerable = Math.max(0, actor.invulnerable - dt);
    actor.shieldTime = Math.max(0, (actor.shieldTime || 0) - dt);
    if (actor.shieldTime === 0) { actor.shield = 0; actor.shieldPilot = null; }
  }
  p.energy = Math.min(100, p.energy + dt * 0.9 * (1 + (p.items.reactor || 0) * 0.25) * (p.pilot === 'ace' ? 1.1 : 1));
  const held = controlTime(s) > 0;
  let x = held ? 0 : Number(input.x) || 0, z = held ? 0 : Number(input.z) || 0;
  if (!Number.isFinite(x)) x = 0;
  if (!Number.isFinite(z)) z = 0;
  const length = Math.hypot(x, z);
  // Low-altitude propulsion is visual; only jump y changes existing combat altitude checks.
  p.locomotion=input.walk?'ground':'flight';
  if (length > 1) { x /= length; z /= length; }
  const pushing = p.frameCast?.chassis === 'breaker' && !p.frameCast.pulses;
  if (length > 0.01 && !pushing) p.yaw = Math.atan2(x, z);
  const dashing=p.dashTime>0;
  if (dashing) { p.x += p.dashX * 27 * dt; p.z += p.dashZ * 27 * dt; p.dashTime -= dt; }
  else if (!pushing) { const brace = p.frameCast?.chassis === 'bulwark' ? .55 : 1; p.x += x * values.speed * brace * dt; p.z += z * values.speed * brace * dt; }
  let landingSpeed=0;
  if (p.y > 0 || p.vy > 0) {
    p.vy -= (s.stage === 2 ? 11 : s.stage === 1 ? 13 : 22) * dt;
    p.y = Math.max(0, p.y + p.vy * dt);
    if (p.y === 0) {landingSpeed=-p.vy;p.vy=0;}
  }
  resolveRocks(s, p, 0.65);
  updateLandingSound(s,dt,landingSpeed);
  if(dashing){
    const path=s.effects.findLast(effect=>effect.type==='dashWake')?.path;
    if(path){
      const last=path.at(-1);
      if(dist(last,p)>.16||Math.abs(last.y-p.y)>.12)path.push({x:p.x,y:p.y,z:p.z});
      if(path.length>20)path.splice(1,1);
    }
  }
  const revision = s.mapRevision;
  automaticInteractions(s);
  if (s.mode !== 'playing' || s.mapRevision !== revision) return s;
  updateEffects(s, dt);
  if (s.mode !== 'playing') return s;
  if (s.freight) updateFreightRails(s);
  if (s.mode !== 'playing') return s;
  if(s.encounterReview&&typeof s.encounterInject==='function'){
    s.encounterInject();
    if(s.mode!=='playing')return s;
  }
  if (!s.freight) updateRegionalElites(s, dt);
  s.spawnTimer -= dt;
  if (s.spawnTimer<=0&&lairFor(s.stage)){
    if(!s.freight&&s.bossActive&&s.enemies.filter(e=>!e.boss&&!e.trap&&e.hp>0).length<12){
      const native=NATIVE_ENEMIES[s.stage];
      for(let i=0;i<2;i++)spawnEnemy(s,native.role,{angle:random(s)*TAU,distance:14,spread:4,species:native.id});
    }
    s.spawnTimer=6;
  }else if (s.spawnTimer <= 0) {
    const difficulty = difficultyAt(s.tile.x,s.tile.z,s.stageTime);
    const phase = s.encounterMode === 'grouped' ? encounterPhase(s.stageTime) : null;
    const count = difficulty.batch * (phase?.batchScale || 1);
    for (let i = 0; i < count; i++) {
      if (phase) {
        const index = s.encounterSpawnCursor || 0, type=phase.types[index % phase.types.length];
        const formation=encounterFormation(s.stageTime,type,s.player,index);
        spawnEnemy(s,type,formation);
        s.encounterSpawnCursor=index+1;
      } else spawnEnemy(s);
    }
    s.spawnTimer = difficulty.interval * (phase?.intervalScale || 1);
  }
  updateAllies(s, dt);
  for (const actor of [p, ...s.allies]) updateFrameSkill(s, actor, dt);
  updateSkillInput(s,dt);if(s.cinematic>0)return s;
  updateEnemies(s, dt);
  if (s.mode !== 'playing') return s;
  const loadout=sortieLoadout(s.campaign,p.chassis,p.weapons);
  for (const [slot,weapon] of p.weapons.entries()) {
    if (s.mode !== 'playing') break;
    weapon.cooldown -= dt;
    if (weapon.cooldown <= 0 && !p.frameCast) weapon.cooldown = fireWeapon(s, loadout?.[slot] || sortieWeapon(s.campaign,p.chassis,weapon,slot), values) * values.cooldown;
  }
  if (s.mode !== 'playing') return s;
  updateBullets(s, dt);
  if (s.mode !== 'playing') return s;
  for (const actor of [p, ...s.allies]) releaseBreaker(s, actor);
  s.enemies = s.enemies.filter(e => e.hp > 0);
  collectPickups(s, dt, values);
  if (s.lifeDrain > 0) {
    const drain = Math.min(s.lifeDrain, dt * 1.6 * (p.items.life || 0));
    p.hp = Math.max(1, p.hp - drain); s.lifeDrain -= drain;
  }
  if (s.encounterReview && s.encounterReview.growthIndex < 3 && s.stageTime >= 18 + s.encounterReview.growthIndex * 20) {
    for (let i=0;i<3;i++) s.player.xp += experienceNeeded(s.player.level+i);
    s.encounterReview.growthIndex++;
  }
  if (s.freight) {
    updateFreightObjective(s, dt);
    if (s.mode !== 'playing') return s;
    if (s.freightDirty) { s.freightDirty = false; saveProgress(s); }
  }
  if (s.saveIntercept || s.savePilotXP) {
    s.saveIntercept=s.savePilotXP=false;
    saveProgress(s);
  }
  levelUp(s);
  if (s.encounterReview && s.stageTime >= 80-1e-8 && s.mode === 'playing') { s.stageTime=80; s.time=80; s.mode='won'; s.notice=''; }
  if (s.time >= (s.progressCheckpoint || 0) + 5) { saveProgress(s); s.progressCheckpoint = s.time; }
  return s;
}
