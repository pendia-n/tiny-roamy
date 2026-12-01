export function startRoomMusic() {
  const audio=new AudioContext();
  void audio.resume().catch(()=>{});
  const level=audio.createGain();
  level.gain.value=.18;
  level.connect(audio.destination);
  const chords=[[48,55,64,67],[45,52,60,64],[41,48,57,60],[43,50,59,62]];
  const notes=[0,2,1,3,2,1,3,1];
  let step=0;
  let next=audio.currentTime+.08;
  const schedule=()=>{
    if(audio.state!=="running")return;
    if(next<audio.currentTime)next=audio.currentTime+.06;
    while(next<audio.currentTime+.22){
      const chord=chords[Math.floor(step/8)%chords.length]!;
      const part=step%8;
      const note=chord[notes[part]!]!;
      const osc=audio.createOscillator(), envelope=audio.createGain();
      osc.type=part===0?"sine":"triangle";
      osc.frequency.value=440*2**((note-69)/12);
      envelope.gain.setValueAtTime(.0001,next);
      envelope.gain.exponentialRampToValueAtTime(part===0?.34:.17,next+.035);
      envelope.gain.exponentialRampToValueAtTime(.0001,next+1.15);
      osc.connect(envelope).connect(level);
      osc.start(next);osc.stop(next+1.17);
      next+=.38;
      step++;
    }
  };
  const timer=window.setInterval(schedule,90);
  return ()=>{window.clearInterval(timer);void audio.close().catch(()=>{});};
}
