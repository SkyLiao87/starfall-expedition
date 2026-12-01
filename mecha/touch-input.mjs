export function bindStick(stick,onMove){
 let pointer=null;
 let centerX=0,centerY=0,travel=1;
 const thumb=stick.firstElementChild;
 function reset(){const id=pointer;pointer=null;delete stick.dataset.active;thumb.style.transform='';onMove({x:0,z:0});if(id!==null&&stick.hasPointerCapture(id))stick.releasePointerCapture(id);}
 function move(e){
  const dx=e.clientX-centerX,dz=e.clientY-centerY;
  const length=Math.hypot(dx,dz),amount=Math.max(0,Math.min(1,(length/travel-.08)/.92));
  onMove({x:length?dx/length*amount:0,z:length?dz/length*amount:0});
  const scale=Math.min(1,travel/(length||1));thumb.style.transform=`translate(${dx*scale}px,${dz*scale}px)`;
 }
 stick.addEventListener('pointerdown',e=>{
  if(pointer!==null||e.button>0)return;
  const r=stick.getBoundingClientRect();
  centerX=r.left+r.width/2;centerY=r.top+r.height/2;
  travel=Math.max(1,(r.width-thumb.offsetWidth)/2);
  e.preventDefault();pointer=e.pointerId;stick.dataset.active='true';stick.setPointerCapture(pointer);move(e);
 });
 stick.addEventListener('pointermove',e=>{if(e.pointerId===pointer)move(e);});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,e=>{if(e.pointerId===pointer)reset();});
 return reset;
}

const quickActions=new Set(['dash','jump','ground','frame-skill','ultimate']);
export const TOUCH_DRAG_DISTANCE=10;
export const isDirectPointer=e=>e.pointerType==='touch'||e.pointerType==='pen';

export function bindQuickActions(root,action){
 const tappedAt=new WeakMap();
 const presses=new Map();
 root.addEventListener('pointerdown',e=>{
  const button=e.target.closest('button');
  if(!isDirectPointer(e)||e.button!==0||!quickActions.has(button?.dataset.action)||button.disabled)return;
  e.preventDefault();
  tappedAt.set(button,e.timeStamp);
  presses.set(e.pointerId,{button,x:e.clientX,y:e.clientY,at:e.timeStamp,moved:false});
  button.setPointerCapture(e.pointerId);
 });
 root.addEventListener('pointermove',e=>{
  const press=presses.get(e.pointerId);
  if(!press||press.moved)return;
  const beyondTap=sample=>Math.hypot(sample.clientX-press.x,sample.clientY-press.y)>TOUCH_DRAG_DISTANCE;
  press.moved=beyondTap(e)||(e.getCoalescedEvents?.()??[]).some(beyondTap);
 });
 root.addEventListener('pointerup',e=>{
  const press=presses.get(e.pointerId);
  if(!press)return;
  presses.delete(e.pointerId);
  tappedAt.set(press.button,e.timeStamp);
  if(press.moved||press.button.disabled||Math.hypot(e.clientX-press.x,e.clientY-press.y)>TOUCH_DRAG_DISTANCE)return;
  if(root.ownerDocument.elementFromPoint(e.clientX,e.clientY)?.closest('button')!==press.button)return;
  const name=press.button.dataset.action;
  if(name==='frame-skill'||name==='ultimate'){
   // A thumb can finish tapping the skill while another finger still holds dodge.
   const heldDash=[...presses.values()].find(other=>other.at<=press.at&&!other.moved&&!other.button.disabled&&other.button.dataset.action==='dash');
   if(heldDash){(heldDash.followUps??=new Map()).set(name,e.timeStamp);return;}
  }
  if(action(name,true)&&press.followUps){
   for(const [skill,at] of press.followUps){if(e.timeStamp-at<=300)action(skill,true);}
  }
 });
 for(const type of ['pointercancel','lostpointercapture'])root.addEventListener(type,e=>presses.delete(e.pointerId));
 root.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!quickActions.has(button?.dataset.action))return;
  e.stopImmediatePropagation();
  const compatibilityClick=!e.pointerType&&e.detail>0&&e.timeStamp-(tappedAt.get(button)??-Infinity)<900;
  if(!button.disabled&&!compatibilityClick&&!isDirectPointer(e))action(button.dataset.action);
 },true);
 return ()=>{
  for(const [id,{button}] of presses){if(button.hasPointerCapture(id))button.releasePointerCapture(id);}
  presses.clear();
 };
}
