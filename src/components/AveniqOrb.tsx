import React from 'react';

interface AveniqOrbProps {
  state: 'idle' | 'listening' | 'processing' | 'speaking';
  size?: number;
}

export const AveniqOrb: React.FC<AveniqOrbProps> = ({ state, size = 120 }) => {
  return (
    <div
      className={`orb-wrap ${state}`}
      style={{ width: size + 44, height: size + 44 }}
      aria-label={`AVENIQ presence: ${state}`}
    >
      <div
        className="orb-ring"
        style={{ width: size + 28, height: size + 28 }}
      />
      <div
        className="orb-ring"
        style={{ width: size + 44, height: size + 44, opacity: 0.45 }}
      />
      <div
        className="orb-core"
        style={{ width: size, height: size }}
      />
    </div>
  );
};
