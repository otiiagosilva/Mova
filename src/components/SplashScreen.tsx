import React, { useEffect, useState } from 'react';
import { MovaLogo } from './MovaLogo';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      const quickTimer = window.setTimeout(onComplete, 450);
      return () => window.clearTimeout(quickTimer);
    }

    const exitTimer = window.setTimeout(() => setExiting(true), 2500);
    const doneTimer = window.setTimeout(onComplete, 3000);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      role="status"
      aria-label="Inicializando MOVA"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B2D5B] text-white transition-opacity duration-500 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ animation: 'movaFadeIn 0.5s ease-out forwards' }}
    >
      <div className="flex flex-col items-center text-center px-6">
        <div
          style={{
            opacity: 0,
            animation: 'movaScaleIn 0.7s cubic-bezier(0.16, 1, 0.3, 1) 0.5s forwards',
          }}
        >
          <MovaLogo variant="light" showWordmark={false} size="xl" animateAccent />
        </div>

        <h1
          className="mt-6 text-3xl font-bold tracking-[0.26em] text-white"
          style={{
            opacity: 0,
            animation: 'movaSlideUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) 1.2s forwards',
          }}
        >
          MOVA
        </h1>

        <p
          className="mt-2.5 text-sm font-medium tracking-wide text-[#E6ECF4]/85"
          style={{
            opacity: 0,
            animation: 'movaFadeIn 0.7s ease-out 1.85s forwards',
          }}
        >
          Cada ganho conta.
        </p>
      </div>
    </div>
  );
};
