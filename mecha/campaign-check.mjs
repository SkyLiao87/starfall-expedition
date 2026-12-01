import assert from 'node:assert/strict';
import { createCampaign, normalizeCampaign, CHASSIS, PILOTS, assemble, recycle, recommendFragmentRecycle, refine, upgradeBuilding, upgradeEquipment, assignCrew, bankCargo, assemblyCost, buildingCost, equipmentCost, recycleRate, craftWeapon, buildOrUpgradeRefractor } from './campaign.mjs';
import { createGame, step, choose, reroll, skipChoice, returnToBase } from './engine.mjs';
import { chassisDismantleQuote, dismantleChassis, buildOrUpgradeBreaker } from './campaign.mjs';

const fresh = createCampaign();
assert.equal(fresh.version, 2);
assert.deepEqual(fresh.owned, ['lancer', 'bulwark', 'weissritter']);
assert.deepEqual(fresh.pilots, ['ace']);
assert.deepEqual(fresh.team, [{ pilot: 'ace', chassis: 'weissritter' }, null, null]);
assert.deepEqual(normalizeCampaign(fresh), fresh);
assert.notEqual(createCampaign().world.tiles, fresh.world.tiles);
assert.equal(assemblyCost(fresh, 'wisp'), 16);
assert.equal(assemblyCost('seraph'), 18);

// Invalid saves are bounded; valid map paths and in-flight progress survive a round trip.
const raw = { version: 2, resources: -8, fragments: { lancer: 1.9, bulwark: Infinity, wisp: 1e12, unknown: 9 }, materials: { attack: -1, armor: NaN, repair: 2.9 }, buildings: { forge: 99 }, equipment: { armor: 100 }, pilots: ['ward', 'ward', 'unknown'], owned: ['wisp', 'unknown'], team: [{ pilot: 'ward', chassis: 'wisp' }, { pilot: 'ward', chassis: 'bulwark' }, { pilot: 'ace', chassis: 'wisp' }], world: { current: '-2,3', tiles: { '-2,3': { visited: true, gates: { n: true, e: false }, usedPois: ['cache-2'], returnUnlocked: true, elapsed: 81.5 }, bad: { visited: true } } }, progress: { tile: '-2,3', hp: 41, cargo: { fragments: { seraph: 2 }, rescued: ['medic'] } }, unexpected: 99 };
const restored = normalizeCampaign(raw, { credits: 999 });
assert.equal(restored.resources, 0); assert.equal(restored.fragments.lancer, 1); assert.equal(restored.fragments.bulwark, 0); assert.equal(restored.fragments.wisp, 1e9);
assert.deepEqual(restored.materials, { attack: 0, armor: 0, repair: 2 });
assert.equal(restored.buildings.forge, 5); assert.equal(restored.equipment.armor, 8); assert.ok(!('unexpected' in restored));
assert.deepEqual(restored.world.tiles['-2,3'], raw.world.tiles['-2,3']); assert.equal(restored.world.current, '-2,3'); assert.ok(!('bad' in restored.world.tiles));
assert.deepEqual(restored.progress, raw.progress); assert.notEqual(restored.progress, raw.progress); assert.notEqual(restored.world.tiles['-2,3'], raw.world.tiles['-2,3']);
assert.deepEqual(restored.team, [{ pilot: 'ward', chassis: 'wisp' }, null, null]);
assert.deepEqual(normalizeCampaign(restored), restored);
const legacy = { credits: 87, hull: 3, reactor: 2, salvage: 1, runs: 20 };
const legacyBefore = JSON.stringify(legacy), migrated = createCampaign(null, legacy);
assert.equal(migrated.resources, 87); assert.equal(migrated.equipment.armor, 0); assert.equal(migrated.buildings.forge, 0); assert.equal(migrated.stats.sorties, 0);
assert.equal(JSON.stringify(legacy), legacyBefore); assert.equal(normalizeCampaign(migrated, legacy).resources, 87);
assert.equal(createCampaign({ version: 1, credits: 32 }).resources, 32);

// Cargo remains fragments until the player explicitly recycles it; replaying the same cargo is harmless.
const cargo = { fragments: { wisp: 16, seraph: 4, unknown: 100 }, rescued: ['medic', 'medic', 'unknown'] };
assert.ok(bankCargo(fresh, cargo)); assert.equal(fresh.fragments.wisp, 16); assert.equal(fresh.resources, 12); assert.deepEqual(fresh.pilots, ['ace', 'medic']);
assert.deepEqual(cargo, { fragments: {}, rescued: [] }); assert.equal(bankCargo(fresh, cargo), false);
assert.ok(assemble(fresh, 'wisp')); assert.equal(fresh.fragments.wisp, 0); assert.equal(assemble(fresh, 'wisp'), false); assert.equal(assemble(fresh, 'unknown'), false);
const beforeRejected = JSON.stringify(fresh); assert.equal(recycle(fresh, 'seraph', 99), false); assert.equal(refine(fresh, 'attack', -1), false); assert.equal(refine(fresh, 'attack', 1.5), false); assert.equal(JSON.stringify(fresh), beforeRejected);
assert.ok(recycle(fresh, 'seraph', 2)); assert.equal(fresh.fragments.seraph, 2); assert.equal(fresh.resources, 18);
assert.ok(refine(fresh, 'attack', 3)); assert.equal(fresh.resources, 9); assert.equal(fresh.materials.attack, 3);
assert.equal(equipmentCost(fresh, 'attack'), 3); assert.ok(upgradeEquipment(fresh, 'attack')); assert.equal(fresh.materials.attack, 0); assert.equal(fresh.equipment.attack, 1); assert.equal(equipmentCost(fresh, 'attack'), 5);
assert.equal(upgradeBuilding(fresh, 'forge'), false); assert.ok(recycle(fresh, 'seraph', 1));
assert.equal(buildingCost(fresh, 'forge'), 10); assert.ok(upgradeBuilding(fresh, 'forge')); assert.equal(fresh.resources, 2); assert.equal(recycleRate(fresh), 4);
assert.ok(recycle(fresh, 'seraph', 1)); assert.equal(fresh.resources, 6); assert.equal(fresh.fragments.seraph, 0);
fresh.resources = 1e6; fresh.materials.armor = 1e6;
while (upgradeBuilding(fresh, 'forge')) {} while (upgradeEquipment(fresh, 'armor')) {}
assert.equal(fresh.buildings.forge, 5); assert.equal(fresh.equipment.armor, 8);

const salvage = createCampaign({
  owned: ['lancer', 'bulwark', 'weissritter'], resources: 2, buildings: { forge: 1 },
  fragments: { lancer: 1, bulwark: 1, weissritter: 1, wisp: 18, seraph: 17 },
});
const salvageBefore = structuredClone(salvage);
assert.deepEqual([...recommendFragmentRecycle(salvage, 9)], [['lancer', 1], ['bulwark', 1], ['weissritter', 1]]);
assert.deepEqual([...recommendFragmentRecycle(salvage, 13)], [['lancer', 1], ['bulwark', 1], ['weissritter', 1], ['wisp', 1]]);
const partial = recommendFragmentRecycle(salvage, 23);
assert.deepEqual([...partial], [['lancer', 1], ['bulwark', 1], ['weissritter', 1], ['wisp', 2]]);
assert.deepEqual([...recommendFragmentRecycle(salvage, 0)], []);
assert.deepEqual([...recommendFragmentRecycle({ ...salvage, resources: 999999997 }, 13)], []);
assert.deepEqual(salvage, salvageBefore);
for (const [id, amount] of partial) assert.ok(recycle(salvage, id, amount));
assert.equal(salvage.resources, 22);
assert.equal(salvage.fragments.wisp, assemblyCost('wisp'));
assert.equal(salvage.fragments.seraph, salvageBefore.fragments.seraph);

// Drivers keep their own role in any chassis; swapping either component never duplicates an entity.
const team = createCampaign({ owned: ['wisp', 'seraph'], pilots: ['ward', 'medic', 'sniper'] });
assert.ok(assignCrew(team, 0, 'medic', 'bulwark')); assert.equal(PILOTS[team.team[0].pilot].role, 'repair'); assert.equal(CHASSIS[team.team[0].chassis].role, 'defense');
assert.ok(assignCrew(team, 1, 'ward', 'lancer')); assert.ok(assignCrew(team, 2, 'sniper', 'wisp'));
assert.ok(assignCrew(team, 0, 'ward', 'wisp'));
assert.deepEqual(team.team, [{ pilot: 'ward', chassis: 'wisp' }, { pilot: 'medic', chassis: 'lancer' }, { pilot: 'sniper', chassis: 'bulwark' }]);
assert.equal(assignCrew(team, 0, null, null), false); assert.ok(assignCrew(team, 2, null, null));
const beforeCrewFailure = JSON.stringify(team.team); assert.equal(assignCrew(team, 2, 'ward', 'seraph'), false); assert.equal(JSON.stringify(team.team), beforeCrewFailure);
assert.equal(assignCrew(team, 1, 'unknown', 'lancer'), false); assert.equal(assignCrew(team, 3, 'ace', 'seraph'), false);
assert.ok(assignCrew(team, 2, 'ace', 'seraph')); assert.equal(new Set(team.team.map(crew => crew.pilot)).size, 3); assert.equal(new Set(team.team.map(crew => crew.chassis)).size, 3);

// A capped weapon offers one optional recycling card; the card and its payout survive reload together.
const stock = createCampaign({ resources:23, materials:{attack:2}, buildings:{forge:1}, archive:{accepted:true,calibrated:true},
  world:{current:'2,0',tiles:{'2,0':{visited:true,biome:4,bossKills:1,returnUnlocked:true}}},
  progress:{weapons:[{id:'beam',level:10},{id:'missile',level:9}]} });
let game = createGame({ campaign:stock });
game.player.xp = game.player.xpNext;
step(game);
assert.equal(game.choices.length,3);
assert.deepEqual(game.choices.filter(choice=>choice.kind==='salvage').map(choice=>choice.id),['beam']);
assert.ok(reroll(game));
assert.deepEqual([stock.resources,stock.materials.attack],[23,2]);
const pendingSave = JSON.stringify(stock);
let skipped = createGame({ campaign:createCampaign(JSON.parse(pendingSave)) });
assert.ok(skipChoice(skipped));
assert.deepEqual([skipped.campaign.resources,skipped.campaign.materials.attack],[23,2]);
game = createGame({ campaign:createCampaign(JSON.parse(pendingSave)) });
assert.equal(game.choices[2].kind,'salvage');
assert.ok(choose(game,2));
assert.equal(choose(game,2),false);
game = createGame({ campaign:createCampaign(JSON.parse(JSON.stringify(game.campaign))) });
assert.equal(game.mode,'playing');
assert.deepEqual([game.campaign.resources,game.campaign.materials.attack],[29,3]);
assert.deepEqual(game.campaign.progress.weapons,stock.progress.weapons);
assert.ok(returnToBase(game));
assert.ok(buildOrUpgradeRefractor(game.campaign,null));
assert.equal(craftWeapon(game.campaign,'lance'),false);
assert.deepEqual([game.campaign.resources,game.campaign.materials.attack],[0,0]);

const hangar = createCampaign({ ...stock, owned:['wisp','breaker'], resources:20,
  materials:{attack:3}, fragments:{lancer:8}, freight:{delivered:true,blueprint:true,upgrade:1},
  pilots:['ace','ward'], team:[{pilot:'ace',chassis:'weissritter'},{pilot:'ward',chassis:'bulwark'},null],
  armaments:{intercept:{built:true,chassis:'wisp'}} });
const beforeDismantle=JSON.stringify(hangar);
for (const id of ['weissritter','bulwark','not-a-frame']) assert.equal(dismantleChassis(hangar,id),null);
assert.equal(chassisDismantleQuote(hangar,'wisp').resources,12);
let recycled = dismantleChassis(hangar,'wisp');
assert.equal(JSON.stringify(hangar),beforeDismantle,'a rejected save can discard the proposed dismantle');
assert.deepEqual(recycled.armaments.intercept,{built:true,chassis:null});
assert.deepEqual([recycled.resources,recycled.materials.attack],[32,5]);
assert.ok(buildOrUpgradeRefractor(recycled,null));
recycled=dismantleChassis(recycled,'lancer');
recycled=dismantleChassis(recycled,'breaker');
assert.deepEqual([recycled.freight.core,recycled.freight.upgrade],[1,0]);
recycled=createCampaign(JSON.parse(JSON.stringify(recycled)));
assert.ok(!recycled.owned.includes('lancer'),'removed starter stays removed across reload');
for (const id of ['lancer','breaker','wisp']) assert.equal(dismantleChassis(recycled,id),null);
assert.ok(buildOrUpgradeRefractor(recycled,0),'materials from idle chassis pay for another chassis upgrade');
assert.ok(assemble(recycled,'lancer'));
assert.ok(createCampaign(recycled).owned.includes('lancer'));
assert.equal(createCampaign(recycled).freight.core,1);
assert.ok(buildOrUpgradeBreaker({...recycled, resources:26, materials:{...recycled.materials,armor:2},freight:{...recycled.freight}},null));

console.log('PASS: migration, campaign transactions, capped weapon recycling, dismantling across reload, and squad protection.');
