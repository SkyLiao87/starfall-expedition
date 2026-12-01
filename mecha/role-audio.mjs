// Short voices for confirmed chassis skill events. Also used to render audition WAVs.
export function playRoleVoice(context, cue, t = context.currentTime, destination = context.destination, level = 1, onEnd) {
  const tones = cue === 'hunt'
    ? [[0, 520, 340, .11, .028], [.032, 920, 650, .072, .016]]
    : cue === 'escort'
      ? [[0, 205, 310, .26, .033], [.045, 465, 580, .21, .021], [.08, 620, 690, .17, .012]]
      : null;
  if (!tones) return false;
  let remaining=tones.length;
  for (const [delay, from, to, length, volume] of tones) {
    const at = t + delay, voice = context.createOscillator(), gain = context.createGain();
    voice.type = cue === 'hunt' ? 'triangle' : 'sine';
    voice.frequency.setValueAtTime(from, at);
    voice.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume*level, at + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    voice.connect(gain).connect(destination);
    voice.onended=()=>{
      voice.disconnect();
      gain.disconnect();
      if(--remaining===0)onEnd?.();
    };
    voice.start(at); voice.stop(at + length);
  }
  return true;
}
