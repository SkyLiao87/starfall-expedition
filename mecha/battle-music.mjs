// Original locally composed scores. Audio files load after the first user gesture.
export const SFX_MUSIC_RATIO = 1.35;
export const MUSIC_SCENES = ['rust','tide','orbit','furnace','archive','freight','hive'];
export const audioAsset = name => `assets/audio/${name}.mp3?v=score-1`;

export function musicScene(game, menu=false) {
  if(menu)return 'ark';
  const bosses=game.enemies.filter(enemy=>enemy.boss&&enemy.hp>0);
  if(bosses.length)return bosses.some(enemy=>enemy.lair)?'apex':'boss';
  return MUSIC_SCENES[game.stage]||'rust';
}

export function createBattleMusic(context, destination, level) {
  const bus=context.createGain();bus.gain.value=0;bus.connect(destination);
  const buffers=new Map();
  let scene, requested, source, fade, lastGain=-1, active=false, warning=false, duckUntil=0, generation=0;
  function gain() {
    const at=context.currentTime;
    const target=active?level*(warning?.22:at<duckUntil?.56:1):0;
    if(target===lastGain)return;
    lastGain=target;
    bus.gain.setTargetAtTime(target,at,warning||!active?.025:.18);
  }
  async function switchTrack(key) {
    const request=++generation;requested=key;
    try {
      if(!buffers.has(key))buffers.set(key,fetch(audioAsset('music-'+key)).then(response=>{
        if(!response.ok)throw new Error('Score unavailable');
        return response.arrayBuffer();
      }).then(bytes=>context.decodeAudioData(bytes)));
      const buffer=await buffers.get(key);
      if(request!==generation)return;
      const at=context.currentTime;
      const next=context.createBufferSource(), volume=context.createGain();
      next.buffer=buffer;next.loop=true;
      volume.gain.setValueAtTime(0,at);volume.gain.linearRampToValueAtTime(1,at+.8);
      next.connect(volume).connect(bus);
      if(source){
        fade.gain.cancelScheduledValues(at);
        fade.gain.setTargetAtTime(0,at,.18);
        source.stop(at+.8);
      }
      next.onended=()=>{next.disconnect();volume.disconnect();};
      next.start(at);source=next;fade=volume;scene=key;
      for(const cached of buffers.keys())if(buffers.size>3&&cached!==key)buffers.delete(cached);
    } catch {
      buffers.delete(key);
      // Keep the preceding score playing and retry only after a scene change.
    }
  }
  return {
    update(game,menu=false,playing=true) {
      const key=musicScene(game,menu);
      active=playing;
      if(active&&key!==requested)void switchTrack(key);
      gain();
    },
    setActive(value){active=value;gain();},
    setWarning(value){warning=value;gain();},
    duck(){duckUntil=context.currentTime+.24;gain();},
    get scene(){return scene;},
  };
}
