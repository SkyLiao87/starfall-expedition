import {frameRegister} from './assets/fleet/register.mjs?v=weissritter-tip-pitch-9';

const designs = {
 lancer: {
  name:'LANCER',chinese:'破晓强袭',role:'AR-01 / ASSAULT',rim:'#83bcff',
  intro:'蓝白双肩推进翼，右手持脉冲长枪。',rig:'脉冲长枪',action:'举枪压射',backpack:'背脊两侧各装上、下两个喷口。上喷口近乎水平，下喷口向后下方倾斜。',
  chest:'蓝肩盖的白色前片向下翻折，在肩轴前留出缺口。胸侧两片浅甲斜扣住散热窗。',weapon:'脉冲长枪从掌侧斜向前下方。三片浅色检修盖错开扣入深色骨架，青色光窗夹在护唇之间。',
  knee:'双推杆露在叉架前方。缸壁上的细纹顺着行程延伸，银灰锁紧环沿外唇擦亮。护胫检修槽的外角有几处细小漆口。',kneeYaw:-1.94
 },
 bulwark: {
  name:'BULWARK',chinese:'山岳重装',role:'HV-02 / HEAVY GUARD',rim:'#d7b980',
  intro:'双肩弹舱居高，塔盾和重刃分置两臂。',rig:'塔盾与弹舱',action:'架盾压进',backpack:'砂色肩舱下方，两对带铜色内圈的喷口固定在背架上。',
  chest:'浅灰肩片包到砂金色肩壳前侧，后半段留出独立舱盖。胸前的折边围住内凹的散热叶片。',weapon:'左臂托住长塔盾，盾背悬架与前臂相连。双肩弹舱各有六个筒口。',
  knee:'两根软管绕过膝轴下方的斜缸。黄铜锁紧环外缘有断续的擦痕，护膝折角的碎漆沿折线逐渐变稀。',kneeYaw:-1.99
 },
 wisp: {
  name:'WISP',chinese:'夜莺游击',role:'FL-03 / SKIRMISHER',rim:'#c6a3db',
  intro:'双角向后掠过面甲，三对浮炮从紫灰机身两侧展开。',rig:'分裂浮炮',action:'展开浮炮',
  chest:'肩盖绕过轴圈上沿，前侧短甲沿轴圈外侧落下。胸甲在菱形核心两侧逐片搭向腰节。',weapon:'上中两层向上折，下层向下折。选中一层可拆看外侧轴销、折边盖板和侧光槽。',
  backpack:'中央检修槽夹在上下脊板之间。两侧各有三个支座，分别接到三层浮炮的折臂。'
 },
 seraph: {
  name:'SERAPH',chinese:'白翼支援',role:'SP-04 / FIELD SUPPORT',rim:'#9fd6ba',
  intro:'象牙色甲壳围住翠色核心，双弧臂在头顶相对。',rig:'弧形电弧架',action:'引导电弧',
  chest:'圆肩的检修盖顺着肩罩曲面扣合。胸前护杯分上下两片，中央绿芯嵌在黄铜护圈内。',weapon:'弧臂向背后回卷。可拆盖板盖住双轨，铜夹、回路线和伸缩撑杆可从侧后观察。',
  backpack:'两侧弧臂通过斜撑接回独立背架。中央检修板两侧是冷却舱、回路和矢量喷口。'
 },
 weissritter: {
  name:'WEISSRITTER',chinese:'纯白骑士',role:'REIN / LONG-RANGE FIRE',rim:'#c4ceff',
  intro:'四翼由各自的铰座承力，右手长枪随腕座抬起。',rig:'奥克斯坦长枪',action:'长枪校准',
  chest:'白色胸甲连续弯向侧肋，蓝色下层扣住核心座。上肩甲留出供肩轴转动的开口。',
  weapon:'接收机下方露出绿色冷却管，锁环把它接到前护套。枪口可以看见内外两层。',
  backpack:'内侧铰架接两对翼根，四组喷口各有独立内衬与冷却回路。',
  wingCopy:'蓝色前缘主梁撑住白色翼面。侧面可见上下翼向后掠，也能看清四个轴座的深度。'
 },
 breaker: {
  name:'BREAKER',chinese:'断轨破阵型',role:'RF-06 / FREIGHT BREACH',rim:'#dd8d78',
  intro:'赤褐货港装甲配短刃与推盾，重心落在宽足底盘上。',rig:'前臂推盾',action:'举盾短推',
  chest:'氧化红胸甲围住承载架，黄铜拉环分别扣在两侧。髋部格栅下方能看到传动杆。',weapon:'三道弧面盾梁分开铆接，盾背的两支减震推杆连接左臂。右手握住破阵短刃。',
  backpack:'双动力舱夹住一条中央闭锁梁。转到背面能看到散热栅、回油软管与喷口。'
 },
 refractor: {
  name:'REFRACTOR',chinese:'折光狙击型',role:'PR-07 / PRISM MARKSMAN',rim:'#8ddcca',
  intro:'薄荷色棱晶插入石墨骨架，长枪沿机体右侧垂下。',rig:'折光长枪',action:'贯穿瞄准',
  chest:'银灰上胸甲、第二道折片和绿晶下缘逐层收成 V 形。放大能看到折缝、检修螺钉与肩轴下的散热肋。',weapon:'三枚聚焦晶舱夹在隔热座和外导轨之间，枪口透镜凹在车削护环内。',
  backpack:'长晶翼向后掠，短晶翼和贴近背架的导流片各有自己的转轴。'
 },
 research: {
  name:'ARK AX-08',chinese:'方舟实验机',role:'AX-08 / MODULAR FRAME',rim:'#86cecb',
  intro:'研究院标准装配。快拆肩座、双目传感器与模块步枪共用承力骨架。',rig:'模块步枪',action:'步枪校准',
  chest:'两段马蹄形胸架围住内凹核心。肩上的圆形快拆座和腰部双侧压杆可近看。',weapon:'标准步枪的接收机护片、冷却槽和内凹枪口分别安装。旋转背面可看模块的卡扣、回路和状态灯。',
  backpack:'两侧模块舱沿中央导轨安装，青色状态窗位于快拆扣之间。'
 }
};

const originalSheets=new Set(['lancer','bulwark','weissritter']);
export const fleet={};
for(const [i,[id,design]] of Object.entries(designs).entries()){
 const dir='assets/fleet/'+id, registration=frameRegister[id];
 fleet[id]={...design,...registration,number:String(i+4).padStart(2,'0'),crop:'',backLight:design.rim,
  model:dir+'/showroom.glb',reference:dir+'/portrait.webp',partsPath:dir+'/part-views/',
  turnaround:originalSheets.has(id)?'assets/design-v3/'+id+'-turnaround.png':dir+'/design.webp',
  motions:[['Standby','整备站姿'],['Flight','飞行姿态'],['Action',design.action],['Service','关节检修']]};
}

export function fleetDetails(exhibit){
 const labels={
  full:['完整机体',exhibit.intro],head:['头盔与颈座','从侧面观察颊甲的回折、下颌与颈部支架的搭接。'],
  chest:['肩甲与胸腔',exhibit.chest],waist:['腰节与髋架','两侧护片从腰带向大腿上端搭下，内侧可见髋轴和斜向撑杆。'],
  forearm:['前臂与机械手','腕口下方分出掌甲、拇指和四根带关节的手指。'],
  knee:exhibit.knee?['膝轴与液压管路',exhibit.knee]:['膝轴、护胫与脚掌','膝罩位于驱动轴前方，护胫在踝轴上方收窄，脚掌底面是分段鞋底。'],
  launcher:[exhibit.rig,exhibit.weapon],backpack:['背部动力与散热',exhibit.backpack||'背部承力座下方有独立动力舱、散热格栅和带导流叶片的喷口。'],
  ...(exhibit.wingCopy?{wings:['四翼与独立翼根',exhibit.wingCopy]}:{})
 };
 return Object.fromEntries(Object.entries(labels).map(([id,[title,copy]])=>{
  const {target,size:[x,y,z]}=exhibit.focus[id];
  if(id==='knee'&&exhibit.knee){
   const radius=y*2.02;
   return [id,{title,copy,target,radius,fitRadius:radius,fitWidth:y*.61,theta:exhibit.kneeYaw,phi:1.45}];
  }
  const radius=id==='full'?Math.max(y*1.84,10):Math.max(2.3,y*1.95,x*1.38,z*1.6);
  const theta=id==='backpack'?Math.PI-.38:id==='wings'?2.66:id==='launcher'&&target[0]<-.5?-.55:id==='full'?exhibit.yaw*Math.PI/180:.54;
  return [id,{title,copy,target,radius,theta,phi:1.49}];
 }));
}
