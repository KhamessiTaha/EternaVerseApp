// src/components/game/ui/useGenesis.js
//
// The Genesis Directive's state (game/firstSession.js) as a React hook, for the
// pieces of HUD that change shape while a new warden is being inducted.
import { useEffect, useState } from 'react';
import { onGenesis } from '../firstSession';

export function useGenesis() {
  const [snap, setSnap] = useState({ active: false, finished: false, done: new Set() });
  useEffect(() => {
    const off = onGenesis(setSnap);
    return () => { off(); };
  }, []);
  return snap;
}
