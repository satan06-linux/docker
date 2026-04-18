import { useRef, useCallback } from 'react';
import { motion } from 'framer-motion';

/**
 * Card3D — Mouse-tracking 3D tilt card
 *
 * Props:
 *   className   — additional classes
 *   intensity   — tilt strength (default 12)
 *   glare       — show glare reflection (default true)
 *   glow        — show glow on hover (default true)
 *   glowColor   — glow color (default primary)
 *   children
 */
export default function Card3D({
  children,
  className = '',
  intensity = 12,
  glare = true,
  glow = true,
  glowColor = 'rgba(14,165,233,0.3)',
  style = {},
}) {
  const cardRef  = useRef(null);
  const glareRef = useRef(null);

  const handleMouseMove = useCallback((e) => {
    const card = cardRef.current;
    if (!card) return;

    const rect   = card.getBoundingClientRect();
    const cx     = rect.left + rect.width  / 2;
    const cy     = rect.top  + rect.height / 2;
    const dx     = (e.clientX - cx) / (rect.width  / 2);
    const dy     = (e.clientY - cy) / (rect.height / 2);

    const rotateX = -dy * intensity;
    const rotateY =  dx * intensity;

    card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.02,1.02,1.02)`;
    card.style.boxShadow = glow
      ? `0 20px 60px rgba(0,0,0,0.5), 0 0 40px ${glowColor}`
      : '0 20px 60px rgba(0,0,0,0.5)';

    if (glare && glareRef.current) {
      const glareX = ((e.clientX - rect.left) / rect.width)  * 100;
      const glareY = ((e.clientY - rect.top)  / rect.height) * 100;
      glareRef.current.style.background = `radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.12) 0%, transparent 60%)`;
      glareRef.current.style.opacity = '1';
    }
  }, [intensity, glow, glowColor, glare]);

  const handleMouseLeave = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)';
    card.style.boxShadow = '';
    if (glare && glareRef.current) {
      glareRef.current.style.opacity = '0';
    }
  }, [glare]);

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`glass-card relative overflow-hidden ${className}`}
      style={{
        transition: 'transform 0.15s ease-out, box-shadow 0.15s ease-out',
        transformStyle: 'preserve-3d',
        ...style,
      }}
    >
      {/* Glare overlay */}
      {glare && (
        <div
          ref={glareRef}
          className="absolute inset-0 pointer-events-none z-10 rounded-[inherit]"
          style={{ opacity: 0, transition: 'opacity 0.15s ease' }}
        />
      )}
      {/* Top edge highlight */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />
      {children}
    </div>
  );
}
