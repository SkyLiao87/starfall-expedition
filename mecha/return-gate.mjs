export const RETURN_GATE_PATH='M3 16V8a6 6 0 0 1 12 0v8M1 16h16M9 6v7m-3-3 3 3 3-3';
export const RETURN_GATE_COLORS={closed:'#9da6bc',open:'#c6baff',mission:'#83f7e4'};

export function returnGateStatus(game, route) {
  const gate=game.pois.find(poi=>poi.type==='basePortal'&&!poi.used);
  if(!gate)return null;
  const carrying=game.freight?.carrying?'core':game.campaign.research.rescue==='carrying'?'scientist':null;
  const goal=carrying||(route==='exit'||route==='scientist-return'?'return':null);
  const detail=gate.open
    ? carrying==='core'?'穿过黑门 · 破阵核心入库':carrying==='scientist'?'穿过黑门 · 顾博士安全返航':'穿过黑门 · 返回方舟基地'
    : game.freight?'上传黑匣子后开放':`还需 ${Math.max(0,Math.ceil(75-game.stageTime))} 秒 · 击败守卫可提前开启`;
  return {gate,goal,detail,state:goal?'mission':gate.open?'open':'closed',
    title:carrying==='core'?'携核心返航':carrying==='scientist'?'带顾博士返航':goal?'前往归航黑门':'归航黑门'};
}
