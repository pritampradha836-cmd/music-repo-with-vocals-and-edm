import { Download, Play, RotateCcw, Square, Trash2, Volume2, VolumeX } from "lucide-react";
import { CHANNELS, type BeatPattern, type ChannelKey } from "../types/studio";

interface BeatSequencerProps {
  pattern: BeatPattern;
  bpm: number;
  swing: number;
  musicalKey: string;
  isPlaying: boolean;
  activeStep: number;
  muted: Record<ChannelKey, boolean>;
  isExportingWav: boolean;
  onTogglePlay: () => void;
  onToggleStep: (channel: ChannelKey, step: number) => void;
  onCycleBassNote: (step: number) => void;
  onToggleMute: (channel: ChannelKey) => void;
  onPreviewChannel: (channel: ChannelKey) => void;
  onBpmChange: (bpm: number) => void;
  onSwingChange: (swing: number) => void;
  onFilterChange: (cutoff: number) => void;
  onDriveChange: (drive: number) => void;
  onResetPattern: () => void;
  onClearPattern: () => void;
  onExportWav: () => void;
}

const NOTE_LABELS: Record<number, string> = {
  [-2]: "-2",
  0: "R",
  3: "+3",
  5: "+5",
  7: "+7",
  10: "+10",
};

function formatSemitone(semi: number): string {
  if (NOTE_LABELS[semi]) return NOTE_LABELS[semi];
  return semi > 0 ? `+${semi}` : `${semi}`;
}

export function BeatSequencer({
  pattern,
  bpm,
  swing,
  musicalKey,
  isPlaying,
  activeStep,
  muted,
  isExportingWav,
  onTogglePlay,
  onToggleStep,
  onCycleBassNote,
  onToggleMute,
  onPreviewChannel,
  onBpmChange,
  onSwingChange,
  onFilterChange,
  onDriveChange,
  onResetPattern,
  onClearPattern,
  onExportWav,
}: BeatSequencerProps) {
  return (
    <section
      id="sequencer"
      className="border-t border-[#26262C] bg-[#0D0D10] py-14"
      aria-labelledby="sequencer-heading"
    >
      <div className="mx-auto max-w-[1320px] px-6 lg:px-8">
        {/* Header Row */}
        <div className="flex flex-col gap-5 pb-8 border-b border-[#26262C] lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-medium text-[#A1A1AA]">
              Live Web Audio Synthesizer · Zero API Cost
            </p>
            <h2
              id="sequencer-heading"
              className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F5]"
            >
              16-Step Baile Techno Sequencer
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onTogglePlay}
              className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48] ${
                isPlaying
                  ? "bg-[#27272A] text-white hover:bg-[#3F3F46]"
                  : "bg-[#E11D48] text-white hover:bg-[#BE123C]"
              }`}
            >
              {isPlaying ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
              {isPlaying ? "Stop Beat" : "Play Beat"}
            </button>

            <button
              type="button"
              onClick={onExportWav}
              disabled={isExportingWav}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2E2E36] bg-[#16161B] px-4 py-2.5 text-sm font-medium text-[#F4F4F5] hover:bg-[#1F1F26] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {isExportingWav ? "Rendering WAV..." : "Export 8-Bar WAV"}
            </button>

            <button
              type="button"
              onClick={onResetPattern}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#26262C] px-3.5 py-2.5 text-sm font-medium text-[#A1A1AA] hover:text-white hover:border-[#3F3F46] transition-colors whitespace-nowrap shrink-0"
              title="Reset to track preset pattern"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>

            <button
              type="button"
              onClick={onClearPattern}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#26262C] px-3.5 py-2.5 text-sm font-medium text-[#A1A1AA] hover:text-white hover:border-[#3F3F46] transition-colors whitespace-nowrap shrink-0"
              title="Clear all steps"
            >
              <Trash2 className="h-4 w-4" />
              Clear
            </button>
          </div>
        </div>

        {/* Live Sound Shaping Controls */}
        <div className="grid grid-cols-1 gap-6 py-7 border-b border-[#26262C] sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="bpm-slider" className="font-medium text-[#A1A1AA]">
                Tempo
              </label>
              <span className="font-mono tabular-nums text-[#F4F4F5] font-medium">
                {bpm} BPM
              </span>
            </div>
            <input
              id="bpm-slider"
              type="range"
              min={118}
              max={155}
              step={1}
              value={bpm}
              onChange={(e) => onBpmChange(Number(e.target.value))}
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="filter-slider" className="font-medium text-[#A1A1AA]">
                Bass &amp; Stab Filter
              </label>
              <span className="font-mono tabular-nums text-[#F4F4F5] font-medium">
                {pattern.filterCutoff} Hz
              </span>
            </div>
            <input
              id="filter-slider"
              type="range"
              min={220}
              max={4600}
              step={20}
              value={pattern.filterCutoff}
              onChange={(e) => onFilterChange(Number(e.target.value))}
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="drive-slider" className="font-medium text-[#A1A1AA]">
                Analog Overdrive
              </label>
              <span className="font-mono tabular-nums text-[#F4F4F5] font-medium">
                {pattern.drive}%
              </span>
            </div>
            <input
              id="drive-slider"
              type="range"
              min={10}
              max={95}
              step={1}
              value={pattern.drive}
              onChange={(e) => onDriveChange(Number(e.target.value))}
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="swing-slider" className="font-medium text-[#A1A1AA]">
                Baile Swing
              </label>
              <span className="font-mono tabular-nums text-[#F4F4F5] font-medium">
                {Math.round(swing * 100)}%
              </span>
            </div>
            <input
              id="swing-slider"
              type="range"
              min={0}
              max={0.32}
              step={0.02}
              value={swing}
              onChange={(e) => onSwingChange(Number(e.target.value))}
              className="studio-slider w-full"
            />
          </div>
        </div>

        {/* 16-Step Matrix */}
        <div className="mt-7 overflow-x-auto pb-2">
          <div className="min-w-[820px]">
            {/* Step Number Ruler */}
            <div className="grid grid-cols-[210px_repeat(16,minmax(0,1fr))] items-center gap-1.5 pb-3">
              <div className="text-xs font-medium text-[#71717A]">
                Voice · {musicalKey}
              </div>
              {Array.from({ length: 16 }, (_, step) => {
                const isBeat = step % 4 === 0;
                const isCurrent = activeStep === step;
                return (
                  <div
                    key={step}
                    className={`text-center font-mono text-[11px] tabular-nums transition-colors ${
                      isCurrent
                        ? "text-[#E11D48] font-semibold"
                        : isBeat
                        ? "text-[#D4D4D8]"
                        : "text-[#52525B]"
                    }`}
                  >
                    {String(step + 1).padStart(2, "0")}
                  </div>
                );
              })}
            </div>

            {/* Channel Rows */}
            <div className="divide-y divide-[#1E1E24] border-y border-[#26262C]">
              {CHANNELS.map((ch) => {
                const isMuted = muted[ch.key];
                const steps = pattern[ch.key];
                return (
                  <div
                    key={ch.key}
                    className="grid grid-cols-[210px_repeat(16,minmax(0,1fr))] items-center gap-1.5 py-2.5"
                  >
                    <div className="flex items-center justify-between pr-3">
                      <button
                        type="button"
                        onClick={() => onPreviewChannel(ch.key)}
                        className="text-left group focus-visible:outline-none"
                        title={`Audition ${ch.label}`}
                      >
                        <div
                          className={`text-sm font-medium transition-colors group-hover:text-white ${
                            isMuted ? "text-[#52525B] line-through" : "text-[#F4F4F5]"
                          }`}
                        >
                          {ch.label}
                        </div>
                        <div className="text-[11px] text-[#71717A]">{ch.role}</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleMute(ch.key)}
                        aria-label={isMuted ? `Unmute ${ch.label}` : `Mute ${ch.label}`}
                        className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                          isMuted
                            ? "border-[#E11D48]/50 bg-[#E11D48]/15 text-[#FB7185]"
                            : "border-[#26262C] bg-[#141418] text-[#A1A1AA] hover:text-white"
                        }`}
                      >
                        {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                      </button>
                    </div>

                    {steps.map((active, stepIdx) => {
                      const isCurrent = activeStep === stepIdx;
                      const isQuarterStart = stepIdx % 4 === 0;
                      return (
                        <button
                          key={stepIdx}
                          type="button"
                          onClick={() => onToggleStep(ch.key, stepIdx)}
                          aria-label={`${ch.shortLabel} step ${stepIdx + 1} ${active ? "on" : "off"}`}
                          aria-pressed={active}
                          className={`h-11 rounded-md border transition-all duration-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E11D48] ${
                            active
                              ? isCurrent
                                ? "border-[#FDA4AF] bg-[#FB7185] shadow-[0_0_16px_rgba(225,29,72,0.55)]"
                                : isMuted
                                ? "border-[#3F3F46] bg-[#27272A]"
                                : "border-[#E11D48] bg-[#E11D48]"
                              : isCurrent
                              ? "border-[#52525B] bg-[#27272A]"
                              : isQuarterStart
                              ? "border-[#26262C] bg-[#17171C] hover:border-[#3F3F46]"
                              : "border-[#1E1E24] bg-[#121216] hover:border-[#3F3F46]"
                          }`}
                        />
                      );
                    })}
                  </div>
                );
              })}

              {/* Bassline Semitone Pitch Row */}
              <div className="grid grid-cols-[210px_repeat(16,minmax(0,1fr))] items-center gap-1.5 py-2.5 bg-[#0A0A0D]">
                <div className="pr-3">
                  <div className="text-xs font-medium text-[#A1A1AA]">Reese Pitch Offset</div>
                  <div className="text-[11px] text-[#71717A]">Click step to cycle interval</div>
                </div>
                {pattern.bassNotes.map((semi, idx) => {
                  const hasBass = pattern.reese[idx];
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onCycleBassNote(idx)}
                      className={`h-8 rounded border font-mono text-[11px] tabular-nums transition-colors ${
                        hasBass
                          ? "border-[#3F3F46] bg-[#18181D] text-[#F4F4F5] hover:border-[#E11D48]"
                          : "border-[#1C1C21] bg-[#101014] text-[#52525B] hover:text-[#A1A1AA]"
                      }`}
                      title={`Cycle bass pitch at step ${idx + 1}`}
                    >
                      {formatSemitone(semi)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
