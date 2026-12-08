import { useEffect, useRef } from "react";

interface SpectrumVisualizerProps {
  getAnalyser: () => AnalyserNode | null;
  isPlaying: boolean;
}

export function SpectrumVisualizer({ getAnalyser, isPlaying }: SpectrumVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const barCount = 32;
    const idleHeights = Array.from({ length: barCount }, (_, i) => {
      const wave = Math.sin((i / barCount) * Math.PI);
      return 0.12 + wave * 0.14;
    });

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const analyser = getAnalyser();
      const gap = 3;
      const barWidth = (width - gap * (barCount - 1)) / barCount;

      if (isPlaying && analyser) {
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);

        for (let i = 0; i < barCount; i++) {
          const binIdx = Math.min(data.length - 1, Math.floor((i / barCount) * data.length * 0.72));
          const norm = Math.max(0.08, data[binIdx] / 255);
          const barHeight = norm * height;
          const x = i * (barWidth + gap);
          const y = height - barHeight;

          ctx.fillStyle = norm > 0.62 ? "#E11D48" : norm > 0.35 ? "#F43F5E" : "#52525B";
          ctx.fillRect(x, y, barWidth, barHeight);
        }
      } else {
        for (let i = 0; i < barCount; i++) {
          const barHeight = idleHeights[i] * height;
          const x = i * (barWidth + gap);
          const y = height - barHeight;
          ctx.fillStyle = "#27272A";
          ctx.fillRect(x, y, barWidth, barHeight);
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [getAnalyser, isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      width={320}
      height={44}
      className="w-full h-11 block"
      aria-label="Live audio frequency spectrum"
    />
  );
}
