import {MAP_HALF, FREIGHT_RAILS} from './engine.mjs?v=boss-cover-passage-1';

const DIRECTIONS = {n:[0,-1],e:[1,0],s:[0,1],w:[-1,0]};
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

export function missionWaypoints(game) {
  const f = game.freight;
  const points = type => game.pois.find(p => p.type === type && !p.used);
  if (!f) return [{id:'entrance', label:'货港委托入口', point:points('freightEntrance')}];
  const exit = {id:'exit', label:'归航黑门', point:game.pois.find(p => p.type === 'basePortal' && p.open)};
  if (f.phase === 'search') {
    const jammer = f.service && game.enemies.find(e => e.jammer && e.hp > 0);
    return jammer
      ? [{id:'box',label:'检修线干扰器',point:jammer,reach:5}]
      : [{id:'box',label:'列车黑匣子',point:points('freightBox')}];
  }
  if (f.phase === 'upload') return [{id:'upload',label:'黑匣子交接台',point:points('freightUpload')}];
  if (f.phase === 'hunt') return [exit,{id:'crate',label:'密封货柜',point:points('freightCrate')}];
  if (f.phase === 'fight') return [exit,{id:'elite',label:'押运精英',point:game.enemies.find(e=>e.freightElite&&e.hp>0),reach:9}];
  if (f.carrying) return [exit];
  const core = points('freightCore');
  return [{id:'core',label:'破阵核心',point:core,reach:core?.open?2.2:5},exit];
}

export function nextMissionGate(game, destination) {
  const {tiles} = game.campaign.world;
  const queue = [{key:game.tile.key,first:null}], seen = new Set([game.tile.key]);
  for (let i=0; i<queue.length; i++) {
    const {key,first}=queue[i];
    if (key===destination) return game.pois.find(p=>p.type==='gate'&&p.dir===first&&p.open);
    const [x,z]=key.split(',').map(Number);
    for (const [dir,[dx,dz]] of Object.entries(DIRECTIONS)) {
      if (!tiles[key]?.gates?.[dir]) continue;
      const next=`${x+dx},${z+dz}`;
      if (seen.has(next) || !tiles[next]?.visited) continue;
      seen.add(next);queue.push({key:next,first:first||dir});
    }
  }
}

function segmentDistance(a,b,p) {
  const dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);
}

export function plotMissionRoute(game, goal, reach) {
  const start=game.player;
  if(distance(start,goal)<=reach)return [];
  const blockers=game.obstacles.map(o=>({x:o.x,z:o.z,r:o.r+1.0}));
  for (const p of game.pois) {
    if (p!==goal && !p.used && (p.type==='basePortal'&&p.open||p.type==='gate'&&p.open||p.type==='guardian'||p.type==='chest')) {
      const r=p.type==='guardian'?9.3:4.1;
      if(distance(start,p)>r)blockers.push({x:p.x,z:p.z,r});
    }
  }
  if (['search','upload','core','recover'].includes(game.freight?.phase)) {
    for (const {z} of FREIGHT_RAILS)for(let x=-8;x<=8;x+=2) {
      const hazard={x,z,r:2.7};
      if(distance(start,hazard)>hazard.r)blockers.push(hazard);
    }
  }
  // Allow a ship already touching a wall to move away from it.
  const clear=(a,b)=>!blockers.some(o=>segmentDistance(a,b,o)<o.r
    && !(distance(a,o)<o.r&&distance(b,o)>distance(a,o)&&(b.x-a.x)*(a.x-o.x)+(b.z-a.z)*(a.z-o.z)>=0));
  if(clear(start,goal))return [goal];
  const cell=2, side=Math.floor((MAP_HALF-1)/cell), stride=2*side+1;
  const node=(x,z)=>({x:x*cell,z:z*cell});
  const key=(x,z)=>(x+side)*stride+z+side;
  const queue=[], parents=new Map(), positions=new Map();
  const sx=Math.round(start.x/cell),sz=Math.round(start.z/cell);
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
    const x=sx+dx,z=sz+dz,k=key(x,z),p=node(x,z);
    if(Math.abs(x)>side||Math.abs(z)>side||!clear(start,p))continue;
    queue.push([x,z]);positions.set(k,p);parents.set(k,null);
  }
  for(let i=0;i<queue.length;i++){
    const [x,z]=queue[i],k=key(x,z),p=positions.get(k);
    if(distance(p,goal)<=reach || distance(p,goal)<8&&clear(p,goal)){
      const path=distance(p,goal)<=reach?[]:[goal];
      for(let at=k;at!==null;at=parents.get(at))path.unshift(positions.get(at));
      while(path.length>1&&clear(start,path[1]))path.shift();
      return path;
    }
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const a=x+dx,b=z+dz,n=key(a,b),next=node(a,b);
      if(Math.abs(a)>side||Math.abs(b)>side||parents.has(n)||!clear(p,next))continue;
      queue.push([a,b]);parents.set(n,k);positions.set(n,next);
    }
  }
  return null;
}
