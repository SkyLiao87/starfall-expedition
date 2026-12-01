import * as THREE from './vendor/three.module.js';
import {RoomEnvironment} from './vendor/RoomEnvironment.js';
import {loadModel} from './model-loader.mjs';
import {fleet,fleetDetails} from './fleet-gallery.mjs?v=weissritter-tip-pitch-9';
import {applyDocumentLanguage,localizeTree,setMarkup,t} from './language.mjs?v=1';

applyDocumentLanguage();
localizeTree(document.body);


const $=id=>document.getElementById(id),stage=$('stage'),canvas=$('model');
const params=new URLSearchParams(location.search),chosen=params.get('frame');
const isFleet=Object.hasOwn(fleet,chosen),exhibitId=isFleet||['arc','kestrel'].includes(chosen)?chosen:'bastion';
const knightWorkshop=exhibitId==='weissritter';
const moduleStudy=exhibitId==='kestrel'&&params.get('module')==='head-neck';
const collection={
 ...fleet,
 bastion:{revision:'bastion-armor-76dfd3a7c8',name:'BASTION',chinese:'重装堡垒',number:'01',role:'HEAVY ARTILLERY',intro:'以厚重装甲承受冲击，<br>用双肩弹舱展开火力。',model:'assets/bastion/bastion-joint-fit.glb',turnaround:'assets/bastion/turnaround.png',crop:'',rim:'#c79356',backLight:'#f6b66e',motions:[['Standby','整备站姿'],['Artillery','炮击架势'],['Salvo','后坐联动'],['Service','关节展开']]},
 arc:{revision:'arc-underlip-bdaecb4093',name:'ARC',chinese:'弧光巡游',number:'02',role:'CRESCENT FRAME',intro:'弧翼承接机动姿态，<br>层叠装甲包覆修长骨架。',model:'assets/arc/arc-joint-fit.glb',turnaround:'assets/arc/turnaround.png',crop:'translateX(-33.333333%)',rim:'#77c6b8',backLight:'#9de8d0',motions:[['Standby','整备站姿'],['Flight','机动悬停'],['Pulse','脉冲射击'],['Service','弧翼展开']]},
 kestrel:{revision:'kestrel-armor-17b12ac97b',name:'KESTREL',chinese:'苍隼',number:'03',role:'FOUR-WING PRECISION',intro:'四翼从背部独立展开，<br>长枪与修长骨架构成锋利轮廓。',model:'assets/kestrel/kestrel-showroom.glb',turnaround:'assets/kestrel/turnaround.png',crop:'translateX(-66.6666667%)',rim:'#c7ac73',backLight:'#e2cda1',motions:[['Standby','整备站姿'],['Flight','四翼悬停'],['Aim','持枪瞄准'],['Service','四翼展开']]},
};
if(moduleStudy)Object.assign(collection.kestrel,{revision:'upper-8',chinese:'苍隼 · 头颈结构',role:'HEAD / NECK / COLLAR',intro:'楔形眉甲与内凹目镜，<br>短颈支架嵌入锁骨装甲。',model:'assets/kestrel/upper-body-v8.glb',reference:'assets/kestrel/design-parts/head-neck-assembled-v1.png',turnaround:'assets/kestrel/design-parts/helmet-views-v1.png',assembly:'assets/kestrel/design-parts/neck-collar-assembly-v1.png',crop:'',motions:[['Standby','整体装配'],['Separate','分件展开'],['HeadOnly','头盔单件'],['NeckOnly','颈部单件']]});
const exhibit=collection[exhibitId],embedded=window.parent!==window&&params.has('embedded');
document.body.dataset.frame=exhibitId;document.title=t(exhibit.name+' · 方舟机甲典藏');
if(moduleStudy)document.body.dataset.module='head-neck';
if(isFleet){document.body.dataset.fleet='';document.body.style.setProperty('--accent',exhibit.rim);}
document.querySelector('h1').textContent=t(exhibit.name);document.querySelector('.identity h2').textContent=t(exhibit.chinese);
document.querySelector('.eyebrow').textContent=t(exhibit.role);setMarkup(document.querySelector('.intro'),exhibit.intro);
document.querySelector('.wordmark small').textContent=t('MECHANICAL COLLECTION / '+exhibit.number);
const portrait=document.querySelector('.reference-card img');portrait.style.transform=exhibit.crop;portrait.alt=t(exhibit.name+' 原始机甲立绘');
if(moduleStudy){portrait.src=exhibit.reference;portrait.alt=t('KESTREL 头颈与肩胸局部设计');setMarkup(document.querySelector('.reference-label'),'局部设计图 <b>↗</b>');$('reference-image').src=exhibit.reference;document.querySelector('[data-reference="original"]').textContent=t('组合近景');document.querySelector('[data-reference="turnaround"]').textContent=t('头盔三视图');const b=document.createElement('button');b.dataset.reference='assembly';b.textContent=t('结构分解');b.setAttribute('aria-pressed','false');document.querySelector('#reference nav').append(b);$('reset').textContent=t('整体复位');if(!embedded){$('return').href='?frame=kestrel';$('return').textContent=t('整机陈列 ↗');}}
if(isFleet){
 portrait.src=exhibit.reference;portrait.alt=t(exhibit.chinese+' 机体立绘');$('reference-image').src=exhibit.reference;
 document.querySelector('[data-reference="original"]').textContent=t('机体立绘');
 document.querySelector('[data-reference="turnaround"]').textContent=t('整机四面设定');
 const pieces=document.querySelector('[data-reference="pieces"]'),study=document.createElement('button');
 study.dataset.reference='studies';study.textContent=t(knightWorkshop?'独立分件设定':'分件立绘');study.setAttribute('aria-pressed','false');
 pieces.before(study);pieces.textContent=t('分件实物');
}
if(exhibitId==='kestrel'&&!moduleStudy){const link=document.createElement('a');link.className='module-link';link.href='?frame=kestrel&module=head-neck'+(params.has('embedded')?'&embedded=1':'');link.textContent=t('头颈与肩胸结构 ↗');document.querySelector('.intro').after(link);}
document.querySelector('.dialog-head small').textContent=t(exhibit.name+' / DESIGN ARCHIVE');
$('reference-image').style.transform=exhibit.crop;$('reference-image').alt=t(exhibit.name+(moduleStudy?' 头颈局部设计图':isFleet?' 机体立绘':' 原始立绘'));
$('stage').setAttribute('aria-label',t(exhibit.name+' 三维展示区域'));canvas.setAttribute('aria-label',t(exhibit.name+' 三维机甲：拖动旋转，滚轮或双指缩放，方向键旋转'));
const exhibitLinks=document.querySelectorAll('[data-exhibit]');
const galleryEdition=params.get('edition')||new URL(document.querySelector('script[src*="bastion."]').src).searchParams.get('v');
const picker=$('collection-select');
for(const [label,ids] of [['初代机体',['lancer','bulwark','wisp','seraph','weissritter']],['工坊与研究院',['breaker','refractor','research']],['炮击编队',['bastion','arc','kestrel']]]){
 const group=document.createElement('optgroup');group.label=t(label);
 for(const id of ids)group.append(new Option(t(collection[id].chinese),id));
 picker.append(group);
}
picker.value=exhibitId;
let linkedView='';
function exhibitHref(id,view){
 const nextView=view==='illustration'&&id!=='arc'&&!Object.hasOwn(fleet,id)?'quarter-right':view;
 return '?frame='+id+(params.has('embedded')?'&embedded=1':'')+(nextView?'&view='+nextView:'')+(galleryEdition?'&edition='+encodeURIComponent(galleryEdition):'');
}
picker.addEventListener('change',()=>{
 const knee=!linkedView&&fleet[picker.value]?.knee&&document.querySelector('[data-part="knee"]').getAttribute('aria-pressed')==='true';
 location.assign(exhibitHref(picker.value,linkedView)+(knee?'&part=knee':''));
});
function linkExhibits(view=''){
 linkedView=view;
 for(const link of exhibitLinks)link.href=exhibitHref(link.dataset.exhibit,view);
}
linkExhibits();
for(const link of exhibitLinks)if(link.dataset.exhibit===exhibitId)link.setAttribute('aria-current','page');
[...document.querySelectorAll('[data-motion]')].forEach((b,i)=>{b.dataset.motion=exhibit.motions[i][0];b.textContent=t(exhibit.motions[i][1]);});
if(exhibitId==='wisp'){
 const pose=document.createElement('button');pose.dataset.motion='Portrait';pose.textContent=t('立绘站姿');
 pose.setAttribute('aria-pressed','false');document.querySelector('[data-motion="Standby"]').after(pose);
}
if(!moduleStudy){
 const button=document.createElement('button');button.dataset.motion='Assembly';button.textContent=t('分件展开');
 button.setAttribute('aria-pressed','false');$('rotate').before(button);
}
if(embedded)$('return').hidden=true;
if(embedded)document.querySelector('.wordmark').addEventListener('click',event=>{event.preventDefault();window.parent.postMessage({type:'bastion-close'},location.origin);});
const detail={
 full:{title:'完整机体',copy:'厚重的折面装甲包住承力框架，双肩弹舱由独立挂架托起。',target:[0,4.15,0],radius:15.4,theta:-.60,phi:1.46},
 head:{title:'头盔与短颈支架',copy:'琥珀目镜在颊甲内侧向后折回。整备时从侧面观察，肩部弹舱抬起，露出光窗和下方的颈架。',target:[0,6.77,.23],radius:3.55,theta:-.57,phi:1.44},
 chest:{title:'胸甲与肩轴',copy:'中央胸甲和内藏的下压桥分层，橙色锁架跟随胸甲折面。肩罩的前盖、侧壳与后盖围住转轴。',target:[0,5.77,.34],radius:6.0,theta:-.54,phi:1.48},
 waist:{title:'腰节与髋部裙甲',copy:'腹部叠片下露出短腰轴。中间的胯甲与左右裙甲各自覆盖髋座，液压撑杆沿外侧连接。',target:[0,4.38,.29],radius:4.6,theta:-.56,phi:1.48},
 launcher:{title:'双肩四联装弹舱',copy:'每侧四个独立深腔与外罩分件。橙色侧护甲、尾部散热和挂架轴承随弹舱一同俯仰。',target:[1.53,7.33,.1],radius:5.1,theta:.41,phi:1.22},
 forearm:{title:'前臂与机械手',copy:'前臂外侧是加厚护盖，收窄的腕口接到独立机械手。转到侧面可以看到手指怎样从掌甲下方弯回。',target:[1.98,3.98,.28],radius:4.7,theta:.57,phi:1.42},
 knee:{title:'膝关节与重装护胫',copy:'折面膝甲包住承力轴的前侧。小腿甲在踝部收口，厚脚背下方是分段前掌。',target:[1.02,1.75,.30],radius:5.9,theta:.72,phi:1.41},
 backpack:{title:'背部动力与散热',copy:'双肩弹舱由背部承力架支撑。两侧舱盖夹住散热栅，双喷口内部有导流叶片和内衬。',target:[0,5.72,-1.03],radius:5.8,theta:Math.PI-.36,phi:1.39},
};
if(exhibitId==='arc')Object.assign(detail,{
 full:{title:'完整机体',copy:'双侧弧翼连接背部承力架。修长的腿架、五舱前臂和层叠胸甲沿关节收窄。',target:[0,4.74,0],radius:17.2,theta:-.60,phi:1.47},
 head:{title:'分层头盔与曲面光学仓',copy:'青色目镜嵌在盔檐下，两端收进颊甲。转到侧面能看清颞部轴环、颌部连杆和耳后的天线。',target:[0,7.72,.10],radius:3.55,theta:-.53,phi:1.45},
 chest:{title:'胸甲与分片肩罩',copy:'浅绿下甲从胸前渐渐弯向肩侧，凹槽落在回折面上。肩甲内沿贴着轴圈下缘收回，露出一弯金属边。',target:[0,6.56,.26],radius:5.48,theta:-.58,phi:1.45},
 waist:{title:'腰节与髋架',copy:'腰部两支液压杆连到髋架。中央胯甲固定，两侧长裙甲随大腿摆动。',target:[0,5.30,.16],radius:4.55,theta:-.57,phi:1.46},
 launcher:{title:'分段弧翼与翼根转轴',copy:'弧翼前后都有独立盖板。内侧露出驱动轨，根部折面护甲内是轴承、斜撑与伸缩杆。',target:[1.62,8.01,-.96],radius:6.1,theta:.32,phi:1.39},
 forearm:{title:'前臂五舱与机械手',copy:'五个单元各有内凹安装座和铜色锁环。从腕口向下的护甲遮盖外侧导轨，机械手从内侧露出。',target:[2.00,4.31,.21],radius:5.16,theta:.45,phi:1.46},
 knee:{title:'浮动膝甲与修长腿架',copy:'护膝通过侧面的支架接到膝轴。屈膝时，护胫上沿从轴环后方让开，脚背与足尖可以分别活动。',target:[.98,2.20,.18],radius:6.75,theta:.73,phi:1.45},
 backpack:{title:'双喷口与弧翼承力架',copy:'背部横轴与斜撑连接双侧翼根，独立液压杆随姿态伸缩。双喷口有内凹涡轮、环形护圈与散热栅。',target:[0,6.57,-.86],radius:5.5,theta:Math.PI-.42,phi:1.40},
});
if(!moduleStudy){
 const waist=document.createElement('button');waist.dataset.part='waist';waist.textContent=t('腰胯');
 document.querySelector('[data-part="chest"]').after(waist);
 document.querySelector('[data-part="chest"]').textContent=t('肩胸');
 document.querySelector('[data-part="knee"]').textContent=t('腿脚');
 document.querySelector('[data-part="forearm"]').hidden=false;
}
if(exhibitId==='arc')document.querySelector('[data-part="launcher"]').textContent=t('弧翼');
if(exhibitId==='kestrel'){
 Object.assign(detail,{
  full:{title:'完整机体',copy:'石墨灰装甲沿胸腰与四肢分层装配，淡金嵌件勾勒承力结构。四片背翼各有转轴与液压支撑，右手持有单手精密长枪。',target:[0,4.54,0],radius:18.6,theta:-.59,phi:1.49},
  head:{title:'狭长头盔与双目光学仓',copy:'两道琥珀色目镜分列眉甲之下，顶脊、颊部护板与颌甲分别装配。颞部轴承、锁紧环与细长通信翼保持独立厚度。',target:[0,7.53,.10],radius:3.75,theta:-.56,phi:1.47},
  chest:{title:'肩罩、胸架与胸骨',copy:'斜折肩罩从上方包住肩轴。左右斜胸甲在金色胸骨会合，下胸甲片从肩轴向内搭接。',target:[0,6.46,.21],radius:5.95,theta:-.61,phi:1.44},
  waist:{title:'腰椎与髋部裙甲',copy:'三段腰甲向下收窄，两侧斜撑接入髋架。弧形罩甲包住髋轴上沿，轴环和裙甲销轴留在罩甲下方。',target:[0,5.49,.16],radius:4.75,theta:-.58,phi:1.46},
  launcher:{title:'四翼与独立翼根',copy:'上翼以金色端帽收边，下翼沿斜向逐段收尖。四片翼各有承力梁、检修盖、转轴和随动液压杆。',target:[.48,6.78,-.81],radius:11.0,theta:2.83,phi:1.43},
  forearm:{title:'长枪护套与发光芯',copy:'右掌握住独立握把。接收座、护套和深腔枪口逐段装配，发光芯嵌在外侧开窗内。',target:[-2.26,3.37,1.18],radius:7.6,theta:-1.24,phi:1.44},
  knee:{title:'膝罩、护胫与脚掌',copy:'金色膝罩包住深色护芯，外侧可见独立的膝轴。小腿外甲从上段向脚踝收细，在踝轴上方分成两叉。',target:[-1.05,2.41,.15],radius:7.2,theta:-.76,phi:1.46},
  backpack:{title:'动力背架与深腔双喷口',copy:'中央承力脊两侧各有一组动力舱。斜折舱盖下露出散热栅，喷口的护圈、叶片和内凹核心逐层装配。',target:[0,6.2,-.8],radius:5.4,theta:Math.PI+.4,phi:1.38},
 });
 document.querySelector('[data-part="chest"]').textContent=t('肩胸');
 document.querySelector('[data-part="launcher"]').textContent=t('四翼');
 if(!moduleStudy){
  detail.hand={title:'前臂与机械手',copy:'弧形掌甲从腕口向指根收形，侧缘另有护片。掌侧的独立轴座支撑拇指。',target:[1.68,4.24,.23],radius:3.60,theta:.54,phi:1.43};
  const fingers=document.createElement('button');fingers.dataset.part='hand';fingers.textContent=t('手部');
  document.querySelector('[data-part="forearm"]').after(fingers);
  document.querySelector('[data-part="knee"]').textContent=t('腿脚');
 }
 const gunButton=document.querySelector('[data-part="forearm"]');gunButton.hidden=false;gunButton.textContent=t('长枪');
}
if(moduleStudy){
 Object.assign(detail,{
  full:{title:'头颈与肩胸装配',copy:'前伸额眉与收尖面罩围住内凹光学仓。短颈支架嵌入锁骨甲之间，定位轴座承接头盔与胸部框架。',target:[0,1.82,0],radius:7.5,theta:-.62,phi:1.37},
  head:{title:'楔形头盔与颊甲',copy:'眼槽下方的斜唇、颊盖与下颌折片逐层搭接。太阳穴处保留凹入式传感器，后颌护片扣到短颈接座。',target:[0,2.73,.10],radius:3.7,theta:-.58,phi:1.38},
  launcher:{title:'短颈支架与连接座',copy:'上安装板连接头盔底部，俯仰轴承与斜向执行器支撑颈架。后侧编织管线收进颈窝，下定位轴套嵌入胸部接收座。',target:[0,1.67,-.05],radius:2.65,theta:-.58,phi:1.25},
  chest:{title:'肩轴与胸甲叠层',copy:'肩罩的上下折面与后回甲围住肩轴。下胸三片护甲逐级向内搭接，铜色压条留在主胸甲下方。',target:[0,1.13,.14],radius:5.45,theta:-.65,phi:1.28},
 });
 for(const b of document.querySelectorAll('[data-part]'))b.hidden=!['head','launcher','chest'].includes(b.dataset.part);
 document.querySelector('[data-part="launcher"]').textContent=t('颈架');document.querySelector('[data-part="chest"]').textContent=t('锁骨胸甲');
 document.querySelector('.motion-controls>span').textContent=t('部件装配');
 const b=document.createElement('button');b.id='surface';b.textContent=t('灰模对照');b.setAttribute('aria-pressed','false');document.querySelector('.motion-controls').append(b);
}
if(isFleet){
 Object.assign(detail,fleetDetails(exhibit));
 document.querySelector('[data-part="launcher"]').textContent=t(exhibit.rig);
 if(exhibit.knee)document.querySelector('[data-part="knee"]').textContent=t('膝轴');
}
if(exhibitId==='weissritter'){
 const wing=document.createElement('button');
 wing.dataset.part='wings';wing.textContent=t('四翼');
 document.querySelector('[data-part="backpack"]').after(wing);
 document.querySelector('[data-part="head"]').textContent=t('头颈');
 document.querySelector('[data-part="knee"]').textContent=t('膝踝');
 Object.assign(detail.knee,{title:'膝轴、管路与踝座',
  copy:'环形轴承、护胫和两路金色回油管分开装配。转到侧面可看到小腿后侧的双段推杆。',
  target:[.79,1.70,.03],radius:4.0,fitRadius:4.0,fitWidth:.92,theta:.86});
}
if(exhibitId==='wisp'){
 Object.assign(detail.head,{copy:'下颌后缘沿轴圈让开，黄铜杆经银色接头接入颈座。转到侧面可以看清三者的搭接。',
  target:[.065,7.24,.13],radius:2.55,fitRadius:2.55,fitWidth:.72});
 document.querySelector('[data-part="head"]').textContent=t('头颈');
 detail.waist.copy='前侧盖板搭在大腿护片上方，只露出一段缸筒。转到背面可见中央脊板和两侧的回弹缸。';
 detail.backpack.title='浮炮背架';
 document.querySelector('[data-part="backpack"]').textContent=t('背架');
 Object.assign(detail.forearm,{copy:'两段前臂护甲沿斜缝相接，腕口下露出窄环和分开的指根。选择「关节检修」可看腕部转动。',
  target:[.99,4.87,.12],radius:3.6,fitRadius:3.6,fitWidth:.76});
 document.querySelector('[data-part="forearm"]').hidden=false;
 detail.knee={title:'膝轴与护膝',copy:'前后的两片护膝错开，侧面露出轴圈，背面可以看到推杆和叉座。',
  target:[.388,3.29,.18],radius:2.75,fitRadius:2.75,fitWidth:.72,theta:.454,phi:1.516};
 const knee=document.querySelector('[data-part="knee"]');knee.textContent=t('膝部');
 detail.ankle={title:'踝轴与护胫',copy:'护甲围住防尘套，侧面的轴圈随脚掌转动。',
  target:[.35,1.02,.08],radius:2.62,fitRadius:2.62,fitWidth:.74,theta:.454,phi:1.516};
 const ankle=document.createElement('button');ankle.dataset.part='ankle';ankle.textContent=t('踝部');
 knee.after(ankle);
}
const individualParts=[
 ['01-head','头盔'],['02-neck','颈座'],['03-chest','胸甲'],['04-shoulder','肩甲'],
 ['05-upperarm','上臂'],['06-forearm','前臂'],['07-hand','机械手'],['08-waist','腰节'],
 ['09-pelvis','胯部'],['10-thigh','大腿'],['11-knee','膝部'],['12-shin','小腿'],
 ['13-foot','脚部'],['14-rig',knightWorkshop?'四翼与翼铰':isFleet?'背架与专属武装':exhibitId==='arc'?'弧翼':'四联装弹舱'],
 ...(knightWorkshop?[['15-pack','动力背架'],['16-rifle','专属长枪']]:[]),
];
const partStudio=isFleet||exhibitId==='arc'||exhibitId==='bastion';
const pairedWorkshop=exhibitId==='lancer'||exhibitId==='bulwark';
const detachedStudio=knightWorkshop||pairedWorkshop||['wisp','seraph','refractor','breaker','research'].includes(exhibitId);
const equipmentUnits=exhibitId==='wisp'?[
 ['pack','浮炮背架','14-rig'],
 ['upper-drone','左上浮炮','14-rig','14-rig'],
 ['middle-drone','左中浮炮','14-rig','14-rig'],
 ['lower-drone','左下浮炮','14-rig','14-rig'],
]:pairedWorkshop?[
 ['weapon',exhibitId==='lancer'?'脉冲长枪':'动力重剑','14-rig'],
 ...(exhibitId==='lancer'?[
  ['receiver','枪身检修段','14-rig','14-rig'],
  ['furniture','握把与枪托','14-rig','14-rig'],
  ['grip','指槽握把','14-rig','14-rig'],
  ['butt','枪托末端','14-rig','14-rig'],
 ]:[
  ['mounted-harness','左颈线束（在位）','02-neck','02-neck'],
  ['harness','左颈线束（拆下）','02-neck','02-neck'],
  ['clip','线束管夹','02-neck','02-neck'],
  ['plug','颈侧插头与插座','02-neck','02-neck'],
 ]),
 ['pack','推进背架',exhibitId==='lancer'?'15-pack':null],
 ['rig',exhibitId==='lancer'?'推进翼':'肩部弹舱',exhibitId==='lancer'?'16-stabilizer':'16-battery'],
 ...(exhibitId==='bulwark'?[['shield','塔盾','15-shield']]:[])
]:exhibitId==='seraph'?[
 ['rig.L','左弧臂','14-rig'],
 ['rig.R','右弧臂','14-rig'],
 ['pack','支援背架','14-rig'],
]:exhibitId==='refractor'?[
 ['weapon','折光长枪','14-rig'],
 ['shield','前臂晶盾','14-rig'],
 ['rig.L','左主晶翼','14-rig'],
 ['wingLow.L','左短晶翼','14-rig'],
 ['pod.L','后掠导流翼','14-rig'],
 ['pack','聚焦背架','14-rig'],
]:exhibitId==='breaker'?[
 ['shield','三梁曲面推盾','14-rig'],
 ['weapon','破阵短刃','14-rig'],
 ['pack','双舱动力背架','14-rig'],
]:exhibitId==='research'?[
 ['weapon','模块步枪','14-rig'],
 ['pack','模块背架','14-rig'],
]:[];
const footParts=exhibitId==='wisp'?[
 ['forefoot','前掌','forefoot','13-foot',[0,-.07,.38]],
 ['instep','脚背','instep','13-foot',[0,.28,0]],
 ['heel','后跟','heel','13-foot',[0,-.04,-.34]],
]:[];
const benchUnits=[...equipmentUnits,...footParts];
const drawingParts=[...individualParts,...footParts];
const bilateral=new Set(['04-shoulder','05-upperarm','06-forearm','07-hand','10-thigh','11-knee','12-shin','13-foot','14-rig']);
if(isFleet)bilateral.delete('14-rig');
if(!moduleStudy){
 document.querySelector('.oblique-views').hidden=false;
 document.querySelector('[data-view="quarter"]').textContent=t('左斜前');
 document.querySelector('[data-view="quarter-right"]').hidden=false;
}
document.querySelector('[data-view="illustration"]').hidden=!isFleet&&exhibitId!=='arc';
if(partStudio){
 document.querySelector('[data-reference="pieces"]').hidden=false;
 document.querySelector('.reference-label').firstChild.textContent=t('立绘与部件 ');
 for(const [key,label] of drawingParts)$('design-part').add(new Option(t(label),key));
}
let isolated=null;
if(detachedStudio){
 const bench=document.createElement('div');bench.className='component-bench';
 const picker=document.createElement('select');picker.id='bench-part';picker.disabled=true;picker.setAttribute('aria-label',t('拆看机体部件'));
 picker.add(new Option(t('整机 · 拆看部件'),''));
 for(const [key,label] of individualParts)picker.add(new Option(t(label),key));
 if(footParts.length){
  const feet=document.createElement('optgroup');feet.label=t('脚部分件');
  for(const [key,label] of footParts)feet.append(new Option(t(label),key));
  picker.append(feet);
 }
 const gear=document.createElement('optgroup');gear.label=t('独立武装');
 for(const [key,label] of equipmentUnits)gear.append(new Option(t(label),key));
 picker.append(gear);
 const button=document.createElement('button');button.id='bench-spread';button.textContent=t('分开零件');button.hidden=true;button.setAttribute('aria-pressed','false');
 bench.append(picker,button);document.querySelector('.structure').prepend(bench);
 picker.addEventListener('change',()=>picker.value?showSinglePart(picker.value):resetWhole());
 button.addEventListener('click',()=>spreadCastings(!isolated?.userData.spread));
}
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const assemblyFrame=isFleet?{fitRadius:detail.full.radius+7.2,fitWidth:exhibit.focus.full.size[0]*.56+2.25,theta:detail.full.theta,target:[0,detail.full.target[1]+1.75,0],copy:'转动查看头颈、肩胸、腰胯、四肢与专属武装的装配位置。'}:{
 bastion:{fitRadius:22.5,fitWidth:4.82,theta:-.45,target:[0,5.05,0],copy:'双肩弹舱从挂架离座。肩胸、短颈、腰胯和分节靴甲可以分别观察。'},
 arc:{fitRadius:24.4,fitWidth:4.85,theta:-.42,target:[0,5.65,0],copy:'两片弧翼与翼根分开。转动可查看五舱前臂、浮动膝甲和腰部接座。'},
 kestrel:{fitRadius:23.5,fitWidth:4.95,theta:-.30,target:[0,5.65,0],copy:'旋转查看四片翼、动力背架、长枪和四肢各自的装配位置。'},
}[exhibitId];
const fullWidth=isFleet?exhibit.focus.full.size[0]*.57:{bastion:3.38,arc:3.64,kestrel:4.05}[exhibitId];
let renderer,scene,camera,model,mixer,environment,disposed=false,auto=false,action,animations;
const orthographicCamera=new THREE.OrthographicCamera(-1,1,1,-1,.05,100);
const illustrationPose=isFleet?{theta:detail.full.theta,phi:Math.PI/2-.055,radius:detail.full.radius*1.25,targetHeight:detail.full.target[1]}:{theta:THREE.MathUtils.degToRad(-32.73),phi:THREE.MathUtils.degToRad(95.08),radius:16.05,targetHeight:4.65};
const orbitLimit=exhibitId==='arc'?illustrationPose.phi:1.55;
let exactView=null;
function activeCamera(){return exactView&&exactView!=='illustration'?orthographicCamera:camera;}
let sideHeadPose=null;
let assemblyExit=null;
let studyMode='Standby',clay=false;const studyParts=new Map(),originalMaterials=new Map();
const clayMaterial=moduleStudy?new THREE.MeshStandardMaterial({color:'#697477',roughness:.70,metalness:0,vertexColors:true}):null;
let yaw=.62,phi=1.4,radius=15,target=new THREE.Vector3(0,4.1,0),goal={...detail.full},moving=true;
let frame=0,previous=performance.now(),wakeUntil=performance.now()+2000,lastRender=0;
let viewportWidth=0,viewportHeight=0;
const pointers=new Map();let previousPinch=null;
const ray=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3(),spherical=new THREE.Spherical();
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function wake(){wakeUntil=performance.now()+900;if(!frame&&!disposed)frame=requestAnimationFrame(render);}
function resize(){if(!renderer)return;const r=stage.getBoundingClientRect();if(viewportWidth&&(Math.abs(viewportWidth-r.width)>1||Math.abs(viewportHeight-r.height)>1)){for(const id of [...pointers.keys()])if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);pointers.clear();previousPinch=null;}viewportWidth=r.width;viewportHeight=r.height;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();fitFraming();wake();}
function cameraUpdate(dt){
 const t=reduced?1:1-Math.exp(-dt*9);
 yaw+=(goal.theta-yaw)*t;phi+=(goal.phi-phi)*t;radius+=(goal.radius-radius)*t;
 const destination=new THREE.Vector3(...goal.target);
 target.lerp(destination,t);
 moving=Math.abs(yaw-goal.theta)+Math.abs(phi-goal.phi)+Math.abs(radius-goal.radius)+target.distanceTo(destination)>.003;
 if(exactView&&!moving){yaw=goal.theta;phi=goal.phi;radius=goal.radius;target.copy(destination);}
 spherical.set(radius,phi,yaw);camera.position.copy(target).add(ray.setFromSpherical(spherical));camera.lookAt(target);
 if(activeCamera()===orthographicCamera){
  const halfHeight=radius*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  orthographicCamera.left=-halfHeight*camera.aspect;
  orthographicCamera.right=halfHeight*camera.aspect;
  orthographicCamera.top=halfHeight;
  orthographicCamera.bottom=-halfHeight;
  orthographicCamera.position.copy(camera.position);
  orthographicCamera.quaternion.copy(camera.quaternion);
  orthographicCamera.updateProjectionMatrix();
 }
}
function clearExactView(){
 if(exactView&&!moduleStudy)delete goal.fitRadius;
 if(exactView)linkExhibits();
 exactView=null;
 for(const button of document.querySelectorAll('[data-view]'))button.setAttribute('aria-pressed','false');
}
function setFieldOfView(value){
 if(camera&&camera.fov!==value){camera.fov=value;camera.updateProjectionMatrix();}
}
function fitFraming(){
 if(!camera||!goal.fitRadius||!Number.isFinite(camera.aspect)||camera.aspect<=0)return;
 if(isolated?.userData.mountRuns){
  // Fit the actual plug, clip and wire envelopes, without zooming out for
  // the unoccupied corners between the plug and the lower breakout.
  const data=isolated.userData,centre=data.mountBounds.getCenter(new THREE.Vector3());
  const facing=new THREE.Vector3().setFromSphericalCoords(1,goal.phi,goal.theta);
  const right=new THREE.Vector3(Math.cos(goal.theta),0,-Math.sin(goal.theta));
  const up=new THREE.Vector3().crossVectors(facing,right),corner=new THREE.Vector3();
  const halfField=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  goal.radius=data.zoomFloor;
  for(const {min,max} of data.mountRuns){
   for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
    corner.set(x,y,z).sub(centre);
    const depth=corner.dot(facing),extent=Math.max(Math.abs(corner.dot(up)),Math.abs(corner.dot(right))/camera.aspect);
    const distance=1.18*extent/halfField+(exactView==='illustration'?depth:0);
    goal.radius=Math.max(goal.radius,depth+camera.near,distance);
   }
  }
  return;
 }
 if(exactView==='illustration'&&!isolated&&goal.title===detail.full.title&&action?.getClip().name!=='Assembly'){
  // Keep the painting's perspective on narrow displays by widening the lens.
  const vertical=isFleet?exhibit.focus.full.size[1]*.59/illustrationPose.radius:Math.tan(THREE.MathUtils.degToRad(19.25));
  const halfField=Math.max(vertical,fullWidth/(camera.aspect*illustrationPose.radius));
  setFieldOfView(THREE.MathUtils.radToDeg(2*Math.atan(halfField)));
  goal.radius=illustrationPose.radius;
  return;
 }
 const halfWidthPerUnit=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect;
 goal.radius=Math.max(goal.fitRadius,(goal.fitWidth??(moduleStudy?2.65:fullWidth))/halfWidthPerUnit);
 if(exactView==='illustration'&&isolated){
  const {x,y,z}=isolated.userData.size;
  const depth=(x*Math.abs(Math.sin(goal.theta))+z*Math.abs(Math.cos(goal.theta)))*Math.sin(goal.phi)+y*Math.abs(Math.cos(goal.phi));
  goal.radius+=depth*.5;
 }
}
function selectView(view){
 const fitSingle=!!isolated;
 clearExactView();
 setFieldOfView(35);
 exactView=view;
 goal.theta={front:0,quarter:.61,'quarter-right':-.61,illustration:illustrationPose.theta,side:Math.PI/2,back:Math.PI}[view];
 goal.phi=view==='illustration'?illustrationPose.phi:view==='quarter'||view==='quarter-right'?1.46:Math.PI/2;
 if(isolated?.userData.gunCradle&&view==='illustration'){goal.theta=1.04;goal.phi=1.39;}
 if(exhibitId==='wisp'&&view==='illustration'&&isolated){
  const turn={'01-head':19,'02-neck':11,'03-chest':11,'04-shoulder':11,'05-upperarm':11,'06-forearm':11,'07-hand':11};
  goal.theta+=THREE.MathUtils.degToRad(turn[isolated.name]||0);
 }
 if(exhibitId==='bulwark'&&['02-neck','mounted-harness','harness','clip','plug'].includes(isolated?.name)&&view==='illustration'){
  goal.theta=.89;goal.phi=1.37;
 }
 auto=false;$('rotate').setAttribute('aria-pressed','false');
 if(fitSingle){
  const size=isolated.userData.size;
  const sin=Math.abs(Math.sin(goal.theta)),cos=Math.abs(Math.cos(goal.theta));
  const width=size.x*cos+size.z*sin;
  const height=size.y*Math.sin(goal.phi)+(size.x*sin+size.z*cos)*Math.abs(Math.cos(goal.phi));
  goal.fitRadius=Math.max(isolated.userData.zoomFloor,height*.63/Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
  goal.fitWidth=width*.63;
  fitFraming();
 }else if(!isolated&&action?.getClip().name==='Assembly'){
  goal.fitRadius=assemblyFrame.fitRadius;
  fitFraming();
 }else if(!isolated&&!moduleStudy&&goal.title===detail.full.title){
  goal.target=view==='illustration'?[0,illustrationPose.targetHeight+(model?.position.y??0),0]:[...detail.full.target];
  goal.fitRadius=view==='illustration'?illustrationPose.radius:detail.full.radius;
  fitFraming();
 }
 for(const button of document.querySelectorAll('[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===view));
 if(!moduleStudy)linkExhibits(view);
 moving=true;wake();
}
function leaveSinglePart(){
 if(!isolated)return;
 scene.remove(isolated);
 isolated.traverse(node=>{if(node.isMesh)node.geometry.dispose();});
 isolated=null;model.visible=true;
 if(detachedStudio){$('bench-part').value='';$('bench-spread').hidden=true;}
 for(const b of document.querySelectorAll('[data-motion]'))b.setAttribute('aria-pressed',String(b.dataset.motion===action?.getClip().name));
 $('reset').textContent=t('全身复位');
}
function fabricationMeshes(node,group,key,equipment){
 const source=node.geometry,indices=source.index.array;
 const gear=equipment?.[0];
 const mount=group.userData.mountBounds;
 const ranges=source.userData.benchRuns;
 // The whole shoe opens at its two joints. Within a selected module, use
 // the individual travels for its cover plates, pins and sole instead.
 const shoeTravels=!equipment&&key==='13-foot'&&footParts.length?new Map(
  footParts.flatMap(([part,,,,travel])=>(ranges?.[part]??[]).map(run=>[run,travel]))):null;
 const subset=mount?new Set(['clip','leads','plug'].flatMap(part=>ranges?.[part]??[])):
  equipment?.[3]?new Set(ranges?.[gear]):null;
 if(!mount&&subset&&subset.size===0)return;
 const point=mount?new THREE.Vector3():null;
 let start=0;
 const chunks=new Map();
 for(const [run,[count,owner,dx,dy,dz]] of source.userData.fittings.entries()){
  const end=start+count;
  const selectedGear=subset?subset.has(run):!gear||owner===gear||owner.split('.')[0]===gear;
  if((!bilateral.has(key)||!owner.endsWith('.R'))&&(selectedGear||mount)){
   // Keep the actual surrounding collar geometry at its fitted coordinates.
   // Only the harness defines the centre and distance of the mounted close-up.
   if(mount&&selectedGear){
    const runBounds=new THREE.Box3();
    for(let i=start;i<end;i++)runBounds.expandByPoint(point.fromBufferAttribute(source.attributes.position,indices[i]));
    mount.union(runBounds);group.userData.mountRuns.push(runBounds);
   }
   const travel=mount?[0,0,0]:shoeTravels?.get(run)??[dx,dy,dz],token=travel.join(',');
   if(!chunks.has(token))chunks.set(token,{travel,indices:[]});
   const list=chunks.get(token).indices;
   for(let i=start;i<end;i++)list.push(indices[i]);
  }
  start=end;
 }
 for(const {travel,indices:selected} of chunks.values()){
  const ids=[...new Set(selected)],remap=new Map(ids.map((i,j)=>[i,j]));
  const shape=new THREE.BufferGeometry();
  for(const name of ['position','normal','uv']){
   const attribute=source.attributes[name];if(!attribute)continue;
   const {itemSize}=attribute,values=new Float32Array(ids.length*itemSize);
   ids.forEach((id,j)=>{values[j*itemSize]=attribute.getX(id);values[j*itemSize+1]=attribute.getY(id);if(itemSize===3)values[j*itemSize+2]=attribute.getZ(id);});
   shape.setAttribute(name,new THREE.BufferAttribute(values,itemSize));
  }
  shape.setIndex(selected.map(i=>remap.get(i)));shape.computeBoundingBox();
  const sample=new THREE.Mesh(shape,node.material);sample.castShadow=true;sample.receiveShadow=true;
  sample.userData.travel=new THREE.Vector3(...travel);
  group.add(sample);
 }
}
function spreadCastings(open){
 if(!isolated?.userData.openBox)return;
 const data=isolated.userData;data.spread=open;
 (open?data.openBox:data.restBox).getSize(data.size);
 const button=$('bench-spread');button.setAttribute('aria-pressed',String(open));button.textContent=t(open?'合拢零件':'分开零件');
 const view=exactView||'quarter';selectView(view);wake();
}
function updateCastings(dt){
 const data=isolated?.userData;
 if(!data?.openBox)return;
 const target=Number(data.spread);
 data.amount=reduced?target:THREE.MathUtils.damp(data.amount,target,10,dt);
 if(Math.abs(data.amount-target)<.002)data.amount=target;
 for(const mesh of isolated.children)mesh.position.copy(mesh.userData.travel).multiplyScalar(data.amount);
 isolated.position.lerpVectors(data.restOffset,data.openOffset,data.amount);
}
function showSinglePart(choice){
 if(!model||!partStudio)return;
 const requested=typeof choice==='string'?choice:$('design-part').value;
 const equipment=benchUnits.find(([id])=>id===requested);
 const key=equipment?.[3]||(equipment?'14-rig':requested);
 const materialName='Part '+key;
 const group=new THREE.Group();
 if(requested==='mounted-harness'){group.userData.mountBounds=new THREE.Box3();group.userData.mountRuns=[];}
 model.traverse(node=>{
  if(!node.isMesh)return;
  const finish=node.material?.name;
  if(finish!==materialName&&!finish?.startsWith('Fitting '+key+' '))return;
  if(detachedStudio&&node.geometry.userData.fittings){
   fabricationMeshes(node,group,key,equipment);return;
  }
  const shape=node.geometry.clone();
  for(const attribute of ['skinIndex','skinWeight'])shape.deleteAttribute(attribute);
  const coords=shape.attributes.position;
  const indices=shape.index?.array||Array.from({length:coords.count},(_,i)=>i);
  const selected=[];
  for(let i=0;i<indices.length;i+=3){
   const a=indices[i],b=indices[i+1],c=indices[i+2];
   if(!bilateral.has(key)||coords.getX(a)+coords.getX(b)+coords.getX(c)>0)selected.push(a,b,c);
  }
  if(!selected.length){shape.dispose();return;}
  shape.setIndex(selected);
  // Bounds include only the chosen side. The source mesh carries both limbs.
  const box=new THREE.Box3().makeEmpty(),point=new THREE.Vector3();
  for(const i of selected)box.expandByPoint(point.fromBufferAttribute(coords,i));
  shape.boundingBox=box;shape.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
  const sample=new THREE.Mesh(shape,node.material);sample.castShadow=true;sample.receiveShadow=true;group.add(sample);
 });
 if(!group.children.length||group.userData.mountBounds?.isEmpty())return;
 const axes=knightWorkshop&&key==='16-rifle'?exhibit.rifleAxes:
   (requested==='weapon'||equipment?.[3]==='14-rig')&&model.getObjectByName('weapon')?.userData.benchAxes;
 if(axes){
  const cradle=new THREE.Matrix4().makeBasis(...axes.map(a=>new THREE.Vector3(...a))).transpose();
  for(const mesh of group.children){
   mesh.geometry.applyMatrix4(cradle);
   mesh.userData.travel?.applyMatrix4(cradle);
  }
  group.userData.gunCradle=true;
 }
 leaveSinglePart();
 if(action?.getClip().name==='Assembly'){action.stop();action=null;assemblyExit=null;setMotion('Standby');}
 model.visible=false;isolated=group;group.name=requested;scene.add(group);
 const bounds=group.userData.mountBounds??new THREE.Box3().setFromObject(group);
 const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
 group.userData.size=size;
 // Leave the near clipping plane in front of even the smallest connector.
 group.userData.zoomFloor=Math.min(.38,.06+size.length()*.5);
 group.position.set(-center.x,4.5-center.y,-center.z);
 if(detachedStudio&&!group.userData.mountBounds){
  const data=group.userData;
  const scale=Math.min(1.8,Math.max(size.x,size.y,size.z)*.87);
  const open=new THREE.Box3().makeEmpty();
  for(const mesh of group.children){
   const travel=mesh.userData.travel??=new THREE.Vector3();
   travel.multiplyScalar(scale);open.union(mesh.geometry.boundingBox.clone().translate(travel));
  }
  data.openBox=open;data.restBox=bounds;data.amount=0;data.spread=false;
  data.restOffset=group.position.clone();data.openOffset=open.getCenter(new THREE.Vector3()).negate();data.openOffset.y+=4.5;
 }
 if(detachedStudio){
  $('bench-part').value=requested;
  const button=$('bench-spread');button.hidden=!group.children.some(m=>m.userData.travel.lengthSq()>0);
  button.textContent=t('分开零件');button.setAttribute('aria-pressed','false');
 }
 const maxSize=Math.max(size.x,size.y,size.z);
 goal={target:[0,4.5,0],theta:.61,phi:1.46,fitRadius:maxSize*2.23,fitWidth:maxSize*.69,radius:maxSize*2.23};
 auto=false;$('rotate').setAttribute('aria-pressed','false');
 selectView(group.userData.mountBounds?'side':'quarter');
 $('part-title').textContent=t(equipment?.[1]||individualParts.find(([id])=>id===key)[1]);
 $('part-copy').textContent=t(requested==='forefoot'?'尖端收成薄刃，两侧甲片沿斜缝接入前掌铰座。':
  requested==='instep'?'踝轴前的浅紫护片盖住深色脚背梁，梁头嵌进尖掌。':
  requested==='heel'?'上端护壳向后折出，内侧支柱向下收窄，底部装有独立跟垫。':
  requested==='receiver'?'分开白色检修盖，可看到槽后的触点、压扣和独立光窗。':
  requested==='furniture'?'分开握把、下护圈和枪托，可查看托底斜切面和握把指槽。':
  requested==='grip'?'转到斜前，可看清上方指窝和下方三道指槽。分开零件可查看两侧握片。':
  requested==='butt'?'转到背面，可见蓝色包边内的托垫横纹。':
  requested==='clip'?'分开上扣和底座，可见夹持三股线的弧槽。':
  requested==='plug'?'分开插头和插座，可见定位平面与三根插针。':
  requested==='mounted-harness'?'上方的插头扣在颈环下，三股细线穿过侧甲上的管夹，汇入下方护套。':
  requested==='harness'?'沿下方粗护套向上看，三根细线穿过同一只管夹。分开零件可查看插头触点。':
  requested==='02-neck'&&exhibitId==='bulwark'?'主线绕向前侧低轴，回线沿后耳下行。分开护板可看两端接头。':
  '拖动旋转或放大观察。选择「装回整机」查看它在机体上的位置。');
 for(const b of document.querySelectorAll('[data-part],[data-motion]'))b.setAttribute('aria-pressed','false');
 $('reset').textContent=t('装回整机');$('reference').close();wake();
}
function focusPart(name){
 leaveSinglePart();
 const p=detail[name];if(!p)return;
 auto=false;$('rotate').setAttribute('aria-pressed','false');
 clearExactView();
 setFieldOfView(35);
 goal={...p,target:[...p.target]};
 if(name==='full')goal.fitRadius=p.radius;
 if(goal.fitRadius)fitFraming();
 $('part-title').textContent=t(p.title);$('part-copy').textContent=t(p.copy);
 for(const b of document.querySelectorAll('[data-part]'))b.setAttribute('aria-pressed',String(b.dataset.part===name));
 moving=true;wake();
}
function setMotion(name,manual=false,part=null){
 const single=!!isolated;leaveSinglePart();if(single)focusPart('full');
 if(moduleStudy){
  if(!['Standby','Separate','HeadOnly','NeckOnly'].includes(name)||!model)return;
  studyMode=name;
  for(const [role,part] of studyParts){part.object.visible=name==='HeadOnly'?role==='HEAD':name==='NeckOnly'?role==='NECK':true;part.object.position.copy(part.position);if(name==='Separate')part.object.position.y+=role==='HEAD'?1.35:role==='NECK'?.65:0;}
  focusPart(name==='HeadOnly'?'head':name==='NeckOnly'?'launcher':'full');
  if(name==='Separate'){goal.target=[0,2.40,0];goal.fitRadius=10.4;fitFraming();moving=true;}
  for(const b of document.querySelectorAll('[data-motion]'))b.setAttribute('aria-pressed',String(b.dataset.motion===name));wake();return;
 }
 if(!animations?.has(name))return;
 const next=mixer.clipAction(animations.get(name));
 const wasExploded=action?.getClip().name==='Assembly';
 const assembly=document.querySelector('[data-motion="Assembly"]');
 if(wasExploded&&name!=='Assembly'&&action.time>.001){
  assemblyExit={name,manual,part};
  action.paused=false;action.setEffectiveTimeScale(-1);
  assembly.textContent=t('分件展开');
  wake();return;
 }
 if(name==='Assembly'){
  assemblyExit=null;
  next.setEffectiveTimeScale(1);
 }
 if(action!==next){
  if(name==='Assembly'){
   next.setLoop(THREE.LoopOnce,1);next.clampWhenFinished=true;
   focusPart('full');
   goal={...goal,...assemblyFrame,target:[...assemblyFrame.target]};
   fitFraming();
   $('part-title').textContent=t('分件装配');
   $('part-copy').textContent=t(assemblyFrame.copy);
  }else if(wasExploded&&!part)focusPart('full');
  next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
  if(action)action.crossFadeTo(next,.35,false);
  action=next;
 }
 next.paused=reduced&&!manual;
 if(part)focusPart(part);
 if(assembly)assembly.textContent=t(name==='Assembly'?'装回整机':'分件展开');
 for(const b of document.querySelectorAll('[data-motion]'))b.setAttribute('aria-pressed',String(b.dataset.motion===name));
 wake();
}
function updateSideHeadPose(dt){
 if(!sideHeadPose)return;
 const standby=action?.getClip().name==='Standby';
 const side=standby&&exactView&&!isolated&&goal.title===detail.head.title&&goal.theta===Math.PI/2;
 const targetWeight=Number(side);
 let weight=reduced||!standby?targetWeight:THREE.MathUtils.damp(sideHeadPose.weight,targetWeight,12,dt);
 if(Math.abs(weight-targetWeight)<.002)weight=targetWeight;
 if(weight===sideHeadPose.weight)return;
 sideHeadPose.enabled=weight>0;
 sideHeadPose.setEffectiveWeight(weight);
}
function render(now){
 frame=0;if(disposed)return;
 // This is presentation playback: dropped frames must not stretch a three-second action.
 const dt=Math.min(1,Math.max(.001,(now-previous)/1000));previous=now;
 if(!document.hidden){
  if(auto){goal.theta+=dt*.15;moving=true;}
  const playing=action&&!action.paused&&!isolated;
  cameraUpdate(dt);updateSideHeadPose(dt);updateCastings(dt);if(mixer&&!isolated)mixer.update(dt);
  if(assemblyExit&&action.time<=.001){
   const {name,manual,part}=assemblyExit;
   assemblyExit=null;setMotion(name,manual,part);
  }
  if(moving||auto||now<wakeUntil||now-lastRender>70||(playing&&action.paused)){renderer.render(scene,activeCamera());lastRender=now;}
 }
 // A separated assembly rests at the final pose until the viewer acts.
 if(!document.hidden&&((action&&!action.paused&&!isolated)||moving||auto||now<wakeUntil))frame=requestAnimationFrame(render);
}

async function load(){
 $('load').hidden=false;$('retry').hidden=true;$('load-copy').textContent=t('正在接入机甲陈列');
 try{
  const gltf=await loadModel(exhibit.model+'?v='+(exhibit.revision||'1'));
  if(disposed)return;
  model=gltf.scene;model.name=exhibit.name;
  model.traverse(o=>{
   if(!o.isMesh)return;
   o.castShadow=true;o.receiveShadow=true;
   if(!o.material)return;
   originalMaterials.set(o,o.material);
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(isFleet)m.envMapIntensity=.52;
    else if(m.name.startsWith('Part ')||m.name==='Fitting 01-head optical glass')m.envMapIntensity=.38;
    else if(moduleStudy)m.envMapIntensity=/Recessed|Socket|Braided/.test(m.name)?.13:.46;
    else if(/barrel|nozzle|Recessed|Flexible/i.test(m.name))m.envMapIntensity=.10;
    else if(exhibitId==='arc'&&/cuirass (?:navy(?: flank)?|celadon(?: flank| crest| mantle(?: fold)?)?)$/.test(m.name))m.envMapIntensity=.32;
    else if(exhibitId==='arc'&&/enamel/i.test(m.name))m.envMapIntensity=.58;
    else if(exhibitId==='kestrel'&&/enamel/i.test(m.name))m.envMapIntensity=.42;
    else m.envMapIntensity=.85;
   }
  });
  scene.add(model);model.position.y+=.055-new THREE.Box3().setFromObject(model).min.y;mixer=new THREE.AnimationMixer(model);animations=new Map(gltf.animations.map(c=>[c.name,c]));
  if(moduleStudy){for(const role of ['HEAD','NECK','COLLAR']){const object=model.getObjectByName(role);if(!object)throw Error('Missing assembly '+role);studyParts.set(role,{object,position:object.position.clone()});}}
  else if(!animations.has('Standby'))throw Error('Missing mechanical idle');
 if(!moduleStudy&&!animations.has('Assembly'))throw Error('Missing separated assembly');
  if(exhibitId==='bastion'){
   // Use the raised, stationary moment of the authored aim. The cylinders and
   // both launcher mounts keep their solved pose while the idle can still play.
   const aim=THREE.AnimationUtils.makeClipAdditive(animations.get('Artillery').clone(),0,animations.get('Standby'));
   sideHeadPose=mixer.clipAction(aim).setEffectiveWeight(0).play();
   sideHeadPose.time=aim.duration*.24;sideHeadPose.paused=true;sideHeadPose.enabled=false;
  }
  setMotion(exhibitId==='wisp'&&params.get('view')==='illustration'&&!params.get('component')?'Portrait':'Standby');
  const firstPart=params.get('part');
  const hasKneeCloseup=exhibit.knee||exhibitId==='wisp';
  const wispCloseup=exhibitId==='wisp'&&['head','ankle','forearm','launcher','backpack'].includes(firstPart);
  const knightCloseup=exhibitId==='weissritter'&&Object.hasOwn(detail,firstPart);
  focusPart(wispCloseup||knightCloseup?firstPart:firstPart==='knee'&&hasKneeCloseup?'knee':firstPart==='head'&&exhibitId==='bastion'?'head':'full');
  const firstView=params.get('view');
  const viewButton=Array.from(document.querySelectorAll('[data-view]')).find(b=>b.dataset.view===firstView&&!b.closest('[hidden]'));
  if(!moduleStudy&&viewButton)selectView(firstView);
  const component=params.get('component');
  if(detachedStudio&&component&&[...individualParts,...benchUnits].some(([key])=>key===component)){
   showSinglePart(component);
   if(params.get('split')==='1'&&!$('bench-spread').hidden)spreadCastings(true);
   if(viewButton)selectView(firstView);
   updateCastings(1);
  }
  cameraUpdate(1);
  if(sideHeadPose){updateSideHeadPose(1);mixer.update(0);}
  renderer.render(scene,activeCamera());$('load').hidden=true;document.body.dataset.modelReady='true';if(partStudio)$('isolate-part').disabled=false;if(detachedStudio)$('bench-part').disabled=false;
  document.body.dataset.animations=[...animations.keys()].join(',');
  document.body.dataset.meshes=String(renderer.info.render.calls);
  previous=performance.now();
  wake();
 }catch(error){console.error(error);$('load-copy').textContent=t('机甲连接中断，请重新连接。');$('retry').hidden=false;}
}
try{
 const fleetLight=exhibitId==='wisp'
  ?{exposure:.73,environment:.59,key:1.45,ground:'#585256',hemisphere:1.02,fill:.68,rim:1.18}
  :exhibitId==='weissritter'
  ?{exposure:.85,environment:.56,key:1.75,ground:'#484548',hemisphere:.83,fill:.69,rim:1.17}
  :{exposure:.98,environment:1,key:2,ground:'#3e3630',hemisphere:.85,fill:.92,rim:1.45};
 renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:moduleStudy,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=isFleet?fleetLight.exposure:moduleStudy?1.07:1.12;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 scene=new THREE.Scene();if(!moduleStudy)scene.background=new THREE.Color('#10191f');scene.fog=new THREE.Fog('#10191f',28,65);
 camera=new THREE.PerspectiveCamera(35,1,.05,100);
 const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();environment=pmrem.fromScene(room,.04);room.dispose();pmrem.dispose();scene.environment=environment.texture;
 if(isFleet)scene.environmentIntensity=fleetLight.environment;
 function studioColour(value){
  if(!['refractor','breaker','research'].includes(exhibitId))return value;
  const colour=new THREE.Color(value);
  const luminance=.2126*colour.r+.7152*colour.g+.0722*colour.b;
  return colour.setRGB(luminance,luminance,luminance);
 }
 const light=(color,intensity,x,y,z)=>{const l=new THREE.DirectionalLight(studioColour(color),intensity);l.position.set(x,y,z);scene.add(l);return l;};
 const key=isFleet?light('#fff0d6',fleetLight.key,-5,11,9):moduleStudy?light('#ffecda',2.75,-4,7,6):light('#fff1d6',3.4,6,12,8);
 key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=moduleStudy?-3:-7;key.shadow.camera.right=moduleStudy?3:7;key.shadow.camera.top=moduleStudy?6:10;key.shadow.camera.bottom=moduleStudy?-1:-5;key.shadow.normalBias=moduleStudy?.0035:.015;key.shadow.bias=-.00015;
 if(isFleet){
  scene.add(new THREE.HemisphereLight(studioColour('#e7f2ff'),studioColour(fleetLight.ground),fleetLight.hemisphere));light('#cfdef6',fleetLight.fill,6,6,5);light(exhibit.backLight,fleetLight.rim,4,11,-6);
 }else if(moduleStudy){
  light('#c5d8f5',1.08,4,2,5);
  light('#d5dde9',1.95,0,5,-5);
 }else{
  light('#b4d2f3',1.8,-6,6,5);
  light(exhibit.backLight,2.2,3,10,-7);
 }
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.ShadowMaterial({color:'#03090c',opacity:moduleStudy?.23:.42}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;floor.position.y=-.05;scene.add(floor);
 const kestrelStand=exhibitId==='kestrel'&&!moduleStudy;
 const standRadius=moduleStudy?1.18:kestrelStand?3.58:4.7;
 const standTaper=moduleStudy?.05:kestrelStand?.09:.15;
 const standMaterial=new THREE.MeshStandardMaterial(kestrelStand
  ?{color:'#121921',metalness:.30,roughness:.73,envMapIntensity:.24}
  :{color:moduleStudy?'#111a20':'#1a2529',metalness:moduleStudy?.25:.60,roughness:moduleStudy?.85:.50,envMapIntensity:moduleStudy?.15:.38});
 const platform=new THREE.Mesh(new THREE.CylinderGeometry(standRadius,standRadius+standTaper,.15,96),standMaterial);platform.position.y=-.02;platform.receiveShadow=true;scene.add(platform);
 const rim=new THREE.Mesh(new THREE.TorusGeometry(standRadius-(moduleStudy?.03:.04),.013,8,160),new THREE.MeshStandardMaterial({color:exhibit.rim,metalness:.7,roughness:.4,emissive:exhibit.rim,emissiveIntensity:kestrelStand?.09:.16}));rim.rotation.x=Math.PI/2;rim.position.y=.062;scene.add(rim);
 if(!moduleStudy){const grid=new THREE.GridHelper(80,40,'#73848c','#40505a');grid.position.y=-.045;grid.material.transparent=true;grid.material.opacity=.09;scene.add(grid);}
 resize();new ResizeObserver(resize).observe(stage);load();
}catch(error){console.error(error);$('load-copy').textContent=t('三维画面未能启动，请使用支持图形加速的浏览器。');}

function zoom(factor){delete goal.fitRadius;goal.radius=clamp(goal.radius*factor,isolated?.userData.zoomFloor??2.1,32);moving=true;wake();}
function pan(dx,dy){
 const s=goal.radius*.0012;
 right.setFromMatrixColumn(camera.matrixWorld,0);up.setFromMatrixColumn(camera.matrixWorld,1);
 const next=new THREE.Vector3(...goal.target).addScaledVector(right,-dx*s).addScaledVector(up,dy*s);
 next.x=clamp(next.x,-6,6);next.y=clamp(next.y,.2,8.7);next.z=clamp(next.z,-5,5);goal.target=next.toArray();moving=true;
}
function pointerUp(e){pointers.delete(e.pointerId);previousPinch=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);}
canvas.addEventListener('pointerdown',e=>{e.preventDefault();canvas.focus({preventScroll:true});pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,button:e.button});canvas.setPointerCapture(e.pointerId);previousPinch=null;if(pointers.size===2){const[a,b]=[...pointers.values()];previousPinch={x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};}auto=false;$('rotate').setAttribute('aria-pressed','false');wake();});
canvas.addEventListener('pointermove',e=>{
 const old=pointers.get(e.pointerId);if(!old)return;
 const dx=e.clientX-old.x,dy=e.clientY-old.y;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,button:old.button});
 if(pointers.size===1){if(old.button===2||e.shiftKey)pan(dx,dy);else{if(exactView)clearExactView();goal.theta-=dx*.007;goal.phi=clamp(goal.phi-dy*.006,.30,orbitLimit);moving=true;}}
 else if(pointers.size===2){const [a,b]=[...pointers.values()];const next={x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};if(previousPinch){zoom(previousPinch.d/Math.max(1,next.d));pan(next.x-previousPinch.x,next.y-previousPinch.y);}previousPinch=next;}
 wake();
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,pointerUp);
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-180,180)*.0018));},{passive:false});
function resetWhole(){
 if(isolated){leaveSinglePart();focusPart('full');selectView('front');setMotion('Standby');return;}
 if(moduleStudy||action?.getClip().name==='Assembly')setMotion('Standby');
 else focusPart('full');
}
canvas.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0'].includes(e.key)){e.preventDefault();if(e.key==='0')resetWhole();else if(e.key==='+'||e.key==='=')zoom(.88);else if(e.key==='-')zoom(1.14);else{if(exactView)clearExactView();goal.theta+=(e.key==='ArrowLeft'?.14:e.key==='ArrowRight'?-.14:0);goal.phi=clamp(goal.phi+(e.key==='ArrowUp'?-.1:e.key==='ArrowDown'?.1:0),.3,orbitLimit);moving=true;wake();}}});
document.querySelectorAll('[data-part]').forEach(b=>b.addEventListener('click',()=>{
 if(action?.getClip().name==='Assembly'){setMotion('Standby',true,b.dataset.part);return;}
 if(moduleStudy&&studyMode!=='Standby')setMotion('Standby');
 focusPart(b.dataset.part);
}));
document.querySelectorAll('[data-motion]').forEach(b=>b.addEventListener('click',()=>{
 const motion=b.dataset.motion;
 setMotion(motion==='Assembly'&&action?.getClip().name==='Assembly'&&!assemblyExit?'Standby':motion,true);
}));
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>selectView(b.dataset.view)));
$('reset').addEventListener('click',resetWhole);
if(moduleStudy)$('surface').addEventListener('click',()=>{clay=!clay;model?.traverse(o=>{if(o.isMesh)o.material=clay?clayMaterial:originalMaterials.get(o);});$('surface').setAttribute('aria-pressed',String(clay));$('surface').textContent=t(clay?'恢复材质':'灰模对照');wake();});
$('rotate').addEventListener('click',()=>{if(exactView)clearExactView();auto=!auto;$('rotate').setAttribute('aria-pressed',String(auto));wake();});
$('retry').addEventListener('click',load);
let studyEquipment=null;
$('reference-open').addEventListener('click',()=>{
 studyEquipment=null;
 if(detachedStudio&&isolated){
  studyEquipment=benchUnits.find(([key])=>key===isolated.name);
  $('design-part').value=drawingParts.some(([key])=>key===isolated.name)?isolated.name:studyEquipment?.[3]||'14-rig';
  showDrawing(studyEquipment&&!studyEquipment[2]?'turnaround':'studies');
 }
 $('reference').showModal();
});
$('reference-close').addEventListener('click',()=>$('reference').close());
$('reference').addEventListener('click',e=>{if(e.target===$('reference')){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)e.target.close();}});
function showDrawing(kind){
 $('reference').dataset.drawing=kind;
 const original=kind==='original',pieces=kind==='pieces',studies=kind==='studies',img=$('reference-image');
 const key=$('design-part').value;
 const version=isFleet?'?v='+exhibit.revision:'';
 if(studies)img.src='assets/fleet/'+exhibitId+'/part-studies/'+(studyEquipment?.[2]||key)+'.webp'+version;
 else if(pieces)img.src=(exhibit.partsPath||'assets/'+exhibitId+'/part-views/')+key+'.webp'+version;
 else img.src=kind==='assembly'?exhibit.assembly:original?(exhibit.reference||'assets/bastion/design.png'):exhibit.turnaround;
 img.style.transform=original?exhibit.crop:'';
 if(pieces||studies){
  const partName=drawingParts.find(([id])=>id===key)[1];
  const studyLabel=knightWorkshop?'独立多角度分件设定':(pairedWorkshop?'独立部件设定':'立绘局部')+'的正面、外侧、背面和斜前方';
  const modelLabel=key==='16-rifle'?'模型的两侧、枪口方向和斜侧':'模型的正面、外侧、背面和斜前方';
  img.alt=t(exhibit.name+' '+partName+(studies?studyLabel:modelLabel));
 }else img.alt=t(exhibit.name+(original?' 机体立绘':' 结构视图'));
 img.parentElement.className='reference-crop '+(original?'original':'turnaround')+(pieces||studies?' single-drawing':'');
 $('part-tools').hidden=!(pieces||studies);
 document.querySelectorAll('[data-reference]').forEach(a=>a.setAttribute('aria-pressed',String(a.dataset.reference===kind)));
}
document.querySelectorAll('[data-reference]').forEach(b=>b.addEventListener('click',()=>showDrawing(b.dataset.reference)));
$('design-part').addEventListener('change',()=>{studyEquipment=null;showDrawing($('reference').dataset.drawing==='studies'?'studies':'pieces');});
$('isolate-part').addEventListener('click',()=>showSinglePart(studyEquipment?.[0]||$('design-part').value));
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('reference').open&&embedded)window.parent.postMessage({type:'bastion-close'},location.origin);});
document.addEventListener('visibilitychange',()=>{previous=performance.now();if(!document.hidden)wake();});
window.addEventListener('pageshow',e=>{if(e.persisted){previous=performance.now();wake();}});
window.addEventListener('blur',()=>{pointers.clear();previousPinch=null;});
window.addEventListener('pagehide',e=>{if(e.persisted)return;disposed=true;cancelAnimationFrame(frame);renderer?.dispose();environment?.dispose();scene?.traverse(o=>{o.geometry?.dispose();if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();});});
// Read-only state for geometry and interaction verification; never accesses campaign storage.
export function showroomState(){const bones=[];model?.traverse(o=>{if(o.isBone)bones.push(o);});return{frame:exhibitId,single:isolated?.name??null,spread:isolated?.userData.spread??false,spreadAmount:isolated?.userData.amount??0,module:moduleStudy?'head-neck':null,clay,projection:activeCamera()===orthographicCamera?'orthographic':'perspective',interfaces:moduleStudy&&model?Object.fromEntries(['HEAD_SOCKET','NECK_TOP','NECK_BASE','COLLAR_SOCKET'].map(name=>[name,model.getObjectByName(name)?.getWorldPosition(new THREE.Vector3()).toArray()])):null,assemblyParts:Object.fromEntries([...studyParts].map(([role,p])=>[role,{visible:p.object.visible,position:p.object.position.toArray()}])),ready:!!model,part:$('part-title').textContent,moving,yaw,phi,radius,target:target.toArray(),sideHeadWeight:sideHeadPose?.getEffectiveWeight()??0,motion:moduleStudy?studyMode:action?.getClip().name,actionTime:action?.time,mixerTime:mixer?.time,weight:action?.getEffectiveWeight(),auto,pointers:pointers.size,triangles:renderer?.info.render.triangles,calls:renderer?.info.render.calls,bones:bones.map(o=>o.name),pose:Object.fromEntries(bones.filter(o=>['root','head','chest','launcherL','launcherR','crescentL','crescentR','upperWingL','upperWingR','lowerWingL','lowerWingR','rifleR','forearmL','forearmR','thighL','shinL','neck','upperWing.L','upperWing.R','lowerWing.L','lowerWing.R','rifle.R','forearm.R','thigh.L','shin.L'].includes(o.name)).map(o=>[o.name,[...o.position.toArray(),...o.quaternion.toArray()]]))};}
