// Biomes 0–3 retain their save IDs; the three lairs extend the same coordinate map.
export const LAIRS=[
 {name:'棱镜档案库',subtitle:'双束折射时站进青色空档，延长透镜裸露时间',color:'#77e5d9',kind:'prism',boss:'折光主机',hp:3100,radius:4.7,fragment:'weissritter',floor:2,partner:'orbit',partnerName:'折跃裁决者',support:true},
 {name:'断轨货港',subtitle:'引牵引机撞上货柜，趁停机反击；跃过巨像震波',color:'#ffc574',kind:'rail',boss:'断轨牵引机',hp:3400,radius:4.9,fragment:'bulwark',floor:0,partner:'rust',partnerName:'重锈押运巨像'},
 {name:'孢雾温室',subtitle:'趁孢囊未孵化时击破绿核，孢雾锁定后再闪避',color:'#b6e996',kind:'hive',boss:'育巢母机',hp:3000,radius:4.4,fragment:'seraph',floor:1,support:true},
];
export const NATIVE_ENEMIES=[
 {id:'rustjack',name:'锈镰兵',role:'grunt'},
 {id:'tidefin',name:'巡潮鳐',role:'ranged',fire:2.5,reach:27},
 {id:'orbiter',name:'碎轨哨兵',role:'ranged',fire:2.9,reach:29},
 {id:'slagbeetle',name:'熔壳甲虫',role:'tank',speed:1.58},
 {id:'splinter',name:'分光浮游机',role:'ranged',fire:2.35,reach:25},
 {id:'railcart',name:'轨铆冲车',role:'tank',speed:1.95},
 {id:'bud',name:'裂囊爪芽',role:'fast',speed:4.05},
];
export const NATIVE_BY_ID=Object.fromEntries(NATIVE_ENEMIES.map((enemy,i)=>[enemy.id,{...enemy,biome:i}]));
export const REGIONAL_ELITES = [
  { name: '锈镰拘束兵', unlock: 6, ability: 'bind', hp: 142, interval: 6.8 },
  { name: '电鳍巡潮鳐', unlock: 7, ability: 'shock', hp: 128, interval: 6.2 },
  { name: '星环弹幕哨兵', unlock: 8, ability: 'barrage', hp: 175, interval: 8.6 },
  { name: '熔壳布雷虫', unlock: 8, ability: 'mine', hp: 188, interval: 6.9 },
  { name: '极化分光机', unlock: 8, ability: 'shock', hp: 152, interval: 6.9 },
  { name: '轨铆工兵', unlock: 9, ability: 'mine', hp: 190, interval: 6.5 },
  { name: '缠根爪芽', unlock: 9, ability: 'bind', hp: 134, interval: 6.7 },
];
export const lairFor=stage=>LAIRS[stage-4];

export function clearedLairs(world) {
 const clearedBiomes = new Set(Object.values(world.tiles)
  .filter(tile => tile.visited && tile.bossKills > 0).map(tile => tile.biome));
 return LAIRS.filter((_, index) => clearedBiomes.has(index + 4));
}

export function sectorBiome(x,z,hash=Math.abs(Math.imul(x,73856093)^Math.imul(z,19349663))){
 const depth=Math.abs(x)+Math.abs(z);
 if(depth===0)return 0;
 if(depth===2&&(!x||!z))return x>0?4:z<0?5:x<0?6:4;
 return depth>=3&&hash%11>=8?4+hash%3:hash%4;
}

// Buildings sit on real collision volumes. Open cardinal avenues reach all four gates.
export function sectorBuildings(stage){
 if(stage<4)return [];
 const type=['prism','rail','hive'][stage-4];
 const points=stage===4?[[14,14],[-14,14],[-14,-14],[14,-14],[22,8],[-22,-8],[8,-22],[-8,22]]:
  stage===5?[[12,18],[-12,18],[12,-18],[-12,-18],[25,18],[-25,18],[25,-18],[-25,-18]]:
  [[12,13],[-12,13],[-12,-13],[12,-13],[22,10],[-22,-10],[10,-22],[-10,22]];
 return points.map(([x,z],i)=>({x,z,r:stage===5?3.1:2.8,h:stage===4?4.6:stage===5?3.6:3.8,structure:type,yaw:stage===5?Math.PI/2:i*Math.PI/2}));
}
