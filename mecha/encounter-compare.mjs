import {applyDocumentLanguage,localizeTree,t} from './language.mjs?v=1';

applyDocumentLanguage();
localizeTree(document.body);
document.title=t(document.title);
const frame=document.getElementById('battle'),toggle=document.getElementById('toggle'),policy=document.getElementById('policy'),chassis=document.getElementById('chassis');
let mode='grouped',latest=null,session='initial',generation=0;
const audits={};
const time=t=>`${String(Math.floor(t/60)).padStart(2,'0')}:${String(Math.floor(t%60)).padStart(2,'0')}`;
const fixed=()=>mode==='grouped'&&policy.value!=='manual';
function controls(){
  policy.disabled=mode!=='grouped';chassis.disabled=fixed();if(fixed())chassis.value='lancer';
  chassis.title=t(fixed()?'固定对照统一使用破晓主机':'选择主机体');
  document.getElementById('audit-panel').hidden=!fixed();
  document.getElementById('setup-note').textContent=t(fixed()?'B固定路线对照 · 同一份增援时间表 · 60Hz模拟 · 80秒一轮 · 独立评审入口，不读取或保存正式进度':'固定编队、成长路线与种子 · 手动操作 · 80秒一轮 · 隔离Boss与随机掉落 · 不读取或保存正式进度');
  document.getElementById('controls-note').textContent=t(fixed()?'自动路线回放 · 手动移动和技能已锁定 · 强化按 1 确认 · Esc 暂停 / 继续 · 切换策略会重新开局':'WASD 移动 · E 机体技能 · Q 驾驶员技能 · Space / Shift 闪避 · 强化按 1 确认。点击战场后使用键盘；按暂停可回到对照控制。');
  document.getElementById('description').textContent=t(fixed()?(policy.value==='backlog'?'固定世界路线；场内积压≥24时尝试E、≥48时优先Q，遵守原冷却与能量；最多E4/Q1，未达阈值不补放。':policy.value==='skills'?'固定世界路线；E在18/38/58/72秒释放，Q在65秒释放。Q演出期间路线和增援时钟一起冻结。':'固定世界路线；主机不释放E/Q。自动武器与僚机照常作战，出生时间、位置、属性均由同一份记录提供。'):mode==='grouped'?'敌群按波次轮换方向，部分远程压制主机。破晓E逐发校准密集敌列，侧移后抓住贯穿窗口；缓冲段不会清除在场敌人。':'沿用原版四类敌人的随机比例，随时间和区域深度持续增加增援压力。右侧时间表用于对照B版的阶段。');
}
function pairResult(){
  const el=document.getElementById('pair-result'),pairs=[['move','skills','只走位 → 固定时点'],['skills','backlog','固定时点 → 积压阈值']];
  el.textContent=pairs.map(([left,right,label])=>{
    const a=audits[left],b=audits[right];
    if(!a||!b)return `${label}：等待两种策略完成。`;
    const matched=a.valid&&b.valid&&a.scenario===b.scenario&&a.scheduleHash===b.scheduleHash&&a.routeHash===b.routeHash&&a.configHash===b.configHash&&a.growthHash===b.growthHash&&a.enemyCount===b.enemyCount&&a.level===b.level&&JSON.stringify(a.weapons)===JSON.stringify(b.weapons);
    if(!matched)return `${label}：两轮条件未匹配，不能比较收益。`;
    const percent=a.meanAlive52to80>0?100*(1-b.meanAlive52to80/a.meanAlive52to80):0;
    return `${label}：两轮核验通过，${a.enemyCount}敌的出生时间/位置/属性及4800路线点一致。E/Q ${a.successfulE}/${a.successfulQ} → ${b.successfulE}/${b.successfulQ}；峰值 ${a.peak} → ${b.peak}；结束剩敌 ${a.remaining} → ${b.remaining}；52–80秒平均在场 ${a.meanAlive52to80.toFixed(2)} → ${b.meanAlive52to80.toFixed(2)}（${percent>=0?'降低':'增加'} ${Math.abs(percent).toFixed(1)}%）。`;
  }).map(t).join('\n');
}
function launch(next=mode){
  if(latest)document.getElementById('previous').textContent=t(`上一轮 ${mode==='grouped'?'B':'A'}：${time(latest.time)}，${latest.kills}击破，LV${latest.level}，剩余装甲${Math.ceil(latest.hp)}。`);
  mode=next;latest=null;session=String(++generation);controls();
  document.getElementById('live-strip').textContent=t(`${mode==='grouped'?'B 分段攻势':'A 连续增援'} · 等待接入`);
  for(const button of document.querySelectorAll('[data-mode]'))button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
  toggle.disabled=true;toggle.textContent=t('正在接入');
  document.getElementById('phase').textContent=t('等待接入');document.getElementById('status').textContent=t('整备中');document.getElementById('stats').textContent=t('时间 00:00');
  document.getElementById('fixed-progress').textContent=t('固定路线与增援记录待开始');document.getElementById('audit-export').textContent=t('记录待生成');document.getElementById('audit-details').open=false;
  frame.src=`encounter-play.html?mode=${mode}&chassis=${chassis.value}&profile=${mode==='grouped'?policy.value:'manual'}&session=${session}`;
}
document.querySelectorAll('[data-mode]').forEach(button=>button.onclick=()=>launch(button.dataset.mode));
document.getElementById('restart').onclick=()=>launch();chassis.onchange=()=>launch();policy.onchange=()=>launch();
toggle.onclick=()=>{const action=latest?.state==='playing'?'pause':'resume';frame.contentWindow.postMessage({type:'encounter-control',action},location.origin);if(action==='resume')frame.contentWindow.focus();};
window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.mode!==mode||event.data.session!==session)return;
  if(event.data.type==='encounter-audit'){
    const a=event.data.audit;audits[a.policy]=a;
    document.getElementById('fixed-progress').textContent=t(a.valid?`本轮核验通过：${a.enemyCount}敌 / ${a.simulatedTicks}步；路线偏差0，出生时间偏差0。`:`本轮核验失败：${a.error||'记录与计划不一致'}`);
    document.getElementById('audit-export').textContent=`AUDIT_JSON ${JSON.stringify(a)}`;pairResult();return;
  }
  if(event.data.type!=='encounter-status')return;
  const s=event.data;latest=s;const phase=s.state==='won'?'本轮完成':s.phase;
  const strategy=s.fixed?` · ${s.fixed.policy==='backlog'?'固定路线+积压阈值':s.fixed.policy==='skills'?'固定路线+固定时点':'固定路线'}`:'';
  document.getElementById('live-strip').textContent=t(`${mode==='grouped'?'B 分段攻势':'A 连续增援'}${strategy} · ${phase} · ${time(s.time)} · 场内 ${s.alive} · 击破 ${s.kills}`);
  const names={playing:'作战中',paused:'已暂停',upgrade:'选择升级',loot:'选择战利品',lost:'作战结束',base:'方舟整备',won:'本轮完成'};
  document.getElementById('phase').textContent=t(phase);document.getElementById('status').textContent=t(names[s.state]||s.state);
  document.getElementById('stats').textContent=t(`时间 ${time(s.time)}　LV ${s.level}\n击破 ${s.kills}　场内 ${s.alive}\n装甲 ${Math.max(0,Math.ceil(s.hp))}\n累计增援\n步兵 ${s.spawned.grunt||0}　快袭 ${s.spawned.fast||0}\n重甲 ${s.spawned.tank||0}　远程 ${s.spawned.ranged||0}\n累计损伤 ${s.review.damage.toFixed(1)} · 命中 ${s.review.hits}\n峰值 ${s.review.peak} · 强化确认 ${s.review.confirmations}\n武装 ${s.weapons}\nBoss ${s.bosses}`);
  if(s.fixed&&s.state!=='won')document.getElementById('fixed-progress').textContent=t(s.fixed.error||`固定步 ${s.fixed.tick}/4800 · 入场 ${s.fixed.births}/${s.fixed.plannedBirths} · 路线偏差点 ${s.fixed.routeMismatches}`);
  document.querySelectorAll('.phases div').forEach((el,i)=>el.classList.toggle('active',mode==='grouped'&&s.state!=='won'&&[15,32,52,72,80].findIndex(end=>s.time%80<end)===i));
  toggle.disabled=!s.ready||!['playing','paused'].includes(s.state);toggle.textContent=t(!s.ready?'正在接入':s.state==='playing'?'暂停作战':s.state==='paused'?'开始 / 继续':s.state==='won'?'本轮完成':s.state==='lost'?'作战结束':'在战场中选择');
});
controls();pairResult();
