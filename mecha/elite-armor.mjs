import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Rest coordinates match the current ordinary models. Each piece moves with a
// named bone, and the existing crowd animation samples drive the whole armor set.
export function createEliteArmor(type,model,environment){
 const pieces=[],gold=0xcd9c58,brass=0x927047,dark=0x3e3740;
 const add=(boneName,geometry,position,scale,rotation,color)=>{
  const bone=model.getObjectByName(boneName);
  if(!bone?.isBone){geometry.dispose();return;}
  const transform=new THREE.Object3D();
  transform.position.set(...position);transform.scale.set(...scale);transform.rotation.set(...rotation);transform.updateMatrix();
  geometry.applyMatrix4(transform.matrix);
  if(geometry.index){const expanded=geometry.toNonIndexed();geometry.dispose();geometry=expanded;}
  const positions=geometry.attributes.position,colors=new Float32Array(positions.count*3),rgb=new THREE.Color(color);
  for(let i=0;i<positions.count;i++)rgb.toArray(colors,i*3);
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  pieces.push({bone,geometry,inverse:bone.matrixWorld.clone().invert()});
 };
 const plate=(bone,position,scale,rotation,color,profile='mantle')=>{
  const outline=profile==='fin'?[[-.49,-.42],[.46,-.49],[.37,-.22],[-.17,.49],[-.38,.37]]:
   [[-.43,-.46],[.43,-.46],[.51,-.15],[.37,.31],[.12,.49],[-.37,.38],[-.49,.10]];
  const shape=new THREE.Shape(outline.map(([x,y])=>new THREE.Vector2(x,y)));shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:.82,bevelEnabled:true,bevelThickness:.09,bevelSize:.035,bevelSegments:2,steps:1,curveSegments:1});
  geometry.translate(0,0,-.41);add(bone,geometry,position,scale,rotation,color);
 };
 const curvedShell=(bone,position,scale,rotation,color)=>{
  const profile=[[0,-.43],[.32,-.43],[.46,-.29],[.50,-.10],[.47,.16],[.34,.37],[.17,.48],[0,.50]];
  const geometry=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),12);
  add(bone,geometry,position,scale,rotation,color);
 };
 if(type==='grunt'){
  for(const side of [-1,1]){
   const bone=`arm${side}0`;
   curvedShell(bone,[side*.60,2.07,.025],[.47,.36,.50],[.14,0,side*-.18],dark);
   curvedShell(bone,[side*.66,2.20,.042],[.41,.32,.48],[.20,side*.15,side*-.37],gold);
   plate(bone,[side*.74,2.13,.228],[.18,.22,.12],[.11,side*.22,side*-.29],brass);
  }
  plate('chest',[0,1.94,.293],[.56,.17,.12],[-.12,0,0],brass);
 }else if(type==='fast'){
  for(const [i,z] of [.41,.10,-.25].entries()){
   const bone=i===0?'chest':'body';
   plate(bone,[0,1.50-i*.04,z],[.57-i*.045,.47-i*.06,.13],[0,Math.PI/2,-.20],dark,'fin');
   plate(bone,[0,1.62-i*.04,z-.07],[.53-i*.05,.39-i*.065,.13],[0,Math.PI/2,-.20],gold,'fin');
  }
  for(const side of [-1,1])plate(`fore${side}0`,[side*.40,1.31,.55],[.30,.26,.53],[.1,side*.26,side*-.25],brass);
 }else if(type==='tank'){
  for(const side of [-1,1]){
   curvedShell('body',[side*.78,1.38,.10],[.54,.43,1.28],[-.12,side*.05,side*-.26],dark);
   curvedShell('body',[side*.84,1.54,.14],[.44,.26,1.14],[-.18,side*.08,side*-.24],gold);
   plate('body',[side*.85,1.51,.56],[.30,.20,.28],[-.30,side*.08,side*-.24],brass);
  }
  curvedShell('body',[0,1.72,-.26],[.63,.18,.58],[-.10,0,0],brass);
 }else if(type==='ranged'){
  for(let i=0;i<3;i++){
   const angle=.14+i*Math.PI*2/3;
   add('cannon',new THREE.TorusGeometry(.447,.073,6,12,Math.PI*.48),[0,1.73,.594],[1,1,1],[0,0,angle],dark);
   add('cannon',new THREE.TorusGeometry(.447,.048,6,12,Math.PI*.39),[0,1.73,.683],[1,1,1],[0,0,angle+.08],gold);
  }
  for(const side of [-1,1])plate(`fin${side}0`,[side*.72,2.02,.04],[.31,.42,.23],[-.10,side*.24,side*-.46],brass,'fin');
 }
 if(!pieces.length)return null;
 const geometry=mergeGeometries(pieces.map(piece=>piece.geometry)),material=new THREE.MeshStandardMaterial({
  name:'elite-armor',vertexColors:true,metalness:.44,roughness:.37,envMap:environment||null,envMapIntensity:.58,
 });
 geometry.morphAttributes={position:[],normal:[]};
 return {pieces,geometry,material,bounds:new THREE.Box3()};
}

export function sampleEliteArmor(armor){
 const positions=new Float32Array(armor.geometry.attributes.position.array.length),normals=new Float32Array(positions.length);
 const matrix=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3(),vertex=new THREE.Vector3();
 let offset=0;
 for(const {bone,geometry,inverse} of armor.pieces){
  matrix.multiplyMatrices(bone.matrixWorld,inverse);normalMatrix.getNormalMatrix(matrix);
  const p=geometry.attributes.position,n=geometry.attributes.normal;
  for(let i=0;i<p.count;i++){
   vertex.fromBufferAttribute(p,i).applyMatrix4(matrix);armor.bounds.expandByPoint(vertex);vertex.toArray(positions,offset);
   vertex.fromBufferAttribute(n,i).applyNormalMatrix(normalMatrix).toArray(normals,offset);
   offset+=3;
  }
 }
 armor.geometry.morphAttributes.position.push(new THREE.BufferAttribute(positions,3));
 armor.geometry.morphAttributes.normal.push(new THREE.BufferAttribute(normals,3));
}
