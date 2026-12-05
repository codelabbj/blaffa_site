'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Étapes d'un parcours (dépôt, retrait) liées à l'historique du navigateur :
 * le bouton « retour » (Android / navigateur) revient à l'étape précédente au lieu de quitter la page.
 * `order` donne le sens : aller vers une étape plus haute ajoute une entrée, revenir à la précédente fait history.back().
 */
export function useStepHistory<S extends string>(initial: S, order: readonly S[]) {
  const [step, setStepRaw] = useState<S>(initial);
  const stack = useRef<S[]>([]);
  const cur = useRef(step);
  cur.current = step;

  useEffect(() => {
    const onPop = () => {
      const prev = stack.current.pop();
      if (prev !== undefined) setStepRaw(prev);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = useCallback((s: S) => {
    const from = cur.current;
    if (s === from) return;
    const backward = order.indexOf(s) < order.indexOf(from);
    if (backward) {
      if (stack.current[stack.current.length - 1] === s) { window.history.back(); return; }
      stack.current = stack.current.filter((x) => order.indexOf(x) < order.indexOf(s));
      setStepRaw(s);
      return;
    }
    stack.current.push(from);
    window.history.pushState({ ...(window.history.state || {}), flowStep: s }, '');
    setStepRaw(s);
  }, [order]);

  /** Remise à zéro (nouveau parcours) : on oublie les étapes empilées. */
  const setStep = useCallback((s: S) => { stack.current = []; setStepRaw(s); }, []);

  return { step, go, setStep };
}
