'use client';

import { useEffect } from 'react';

export function RevealAnswer() {
  useEffect(() => {
    function reveal() {
      const answer = document.getElementById(window.location.hash.slice(1));
      const section = answer?.closest('details');
      if (!section) return;
      section.open = true;
      section.scrollIntoView({ block: 'start' });
    }
    reveal();
    window.addEventListener('hashchange', reveal);
    return () => window.removeEventListener('hashchange', reveal);
  }, []);
  return null;
}
