import { useRef, useEffect, useCallback } from 'react';
import type { EmojiCategory } from '../../../utils/emojiUtils';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  type: 'sparkle' | 'tear' | 'heart' | 'confetti' | 'anger' | 'exclamation' | 'question' | 'paw' | 'steam' | 'petal' | 'ember' | 'ring' | 'star' | 'dot';
  rotation: number;
  rotationSpeed: number;
  opacity: number;
  scale: number;
  trail?: { x: number; y: number }[];
}

interface ParticleCanvasProps {
  category: EmojiCategory;
  isAnimating: boolean;
  isClickEffect: boolean;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

// Click effect burst configuration - MUCH more dramatic
const clickBurstConfig = {
  particleCount: 60,
  ringCount: 3,
  starCount: 12,
  dotCount: 40,
  burstVelocity: 18,
  ringExpandSpeed: 10,
  duration: 120, // Longer duration for more visible effect
};

// Regular animation particle configs (same as before but enhanced)
const categoryParticleConfig: Record<EmojiCategory, {
  type: Particle['type'];
  count: number;
  colors: string[];
  gravity: number;
  spread: number;
  initialVelocity: number;
  lifespan: number;
}> = {
  happy: {
    type: 'sparkle',
    count: 15,
    colors: ['#FFD700', '#FFA500', '#FF69B4', '#87CEEB', '#98FB98', '#FF6B6B', '#4ECDC4'],
    gravity: -0.02,
    spread: 2.5,
    initialVelocity: 4,
    lifespan: 90,
  },
  sad: {
    type: 'tear',
    count: 10,
    colors: ['#87CEEB', '#ADD8E6', '#B0E0E6', '#AFEEEE', '#5DADE2'],
    gravity: 0.18,
    spread: 0.6,
    initialVelocity: 0.8,
    lifespan: 120,
  },
  angry: {
    type: 'anger',
    count: 14,
    colors: ['#FF4444', '#FF6B6B', '#FF8888', '#FFA07A', '#E74C3C', '#C0392B'],
    gravity: -0.06,
    spread: 3,
    initialVelocity: 5,
    lifespan: 70,
  },
  love: {
    type: 'heart',
    count: 14,
    colors: ['#FF69B4', '#FF1493', '#FF6B6B', '#FFB6C1', '#FFC0CB', '#E91E63', '#F48FB1'],
    gravity: -0.04,
    spread: 2,
    initialVelocity: 3,
    lifespan: 100,
  },
  surprised: {
    type: 'exclamation',
    count: 12,
    colors: ['#FFD700', '#FFA500', '#FF6347', '#FFFF00', '#FFE135'],
    gravity: -0.05,
    spread: 2.5,
    initialVelocity: 4,
    lifespan: 80,
  },
  thinking: {
    type: 'question',
    count: 8,
    colors: ['#9370DB', '#8A2BE2', '#BA55D3', '#DDA0DD', '#9B59B6'],
    gravity: -0.025,
    spread: 1.2,
    initialVelocity: 2,
    lifespan: 110,
  },
  celebration: {
    type: 'confetti',
    count: 30,
    colors: ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F39C12', '#E74C3C', '#9B59B6'],
    gravity: 0.1,
    spread: 4,
    initialVelocity: 7,
    lifespan: 120,
  },
  hands: {
    type: 'sparkle',
    count: 12,
    colors: ['#FFD700', '#FFA500', '#FF8C00', '#F39C12'],
    gravity: 0,
    spread: 2.5,
    initialVelocity: 3.5,
    lifespan: 70,
  },
  animals: {
    type: 'paw',
    count: 10,
    colors: ['#DEB887', '#D2B48C', '#BC8F8F', '#F5DEB3', '#FFDAB9'],
    gravity: 0.03,
    spread: 2,
    initialVelocity: 2.5,
    lifespan: 90,
  },
  food: {
    type: 'steam',
    count: 14,
    colors: ['#FFFFFF', '#F5F5F5', '#DCDCDC', '#E8E8E8', '#F0F0F0'],
    gravity: -0.05,
    spread: 1,
    initialVelocity: 1.5,
    lifespan: 100,
  },
  nature: {
    type: 'petal',
    count: 16,
    colors: ['#FFB7C5', '#FFDAB9', '#E6E6FA', '#F0FFF0', '#FFF0F5', '#98FB98', '#DDA0DD'],
    gravity: 0.04,
    spread: 1.5,
    initialVelocity: 2,
    lifespan: 140,
  },
  default: {
    type: 'sparkle',
    count: 12,
    colors: ['#FFD700', '#C0C0C0', '#87CEEB', '#98FB98', '#DDA0DD'],
    gravity: -0.015,
    spread: 2,
    initialVelocity: 3,
    lifespan: 80,
  },
};

// Get category-specific colors for click burst
const getCategoryColors = (category: EmojiCategory): string[] => {
  return categoryParticleConfig[category].colors;
};

export function ParticleCanvas({
  category,
  isAnimating,
  isClickEffect,
  width,
  height,
  centerX,
  centerY,
}: ParticleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const animationFrameRef = useRef<number | null>(null);
  const hasSpawnedRef = useRef(false);
  const hasClickSpawnedRef = useRef(false);

  // Create a regular animation particle
  const createParticle = useCallback((config: typeof categoryParticleConfig[EmojiCategory]): Particle => {
    const angle = Math.random() * Math.PI * 2;
    const velocity = config.initialVelocity * (0.5 + Math.random() * 0.5);
    const spread = config.spread;

    return {
      x: centerX + (Math.random() - 0.5) * 30,
      y: centerY + (Math.random() - 0.5) * 30,
      vx: Math.cos(angle) * velocity * spread,
      vy: Math.sin(angle) * velocity * spread - 1,
      life: config.lifespan,
      maxLife: config.lifespan,
      size: 5 + Math.random() * 10,
      color: config.colors[Math.floor(Math.random() * config.colors.length)],
      type: config.type,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.3,
      opacity: 1,
      scale: 1,
    };
  }, [centerX, centerY]);

  // Create click burst particles - DRAMATIC effect
  const createClickBurstParticles = useCallback((colors: string[]): Particle[] => {
    const particles: Particle[] = [];

    // Main burst particles - stars shooting outward
    for (let i = 0; i < clickBurstConfig.starCount; i++) {
      const angle = (i / clickBurstConfig.starCount) * Math.PI * 2;
      const velocity = clickBurstConfig.burstVelocity * (0.8 + Math.random() * 0.4);
      particles.push({
        x: centerX,
        y: centerY,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life: clickBurstConfig.duration,
        maxLife: clickBurstConfig.duration,
        size: 15 + Math.random() * 10,
        color: colors[Math.floor(Math.random() * colors.length)],
        type: 'star',
        rotation: angle,
        rotationSpeed: 0.1,
        opacity: 1,
        scale: 1,
        trail: [],
      });
    }

    // Expanding rings
    for (let i = 0; i < clickBurstConfig.ringCount; i++) {
      particles.push({
        x: centerX,
        y: centerY,
        vx: 0,
        vy: 0,
        life: clickBurstConfig.duration - i * 10,
        maxLife: clickBurstConfig.duration - i * 10,
        size: 10,
        color: colors[i % colors.length],
        type: 'ring',
        rotation: 0,
        rotationSpeed: 0,
        opacity: 0.8,
        scale: 1,
      });
    }

    // Scattered dots - lots of small particles
    for (let i = 0; i < clickBurstConfig.dotCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = clickBurstConfig.burstVelocity * (0.3 + Math.random() * 0.7);
      particles.push({
        x: centerX + (Math.random() - 0.5) * 20,
        y: centerY + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life: clickBurstConfig.duration * (0.6 + Math.random() * 0.4),
        maxLife: clickBurstConfig.duration,
        size: 3 + Math.random() * 6,
        color: colors[Math.floor(Math.random() * colors.length)],
        type: 'dot',
        rotation: 0,
        rotationSpeed: 0,
        opacity: 1,
        scale: 1,
      });
    }

    // Secondary sparkle burst - delayed slightly
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = clickBurstConfig.burstVelocity * 0.6;
      particles.push({
        x: centerX,
        y: centerY,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 2,
        life: clickBurstConfig.duration * 0.8,
        maxLife: clickBurstConfig.duration * 0.8,
        size: 8 + Math.random() * 8,
        color: colors[Math.floor(Math.random() * colors.length)],
        type: 'sparkle',
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.4,
        opacity: 1,
        scale: 1,
      });
    }

    return particles;
  }, [centerX, centerY]);

  const drawParticle = useCallback((ctx: CanvasRenderingContext2D, particle: Particle) => {
    ctx.save();
    ctx.translate(particle.x, particle.y);
    ctx.rotate(particle.rotation);
    ctx.globalAlpha = particle.opacity;
    ctx.scale(particle.scale, particle.scale);

    switch (particle.type) {
      case 'star':
        // Draw trail first
        if (particle.trail && particle.trail.length > 1) {
          ctx.save();
          ctx.rotate(-particle.rotation); // Unrotate for trail
          ctx.translate(-particle.x, -particle.y);
          ctx.beginPath();
          ctx.moveTo(particle.trail[0].x, particle.trail[0].y);
          for (let i = 1; i < particle.trail.length; i++) {
            ctx.lineTo(particle.trail[i].x, particle.trail[i].y);
          }
          ctx.strokeStyle = particle.color;
          ctx.lineWidth = particle.size * 0.3;
          ctx.lineCap = 'round';
          ctx.globalAlpha = particle.opacity * 0.5;
          ctx.stroke();
          ctx.restore();
          ctx.globalAlpha = particle.opacity;
        }
        // Six-pointed star with glow
        ctx.shadowColor = particle.color;
        ctx.shadowBlur = 15;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (i * Math.PI) / 3;
          const outerRadius = particle.size;
          const innerRadius = particle.size * 0.4;
          ctx.lineTo(Math.cos(angle) * outerRadius, Math.sin(angle) * outerRadius);
          ctx.lineTo(
            Math.cos(angle + Math.PI / 6) * innerRadius,
            Math.sin(angle + Math.PI / 6) * innerRadius
          );
        }
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        break;

      case 'ring': {
        // Expanding ring with gradient
        const ringSize = particle.size * (1 + (1 - particle.life / particle.maxLife) * 15);
        ctx.strokeStyle = particle.color;
        ctx.lineWidth = 3 * particle.opacity;
        ctx.shadowColor = particle.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(0, 0, ringSize, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
        break;
      }

      case 'dot': {
        // Glowing dot
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, particle.size);
        gradient.addColorStop(0, particle.color);
        gradient.addColorStop(0.5, particle.color);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, particle.size, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'sparkle':
        // Four-pointed star with glow
        ctx.shadowColor = particle.color;
        ctx.shadowBlur = 8;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const angle = (i * Math.PI) / 2;
          const outerRadius = particle.size;
          const innerRadius = particle.size * 0.3;
          ctx.lineTo(Math.cos(angle) * outerRadius, Math.sin(angle) * outerRadius);
          ctx.lineTo(
            Math.cos(angle + Math.PI / 4) * innerRadius,
            Math.sin(angle + Math.PI / 4) * innerRadius
          );
        }
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        break;

      case 'tear':
        // Teardrop shape
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.moveTo(0, -particle.size);
        ctx.bezierCurveTo(
          particle.size * 0.5, -particle.size * 0.5,
          particle.size * 0.5, particle.size * 0.3,
          0, particle.size * 0.5
        );
        ctx.bezierCurveTo(
          -particle.size * 0.5, particle.size * 0.3,
          -particle.size * 0.5, -particle.size * 0.5,
          0, -particle.size
        );
        ctx.fill();
        break;

      case 'heart': {
        // Heart shape with glow
        ctx.shadowColor = particle.color;
        ctx.shadowBlur = 6;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        const s = particle.size * 0.7;
        ctx.moveTo(0, s * 0.3);
        ctx.bezierCurveTo(-s, -s * 0.5, -s * 0.5, -s, 0, -s * 0.3);
        ctx.bezierCurveTo(s * 0.5, -s, s, -s * 0.5, 0, s * 0.3);
        ctx.fill();
        ctx.shadowBlur = 0;
        break;
      }

      case 'confetti':
        // Rectangle confetti with rotation
        ctx.fillStyle = particle.color;
        ctx.fillRect(-particle.size / 2, -particle.size / 4, particle.size, particle.size / 2);
        break;

      case 'anger': {
        // Anger symbol with glow
        ctx.shadowColor = particle.color;
        ctx.shadowBlur = 8;
        ctx.strokeStyle = particle.color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        const aSize = particle.size * 0.6;
        ctx.beginPath();
        ctx.moveTo(-aSize, -aSize);
        ctx.lineTo(aSize, aSize);
        ctx.moveTo(aSize, -aSize);
        ctx.lineTo(-aSize, aSize);
        ctx.stroke();
        ctx.shadowBlur = 0;
        break;
      }

      case 'exclamation':
        // Star burst
        ctx.shadowColor = particle.color;
        ctx.shadowBlur = 8;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (i * Math.PI) / 3;
          const outerRadius = particle.size;
          const innerRadius = particle.size * 0.5;
          ctx.lineTo(Math.cos(angle) * outerRadius, Math.sin(angle) * outerRadius);
          ctx.lineTo(
            Math.cos(angle + Math.PI / 6) * innerRadius,
            Math.sin(angle + Math.PI / 6) * innerRadius
          );
        }
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        break;

      case 'question':
        // Bubble with glow
        ctx.shadowColor = particle.color;
        ctx.shadowBlur = 6;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(0, 0, particle.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        break;

      case 'paw': {
        // Paw print
        ctx.fillStyle = particle.color;
        const pSize = particle.size * 0.35;
        ctx.beginPath();
        ctx.ellipse(0, pSize * 0.5, pSize * 1.2, pSize, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          const tx = (i - 1) * pSize * 0.8;
          ctx.arc(tx, -pSize * 0.5, pSize * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'steam':
        // Wispy steam
        ctx.fillStyle = particle.color;
        ctx.globalAlpha = particle.opacity * 0.5;
        ctx.beginPath();
        ctx.arc(0, 0, particle.size, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'petal':
        // Flower petal
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, particle.size * 0.35, particle.size * 0.9, particle.rotation, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'ember': {
        // Glowing ember
        const emberGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, particle.size);
        emberGradient.addColorStop(0, particle.color);
        emberGradient.addColorStop(1, 'transparent');
        ctx.fillStyle = emberGradient;
        ctx.beginPath();
        ctx.arc(0, 0, particle.size, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }, []);

  const updateParticle = useCallback((particle: Particle, isClick: boolean) => {
    // Store trail for star particles
    if (particle.type === 'star' && particle.trail) {
      particle.trail.push({ x: particle.x, y: particle.y });
      if (particle.trail.length > 8) {
        particle.trail.shift();
      }
    }

    particle.x += particle.vx;
    particle.y += particle.vy;

    // Apply different physics based on click vs regular animation
    if (isClick) {
      // Click particles slow down more dramatically
      particle.vx *= 0.96;
      particle.vy *= 0.96;
      particle.vy += 0.15; // Gentle gravity
    } else {
      const config = categoryParticleConfig[category];
      particle.vy += config.gravity;
    }

    particle.rotation += particle.rotationSpeed;
    particle.life--;

    // Easing for opacity - faster fade at the end
    const lifeRatio = particle.life / particle.maxLife;
    particle.opacity = Math.pow(lifeRatio, 0.5);

    // Scale down slightly at end of life
    if (lifeRatio < 0.3) {
      particle.scale = lifeRatio / 0.3;
    }

    // Special behaviors per type
    if (particle.type === 'steam') {
      particle.size *= 1.015;
      particle.vx *= 0.98;
    } else if (particle.type === 'petal') {
      particle.vx += Math.sin(particle.life * 0.1) * 0.08;
    } else if (particle.type === 'confetti') {
      particle.rotationSpeed *= 0.995;
    } else if (particle.type === 'ring') {
      // Rings just expand and fade
      particle.opacity = Math.pow(lifeRatio, 1.5);
    }

    return particle.life > 0;
  }, [category]);

  // Returns a frame callback that re-schedules itself while particles remain
  const animate = useCallback(() => {
    const frame = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, width, height);

      particlesRef.current = particlesRef.current.filter((particle) => {
        const alive = updateParticle(particle, isClickEffect);
        if (alive) {
          drawParticle(ctx, particle);
        }
        return alive;
      });

      if (particlesRef.current.length > 0) {
        animationFrameRef.current = requestAnimationFrame(frame);
      } else {
        animationFrameRef.current = null;
      }
    };
    frame();
  }, [width, height, updateParticle, drawParticle, isClickEffect]);

  // Handle click effect spawn
  useEffect(() => {
    if (isClickEffect && !hasClickSpawnedRef.current) {
      hasClickSpawnedRef.current = true;
      const colors = getCategoryColors(category);
      const burstParticles = createClickBurstParticles(colors);
      particlesRef.current = [...particlesRef.current, ...burstParticles];

      // Start animation loop with slight delay to ensure canvas is ready
      setTimeout(() => {
        if (!animationFrameRef.current) {
          animationFrameRef.current = requestAnimationFrame(animate);
        }
      }, 0);
    }

    if (!isClickEffect) {
      hasClickSpawnedRef.current = false;
    }
  }, [isClickEffect, category, createClickBurstParticles, animate]);

  // Handle regular animation spawn
  useEffect(() => {
    if (isAnimating && !isClickEffect && !hasSpawnedRef.current) {
      hasSpawnedRef.current = true;
      const config = categoryParticleConfig[category];

      // Spawn particles with stagger
      for (let i = 0; i < config.count; i++) {
        setTimeout(() => {
          particlesRef.current.push(createParticle(config));
          // Start animation loop if not running (with delay to ensure canvas is ready)
          setTimeout(() => {
            if (!animationFrameRef.current) {
              animationFrameRef.current = requestAnimationFrame(animate);
            }
          }, 0);
        }, i * 40);
      }
    }

    if (!isAnimating && !isClickEffect) {
      hasSpawnedRef.current = false;
    }
  }, [isAnimating, isClickEffect, category, createParticle, animate]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="pointer-events-none"
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        width: width,
        height: height,
      }}
    />
  );
}
