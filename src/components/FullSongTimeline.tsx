import {
  AlertCircle,
  Download,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Square,
} from "lucide-react";
import { HOOK_VOICES, LEAD_VOICES } from "../data/presets";
import {
  buildSongTimeline,
  formatDuration,
  type PlaybackMode,
  type StudioTrack,
} from "../types/studio";

interface FullSongTimelineProps {
  track: StudioTrack;
  bpm: number;
  playbackMode: PlaybackMode;
  isPlaying: boolean;
  currentBar: number;
  currentSec: number;
  activeSectionIndex: number;
  vocalVolume: number;
  leadVoice: string;
  hookVoice: string;
  isGeneratingVocals: boolean;
  vocalProgress: { completed: number; total: number } | null;
  vocalError: string | null;
  isExportingFullSong: boolean;
  onPlaybackModeChange: (mode: PlaybackMode) => void;
  onTogglePlay: () => void;
  onRestartSong: () => void;
  onSeekToBar: (bar: number) => void;
  onVocalVolumeChange: (val: number) => void;
  onLeadVoiceChange: (voice: string) => void;
  onHookVoiceChange: (voice: string) => void;
  onGenerateAllVocals: () => void;
  onExportFullSong: () => void;
}

export function FullSongTimeline({
  track,
  bpm,
  playbackMode,
  isPlaying,
  currentBar,
  currentSec,
  activeSectionIndex,
  vocalVolume,
  leadVoice,
  hookVoice,
  isGeneratingVocals,
  vocalProgress,
  vocalError,
  isExportingFullSong,
  onPlaybackModeChange,
  onTogglePlay,
  onRestartSong,
  onSeekToBar,
  onVocalVolumeChange,
  onLeadVoiceChange,
  onHookVoiceChange,
  onGenerateAllVocals,
  onExportFullSong,
}: FullSongTimelineProps) {
  const { timeline, totalBars, totalSeconds } = buildSongTimeline(track.sections, bpm);
  const readyVocalsCount = track.sections.filter((s) => Boolean(s.vocalAudioUrl)).length;
  const activeSection = timeline[activeSectionIndex] ?? timeline[0];
  const progressPct = totalSeconds > 0 ? Math.min(100, (currentSec / totalSeconds) * 100) : 0;

  return (
    <section
      id="arrangement"
      className="border-t border-[#26262C] bg-[#0B0B0E] py-12"
      aria-labelledby="arrangement-heading"
    >
      <div className="mx-auto max-w-[1320px] px-6 lg:px-8">
        {/* Top Row: Title + Mode Switch + Core Actions */}
        <div className="flex flex-col gap-5 pb-6 border-b border-[#26262C] lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-medium text-[#A1A1AA]">
              Full-Length Song Arrangement ·{" "}
              <span className="font-mono tabular-nums text-[#F4F4F5]">
                {formatDuration(totalSeconds)}
              </span>{" "}
              ·{" "}
              <span className="font-mono tabular-nums text-[#D4D4D8]">{totalBars} Bars</span> ·{" "}
              <span className="font-mono tabular-nums text-[#D4D4D8]">
                {readyVocalsCount}/{track.sections.length} AI Vocal Stems
              </span>
            </p>
            <h2
              id="arrangement-heading"
              className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F5]"
            >
              Full Song Timeline &amp; English Vocal Mixer
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Segmented Mode Control */}
            <div className="inline-flex rounded-lg border border-[#26262C] bg-[#121215] p-1">
              <button
                type="button"
                onClick={() => onPlaybackModeChange("song")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  playbackMode === "song"
                    ? "bg-[#27272A] text-white"
                    : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                Full Song ({formatDuration(totalSeconds)})
              </button>
              <button
                type="button"
                onClick={() => onPlaybackModeChange("loop")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  playbackMode === "loop"
                    ? "bg-[#27272A] text-white"
                    : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                1-Bar Loop
              </button>
            </div>

            <button
              type="button"
              onClick={onGenerateAllVocals}
              disabled={isGeneratingVocals}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E11D48] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#BE123C] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isGeneratingVocals ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {vocalProgress
                    ? `Synthesizing Vocals (${vocalProgress.completed}/${vocalProgress.total})...`
                    : "Synthesizing Vocals..."}
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  {readyVocalsCount === track.sections.length
                    ? "Regenerate English Vocals"
                    : "Generate English Vocals"}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onExportFullSong}
              disabled={isExportingFullSong}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2E2E36] bg-[#16161B] px-4 py-2.5 text-sm font-medium text-[#F4F4F5] hover:bg-[#1F1F26] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isExportingFullSong ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Rendering {formatDuration(totalSeconds)} WAV...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Export Full Song WAV
                </>
              )}
            </button>
          </div>
        </div>

        {/* Vocal Error Banner */}
        {vocalError && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-4 py-3 text-xs text-[#FECDD3]"
          >
            <AlertCircle className="h-4 w-4 text-[#FB7185] shrink-0 mt-0.5" />
            <span>{vocalError}</span>
          </div>
        )}

        {/* Transport & Vocal Voice Controls */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          {/* Play / Restart / Timecode */}
          <div className="lg:col-span-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onTogglePlay}
              className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isPlaying
                  ? "bg-[#27272A] text-white hover:bg-[#3F3F46]"
                  : "bg-[#F4F4F5] text-[#09090B] hover:bg-white"
              }`}
            >
              {isPlaying ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  Pause Song
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  Play Full Song
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRestartSong}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#26262C] bg-[#121215] px-3.5 py-2.5 text-xs font-medium text-[#D4D4D8] hover:text-white hover:border-[#3F3F46] transition-colors whitespace-nowrap shrink-0"
              title="Restart from 0:00"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              0:00
            </button>

            <div className="ml-1 font-mono text-sm tabular-nums text-[#F4F4F5]">
              {formatDuration(currentSec)}{" "}
              <span className="text-[#71717A]">/ {formatDuration(totalSeconds)}</span>
              <span className="ml-3 text-xs text-[#A1A1AA]">
                Bar {currentBar + 1}/{totalBars}
              </span>
            </div>
          </div>

          {/* Voice Selectors & Vocal Mix Slider */}
          <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="lead-voice-select"
                className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
              >
                Lead Vocal Voice
              </label>
              <select
                id="lead-voice-select"
                value={leadVoice}
                onChange={(e) => onLeadVoiceChange(e.target.value)}
                className="w-full rounded-lg border border-[#26262C] bg-[#121215] px-3 py-2 text-xs text-[#F4F4F5] focus:border-[#E11D48] focus:outline-none"
              >
                {LEAD_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="hook-voice-select"
                className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
              >
                Hook Vocal Voice
              </label>
              <select
                id="hook-voice-select"
                value={hookVoice}
                onChange={(e) => onHookVoiceChange(e.target.value)}
                className="w-full rounded-lg border border-[#26262C] bg-[#121215] px-3 py-2 text-xs text-[#F4F4F5] focus:border-[#E11D48] focus:outline-none"
              >
                {HOOK_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-center">
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="vocal-mix-slider" className="font-medium text-[#A1A1AA]">
                  Vocal Level
                </label>
                <span className="font-mono tabular-nums text-[#F4F4F5]">
                  {Math.round(vocalVolume * 100)}%
                </span>
              </div>
              <input
                id="vocal-mix-slider"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={vocalVolume}
                onChange={(e) => onVocalVolumeChange(Number(e.target.value))}
                className="studio-slider w-full"
              />
            </div>
          </div>
        </div>

        {/* Interactive Arrangement Bar Timeline */}
        <div className="mt-7">
          <div className="flex items-center justify-between text-xs text-[#A1A1AA] mb-2">
            <span>
              Active Section:{" "}
              <strong className="font-semibold text-[#F4F4F5]">
                {activeSection?.label ?? "Intro"}
              </strong>{" "}
              · Click any block to jump
            </span>
            <span className="font-mono tabular-nums text-[#71717A]">
              {Math.round(progressPct)}% Complete
            </span>
          </div>

          {/* Smooth progress bar line */}
          <div className="h-1 w-full rounded-full bg-[#1C1C22] overflow-hidden mb-2.5">
            <div
              className="h-full bg-[#E11D48] transition-[width] duration-150 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Clickable Proportional Section Blocks */}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 lg:grid-cols-10">
            {timeline.map((sec) => {
              const isCurrent = playbackMode === "song" && sec.index === activeSectionIndex;
              const hasVocal = Boolean(track.sections[sec.index]?.vocalAudioUrl);
              const isPeak = sec.sectionType === "drop" || sec.sectionType === "hook";
              return (
                <button
                  key={`${sec.label}-${sec.index}`}
                  type="button"
                  onClick={() => onSeekToBar(sec.startBar)}
                  className={`flex flex-col justify-between rounded-lg border px-2.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E11D48] ${
                    isCurrent
                      ? "border-[#E11D48] bg-[#E11D48]/18 text-white"
                      : isPeak
                      ? "border-[#2E2E36] bg-[#16161B] text-[#E4E4E7] hover:border-[#52525B]"
                      : "border-[#222228] bg-[#111115] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#E4E4E7]"
                  }`}
                >
                  <span className="text-[11px] font-semibold truncate w-full">
                    {sec.label}
                  </span>
                  <div className="mt-1.5 flex items-center justify-between gap-1 font-mono text-[10px] tabular-nums text-[#71717A]">
                    <span>{formatDuration(sec.startSec)}</span>
                    <span className={hasVocal ? "text-[#FB7185]" : ""}>
                      {hasVocal ? "VOC" : `${sec.barsCount}b`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
