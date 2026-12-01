import * as THREE from './vendor/three.module.js';

// Shared rest-geometry index; rigid armor triangles follow their original bone exactly.
const cache=new WeakMap(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),point=new THREE.Vector3(),worldPoint=new THREE.Vector3(),matrix=new THREE.Matrix4(),inverse=new THREE.Matrix4(),localRay=new THREE.Ray();
function indexSurface(geometry){
 if(cache.has(geometry))return cache.get(geometry);
 const pos=geometry.attributes.position,weights=geometry.attributes.skinWeight,bones=geometry.attributes.skinIndex,index=geometry.index,groups=new Map(),mixed=[];
 const vertex=i=>index?index.getX(i):i,owner=i=>weights.getX(i)===1&&weights.getY(i)===0&&weights.getZ(i)===0&&weights.getW(i)===0?bones.getX(i):-1;
 const count=Math.floor((index?.count||pos.count)/3),bounds=new Float32Array(count*6);
 for(let face=0;face<count;face++){
  const ids=[vertex(face*3),vertex(face*3+1),vertex(face*3+2)],bone=owner(ids[0]);
  if(bone<0||owner(ids[1])!==bone||owner(ids[2])!==bone){mixed.push(face);continue;}
  if(!groups.has(bone))groups.set(bone,[]);groups.get(bone).push(face);
  const offset=face*6;for(let axis=0;axis<3;axis++){const v=ids.map(i=>pos.array[i*pos.itemSize+axis]);bounds[offset+axis]=Math.min(...v);bounds[offset+axis+3]=Math.max(...v);}
 }
 function build(faces){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const face of faces)for(let axis=0;axis<3;axis++){lo[axis]=Math.min(lo[axis],bounds[face*6+axis]);hi[axis]=Math.max(hi[axis],bounds[face*6+axis+3]);}
  const box=new THREE.Box3(new THREE.Vector3(...lo),new THREE.Vector3(...hi));
  if(faces.length<=32)return {box,faces};
  const spans=hi.map((v,i)=>v-lo[i]),axis=spans.indexOf(Math.max(...spans));faces.sort((x,y)=>bounds[x*6+axis]+bounds[x*6+axis+3]-bounds[y*6+axis]-bounds[y*6+axis+3]);
  const half=faces.length>>1;return {box,left:build(faces.slice(0,half)),right:build(faces.slice(half))};
 }
 const result={groups:[...groups].map(([bone,faces])=>({bone,tree:build(faces)})),mixed};cache.set(geometry,result);return result;
}
export function prepareArmorSurface(root){root?.traverse(o=>{if(o.isSkinnedMesh)indexSurface(o.geometry);});}
export function intersectArmorSurface(mesh,raycaster,hits){
 const {geometry,skeleton}=mesh,index=geometry.index,pos=geometry.attributes.position,data=indexSurface(geometry),start=geometry.drawRange.start,end=start+geometry.drawRange.count;
 let best=null;
 const vertex=i=>index?index.getX(i):i;
 function test(face,posed=false){
  const offset=face*3;if(offset<start||offset+2>=end)return;
  const ids=[vertex(offset),vertex(offset+1),vertex(offset+2)];
  let material=mesh.material;
  if(Array.isArray(material)){const group=geometry.groups.find(g=>offset>=g.start&&offset<g.start+g.count);if(!group)return;material=material[group.materialIndex];}
  if(!material)return;
  if(posed){mesh.getVertexPosition(ids[0],a);mesh.getVertexPosition(ids[1],b);mesh.getVertexPosition(ids[2],c);}else{a.fromBufferAttribute(pos,ids[0]);b.fromBufferAttribute(pos,ids[1]);c.fromBufferAttribute(pos,ids[2]);}
  const hit=material.side===THREE.BackSide?localRay.intersectTriangle(c,b,a,true,point):localRay.intersectTriangle(a,b,c,material.side!==THREE.DoubleSide,point);if(!hit)return;
  worldPoint.copy(hit).applyMatrix4(matrix);const distance=worldPoint.distanceTo(raycaster.ray.origin);
  if(distance<raycaster.near||distance>raycaster.far||best&&distance>=best.distance)return;
  best={object:mesh,point:worldPoint.clone(),distance,faceIndex:face,face:{a:ids[0],b:ids[1],c:ids[2]}};
 }
 function visit(node){if(!localRay.intersectsBox(node.box))return;if(node.faces){for(const face of node.faces)test(face);}else{visit(node.left);visit(node.right);}}
 for(const {bone,tree} of data.groups){
  matrix.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(skeleton.bones[bone].matrixWorld).multiply(skeleton.boneInverses[bone]).multiply(mesh.bindMatrix);
  inverse.copy(matrix).invert();localRay.copy(raycaster.ray).applyMatrix4(inverse);visit(tree);
 }
 // Weighted or cross-joint triangles keep the exact posed-vertex path.
 if(data.mixed.length){matrix.copy(mesh.matrixWorld);inverse.copy(matrix).invert();localRay.copy(raycaster.ray).applyMatrix4(inverse);for(const face of data.mixed)test(face,true);}
 if(best)hits.push(best);
}
