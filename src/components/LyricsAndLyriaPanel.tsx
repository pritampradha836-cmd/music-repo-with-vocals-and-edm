import { useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Edit3,
  Loader2,
  Mic,
  Music2,
  Play,
  Sparkles,
  Volume2,
} from "lucide-react";
import { buildSongTimeline, formatDuration, type StudioTrack } from "../types/studio";

interface LyricsAndLyriaPanelProps {
  track: StudioTrack;
  bpm: number;
  activeSectionIndex: number;
  isPlayingSong: boolean;
  generatingSectionIndex: number | null;
  lyriaModel: "lyria-3-clip-preview" | "lyria-3-pro-preview";
  lyriaPrompt: string;
  includeLyricsInAudio: boolean;
  isGeneratingAudio: boolean;
  audioError: string | null;
  onLyriaModelChange: (model: "lyria-3-clip-preview" | "lyria-3-pro-preview") => void;
  onLyriaPromptChange: (prompt: string) => void;
  onToggleIncludeLyrics: (include: boolean) => void;
  onGenerateAudio: () => void;
  onUpdateSectionLines: (sectionIndex: number, nextText: string) => void;
  onJumpToSection: (startBar: number) => void;
  onGenerateSectionVocal: (sectionIndex: number) => void;
  onPreviewSectionVocal: (audioUrl: string) => void;
}

export function LyricsAndLyriaPanel({
  track,
  bpm,
  activeSectionIndex,
  isPlayingSong,
  generatingSectionIndex,
  lyriaModel,
  lyriaPrompt,
  includeLyricsInAudio,
  isGeneratingAudio,
  audioError,
  onLyriaModelChange,
  onLyriaPromptChange,
  onToggleIncludeLyrics,
  onGenerateAudio,
  onUpdateSectionLines,
  onJumpToSection,
  onGenerateSectionVocal,
  onPreviewSectionVocal,
}: LyricsAndLyriaPanelProps) {
  const [copied, setCopied] = useState(false);
  const [isEditingLyrics, setIsEditingLyrics] = useState(false);

  const { timeline, totalSeconds } = buildSongTimeline(track.sections, bpm);

  const handleCopyLyrics = async () => {
    const fullText = track.sections
      .map((s) => `[${s.label} — ${s.vocalist}]\n${s.lines.join("\n")}`)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(
        `${track.title}\n${bpm} BPM · ${track.musicalKey} · ${formatDuration(totalSeconds)}\n\n${fullText}`
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadMp3 = () => {
    if (!track.audioDataUrl) return;
    const link = document.createElement("a");
    link.href = track.audioDataUrl;
    const slug = track.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    link.download = `${slug || "paulista-808-track"}.mp3`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <section
      id="lyrics"
      className="border-t border-[#26262C] bg-[#09090B] py-16"
      aria-labelledby="lyrics-heading"
    >
      <div className="mx-auto max-w-[1320px] px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left 7 Columns: Editorial Full-Song Lyrics Lab */}
          <div className="lg:col-span-7">
            <div className="flex flex-col gap-4 pb-6 border-b border-[#26262C] sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium text-[#A1A1AA]">
                  Full-Length Lyrics &amp; Vocal Cue Sheet · {track.language} ·{" "}
                  <span className="font-mono tabular-nums text-[#D4D4D8]">
                    {formatDuration(totalSeconds)}
                  </span>
                </p>
                <h2
                  id="lyrics-heading"
                  className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F5]"
                >
                  {track.title}
                </h2>
                <p className="mt-1 text-sm text-[#A1A1AA]">
                  {track.subtitle} ·{" "}
                  <span className="font-mono tabular-nums text-[#D4D4D8]">{bpm} BPM</span> ·{" "}
                  <span className="text-[#D4D4D8]">{track.musicalKey}</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditingLyrics((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isEditingLyrics
                      ? "border-[#E11D48] bg-[#E11D48]/15 text-white"
                      : "border-[#26262C] bg-[#121215] text-[#D4D4D8] hover:border-[#3F3F46]"
                  }`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {isEditingLyrics ? "Done Editing" : "Edit Lyrics"}
                </button>

                <button
                  type="button"
                  onClick={handleCopyLyrics}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#26262C] bg-[#121215] px-3.5 py-2 text-xs font-medium text-[#D4D4D8] hover:border-[#3F3F46] hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-[#E11D48]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy Lyrics"}
                </button>
              </div>
            </div>

            {/* Sections List */}
            <div className="divide-y divide-[#1E1E24]">
              {track.sections.map((section, idx) => {
                const tSec = timeline[idx];
                const isActive = isPlayingSong && activeSectionIndex === idx;
                const isGeneratingThis = generatingSectionIndex === idx;

                return (
                  <div
                    key={`${section.label}-${idx}`}
                    className={`py-6 transition-colors ${
                      isActive ? "bg-[#121216] -mx-4 px-4 rounded-lg" : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                      <div className="flex flex-wrap items-baseline gap-2.5 text-sm">
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            isActive ? "text-[#E11D48] font-semibold" : "text-[#71717A]"
                          }`}
                        >
                          {String(idx + 1).padStart(2, "0")}.
                        </span>
                        <h3 className="font-display text-base font-semibold text-[#F4F4F5]">
                          {section.label}
                        </h3>
                        <span className="text-[#52525B]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-[#A1A1AA]">{section.vocalist}</span>
                        {tSec && (
                          <>
                            <span className="text-[#52525B]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-xs tabular-nums text-[#71717A]">
                              {formatDuration(tSec.startSec)} ({section.bars})
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {tSec && (
                          <button
                            type="button"
                            onClick={() => onJumpToSection(tSec.startBar)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#26262C] bg-[#121215] px-2.5 py-1 text-[11px] font-medium text-[#D4D4D8] hover:border-[#E11D48] hover:text-white transition-colors whitespace-nowrap"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            Play Here
                          </button>
                        )}

                        {section.vocalAudioUrl ? (
                          <button
                            type="button"
                            onClick={() => onPreviewSectionVocal(section.vocalAudioUrl!)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E11D48]/50 bg-[#E11D48]/12 px-2.5 py-1 text-[11px] font-medium text-[#FDA4AF] hover:bg-[#E11D48]/25 transition-colors whitespace-nowrap"
                          >
                            <Volume2 className="h-3 w-3" />
                            Solo Vocal
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onGenerateSectionVocal(idx)}
                            disabled={isGeneratingThis}
                            className="inline-flex items-center gap-1 rounded-md border border-[#26262C] bg-[#121215] px-2.5 py-1 text-[11px] font-medium text-[#A1A1AA] hover:text-white hover:border-[#3F3F46] transition-colors disabled:opacity-50 whitespace-nowrap"
                          >
                            {isGeneratingThis ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Mic className="h-3 w-3" />
                            )}
                            {isGeneratingThis ? "Voicing..." : "Add Vocal"}
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditingLyrics ? (
                      <textarea
                        value={section.lines.join("\n")}
                        onChange={(e) => onUpdateSectionLines(idx, e.target.value)}
                        rows={Math.max(3, section.lines.length + 1)}
                        className="w-full rounded-lg border border-[#2E2E36] bg-[#121215] px-3.5 py-2.5 text-[15px] leading-7 text-[#F4F4F5] focus:border-[#E11D48] focus:outline-none"
                      />
                    ) : (
                      <div className="space-y-1.5 pl-6">
                        {section.lines.map((line, lineIdx) => (
                          <p
                            key={lineIdx}
                            className={`text-[15px] leading-relaxed tracking-[0.01em] ${
                              isActive ? "text-white font-medium" : "text-[#E4E4E7]"
                            }`}
                          >
                            {line}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Production & Mix Direction */}
            {track.energyNotes && (
              <div className="mt-4 pt-6 border-t border-[#26262C]">
                <h3 className="text-xs font-medium text-[#A1A1AA]">
                  Sound Design &amp; Mix Direction
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#D4D4D8] max-w-2xl">
                  {track.energyNotes}
                </p>
              </div>
            )}
          </div>

          {/* Right 5 Columns: Lyria 3 AI Audio Render Engine */}
          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <div className="rounded-xl border border-[#26262C] bg-[#121215] p-6">
              <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#26262C]">
                <div>
                  <p className="text-xs font-medium text-[#A1A1AA]">
                    Lyria 3 Audio Generation
                  </p>
                  <h3 className="mt-1 font-display text-xl font-bold tracking-tight text-[#F4F4F5]">
                    Render Studio Audio Track
                  </h3>
                </div>
                <Music2 className="h-5 w-5 text-[#E11D48] shrink-0 mt-1" />
              </div>

              {/* Model Segmented Control */}
              <div className="mt-5">
                <span className="block text-xs font-medium text-[#A1A1AA] mb-2">
                  Track Length &amp; Model
                </span>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#09090B] p-1 border border-[#26262C]">
                  <button
                    type="button"
                    onClick={() => onLyriaModelChange("lyria-3-pro-preview")}
                    className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      lyriaModel === "lyria-3-pro-preview"
                        ? "bg-[#27272A] text-white"
                        : "text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    Full Track (Lyria Pro)
                  </button>
                  <button
                    type="button"
                    onClick={() => onLyriaModelChange("lyria-3-clip-preview")}
                    className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      lyriaModel === "lyria-3-clip-preview"
                        ? "bg-[#27272A] text-white"
                        : "text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    30s Clip (Lyria Clip)
                  </button>
                </div>
              </div>

              {/* Audio Production Prompt */}
              <div className="mt-5">
                <label
                  htmlFor="lyria-prompt-input"
                  className="block text-xs font-medium text-[#A1A1AA] mb-2"
                >
                  Production Prompt
                </label>
                <textarea
                  id="lyria-prompt-input"
                  value={lyriaPrompt}
                  onChange={(e) => onLyriaPromptChange(e.target.value)}
                  rows={4}
                  placeholder="Describe tempo, kick punch, Brazilian tamborzão percussion, analog synth stabs, and English vocals..."
                  className="w-full rounded-lg border border-[#26262C] bg-[#09090B] px-3.5 py-2.5 text-sm leading-relaxed text-[#F4F4F5] placeholder:text-[#52525B] focus:border-[#E11D48] focus:outline-none"
                />
              </div>

              <label className="mt-4 flex items-center gap-2.5 text-xs text-[#D4D4D8] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeLyricsInAudio}
                  onChange={(e) => onToggleIncludeLyrics(e.target.checked)}
                  className="h-4 w-4 rounded border-[#3F3F46] bg-[#09090B] accent-[#E11D48]"
                />
                Include full English lyrics sheet in audio generation prompt
              </label>

              <button
                type="button"
                onClick={onGenerateAudio}
                disabled={isGeneratingAudio}
                className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#E11D48] px-5 py-3 text-sm font-semibold text-white hover:bg-[#BE123C] transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {isGeneratingAudio ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating MP3 Audio...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {lyriaModel === "lyria-3-pro-preview"
                      ? "Generate Full-Length Track (Lyria Pro)"
                      : "Generate 30s Audio Clip (Lyria Clip)"}
                  </>
                )}
              </button>

              <p className="mt-3 text-xs leading-relaxed text-[#71717A]">
                Free-tier API keys can synthesize full English AI vocals and export the complete{" "}
                {formatDuration(totalSeconds)} track as WAV in the Full Song Timeline above. Lyria
                3 MP3 rendering uses a billing-enabled key in Settings &gt; Secrets.
              </p>

              {/* Upstream Error Banner */}
              {audioError && (
                <div
                  role="alert"
                  className="mt-5 rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 p-4 text-xs leading-relaxed text-[#FECDD3]"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="h-4 w-4 text-[#FB7185] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-white">Lyria Audio Render Unavailable</p>
                      <p className="mt-1 text-[#FECDD3]/90">{audioError}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Rendered Audio Player */}
              {track.audioDataUrl && (
                <div className="mt-6 pt-5 border-t border-[#26262C] space-y-4">
                  <div className="flex items-center gap-3.5">
                    <div className="relative h-14 w-14 overflow-hidden rounded-lg border border-[#26262C] bg-[#18181C] shrink-0">
                      <img
                        src={track.coverImage}
                        alt={`${track.title} cover art`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#F4F4F5] truncate">{track.title}</p>
                      <p className="text-xs text-[#A1A1AA] truncate">
                        {track.audioModel === "lyria-3-pro-preview"
                          ? "Lyria 3 Pro"
                          : "Lyria 3 Clip"}{" "}
                        · MP3 Audio
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadMp3}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2E36] bg-[#18181C] px-3 py-2 text-xs font-medium text-[#F4F4F5] hover:border-[#E11D48] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" />
                      MP3
                    </button>
                  </div>

                  <audio controls src={track.audioDataUrl} className="w-full h-10" />

                  {track.audioLyrics && (
                    <div className="pt-3 border-t border-[#26262C]">
                      <p className="text-xs font-medium text-[#A1A1AA] mb-1.5">
                        Lyria Vocal Transcript
                      </p>
                      <p className="text-xs leading-relaxed text-[#D4D4D8] whitespace-pre-wrap max-h-40 overflow-y-auto">
                        {track.audioLyrics}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
