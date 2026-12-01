import assert from 'node:assert/strict';
import { createCampaign, assignCrew, assemble, assemblyCost, recycle, refine, upgradeBuilding, upgradeEquipment, CHASSIS, PILOTS } from './campaign.mjs';
import { createGame, MAP_SCALE, step, choose, ultimate, jump, dash, deploy, returnToBase, configureTeam, stats, reroll, skipChoice } from './engine.mjs';

// This policy uses normal movement and game actions. It never grants HP, gear, XP or cargo.
const c = createCampaign(), s = createGame({ seed: 226, campaign: c });
const milestones = [], levels = {}, density = { peak: 0, total: 0, frames: 0 };
const bossWarnings = new Set();
const pendingChecks = {};
let frames = 0;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clone = value => JSON.parse(JSON.stringify(value));
function checkPendingChoice() {
  const mode = s.mode;
  if (pendingChecks[mode]) return;
  const snapshot = clone(c), pending = { mode, choices: clone(s.choices) };
  assert.deepEqual(snapshot.progress.pendingChoice, pending, `${mode}: reward must be saved immediately`);
  const restoredCampaign = createCampaign(snapshot), restored = createGame({ campaign: restoredCampaign });
  assert.equal(restored.mode, mode); assert.deepEqual(restored.choices, s.choices);
  assert.deepEqual(restored.cargo, s.cargo, `${mode}: refresh must retain all cargo`);
  const fragmentsBefore = { ...restoredCampaign.fragments }, savedCargo = clone(restored.cargo);
  assert.ok(returnToBase(restored)); assert.equal(returnToBase(restored), false);
  assert.deepEqual(restoredCampaign.progress.pendingChoice, pending, `${mode}: boot into base must retain reward`);
  for (const id of Object.keys(CHASSIS)) assert.equal(restoredCampaign.fragments[id], fragmentsBefore[id] + (savedCargo.fragments[id] || 0));
  assert.ok(savedCargo.rescued.every(id => restoredCampaign.pilots.includes(id)));
  const banked = clone(restoredCampaign), refreshedBase = createGame({ campaign: createCampaign(banked) });
  assert.deepEqual(refreshedBase.cargo, { fragments: {}, rescued: [] });
  assert.ok(returnToBase(refreshedBase));
  assert.deepEqual(refreshedBase.campaign.fragments, banked.fragments, `${mode}: reloading base cannot bank twice`);
  assert.ok(deploy(restored, restoredCampaign.world.current));
  assert.equal(restored.mode, mode); assert.deepEqual(restored.choices, s.choices);
  assert.ok(choose(restored, 0));
  assert.equal(restored.mode, 'playing', `${mode}: first natural reward must have no queued upgrade`);
  assert.equal(restoredCampaign.progress.pendingChoice, null);
  const awarded = clone(restoredCampaign.progress);
  assert.equal(choose(restored, 0), false, `${mode}: reward cannot be selected twice`);
  const afterChoice = createGame({ campaign: createCampaign(clone(restoredCampaign)) });
  assert.equal(afterChoice.mode, 'playing'); assert.equal(afterChoice.pendingChoice, null);
  assert.deepEqual(afterChoice.player.weapons.map(({ id, level }) => ({ id, level })), awarded.weapons);
  assert.deepEqual(afterChoice.player.mods, awarded.mods); assert.deepEqual(afterChoice.player.items, awarded.items);
  const rerolled = createGame({ campaign: createCampaign(snapshot) }), rerollsBefore = rerolled.rerolls;
  assert.ok(reroll(rerolled));
  const afterReroll = createGame({ campaign: createCampaign(clone(rerolled.campaign)) });
  assert.equal(afterReroll.rerolls, rerollsBefore - 1); assert.deepEqual(afterReroll.choices, rerolled.choices);
  assert.equal(afterReroll.mode, mode); assert.ok(skipChoice(afterReroll));
  assert.equal(afterReroll.campaign.progress.pendingChoice, null);
  assert.equal(createGame({ campaign: createCampaign(clone(afterReroll.campaign)) }).mode, 'playing');
  pendingChecks[mode] = { restored: true, bankedOnce: true, chosenOnce: true, rerollPersisted: true, skipCleared: true };
}
function record(label) {
  milestones.push({ label, time: Math.round(s.time * 10) / 10, tile: s.tile.key, level: s.player.level, hp: Math.round(s.player.hp), kills: s.player.kills, cargo: { ...s.cargo.fragments }, pilots: [...c.pilots] });
}
function acceptChoice() {
  checkPendingChoice();
  const rank = choice => {
    if (choice.kind === 'weapon') return s.player.weapons.some(w => w.id === choice.id) ? 13 : choice.id === 'missile' ? 14 : choice.id === 'drone' ? 9 : 4;
    if (choice.kind === 'mod') return ({ power: 11, cooling: 10, vitality: 8, plating: 5, magnet: 4, stride: 3 })[choice.id] || 0;
    if (choice.id === 'repair') return s.player.hp < s.player.maxHp * 0.55 ? 20 : -2;
    return ({ leech: 18, shield: 15, reactor: 8, magnet: 7, salvage: 6, thruster: 5, life: -1 })[choice.id] || 1;
  };
  const best = s.choices.reduce((index, choice, i) => rank(choice) > rank(s.choices[index]) ? i : index, 0);
  assert.ok(choose(s, best), 'Offered choice must be selectable');
}
function gatherTarget() {
  return s.pickups.filter(p => (p.type === 'xp' || p.type === 'fragment') && !s.pois.some(poi => poi.type === 'guardian' && !poi.used && distance(p, poi) < 14)).sort((a, b) => distance(a, s.player) - distance(b, s.player))[0]
    || { x: Math.sin(s.time * 0.11) * 15, z: Math.cos(s.time * 0.11) * 15 };
}
function drive(target, { guardian = null, portal = false, crossing = null } = {}) {
  const p = s.player;
  let x = target.x - p.x, z = target.z - p.z, length = Math.hypot(x, z) || 1;
  x /= length; z /= length;
  for (const enemy of s.enemies) {
    const d = distance(enemy, p) || 0.01, safe = enemy.radius + 2.4;
    if (d < safe) { const force = (safe - d) * 0.8; x += (p.x - enemy.x) / d * force; z += (p.z - enemy.z) / d * force; }
  }
  for (const rock of s.obstacles) {
    const d = distance(rock, p) || 0.01;
    if (d < rock.r + 1.6) {
      const rx = (p.x - rock.x) / d, rz = (p.z - rock.z) / d;
      const force = (rock.r + 1.6 - d) * 1.4;
      if (portal && x * rx + z * rz < 0) {
        // Use a consistent side while rounding a rock on the return leg.
        x += rz * force;
        z -= rx * force;
      }
      x += rx * force; z += rz * force;
    }
  }
  for (const poi of s.pois) {
    if (poi.used || poi.type !== 'guardian' || poi.dir === guardian) continue;
    const d = distance(poi, p) || 0.01;
    if (d < 14) { const force = (14 - d) * 2.4; x += (p.x - poi.x) / d * force; z += (p.z - poi.z) / d * force; }
  }
  if (!portal && s.tile.returnUnlocked) {
    const d = Math.hypot(p.x, p.z) || 0.01;
    if (d < 6.5) { x += p.x / d * (6.5 - d) * 1.5; z += p.z / d * (6.5 - d) * 1.5; }
  }
  // Combat/loot positions vary with companion skills. Stay in the current sector
  // unless this leg explicitly asks to cross an open edge.
  if (p.x > 34*MAP_SCALE && crossing !== 'e') x = -1;
  if (p.x < -34*MAP_SCALE && crossing !== 'w') x = 1;
  if (p.z > 34*MAP_SCALE && crossing !== 's') z = -1;
  if (p.z < -34*MAP_SCALE && crossing !== 'n') z = 1;
  step(s, { x, z }, 0.05); frames++;
  for (const effect of s.effects) if (effect.type === 'telegraph') bossWarnings.add(effect.id);
  if (frames % 50 === 0) jump(s);
  if (s.player.energy >= 100 && s.enemies.length) ultimate(s);
  if (s.player.hp < s.player.maxHp * 0.35 && frames % 75 === 0 && Math.abs(p.x) < 30 && Math.abs(p.z) < 30) dash(s);
  density.peak = Math.max(density.peak, s.enemies.length); density.total += s.enemies.length; density.frames++;
  if (!levels[s.player.level]) levels[s.player.level] = Math.round(s.time * 10) / 10;
  assert.ok([s.player.hp, s.player.x, s.player.z, s.player.xp].every(Number.isFinite));
}
function runUntil(label, done, target = gatherTarget, options = {}, budget = 180) {
  const deadline = s.time + budget, frameLimit = frames + budget * 100;
  while (!done() && s.time < deadline && frames < frameLimit) {
    if (['upgrade', 'loot'].includes(s.mode)) { acceptChoice(); continue; }
    assert.equal(s.mode, 'playing', `${label}: play ended at ${s.time.toFixed(1)} seconds with ${s.player.hp} HP`);
    drive(target(), options);
  }
  assert.ok(done(), `${label}: policy timed out at ${s.tile.key}, (${s.player.x.toFixed(1)},${s.player.z.toFixed(1)}), mode=${s.mode}, HP=${s.player.hp.toFixed(1)}`);
  record(label);
}

// Boot into base exactly as the app does, then rescue through proximity and return through the black gate.
assert.ok(returnToBase(s)); assert.equal(s.mode, 'base'); assert.ok(deploy(s, '0,0'));
const rescue = s.pois.find(p => p.type === 'rescue'); assert.ok(rescue);
runUntil('first rescue', () => s.cargo.rescued.includes(rescue.pilot), () => rescue, {}, 60);
runUntil('black gate opens', () => s.tile.returnUnlocked, gatherTarget, {}, 100);
runUntil('first cargo banked', () => s.mode === 'base', () => ({ x: 0, z: 0 }), { portal: true }, 45);
assert.ok(c.pilots.includes(rescue.pilot)); assert.deepEqual(s.cargo, { fragments: {}, rescued: [] });
assert.equal(c.resources, 12, 'Returning cargo must not silently recycle fragments');
assert.ok(assignCrew(c, 1, rescue.pilot, 'bulwark')); configureTeam(s);
assert.equal(s.allies.length, 1); assert.equal(s.allies[0].role, PILOTS[rescue.pilot].role);
const carriedLevel = s.player.level, used = [...s.tile.usedPois];
assert.ok(deploy(s, '0,0')); assert.equal(s.player.level, carriedLevel);
assert.ok(used.every(uid => s.tile.usedPois.includes(uid)));
assert.ok(s.pois.find(p => p.type === 'rescue')?.used, 'Revisiting cannot repeat the rescued pod');

// Challenge only the east guardian, collect its drops, and physically cross the opened lane.
const guardian = s.pois.find(p => p.type === 'guardian' && p.dir === 'e');
const previousGates = { ...s.tile.gates };
runUntil('east guardian engaged', () => s.bossActive, () => guardian, { guardian: 'e' }, 60);
const eastFight = { started: s.time, hpBefore: s.player.hp, warningStart: bossWarnings.size };
runUntil('east guardian defeated', () => s.tile.gates.e, () => {
  const boss = s.enemies.find(e => e.boss && e.hp > 0);
  if (!boss) return gatherTarget();
  const dx = s.player.x - boss.x, dz = s.player.z - boss.z, d = Math.hypot(dx, dz) || 1;
  return { x: Math.max(-36*MAP_SCALE, Math.min(36*MAP_SCALE, boss.x + dx / d * 16 - dz / d * 6)), z: Math.max(-36*MAP_SCALE, Math.min(36*MAP_SCALE, boss.z + dz / d * 16 + dx / d * 6)) };
}, { guardian: 'e' }, 240);
const bossCombat = { seconds: Math.round((s.time - eastFight.started) * 100) / 100, warnings: bossWarnings.size - eastFight.warningStart, hpBefore: Math.round(eastFight.hpBefore * 10) / 10, hpAfter: Math.round(s.player.hp * 10) / 10 };
for (const direction of ['n', 's', 'w']) assert.equal(s.tile.gates[direction], previousGates[direction], `East guardian must not change ${direction} gate`);
assert.equal(c.world.tiles['1,0'].gates.w, true); assert.equal(c.world.tiles['1,0'].visited, false);
const lockedCopy = createGame({ campaign: createCampaign(JSON.parse(JSON.stringify(c))) }); returnToBase(lockedCopy);
assert.equal(deploy(lockedCopy, '1,0'), false, 'An opened but unvisited neighbor is not a deployment target');
const fragmentTarget = s.pickups.find(p => p.type === 'fragment' && p.value >= 6);
if (fragmentTarget) runUntil('guardian fragments collected', () => !s.pickups.includes(fragmentTarget), () => fragmentTarget, { guardian: 'e' }, 40);
runUntil('neighbor reached', () => s.tile.key === '1,0', () => s.pois.find(p=>p.type==='gate'&&p.dir==='e'), { guardian: 'e', crossing: 'e' }, 75);
assert.equal(s.tile.gates.w, true); assert.ok(s.tile.visited);

// A saved crossing restores unbanked cargo exactly once, independent of the live run.
const reloadCampaign = createCampaign(JSON.parse(JSON.stringify(c))), reloaded = createGame({ campaign: reloadCampaign });
assert.deepEqual(reloaded.cargo, s.cargo, 'Saved crossing must preserve unbanked cargo');
const bankBefore = { ...reloadCampaign.fragments }, savedCargo = { ...reloaded.cargo.fragments };
assert.ok(returnToBase(reloaded)); assert.equal(returnToBase(reloaded), false);
for (const id of Object.keys(CHASSIS)) assert.equal(reloadCampaign.fragments[id], bankBefore[id] + (savedCargo[id] || 0));

const secondRescue = s.pois.find(p => p.type === 'rescue' && !p.used);
if (secondRescue) runUntil('second rescue', () => s.cargo.rescued.includes(secondRescue.pilot), () => secondRescue, {}, 75);
runUntil('neighbor black gate opens', () => s.tile.returnUnlocked, gatherTarget, {}, 120);
runUntil('neighbor cargo banked', () => s.mode === 'base', () => ({ x: 0, z: 0 }), { portal: true }, 60);
assert.equal(c.world.current, '1,0'); assert.ok(c.world.tiles['0,0'].gates.e);
const unlocked = Object.keys(CHASSIS).find(id => !c.owned.includes(id) && c.fragments[id] >= assemblyCost(id));
if (unlocked) {
  assert.ok(assemble(c, unlocked));
  const freePilot = c.pilots.find(id => !c.team.some(crew => crew?.pilot === id));
  if (freePilot) assert.ok(assignCrew(c, 2, freePilot, unlocked));
}
const source = c.owned.find(id => c.fragments[id] >= 4);
if (source) { assert.ok(recycle(c, source, 4)); assert.ok(refine(c, 'attack', 3)); assert.ok(upgradeEquipment(c, 'attack')); }
if (c.resources >= 10) assert.ok(upgradeBuilding(c, 'command'));
configureTeam(s);
const fullTeam = s.allies.length + 1;
assert.ok(deploy(s, '1,0')); assert.equal(s.tile.key, '1,0'); assert.ok(s.tile.returnUnlocked);
assert.equal(deploy(s, '50,50'), false); record('selected deployment');
const persisted = createCampaign(JSON.parse(JSON.stringify(c)));
assert.deepEqual(persisted.team, c.team); assert.deepEqual(persisted.world.tiles, c.world.tiles);
assert.equal(stats(s).damage > 0, true);
assert.ok(pendingChecks.upgrade && pendingChecks.loot, 'Natural route must cover both pending reward kinds');
console.log(JSON.stringify({ result: 'PASS', milestones, pendingChecks, firstLevel2: levels[2], firstLevel5: levels[5], firstLevel12: levels[12], bossCombat, enemyPeak: density.peak, enemyMean: Math.round(density.total / density.frames * 10) / 10, resources: c.resources, fragments: c.fragments, owned: c.owned, teamSize: fullTeam, equipment: c.equipment, buildings: c.buildings, finalLevel: s.player.level, nextXP: s.player.xpNext }, null, 2));
