import React, { useRef, useEffect, useState } from 'react';

interface AudioVisualizerBackgroundProps {
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  isSent: boolean;
}

const BAR_COUNT = 45;
const BAR_GAP = 2;
const MIN_HEIGHT = 40;
const MAX_HEIGHT = 60;

export const AudioVisualizerBackground: React.FC<AudioVisualizerBackgroundProps> = ({
  analyserNode,
  isPlaying,
  isSent,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  // Fade in immediately when playback starts
  if (isPlaying && !isVisible) {
    setIsVisible(true);
  }

  // Delay hiding to allow the fade-out animation
  useEffect(() => {
    if (isPlaying) return;
    const timeout = setTimeout(() => setIsVisible(false), 300);
    return () => clearTimeout(timeout);
  }, [isPlaying]);

  // Animation loop
  useEffect(() => {
    if (!analyserNode || !canvasRef.current || !containerRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size based on container
    const resizeCanvas = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;

      // Calculate height: min(MAX_HEIGHT, 50% of container)
      const containerHeight = rect.height;
      const visualizerHeight = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, containerHeight * 0.5));

      canvas.width = rect.width * dpr;
      canvas.height = visualizerHeight * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${visualizerHeight}px`;
      ctx.scale(dpr, dpr);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // fftSize (128 → 64 bins) is configured by AudioMessage, which owns the analyser
    const bufferLength = analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    // Colors based on sent/received
    const barColor = isSent
      ? 'rgba(52, 104, 236, 0.35)' // brand-500 with low opacity
      : 'rgba(107, 114, 128, 0.35)'; // gray-500 with low opacity

    const draw = () => {
      if (!ctx || !canvas) return;

      const width = canvas.width / (window.devicePixelRatio || 1);
      const height = canvas.height / (window.devicePixelRatio || 1);

      // Clear canvas
      ctx.clearRect(0, 0, width, height);

      if (!isPlaying) {
        animationFrameRef.current = requestAnimationFrame(draw);
        return;
      }

      // Get frequency data
      analyserNode.getByteFrequencyData(dataArray);

      // Calculate bar dimensions
      const totalGapWidth = (BAR_COUNT - 1) * BAR_GAP;
      const barWidth = (width - totalGapWidth) / BAR_COUNT;

      // Draw bars
      ctx.fillStyle = barColor;

      for (let i = 0; i < BAR_COUNT; i++) {
        // Map bar index to frequency data index
        const dataIndex = Math.floor((i / BAR_COUNT) * bufferLength);
        const value = dataArray[dataIndex] || 0;

        // Normalize value (0-255) to bar height (2px to full height)
        const normalizedValue = value / 255;
        const barHeight = Math.max(2, normalizedValue * height);

        const x = i * (barWidth + BAR_GAP);
        const y = height - barHeight; // Align to bottom

        // Draw flat-topped bar
        ctx.fillRect(x, y, barWidth, barHeight);
      }

      animationFrameRef.current = requestAnimationFrame(draw);
    };

    // Start animation loop
    animationFrameRef.current = requestAnimationFrame(draw);

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [analyserNode, isPlaying, isSent]);

  // Don't render if never been visible
  if (!isVisible && !isPlaying) return null;

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 overflow-hidden pointer-events-none z-0 transition-opacity duration-300 ${
        isPlaying ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <canvas
        ref={canvasRef}
        className="absolute bottom-0 left-0 w-full"
      />
    </div>
  );
};
