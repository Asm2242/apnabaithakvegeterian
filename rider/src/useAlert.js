import { useEffect, useRef, useState } from "react";

export function useAlert(ringing) {
  const audio = useRef(null);
  const [enabled,setEnabled] = useState(false);
  useEffect(() => {
    const player = new Audio("/alert.wav");
    audio.current = player;
    return () => { player.pause(); audio.current = null; };
  },[]);
  useEffect(() => {
    const player = audio.current;
    player.loop = ringing;
    if (!ringing) {
      player.pause();
      player.currentTime = 0;
    } else {
      player.play().then(()=>setEnabled(true)).catch(()=>{ if (player.loop) setEnabled(false); });
    }
  },[ringing]);
  function enable() {
    const player = audio.current;
    player.loop = ringing;
    player.play().then(()=>setEnabled(true)).catch(()=>setEnabled(false));
  }
  return {enabled,enable};
}
