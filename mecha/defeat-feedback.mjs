import {BOSS_DEFEAT_BEATS,BOSS_DEFEAT_BODY_END,BOSS_DEFEAT_LIFE,BOSS_DEFEAT_SETTLE} from './boss-defeat.mjs';

// Times are seconds from the confirmed defeat. Plate and chip counts are cumulative.
export const DEFEAT_PROFILES = {
  heavy: {life:1.36,bodyEnd:.29,settle:.86,cue:'heavyBreak',range:42,plumes:2,bursts:[
    {start:0,life:.34,side:.59,offset:.22,height:.86,width:1.14,aspect:.62,plates:5,chips:8,pitch:1,volume:.81},
  ]},
  elite: {life:1.80,bodyEnd:.51,settle:1.18,cue:'eliteBreak',range:45,plumes:2,bursts:[
    {start:0,life:.22,side:-1.27,offset:.66,height:1.16,width:.83,aspect:.83,plates:4,chips:6,pitch:1.13,volume:.77},
    {start:.33,life:.33,side:1.27,offset:.72,height:.73,width:1.13,aspect:.67,plates:7,chips:10,pitch:.86,volume:.91},
  ]},
  freight: {life:2.22,bodyEnd:1.43,settle:1.93,cue:'eliteBreak',range:48,plumes:0,mounts:[0,2,3],bursts:[
    {start:0,life:.24,side:.90,offset:.34,height:1.55,width:.67,aspect:.88,plates:2,chips:3,pitch:1.10,volume:.88},
    {start:.42,life:.34,side:-.68,offset:.37,height:.92,width:.99,aspect:.89,plates:4,chips:6,pitch:.86,volume:1.01},
    {start:.94,life:.32,side:1.17,offset:.66,height:.30,width:.96,aspect:.57,plates:7,chips:10,pitch:.69,volume:1.12},
  ]},
  disabled: {life:1.38,settle:1.09,cue:'disabledBreak',range:35,plumes:1,bursts:[
    {start:0,life:.23,side:-1.06,offset:.47,height:1,width:.72,aspect:.90,plates:2,chips:4,pitch:1.12,volume:.91},
    {start:.30,life:.29,side:1.14,offset:.47,height:.53,width:.85,aspect:.64,plates:4,chips:7,pitch:.82,volume:.93},
  ]},
  boss: {life:BOSS_DEFEAT_LIFE,bodyEnd:BOSS_DEFEAT_BODY_END,settle:BOSS_DEFEAT_SETTLE,
    cue:'bossBreak',range:52,plumes:0,mounts:[0,1,2,3],bursts:BOSS_DEFEAT_BEATS},
};

export function defeatProfile(event) {
  const {breakup}=event;
  if(!breakup)return null;
  return DEFEAT_PROFILES[breakup.tier??(event.bossDestroyed?'boss':event.defeat||breakup.body?.elite?'elite':'heavy')];
}

// Hot burst, pale core, cooling smoke, and three visible fragment surfaces.
export const DEFEAT_LOOKS = {
  rust:      {fire:'#ff8a39',core:'#fff4c3',smoke:'#644539',shards:['#bc7960','#4d5058','#d3ab86']},
  tide:      {fire:'#55dabe',core:'#dfffe8',smoke:'#355e66',shards:['#69c9cb','#244955','#a9dcce']},
  orbit:     {fire:'#bb90ff',core:'#f4e9ff',smoke:'#514969',shards:['#a6a9e7','#383752','#d8c7f7']},
  furnace:   {fire:'#ff7948',core:'#fff1c5',smoke:'#604241',shards:['#bd7767','#4f4747','#e9a37f']},
  prism:     {fire:'#61e8db',core:'#efffff',smoke:'#395259',shards:['#95ddd8','#395259','#d5e8e0']},
  rail:      {fire:'#ff8a33',core:'#fff4c3',smoke:'#5e453a',shards:['#e8b950','#77553e','#f1d18b']},
  spore:     {fire:'#a2d968',core:'#f1ffdb',smoke:'#385b42',shards:['#97c260','#385b42','#d3d997']},
  disabled:  {fire:'#f1a057',core:'#fff8db',smoke:'#56555d',shards:['#a5b9c7','#444e5c','#d0c5aa']},
};
export const NATIVE_DEFEAT_LOOK = {
  rustjack:'rust',tidefin:'tide',orbiter:'orbit',slagbeetle:'furnace',splinter:'prism',railcart:'rail',bud:'spore',
};
