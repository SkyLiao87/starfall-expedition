import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {AnimationMixer,LoopOnce,Vector3} from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {CHASSIS} from './campaign.mjs';
import {fleet,fleetDetails} from './fleet-gallery.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url));
const types={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const sections='01-head 02-neck 03-chest 04-shoulder 05-upperarm 06-forearm 07-hand 08-waist 09-pelvis 10-thigh 11-knee 12-shin 13-foot 14-rig'.split(' ');
// The front drawing alone also fits a vertical weapon and a solid ski-shaped foot.
// Check their depth on the actual rig, including faces crossing the sole contact plane.
function checkOriginalProfile(id, mesh, values, joints){
 const weapon=[];
 const footprints=[];
 for(const primitive of mesh.primitives){
  const positions=values(primitive.attributes.POSITION);
  const owners=values(primitive.attributes.JOINTS_0);
  const indices=values(primitive.indices);
  for(let v=0;v<positions.length/3;v++){
   if(joints[owners[4*v]]==='weapon')weapon.push([positions[3*v+1],positions[3*v+2]]);
  }
  for(let i=0;i<indices.length;i+=3){
   const bone=joints[owners[4*indices[i]]];
   if(bone!=='foot.L'&&bone!=='toe.L')continue;
   const tri=[indices[i],indices[i+1],indices[i+2]];
   const contact=[];
   for(let edge=0;edge<3;edge++){
    const a=3*tri[edge],b=3*tri[(edge+1)%3],ya=positions[a+1],yb=positions[b+1];
    const za=positions[a+2],zb=positions[b+2],height=.07;
    if(ya<=height)contact.push(za);
    if((ya<height&&yb>height)||(ya>height&&yb<height))contact.push(za+(zb-za)*(height-ya)/(yb-ya));
   }
   if(contact.length)footprints.push([Math.min(...contact),Math.max(...contact)]);
  }
 }
 assert.ok(weapon.length&&footprints.length,id+' has a held weapon and a grounded sole');
 const low=weapon.reduce((y,p)=>Math.min(y,p[0]),Infinity);
 const high=weapon.reduce((y,p)=>Math.max(y,p[0]),-Infinity);
 const tip=weapon.filter(p=>p[0]<low+.2),grip=weapon.filter(p=>p[0]>high-.2);
 const meanZ=points=>points.reduce((sum,p)=>sum+p[1],0)/points.length;
 assert.ok(meanZ(tip)-meanZ(grip)>1,id+' weapon must project forward from the grip in profile');
 assert.ok(footprints.some(([a])=>a<-.6)&&footprints.some(([,b])=>b>1),id+' needs a rear heel and forefoot');
 assert.ok(footprints.every(([a,b])=>b<-.08||a>.02),id+' arch closed by an underside face');
}

function checkSupportCastings(id, mesh, values, accessors){
 const gear=new Map();
 for(const primitive of mesh.primitives){
  const runs=primitive.extras.fittings;
  const indices=values(primitive.indices),position=values(primitive.attributes.POSITION);
  let start=0;
  for(const [count,owner,dx,dy,dz] of runs){
   if(/^(pack|rig\.|wingLow\.|pod\.|weapon|shield)/.test(owner)){
    if(!gear.has(owner))gear.set(owner,{points:[],travels:new Set()});
    const part=gear.get(owner);
    for(const index of new Set(indices.subarray(start,start+count))){
     part.points.push([position[index*3+1],position[index*3+2]]);
    }
    if(dx||dy||dz)part.travels.add([dx,dy,dz].join(','));
   }
   start+=count;
  }
  assert.equal(start,accessors[primitive.indices].count,id+' bench indices must cover the displayed mesh');
 }
 for(const side of ['L','R']){
  const arm=gear.get('rig.'+side);
  const range=axis=>Math.max(...arm.points.map(p=>p[axis]))-Math.min(...arm.points.map(p=>p[axis]));
  assert.ok(range(0)>1.2&&range(1)>.85,id+' needs real depth in the profile of each wing');
  assert.ok(arm.travels.size>=3,id+' each wing has separately removable castings');
  if(id==='refractor')for(const name of ['wingLow','pod'])assert.ok(gear.has(name+'.'+side));
 }
 if(id==='refractor'){
  const gun=gear.get('weapon');
  const high=Math.max(...gun.points.map(p=>p[0])),low=Math.min(...gun.points.map(p=>p[0]));
  const tip=gun.points.filter(([y])=>y<low+.22);
  assert.ok(high-low>3.4&&tip.every(([,z])=>z>1.05),'the rifle needs a long forward-raked muzzle in profile');
  assert.ok(gun.travels.size>=5,'barrel cells must spread from the same mounted rifle');
 }
}
const hashes=new Set();
const weaponArmCurves=new Set();
assert.deepEqual(Object.keys(fleet).sort(),Object.keys(CHASSIS).sort());
for(const [id,frame] of Object.entries(fleet)){
 const raw=read(frame.model);
 assert.equal(raw.readUInt32LE(8),raw.length);assert.equal(raw.toString('ascii',0,4),'glTF');
 const digest=createHash('sha256').update(raw).digest('hex');assert.ok(digest.startsWith(frame.revision));hashes.add(digest);
 const end=20+raw.readUInt32LE(12);const g=JSON.parse(raw.subarray(20,end));
 const data=raw.subarray(end+8);
 const values=n=>{
  const a=g.accessors[n],view=g.bufferViews[a.bufferView],Typed=types[a.componentType];
  return new Typed(data.buffer,data.byteOffset+(a.byteOffset||0)+(view.byteOffset||0),a.count*components[a.type]);
 };
 const joints=g.skins[0].joints.map(n=>g.nodes[n].name);const weighted=new Set(),groups=new Set();
 if(id==='seraph'||id==='refractor')checkSupportCastings(id,g.meshes[0],values,g.accessors);
 if(id==='wisp'){
  const parts={'upper-drone':'rig.L','middle-drone':'wingLow.L','lower-drone':'pod.L',forefoot:'toe.L',instep:'foot.L',heel:'foot.L'};
  const shoe={forefoot:[],instep:[],heel:[]};
  const tagged=new Set();
  const contact=[],tips=[{y:-Infinity},{y:-Infinity}];
  for(const primitive of g.meshes[0].primitives){
   const ranges=primitive.extras.fittings;
   assert.equal(ranges.reduce((sum,[n])=>sum+n,0),g.accessors[primitive.indices].count);
   const xyz=values(primitive.attributes.POSITION),owner=values(primitive.attributes.JOINTS_0);
   const index=values(primitive.indices),footRuns=new Map();
   for(const [part,runs] of Object.entries(primitive.extras.benchRuns||{})){
    assert.ok(runs.length>0&&parts[part]);
    for(const i of runs){
     assert.equal(ranges[i][1],parts[part]);
     if(Object.hasOwn(shoe,part)){assert.ok(!footRuns.has(i),'each left shoe casting belongs to one module');footRuns.set(i,part);}
    }
    tagged.add(part);
   }
   let start=0;
   for(const [i,[count,bone]] of ranges.entries()){
    if(bone==='foot.L'||bone==='toe.L'){
     const points=shoe[footRuns.get(i)];assert.ok(points,'a left shoe casting is missing on the bench');
     for(const k of new Set(index.subarray(start,start+count))){
      // Original pure-side drawing columns and rows. The ankle is at (605,765).
      points.push([596-xyz[3*k+2]/.010208,845-xyz[3*k+1]/.010208]);
     }
    }
    start+=count;
   }
   for(let i=0;i<xyz.length;i+=3){
    const bone=joints[owner[i/3*4]];
    if((bone==='foot.L'||bone==='toe.L')&&xyz[i+1]<.09)contact.push(xyz[i+2]);
    const side=Number(xyz[i]>0);
    if(bone==='head'&&xyz[i+1]>tips[side].y)tips[side]={x:xyz[i],y:xyz[i+1],z:xyz[i+2]};
   }
  }
  assert.equal(tagged.size,Object.keys(parts).length);
  const landmarks={forefoot:[[510,842],[561,814],[556,833],[588,805]],instep:[[552,801],[540,819],[581,786]],
   heel:[[642,752],[642,774],[617,796],[612,834],[620,842]]};
  for(const [part,marks] of Object.entries(landmarks))for(const [u,y] of marks){
   assert.ok(shoe[part].some(([x,v])=>Math.hypot(x-u,v-y)<1.6),part+' profile lost the fold at '+u+','+y);
  }
  const length=Math.max(...shoe.heel.map(([u])=>u))-Math.min(...shoe.forefoot.map(([u])=>u));
  assert.ok(Math.abs(length-132)<1,'toe tip to back of heel cuff must match the painted profile');
  assert.ok(contact.some(z=>z<-.18)&&contact.some(z=>z>.68)&&contact.every(z=>z<-.1||z>.15),
   'FL-03 needs separate ground contact at the heel and forefoot');
  assert.ok(Math.abs(tips[0].y-tips[1].y)<.025&&Math.abs(tips[0].x+tips[1].x)<.023&&
   Math.abs(tips[0].z-tips[1].z)>.24,'both aerials keep their frontal span and separate in profile');
 }
 if(id==='lancer'||id==='bulwark'){
  checkOriginalProfile(id,g.meshes[0],values,joints);
  const [parent,...children]=id==='lancer'?['furniture','grip','butt']:['harness','clip','plug'];
  for(const child of children){
   const travels=new Set();
   for(const primitive of g.meshes[0].primitives){
    const benches=primitive.extras.benchRuns;
    for(const run of benches?.[child]??[]){
     assert.ok(benches[parent].includes(run),child+' must use the same casting as the mounted assembly');
     assert.ok(!children.some(other=>other!==child&&benches[other]?.includes(run)),'neighbouring subassemblies must separate');
     travels.add(primitive.extras.fittings[run].slice(2).join(','));
    }
   }
   assert.ok(travels.size>=2,child+' should open into fixed and removable parts on the bench');
  }
  if(id==='lancer'){
   const axes=g.nodes.find(n=>n.name==='weapon').extras.benchAxes;
   const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
   for(const [i,a] of axes.entries())for(const [j,b] of axes.entries())
    assert.ok(Math.abs(dot(a,b)-Number(i===j))<1e-6,'the horizontal inspection cradle preserves the gun proportions');
   const receiver=new Set(),rest=new Set(),furniture=new Set();
   for(const p of g.meshes[0].primitives){
    const runs=p.extras.fittings,selected=new Set(p.extras.benchRuns?.receiver);
    for(const run of selected)assert.equal(runs[run]?.[1],'weapon','a receiver fitting must belong to the held gun');
    for(const run of p.extras.benchRuns?.furniture??[]){
     assert.ok(!selected.has(run)&&runs[run][1]==='weapon','rear furniture must come off separately from the service covers');
     furniture.add(runs[run].slice(2).join(','));
    }
    for(const [i,[,owner,...travel]] of runs.entries())if(owner==='weapon'){
     (selected.has(i)?receiver:rest).add(travel.join(','));
    }
   }
   assert.ok(receiver.size>=5&&rest.size>=3,'service covers must lift from a separate receiver on the complete gun');
   assert.ok(furniture.size>=4,'the grip, guard, stock and butt shoe separate on the bench');
  }else{
   const lines=g.meshes[0].primitives.find(p=>g.materials[p.material].name==='Fitting 02-neck hose rubber');
   assert.ok(lines,'heavy collar needs its own formed harness');
   const routes=new Set(lines.extras.fittings.map(([,bone,...travel])=>{
    assert.equal(bone,'neck');return travel.join(',');
   }));
   assert.equal(routes.size,6,'each flank has a separately routed feed, return and signal loom');
   const loomMounts=new Set(),leadFinishes=new Set();
   for(const p of g.meshes[0].primitives){
    const ranges=p.extras.benchRuns;
    for(const run of ranges?.leads??[]){
     assert.ok(ranges.harness.includes(run)&&!ranges.clip?.includes(run)&&!ranges.plug?.includes(run),
      'the mounted view needs the fitted leads between the clip and plug');
     leadFinishes.add(g.materials[p.material].name);
    }
    for(const run of ranges?.harness??[]){
     const [,owner,...travel]=p.extras.fittings[run];
     assert.ok(owner==='neck'&&travel[0]>=0,'the close study isolates the left signal harness');
     loomMounts.add(travel.join(','));
    }
   }
   for(const finish of ['hose rubber','gun graphite','seal'])assert.ok(leadFinishes.has('Fitting 02-neck '+finish),
    'all three signal jackets must contribute to the mounted close-up');
   assert.ok(loomMounts.size>=4,'the plug, socket, lower gland and cheek clip retain their own attachment');
  }
  const lines=g.meshes[0].primitives.find(p=>g.materials[p.material].name==='Fitting 11-knee hose rubber');
  assert.ok(lines,id+' needs actual articulated hydraulic lines');
  const binding=values(lines.attributes.JOINTS_0),indices=values(lines.indices),sections=new Set();
  for(let i=0;i<indices.length;i+=3){
   const bone=binding[indices[i]*4];
   assert.equal(binding[indices[i+1]*4],bone);assert.equal(binding[indices[i+2]*4],bone);
   sections.add(joints[bone]);
  }
  assert.deepEqual([...sections].sort(),['shin.L','shin.R','thigh.L','thigh.R']);
  const inv=values(g.skins[0].inverseBindMatrices),start=16*joints.indexOf('shin.R');
  const steel=g.meshes[0].primitives.find(p=>g.materials[p.material].name==='Fitting 11-knee machined alloy');
  assert.ok(steel,id+' piston and retainer surfaces need a wrapped finish');
  const alloy=g.materials[steel.material],uv=values(steel.attributes.TEXCOORD_0);
  assert.ok(alloy.pbrMetallicRoughness.baseColorTexture&&alloy.pbrMetallicRoughness.metallicRoughnessTexture&&alloy.normalTexture);
  assert.ok(uv.every(value=>Number.isFinite(value)&&value>=0&&value<=1));
  const faces=values(steel.indices);
  for(let i=0;i<faces.length;i+=3){
   const a=uv[faces[i]*2],b=uv[faces[i+1]*2],c=uv[faces[i+2]*2];
   assert.ok(Math.max(a,b,c)-Math.min(a,b,c)<.02,id+' surface triangle crosses the wrap seam');
  }
  function topAboveHinge(primitive,side){
   const height=values(primitive.attributes.POSITION),owners=values(primitive.attributes.JOINTS_0);
   const thigh=joints.indexOf('thigh.'+side),hingeY=-inv[16*joints.indexOf('shin.'+side)+13];
   let top=-Infinity;
   for(let i=0;i<height.length/3;i++)if(owners[i*4]===thigh)top=Math.max(top,height[i*3+1]-hingeY);
   return top;
  }
  for(const side of ['L','R']){
   const hoseTop=topAboveHinge(lines,side),ramTop=topAboveHinge(steel,side);
   assert.ok(hoseTop>0&&hoseTop<ramTop*.50,id+' upper lines must leave the pad below the piston strokes on '+side);
  }
  const lens=fleetDetails(frame).knee;
  assert.ok(Math.hypot(lens.target[1]+inv[start+13],lens.target[2]+inv[start+14])<.01,id+' lens must centre on the hinge');
 }
 if(id==='weissritter'){
  assert.ok(g.nodes.some(n=>n.extras?.artRevision==='weissritter-forged-9'));
  assert.equal(joints.length,48);
  assert.ok(frame.focus.wings.size[2]>1.5,'fore and aft wing surfaces must be distinct in profile');
 }else{
  assert.equal(g.extras.chassis,id);assert.equal(joints.length,41);assert.equal(g.images.length,3);
 }
 for(const mesh of g.meshes)for(const p of mesh.primitives){
  const coords=values(p.attributes.POSITION),weights=values(p.attributes.WEIGHTS_0),owners=values(p.attributes.JOINTS_0);
  assert.ok(coords.every(Number.isFinite));assert.ok(values(p.indices).every(i=>i<coords.length/3));
  for(let j=0;j<weights.length;j+=4){
   assert.equal(weights[j],1);assert.equal(weights[j+1]+weights[j+2]+weights[j+3],0);
   assert.ok(joints[owners[j]]);weighted.add(joints[owners[j]]);
  }
  const material=g.materials[p.material];
  if(id==='lancer'||id==='bulwark'){
   const cuts=p.extras.fittings,indices=values(p.indices);
   let offset=0;
   for(const [count,bone,...travel] of cuts){
    assert.ok(count>0&&count%3===0&&travel.length===3&&travel.every(Number.isFinite));
    const joint=joints.indexOf(bone);assert.ok(joint>=0);
    for(let i=offset;i<offset+count;i++)assert.equal(owners[indices[i]*4],joint);
    offset+=count;
   }
   assert.equal(offset,indices.length,id+' fitting ranges cover the batched geometry');
  }
  if(material.name.startsWith('Part ')){
   groups.add(material.name.slice(5));assert.ok(material.pbrMetallicRoughness.baseColorTexture);
   assert.ok(material.normalTexture&&material.pbrMetallicRoughness.metallicRoughnessTexture);
  }
 }
 const regions=id==='weissritter'?[...sections,'15-pack','16-rifle']:sections;
 for(const section of regions)assert.ok(g.materials.some(m=>m.name==='Part '+section||m.name.startsWith('Fitting '+section+' ')),id+' '+section);
 const trunk=id==='weissritter'?['spine','backpack','wing_upper.L','wing_upper.R','wing_lower.L','wing_lower.R','rifle.R']:['chest','pack'];
 for(const name of ['head','neck','waist','pelvis','hand.L','hand.R','foot.L','foot.R','toe.L','toe.R','shin.L','shin.R',...trunk])assert.ok(weighted.has(name),id+' '+name);
 const clips=['Action','Assembly','Flight','Service','Standby'];
 if(id==='wisp')clips.push('Portrait');
 assert.deepEqual(g.animations.map(a=>a.name).sort(),clips.sort());
 for(const clip of g.animations){
  if(clip.name==='Portrait'){
   const orientation=bone=>{
    const track=clip.channels.find(c=>c.target.path==='rotation'&&g.nodes[c.target.node].name===bone);
    assert.ok(track,bone+' participates in the painted stance');
    const q=values(clip.samplers[track.sampler].output);
    assert.ok(q.every((v,i)=>Math.abs(v-q[i%4])<1e-7),'the measured stance should hold still');
    return q.slice(0,4);
   };
   const near=orientation('thigh.L'),far=orientation('thigh.R');
   assert.ok(near[0]>.02&&far[0]<-.02&&near[2]>.01&&far[2]<-.01,'stagger the feet in both planes');
   for(const [tag,hip] of [['L',near],['R',far]]){
    const foot=orientation('foot.'+tag);
    assert.ok(foot.every((v,i)=>Math.abs(v-(i===3?hip[i]:-hip[i]))<1e-6),'level the sole on '+tag);
   }
   continue;
  }
  assert.ok(clip.channels.some(c=>{
   const sampler=clip.samplers[c.sampler],curve=values(sampler.output),width=components[g.accessors[sampler.output].type];
   return weighted.has(g.nodes[c.target.node].name)&&curve.some((v,i)=>Math.abs(v-curve[i%width])>.002);
  }),id+' '+clip.name);
  if(id==='bulwark'&&['Flight','Action','Service'].includes(clip.name)){
   const rotationAngles=name=>{
    const channel=clip.channels.find(c=>c.target.path==='rotation'&&g.nodes[c.target.node].name===name);
    assert.ok(channel,clip.name+' must articulate '+name);
    const q=values(clip.samplers[channel.sampler].output);
    return Array.from({length:q.length/4},(_,i)=>2*Math.acos(Math.min(1,Math.abs(q[4*i+3]))));
   };
   const shield=rotationAngles('shield');
   assert.ok(Math.max(...shield)>.10,clip.name+' tower shield is fixed against the shoulder');
   if(clip.name==='Action'){
    const arm=rotationAngles('upperarm.L');
    assert.ok(shield[1]/Math.max(...shield)>arm[1]/Math.max(...arm),'turn the saddle before raising the shield arm');
   }
  }
  if(clip.name==='Action'){
   const channel=clip.channels.find(c=>g.nodes[c.target.node].name==='upperarm.R'&&c.target.path==='rotation');
   const curve=values(clip.samplers[channel.sampler].output);
   weaponArmCurves.add(createHash('sha256').update(Buffer.from(curve.buffer,curve.byteOffset,curve.byteLength)).digest('hex'));
  }
  if(clip.name==='Assembly'){
   if(id==='weissritter'){
    const asset=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
    const sequence=asset.animations.find(action=>action.name==='Assembly');
    const mixer=new AnimationMixer(asset.scene);
    const action=mixer.clipAction(sequence).setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();
    const point=new Vector3();
    const rifle=asset.scene.getObjectByName('rifleR');
    assert.equal(rifle.parent.name,'handR');
    const docked=rifle.position.clone();
    for(let step=0;step<=64;step++){
     mixer.setTime(sequence.duration*step/64);asset.scene.updateMatrixWorld(true);
     for(const side of ['R','L'])for(const edge of ['Toe','Heel']){
      const height=asset.scene.getObjectByName(edge+'_contact_'+side).getWorldPosition(point).y;
      assert.ok(height>-.001,id+' shoe drops under the plinth');
      if(step===64)assert.ok(height>.15,id+' shoe has no display clearance');
     }
    }
    assert.ok(rifle.position.distanceTo(docked)>1,'the weapon separates from its grip on the bench');
    continue;
   }
   const parents=new Map();
   for(const n of g.skins[0].joints)for(const child of g.nodes[n].children||[])parents.set(child,n);
   const curves=new Map(clip.channels.filter(c=>c.target.path==='translation').map(c=>[c.target.node,values(clip.samplers[c.sampler].output)]));
   const steps=g.accessors[clip.samplers[0].input].count;
   for(let t=0;t<steps;t++){
    const displacement=new Map();
    for(const n of g.skins[0].joints){
     const y=g.nodes[n].translation?.[1]||0,curve=curves.get(n);
     displacement.set(n,(displacement.get(parents.get(n))||0)+(curve?curve[t*3+1]-y:0));
     if(/^(foot|toe)\./.test(g.nodes[n].name)){
      assert.ok(displacement.get(n)>-.001,id+' shoe drops under the plinth');
      if(t===steps-1)assert.ok(displacement.get(n)>.15,id+' toe has no display clearance');
     }
    }
   }
  }
 }
 for(const [key,box] of Object.entries(frame.focus))assert.ok(box.size.every(v=>Number.isFinite(v)&&v>.1),id+' '+key);
 for(const sub of ['part-studies','part-views']){
  const dir=new URL('./assets/fleet/'+id+'/'+sub+'/',import.meta.url);
  const extra=id==='wisp'?['forefoot','heel','instep']:sub==='part-studies'?({lancer:['15-pack','16-stabilizer'],bulwark:['15-shield','16-battery']}[id]||[]):[];
  const cards=[...regions,...extra];
  assert.deepEqual(readdirSync(dir).sort(),cards.map(s=>s+'.webp'));
  for(const s of cards)assert.equal(read(new URL(s+'.webp',dir)).toString('ascii',8,12),'WEBP');
 }
 assert.ok(read(frame.reference).length>2000&&read(frame.turnaround).length>20000);
 console.log(id,id==='weissritter'?regions.length+' selectable assembly regions':g.extras.fabricatedParts+' castings',joints.length+' joints');
}
assert.equal(hashes.size,Object.keys(fleet).length);
assert.equal(weaponArmCurves.size,Object.keys(fleet).length,'each signature pose has its own timing');
