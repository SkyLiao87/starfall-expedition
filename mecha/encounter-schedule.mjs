// Independently authored timing data, inspired by Mindustry's SpawnGroup design.
// No Mindustry source or assets are included. Existing enemies retain their rules.
export const ENCOUNTER_PHASES = [
  {start:0,end:15,name:'前沿接触',angle:0,intervalScale:1.3,types:['grunt','grunt','grunt','fast']},
  {start:15,end:32,name:'快速突袭',angle:Math.PI/2,intervalScale:.85,types:['fast','fast','grunt','ranged']},
  {start:32,end:52,name:'远程压制',angle:Math.PI,intervalScale:1.1,types:['tank','ranged','ranged','grunt','fast']},
  {start:52,end:72,name:'重甲推进',batchScale:3,angle:Math.PI*1.5,intervalScale:1,types:['tank','tank','ranged','ranged','fast','fast']},
  {start:72,end:80,name:'战线缓冲',angle:0,intervalScale:4,types:['grunt']},
];
export function encounterPhase(seconds) {
  const age = Math.max(0,Number.isFinite(seconds)?seconds:0) % 80;
  return ENCOUNTER_PHASES.find(phase=>age>=phase.start&&age<phase.end);
}

// Coordinate arrival lanes; the heavy phase adds a larger reinforcement batch.
export function encounterFormation(seconds,type,player,index=0) {
  const phase=encounterPhase(seconds), age=Math.max(0,seconds)%80;
  let angle=phase.angle+Math.floor(seconds/80)*Math.PI/2;
  if(age<32||age>=72)return {angle:angle+(type==='fast'?(index%2?1:-1)*Math.PI/2:0),distance:type==='ranged'?30:22};
  const meeting=seconds+(6-(age-phase.start)%6);
  const lead=meeting-seconds;
  // Keep a full approach lane near arena walls instead of clamping onto the player.
  if(Math.max(Math.abs(player.x),Math.abs(player.z))>30)angle=Math.atan2(-player.x,-player.z);
  else angle+=Math.floor((age-phase.start)/6)*Math.PI/2;
  const axis=angle;

  if(age>=52&&age<72){
    const side=index%2?1:-1;
    angle=axis+side*(type==='tank'?.25:type==='fast'?.65:1.2);
    const remain=3-(age-52)%3;
    const distance=type==='tank'?14+1.35*remain:type==='fast'?10+3.55*remain:24;
    if(Math.abs(player.x+Math.sin(angle)*distance)>44||Math.abs(player.z+Math.cos(angle)*distance)>44)angle=axis;
    return {angle,distance,spread:1,focusPlayer:type==='ranged'&&index%2===0,firstShotAt:type==='ranged'?Math.ceil((seconds+.8)/1.55)*1.55:undefined};
  }
  // Separate firing lanes so one piercing beam cannot erase the entire back line.
  if(type==='ranged')angle+=(index%2?1:-1)*.65;
  if(type==='fast')angle+=(Math.floor((age-phase.start)/6)%2?1:-1)*Math.PI/2;
  const distance=type==='tank'?6+1.35*lead:type==='fast'?6+3.55*(lead+1):type==='ranged'?23:6+1.95*lead;
  if(Math.abs(player.x+Math.sin(angle)*distance)>44||Math.abs(player.z+Math.cos(angle)*distance)>44)angle=axis;
  return {angle,distance,spread:1,focusPlayer:type==='ranged'&&index%2===0,firstShotAt:type==='ranged'?Math.ceil((seconds+.8)/1.55)*1.55:undefined};
}
