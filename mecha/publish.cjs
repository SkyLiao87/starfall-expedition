const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {gzipSync,gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const {execFileSync} = require('node:child_process');

// Preserve the authored floats in source. The runtime can represent exactly
// rigid skin weights (0 and 1) as normalized unsigned bytes in an oversized GLB.
function compactRigidWeights(source) {
 const jsonEnd=20+source.readUInt32LE(12);
 const gltf=JSON.parse(source.toString('utf8',20,jsonEnd));
 const binary=source.subarray(jsonEnd+8);
 if(gltf.buffers.length!==1||gltf.buffers[0].uri)return source;
 const weights=new Set(gltf.meshes.flatMap(mesh=>mesh.primitives.map(prim=>prim.attributes.WEIGHTS_0)));
 const references=new Map();
 for(const accessor of gltf.accessors)references.set(accessor.bufferView,(references.get(accessor.bufferView)||0)+1);
 const compacted=new Map();
 for(const index of weights){
  const accessor=gltf.accessors[index];
  if(!accessor||accessor.componentType!==5126||accessor.type!=='VEC4'||accessor.sparse||accessor.byteOffset)continue;
  const view=gltf.bufferViews[accessor.bufferView];
  if(!view||view.byteStride||references.get(accessor.bufferView)!==1||view.byteLength!==accessor.count*16)continue;
  const bytes=Buffer.alloc(accessor.count*4);
  const start=view.byteOffset||0;
  const values=new Float32Array(binary.buffer,binary.byteOffset+start,bytes.length);
  if(!values.every(value=>value===0||value===1))continue;
  for(let i=0;i<values.length;i++)bytes[i]=values[i]*255;
  accessor.componentType=5121;
  accessor.normalized=true;
  delete accessor.min;
  delete accessor.max;
  compacted.set(accessor.bufferView,bytes);
 }
 if(compacted.size===0)return source;
 let size=0;
 const slices=gltf.bufferViews.map((view,index)=>{
  const start=view.byteOffset||0;
  const bytes=compacted.get(index)||binary.subarray(start,start+view.byteLength);
  view.byteOffset=size;view.byteLength=bytes.length;
  const pad=(4-bytes.length%4)%4;
  size+=bytes.length+pad;
  return pad?Buffer.concat([bytes,Buffer.alloc(pad)]):bytes;
 });
 gltf.buffers[0].byteLength=size;
 const json=Buffer.from(JSON.stringify(gltf));
 const jsonPad=Buffer.alloc((4-json.length%4)%4,32);
 const binHeader=Buffer.alloc(8);
 binHeader.writeUInt32LE(size);
 binHeader.write('BIN\0',4);
 const header=Buffer.from(source.subarray(0,20));
 header.writeUInt32LE(28+json.length+jsonPad.length+size,8);
 header.writeUInt32LE(json.length+jsonPad.length,12);
 return Buffer.concat([header,json,jsonPad,binHeader,...slices]);
}

// Publish the game and isolated encounter comparison; source notes, saves and other inspection tools stay local.
const output = path.resolve(process.argv[2] || path.join(__dirname, '../dist'));
assert.notEqual(output, __dirname);
const candidates = [process.env.ESBUILD_BIN, path.join(__dirname,'node_modules/.bin/esbuild'), path.join(__dirname,'../node_modules/.bin/esbuild')].filter(Boolean);
const esbuild = candidates.find(p=>fs.existsSync(p)) || 'esbuild';
fs.mkdirSync(output,{recursive:true});
const audioAssets=fs.readdirSync(path.join(__dirname,'assets/audio')).filter(name=>name.endsWith('.mp3')).map(name=>'assets/audio/'+name);
const partViews=['bastion','arc'].flatMap(frame=>fs.readdirSync(path.join(__dirname,'assets',frame,'part-views'))
 .filter(name=>/^\d{2}-[a-z]+\.webp$/.test(name)).map(name=>'assets/'+frame+'/part-views/'+name));
assert.equal(partViews.length,28,'both showroom collections include their fourteen individual drawings');
const fleetIds=['lancer','bulwark','wisp','seraph','weissritter','breaker','refractor','research'];
const fleetSections=['01-head','02-neck','03-chest','04-shoulder','05-upperarm','06-forearm','07-hand','08-waist','09-pelvis','10-thigh','11-knee','12-shin','13-foot','14-rig'];
const fleetAssets=fleetIds.flatMap(id=>{
 const dir='assets/fleet/'+id;
 const sheet=['lancer','bulwark','weissritter'].includes(id)?'assets/design-v3/'+id+'-turnaround.png':dir+'/design.webp';
 const equipmentStudies={lancer:['15-pack','16-stabilizer'],bulwark:['15-shield','16-battery']}[id]||[];
 const extraSections={wisp:['forefoot','heel','instep'],weissritter:['15-pack','16-rifle']}[id]||[];
 const sections=[...fleetSections,...extraSections];
 return [dir+'/showroom.glb',dir+'/portrait.webp',sheet,...equipmentStudies.map(key=>dir+'/part-studies/'+key+'.webp'),...['part-views','part-studies'].flatMap(type=>sections.map(key=>dir+'/'+type+'/'+key+'.webp'))];
});
const cinematicAssets=['ark-flight-deck','blue-dawn','recovery-zone','lancer-hero','bulwark-hero','weissritter-cover']
 .map(name=>'assets/cinematics/'+name+'.webp');
const assets = [...audioAssets,...partViews,...fleetAssets,...cinematicAssets,'assets/pilots.webp','assets/bastion/bastion-joint-fit.glb','assets/bastion/design.png','assets/bastion/turnaround.png','assets/arc/arc-joint-fit.glb','assets/arc/turnaround.png','assets/kestrel/kestrel-showroom.glb','assets/kestrel/turnaround.png','assets/kestrel/upper-body-v8.glb','assets/kestrel/design-parts/head-neck-assembled-v1.png','assets/kestrel/design-parts/helmet-views-v1.png','assets/kestrel/design-parts/neck-collar-assembly-v1.png', ...['lancer','bulwark','weissritter','weissritter-forged'].map(id=>'assets/'+id+'.glb'), ...['grunt','fast','tank','ranged','rust','tide','orbit','furnace'].map(id=>'assets/enemies/'+id+'.glb'), ...['rust-dust','tidal-silt','lunar-rubble','furnace-slag','service-deck'].map(id=>'assets/terrain/'+id+'.webp')];
const modelLimit=25*1024*1024,compactedModels=new Map();
const packs={};let rawModelBytes=0,packedModelBytes=0;
for(const file of assets.filter(f=>f.endsWith('.glb'))){
 let raw=fs.readFileSync(path.join(__dirname,file));
 if(raw.length>=modelLimit){
  raw=compactRigidWeights(raw);
  assert.ok(raw.length<modelLimit,'static model exceeds hosting per-file budget: '+file);
  compactedModels.set(file,raw);
 }
 const gzip=gzipSync(raw,{level:9});
 assert.deepEqual(gunzipSync(gzip),raw,'model transport must be lossless');
 const hash=createHash('sha256').update(raw).digest('hex').slice(0,12);
 const packed=file.replace('.glb','.'+hash+'.glb.gz');packs[file]=packed;
 const target=path.join(output,packed);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,gzip);
 rawModelBytes+=raw.length;packedModelBytes+=gzip.length;
}
// Only retire generated transport packs; preserve all source models and other files.
for(const directory of new Set(Object.values(packs).map(file=>path.dirname(file))))for(const name of fs.readdirSync(path.join(output,directory)))if(/\.[a-f0-9]{12}\.glb\.gz$/.test(name)&&!Object.values(packs).includes(directory+'/'+name))fs.unlinkSync(path.join(output,directory,name));
const bundle = execFileSync(esbuild, ['--sourcefile=public-entry.mjs','--bundle','--format=iife','--minify','--legal-comments=inline','--define:STARFALL_MODEL_PACKS='+JSON.stringify(packs)], {input:"import './app.mjs';",cwd:__dirname,encoding:'utf8',maxBuffer:10*1024*1024});
assert.ok(!bundle.includes('CPU render submission'),'private profiling code must not enter public entry');
const index = fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
assert.match(index, /<script type="module" src="app\.mjs\?v=[^"]+"><\/script>/);
const html = index.replace(/<script type="module" src="app\.mjs(\?v=[^"]+)"><\/script>/,'<script defer src="app.js$1"></script>');
fs.writeFileSync(path.join(output,'index.html'),html);
fs.writeFileSync(path.join(output,'app.js'),bundle);
const oldPortrait=path.join(output,'assets/pilots.png');if(fs.existsSync(oldPortrait))fs.unlinkSync(oldPortrait);
// Bundle the isolated entry too: it keeps native location/save guards and shares assets.
const comparisonFiles=['encounter-compare.html','encounter-compare.js','encounter-play.html','encounter-play.js'];
for(const entry of ['encounter-compare','encounter-play']){
 const js=execFileSync(esbuild,[entry+'.mjs','--bundle','--format=iife','--minify','--legal-comments=inline','--define:STARFALL_MODEL_PACKS='+JSON.stringify(packs)],{cwd:__dirname,encoding:'utf8',maxBuffer:10*1024*1024});
 const source=fs.readFileSync(path.join(__dirname,entry+'.html'),'utf8');
 const html=source.replace(new RegExp('<script type="module" src="'+entry+'\\.mjs(\\?v=[^"]+)"></script>'),'<script defer src="'+entry+'.js$1"></script>');
 assert.notEqual(html,source,'comparison entry script must be bundled');
 assert.ok(!js.includes('CPU render submission'),'private profiling code must not enter comparison');
 assert.ok(!/https?:\/\/(?:localhost|127\.0\.0\.1)/.test(js),'comparison cannot depend on a local server');
 fs.writeFileSync(path.join(output,entry+'.html'),html);fs.writeFileSync(path.join(output,entry+'.js'),js);
}
const showroom=execFileSync(esbuild,['bastion.mjs','--bundle','--format=iife','--minify','--legal-comments=inline','--define:STARFALL_MODEL_PACKS='+JSON.stringify(packs)],{cwd:__dirname,encoding:'utf8',maxBuffer:10*1024*1024});
fs.writeFileSync(path.join(output,'bastion.js'),showroom);
const showroomHtml=fs.readFileSync(path.join(__dirname,'bastion.html'),'utf8').replace(/<script type="module" src="bastion\.mjs\?v=([^\"]+)"><\/script>/,'<script defer src="bastion.js?v=$1"></script>');
assert.ok(!showroomHtml.includes('bastion.mjs'),'showroom entry must be bundled');
fs.writeFileSync(path.join(output,'bastion.html'),showroomHtml);
const files = [...comparisonFiles,'bastion.html','bastion.js','bastion.css','index.html','app.js','style.css','manifest.webmanifest','assets/starfall-icon.svg','THREE-LICENSE.txt',...assets,...Object.values(packs)];
for(const file of ['bastion.css','style.css','manifest.webmanifest','assets/starfall-icon.svg','vendor/THREE-LICENSE.txt',...assets]){
 const target=path.join(output,file==='vendor/THREE-LICENSE.txt'?'THREE-LICENSE.txt':file);
 fs.mkdirSync(path.dirname(target),{recursive:true});
 if(file==='style.css')fs.writeFileSync(target,fs.readFileSync(path.join(__dirname,file),'utf8').replaceAll('assets/pilots.png','assets/pilots.webp'));
 else if(compactedModels.has(file))fs.writeFileSync(target,compactedModels.get(file));
 else fs.copyFileSync(path.join(__dirname,file),target);
}
// The package writer owns these former release copies. Keep an unrelated or modified file visible to the manifest check.
const retiredCopies=['assets/arc/arc-layered-armor.glb','assets/bastion/bastion-layered-armor.glb',
 'assets/cinematics/weissritter-hero.webp'];
for(const previous of retiredCopies){
 const oldCopy=path.join(output,previous),source=path.join(__dirname,previous);
 if(fs.existsSync(oldCopy)&&fs.existsSync(source)&&fs.readFileSync(oldCopy).equals(fs.readFileSync(source)))fs.unlinkSync(oldCopy);
}
const walk = root=>fs.readdirSync(root,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(root,e.name)):[path.relative(output,path.join(root,e.name))]);
assert.deepEqual(walk(output).sort(),files.sort(),'unexpected files must not enter the public release');
for(const token of ['assets/fleet/','assets/design-v3/','-turnaround.png','/part-views/','/part-studies/','/showroom.glb','/portrait.webp','/design.webp',...fleetSections,...fleetIds])assert.ok(showroom.includes(token),'missing showroom resource route: '+token);
const style=fs.readFileSync(path.join(output,'style.css'),'utf8');
for(const file of cinematicAssets)assert.ok(bundle.includes(file)||style.includes(file)||index.includes(file),'missing cinematic reference: '+file);
for(const file of assets){assert.ok(fs.statSync(path.join(output,file)).size<25*1024*1024,'static asset exceeds hosting per-file budget');assert.ok(bundle.includes(file)||style.includes(file)||index.includes(file)||showroom.includes(file)||showroomHtml.includes(file)||audioAssets.includes(file)||fleetAssets.includes(file)||(partViews.includes(file)&&showroom.includes(path.basename(file,'.webp')))||file==='assets/pilots.webp',`unreferenced runtime asset: ${file}`);}
assert.ok(!/https?:\/\/(?:localhost|127\.0\.0\.1)/.test(bundle),'release cannot depend on a local server');
console.log(JSON.stringify({output,files:files.length,rawModelBytes,packedModelBytes,initialModelBytes:fs.statSync(path.join(output,packs['assets/weissritter-forged.glb'])).size,models:assets.filter(f=>f.endsWith('.glb')).length,bytes:files.reduce((n,f)=>n+fs.statSync(path.join(output,f)).size,0)}));
