import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Mic, Play, Square, Wand2 } from "lucide-react";
import {
  renderFullSongToWav,
  renderPatternToWav,
  TechnoSynthEngine,
} from "./audio/synthEngine";
import { BeatSequencer } from "./components/BeatSequencer";
import { FullSongTimeline } from "./components/FullSongTimeline";
import { LyricsAndLyriaPanel } from "./components/LyricsAndLyriaPanel";
import { SpectrumVisualizer } from "./components/SpectrumVisualizer";
import {
  COVER_BAILE_IMAGE,
  COVER_SYNTH_IMAGE,
  HERO_STAGE_IMAGE,
  HOOK_VOICES,
  LANGUAGE_OPTIONS,
  LEAD_VOICES,
  PRESET_TRACKS,
  STYLE_OPTIONS,
  VOCAL_PAIRING_OPTIONS,
} from "./data/presets";
import {
  buildSongTimeline,
  formatDuration,
  type BeatPattern,
  type ChannelKey,
  type PlaybackMode,
  type StudioTrack,
} from "./types/studio";

const BASS_INTERVAL_CYCLE = [0, 3, 5, 7, 10, -2];

const INITIAL_MUTED: Record<ChannelKey, boolean> = {
  kick: false,
  tamborzao: false,
  clap: false,
  hat: false,
  reese: false,
  stab: false,
};

function clonePattern(p: BeatPattern): BeatPattern {
  return {
    kick: [...p.kick],
    tamborzao: [...p.tamborzao],
    clap: [...p.clap],
    hat: [...p.hat],
    reese: [...p.reese],
    stab: [...p.stab],
    bassNotes: [...p.bassNotes],
    filterCutoff: p.filterCutoff,
    drive: p.drive,
  };
}

export default function App() {
  const [vault, setVault] = useState<StudioTrack[]>(PRESET_TRACKS);
  const [activeTrackId, setActiveTrackId] = useState<string>(PRESET_TRACKS[0].id);

  // Composer form controls (defaults to full 3-4 min English song)
  const [selectedStyle, setSelectedStyle] = useState<string>(STYLE_OPTIONS[0]);
  const [selectedLanguage, setSelectedLanguage] = useState<string>(LANGUAGE_OPTIONS[0]);
  const [selectedVocal, setSelectedVocal] = useState<string>(VOCAL_PAIRING_OPTIONS[0]);
  const [creativeBrief, setCreativeBrief] = useState<string>(
    "Full 3 to 4 minute dark São Paulo underground baile techno and EDM anthem in English. Heavy distorted 909 four-on-the-floor kick, syncopated Brazilian tamborzão bounce, snarling Reese sub-bass, seductive late-night English verses, and an explosive hypnotic club drop."
  );

  // Live synth + full song playback controls
  const activeTrack = vault.find((t) => t.id === activeTrackId) ?? vault[0];
  const [bpm, setBpm] = useState<number>(activeTrack.bpm);
  const [swing, setSwing] = useState<number>(0.08);
  const [pattern, setPattern] = useState<BeatPattern>(() => clonePattern(activeTrack.pattern));
  const [muted, setMuted] = useState<Record<ChannelKey, boolean>>(INITIAL_MUTED);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>("song");
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Real-time timeline position
  const [activeStep, setActiveStep] = useState<number>(-1);
  const [currentBar, setCurrentBar] = useState<number>(0);
  const [currentSec, setCurrentSec] = useState<number>(0);
  const [activeSectionIndex, setActiveSectionIndex] = useState<number>(0);

  // Vocal mixer & Gemini TTS vocal stem states
  const [vocalVolume, setVocalVolume] = useState<number>(0.9);
  const [leadVoice, setLeadVoice] = useState<string>(LEAD_VOICES[0].id);
  const [hookVoice, setHookVoice] = useState<string>(HOOK_VOICES[0].id);
  const [isGeneratingVocals, setIsGeneratingVocals] = useState<boolean>(false);
  const [generatingSectionIndex, setGeneratingSectionIndex] = useState<number | null>(null);
  const [vocalProgress, setVocalProgress] = useState<{ completed: number; total: number } | null>(
    null
  );
  const [vocalError, setVocalError] = useState<string | null>(null);

  // Export states
  const [isExportingWav, setIsExportingWav] = useState<boolean>(false);
  const [isExportingFullSong, setIsExportingFullSong] = useState<boolean>(false);

  // AI Composer states
  const [isComposing, setIsComposing] = useState<boolean>(false);
  const [composeError, setComposeError] = useState<string | null>(null);

  // Lyria 3 states (defaults to Full Track for 3-4 min songs)
  const [lyriaModel, setLyriaModel] = useState<"lyria-3-clip-preview" | "lyria-3-pro-preview">(
    "lyria-3-pro-preview"
  );
  const [lyriaPrompt, setLyriaPrompt] = useState<string>(activeTrack.lyriaPrompt);
  const [includeLyricsInAudio, setIncludeLyricsInAudio] = useState<boolean>(true);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);

  const engineRef = useRef<TechnoSynthEngine | null>(null);

  const { timeline, totalSeconds } = buildSongTimeline(activeTrack.sections, bpm);
  const activeSectionObj = timeline[activeSectionIndex] ?? timeline[0];
  const readyVocalsCount = activeTrack.sections.filter((s) => Boolean(s.vocalAudioUrl)).length;

  // Initialize Web Audio synth engine once
  useEffect(() => {
    const engine = new TechnoSynthEngine({
      pattern,
      bpm,
      swing,
      musicalKey: activeTrack.musicalKey,
      masterVolume: 0.85,
      vocalVolume,
      muted,
      playbackMode,
      sections: activeTrack.sections,
    });
    const unsubscribe = engine.onProgress((p) => {
      setActiveStep(p.step);
      setCurrentBar(p.bar);
      setCurrentSec(p.currentSec);
      setActiveSectionIndex(p.sectionIndex);
    });
    engineRef.current = engine;

    return () => {
      unsubscribe();
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push live state updates to the audio engine without stopping playback
  useEffect(() => {
    engineRef.current?.updateState({
      pattern,
      bpm,
      swing,
      musicalKey: activeTrack.musicalKey,
      masterVolume: 0.85,
      vocalVolume,
      muted,
      playbackMode,
      sections: activeTrack.sections,
    });
  }, [pattern, bpm, swing, activeTrack.musicalKey, activeTrack.sections, vocalVolume, muted, playbackMode]);

  const getAnalyser = useCallback(() => engineRef.current?.getAnalyser() ?? null, []);

  const handleTogglePlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying) {
      engine.stop(false);
      setIsPlaying(false);
    } else {
      engine.start();
      setIsPlaying(true);
    }
  }, [isPlaying]);

  const handleRestartSong = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setPlaybackMode("song");
    engine.seekToBar(0);
    if (!isPlaying) {
      engine.start(0);
      setIsPlaying(true);
    }
  }, [isPlaying]);

  const handleSeekToBar = useCallback(
    (bar: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      setPlaybackMode("song");
      engine.seekToBar(bar);
      if (!isPlaying) {
        engine.start(bar);
        setIsPlaying(true);
      }
    },
    [isPlaying]
  );

  const handleLoadTrack = (track: StudioTrack, autoPlay = false) => {
    engineRef.current?.stop(true);
    setIsPlaying(false);
    setActiveTrackId(track.id);
    setBpm(track.bpm);
    setPattern(clonePattern(track.pattern));
    setLyriaPrompt(track.lyriaPrompt);
    setCurrentBar(0);
    setCurrentSec(0);
    setActiveSectionIndex(0);
    setAudioError(null);
    setComposeError(null);
    setVocalError(null);
    if (autoPlay) {
      window.setTimeout(() => {
        engineRef.current?.start(0);
        setIsPlaying(true);
      }, 40);
    }
  };

  const handleToggleStep = (channel: ChannelKey, step: number) => {
    setPattern((prev) => {
      const nextRow = [...prev[channel]];
      nextRow[step] = !nextRow[step];
      return { ...prev, [channel]: nextRow };
    });
  };

  const handleCycleBassNote = (step: number) => {
    setPattern((prev) => {
      const nextNotes = [...prev.bassNotes];
      const current = nextNotes[step] ?? 0;
      const idx = BASS_INTERVAL_CYCLE.indexOf(current);
      nextNotes[step] = BASS_INTERVAL_CYCLE[(idx + 1) % BASS_INTERVAL_CYCLE.length];
      return { ...prev, bassNotes: nextNotes };
    });
  };

  const handleToggleMute = (channel: ChannelKey) => {
    setMuted((prev) => ({ ...prev, [channel]: !prev[channel] }));
  };

  const handlePreviewChannel = (channel: ChannelKey) => {
    engineRef.current?.triggerPreview(channel);
  };

  const handleResetPattern = () => {
    setPattern(clonePattern(activeTrack.pattern));
    setBpm(activeTrack.bpm);
  };

  const handleClearPattern = () => {
    const empty = Array.from({ length: 16 }, () => false);
    setPattern((prev) => ({
      ...prev,
      kick: [...empty],
      tamborzao: [...empty],
      clap: [...empty],
      hat: [...empty],
      reese: [...empty],
      stab: [...empty],
    }));
  };

  // Synthesize English AI vocal stem for one section via Gemini 3.8 TTS (free-tier compatible)
  const synthesizeSectionVocal = async (
    trackId: string,
    sectionIndex: number,
    section: StudioTrack["sections"][number]
  ): Promise<string> => {
    const voiceName = section.speaker === "Hook" ? hookVoice : leadVoice;
    const text = section.lines.join(". ");
    const res = await fetch("/api/studio/vocals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        speaker: section.speaker,
        voiceName,
        styleCue: `${section.vocalist}, rhythmic electronic techno club vocal delivery at ${bpm} BPM`,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.audioDataUrl) {
      throw new Error(data.error || `Could not synthesize vocals for ${section.label}.`);
    }

    // Decode into Web Audio immediately so playback triggers cleanly with zero stutter
    await engineRef.current?.preloadVocalStem(data.audioDataUrl);

    setVault((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const nextSections = t.sections.map((s, idx) =>
          idx === sectionIndex ? { ...s, vocalAudioUrl: data.audioDataUrl } : s
        );
        return { ...t, sections: nextSections };
      })
    );
    return data.audioDataUrl;
  };

  const handleGenerateSectionVocal = async (sectionIndex: number) => {
    const section = activeTrack.sections[sectionIndex];
    if (!section) return;
    setGeneratingSectionIndex(sectionIndex);
    setVocalError(null);
    try {
      const url = await synthesizeSectionVocal(activeTrack.id, sectionIndex, section);
      engineRef.current?.previewVocalStem(url);
    } catch (err) {
      setVocalError(err instanceof Error ? err.message : "Failed to generate section vocal.");
    } finally {
      setGeneratingSectionIndex(null);
    }
  };

  const handleGenerateAllVocals = async () => {
    const sections = activeTrack.sections;
    if (sections.length === 0) return;

    setIsGeneratingVocals(true);
    setVocalError(null);
    setVocalProgress({ completed: 0, total: sections.length });

    const trackId = activeTrack.id;
    let completed = 0;

    try {
      // Process in gentle batches of 2 so free-tier keys stay well within RPM limits
      for (let i = 0; i < sections.length; i += 2) {
        const batch = sections.slice(i, i + 2);
        await Promise.all(
          batch.map(async (sec, offset) => {
            const idx = i + offset;
            await synthesizeSectionVocal(trackId, idx, sec);
            completed += 1;
            setVocalProgress({ completed, total: sections.length });
          })
        );
      }

      // Auto-start full song playback from 0:00 once all vocals are ready
      setPlaybackMode("song");
      engineRef.current?.seekToBar(0);
      engineRef.current?.start(0);
      setIsPlaying(true);
    } catch (err) {
      setVocalError(
        err instanceof Error
          ? err.message
          : "Vocal generation stopped early. Completed sections are still loaded."
      );
    } finally {
      setIsGeneratingVocals(false);
      setVocalProgress(null);
    }
  };

  const handleExportWav = async () => {
    setIsExportingWav(true);
    try {
      const blob = await renderPatternToWav(
        {
          pattern,
          bpm,
          swing,
          musicalKey: activeTrack.musicalKey,
          masterVolume: 0.85,
          vocalVolume,
          muted,
          playbackMode: "loop",
          sections: activeTrack.sections,
        },
        8
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const slug = activeTrack.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      a.download = `${slug || "paulista-808"}-loop-${bpm}bpm.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setIsExportingWav(false);
    }
  };

  const handleExportFullSongWav = async () => {
    setIsExportingFullSong(true);
    try {
      const blob = await renderFullSongToWav({
        pattern,
        bpm,
        swing,
        musicalKey: activeTrack.musicalKey,
        masterVolume: 0.85,
        vocalVolume,
        muted,
        playbackMode: "song",
        sections: activeTrack.sections,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const slug = activeTrack.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      a.download = `${slug || "paulista-808"}-full-song-${bpm}bpm.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setIsExportingFullSong(false);
    }
  };

  // Compose original 3-4 minute English song + 16-step beat pattern via Gemini 4 Hydrogen
  const handleComposeWithGemini = async () => {
    setIsComposing(true);
    setComposeError(null);
    setAudioError(null);
    setVocalError(null);

    try {
      const res = await fetch("/api/studio/compose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: creativeBrief,
          style: selectedStyle,
          language: selectedLanguage,
          bpm,
          vocalStyle: selectedVocal,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to compose beat and lyrics.");
      }

      const { totalSeconds: newDur } = buildSongTimeline(data.sections, data.bpm);

      const newTrack: StudioTrack = {
        id: `track-${Date.now()}`,
        title: data.title,
        subtitle: data.subtitle,
        style: selectedStyle,
        language: selectedLanguage,
        bpm: data.bpm,
        musicalKey: data.musicalKey,
        energyNotes: data.energyNotes,
        lyriaPrompt: data.lyriaPrompt,
        sections: data.sections,
        pattern: data.pattern,
        coverImage: vault.length % 2 === 0 ? COVER_BAILE_IMAGE : COVER_SYNTH_IMAGE,
        createdAt: `${formatDuration(newDur)} Song`,
      };

      setVault((prev) => [newTrack, ...prev]);
      setActiveTrackId(newTrack.id);
      setBpm(newTrack.bpm);
      setPattern(clonePattern(newTrack.pattern));
      setLyriaPrompt(newTrack.lyriaPrompt);
      setPlaybackMode("song");
      setCurrentBar(0);
      setCurrentSec(0);
      setActiveSectionIndex(0);

      engineRef.current?.stop(true);
      window.setTimeout(() => {
        engineRef.current?.start(0);
        setIsPlaying(true);
      }, 60);
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : "Could not generate composition.");
    } finally {
      setIsComposing(false);
    }
  };

  // Render audio track via Lyria 3 server endpoint
  const handleGenerateLyriaAudio = async () => {
    setIsGeneratingAudio(true);
    setAudioError(null);

    try {
      const lyricsText = includeLyricsInAudio
        ? activeTrack.sections
            .map((s) => `[${s.label}]\n${s.lines.join("\n")}`)
            .join("\n\n")
        : "";

      const res = await fetch("/api/studio/music", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: lyriaPrompt,
          lyrics: lyricsText,
          model: lyriaModel,
          bpm,
          style: activeTrack.style,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Lyria audio generation failed.");
      }

      setVault((prev) =>
        prev.map((t) =>
          t.id === activeTrack.id
            ? {
                ...t,
                audioDataUrl: data.audioDataUrl,
                audioModel: data.model,
                audioLyrics: data.lyrics || undefined,
              }
            : t
        )
      );
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : "Audio generation failed.");
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const handleUpdateSectionLines = (sectionIndex: number, nextText: string) => {
    const lines = nextText.split("\n");
    setVault((prev) =>
      prev.map((t) => {
        if (t.id !== activeTrack.id) return t;
        const nextSections = t.sections.map((s, idx) =>
          idx === sectionIndex ? { ...s, lines, vocalAudioUrl: undefined } : s
        );
        return { ...t, sections: nextSections };
      })
    );
  };

  const scrollToStudioForm = () => {
    const el = document.getElementById("studio");
    el?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#26262C] bg-[#09090B]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-8 px-6 lg:px-8">
          <a
            href="#studio"
            className="font-display text-lg font-bold tracking-tight text-[#F4F4F5] whitespace-nowrap shrink-0"
          >
            Paulista 808
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A1A1AA]"
          >
            <a
              href="#studio"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Studio
            </a>
            <a
              href="#arrangement"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Song &amp; Vocals
            </a>
            <a
              href="#sequencer"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sequencer
            </a>
            <a
              href="#lyrics"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Lyrics Lab
            </a>
            <a
              href="#vault"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Vault
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={scrollToStudioForm}
              className="rounded-lg bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE123C] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48]"
            >
              Compose Song
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero / Composition Studio Split */}
        <section id="studio" className="py-12 lg:py-16">
          <div className="mx-auto max-w-[1320px] px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
              {/* Left Column: Brief & Composer */}
              <div className="lg:col-span-6 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-[#A1A1AA]">
                    São Paulo Underground · Full 3–4 Min English Techno, EDM &amp; Vocals
                  </p>
                  <h1 className="mt-3 font-display text-[clamp(2.25rem,3.6vw,3.35rem)] font-bold leading-[1.06] tracking-tight text-[#F4F4F5] [text-wrap:balance]">
                    Full-Length Techno Beats &amp; English Club Vocals
                  </h1>
                  <p className="mt-4 text-[15px] leading-relaxed text-[#A1A1AA] max-w-xl">
                    Compose complete 3-to-4 minute São Paulo baile techno and EDM songs with 10
                    evolving arrangement sections, synthesize real English AI vocals via Gemini
                    TTS, and export the mixed song as WAV—all on free-tier API keys.
                  </p>

                  {/* Style Segmented Tabs */}
                  <div className="mt-7 space-y-5">
                    <div>
                      <span className="block text-xs font-medium text-[#A1A1AA] mb-2">
                        Sonic Direction
                      </span>
                      <div className="flex flex-wrap gap-1.5 rounded-lg bg-[#121215] p-1 border border-[#26262C]">
                        {STYLE_OPTIONS.map((style) => (
                          <button
                            key={style}
                            type="button"
                            onClick={() => setSelectedStyle(style)}
                            className={`flex-1 min-w-[110px] rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                              selectedStyle === style
                                ? "bg-[#27272A] text-white"
                                : "text-[#A1A1AA] hover:text-white"
                            }`}
                          >
                            {style}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="language-select"
                          className="block text-xs font-medium text-[#A1A1AA] mb-2"
                        >
                          Lyrics Language
                        </label>
                        <select
                          id="language-select"
                          value={selectedLanguage}
                          onChange={(e) => setSelectedLanguage(e.target.value)}
                          className="w-full rounded-lg border border-[#26262C] bg-[#121215] px-3.5 py-2.5 text-sm text-[#F4F4F5] focus:border-[#E11D48] focus:outline-none"
                        >
                          {LANGUAGE_OPTIONS.map((lang) => (
                            <option key={lang} value={lang}>
                              {lang}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="vocal-select"
                          className="block text-xs font-medium text-[#A1A1AA] mb-2"
                        >
                          Vocal Pairing
                        </label>
                        <select
                          id="vocal-select"
                          value={selectedVocal}
                          onChange={(e) => setSelectedVocal(e.target.value)}
                          className="w-full rounded-lg border border-[#26262C] bg-[#121215] px-3.5 py-2.5 text-sm text-[#F4F4F5] focus:border-[#E11D48] focus:outline-none"
                        >
                          {VOCAL_PAIRING_OPTIONS.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="creative-brief"
                        className="block text-xs font-medium text-[#A1A1AA] mb-2"
                      >
                        Song Concept &amp; Beat Mood (3–4 Min Arrangement)
                      </label>
                      <textarea
                        id="creative-brief"
                        value={creativeBrief}
                        onChange={(e) => setCreativeBrief(e.target.value)}
                        rows={3}
                        placeholder="Describe your 3-4 minute track theme, English lyrics mood, and techno beat energy..."
                        className="w-full rounded-lg border border-[#26262C] bg-[#121215] px-3.5 py-2.5 text-sm leading-relaxed text-[#F4F4F5] placeholder:text-[#52525B] focus:border-[#E11D48] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Primary & Secondary Actions */}
                <div className="mt-6">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleComposeWithGemini}
                      disabled={isComposing}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#E11D48] px-5 py-3 text-sm font-semibold text-white hover:bg-[#BE123C] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48]"
                    >
                      {isComposing ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Composing 3–4 Min Song...
                        </>
                      ) : (
                        <>
                          <Wand2 className="h-4 w-4" />
                          Generate 3–4 Min Song
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateAllVocals}
                      disabled={isGeneratingVocals}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#2E2E36] bg-[#121215] px-4 py-3 text-sm font-medium text-[#F4F4F5] hover:bg-[#1C1C21] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {isGeneratingVocals ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin text-[#E11D48]" />
                          Voicing ({vocalProgress?.completed ?? 0}/{vocalProgress?.total ?? 10})
                        </>
                      ) : (
                        <>
                          <Mic className="h-4 w-4 text-[#E11D48]" />
                          Add English AI Vocals
                        </>
                      )}
                    </button>
                  </div>

                  {composeError && (
                    <div
                      role="alert"
                      className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-4 py-3 text-xs text-[#FECDD3]"
                    >
                      <AlertCircle className="h-4 w-4 text-[#FB7185] shrink-0 mt-0.5" />
                      <span>{composeError}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Full-Height Stage Artwork & Live Deck */}
              <div className="lg:col-span-6 flex">
                <div className="relative w-full min-h-[420px] lg:h-full overflow-hidden rounded-xl border border-[#26262C] bg-[#121215]">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_STAGE_IMAGE}
                      alt="Underground São Paulo concrete techno stage with crimson laser beam and analog modular synth"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full bg-gradient-to-br from-[#18181C] via-[#121215] to-[#09090B]" />
                  )}

                  {/* Measured Contrast Scrim */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/55 to-transparent" />

                  {/* Bottom Deck Overlay */}
                  <div className="absolute inset-x-0 bottom-0 p-6 sm:p-7">
                    <div className="flex items-end justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#D4D4D8]">
                          {playbackMode === "song"
                            ? `Now Playing · ${activeSectionObj?.label ?? "Intro"}`
                            : "1-Bar Loop Mode"}{" "}
                          · {activeTrack.style}
                        </p>
                        <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white truncate">
                          {activeTrack.title}
                        </h2>
                        <p className="mt-1 text-xs text-[#D4D4D8] font-mono tabular-nums">
                          {formatDuration(currentSec)} / {formatDuration(totalSeconds)} · {bpm} BPM
                          · {activeTrack.musicalKey}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleTogglePlay}
                        aria-label={isPlaying ? "Pause playback" : "Play full song"}
                        className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E11D48] text-white hover:bg-[#BE123C] transition-transform active:scale-95 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      >
                        {isPlaying ? (
                          <Square className="h-4 w-4 fill-current" />
                        ) : (
                          <Play className="h-5 w-5 fill-current ml-0.5" />
                        )}
                      </button>
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/15">
                      <SpectrumVisualizer getAnalyser={getAnalyser} isPlaying={isPlaying} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width Session Metrics Strip Below Hero Split */}
            <div className="mt-10 grid grid-cols-2 gap-6 border-t border-[#26262C] pt-6 sm:grid-cols-4">
              <div>
                <p className="text-xs text-[#71717A]">Song Length</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F4F4F5]">
                  {formatDuration(totalSeconds)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#71717A]">Tempo &amp; Key</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F4F4F5]">
                  {bpm} BPM · {activeTrack.musicalKey}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#71717A]">English AI Vocals</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F4F4F5]">
                  {readyVocalsCount} / {activeTrack.sections.length} Sections
                </p>
              </div>
              <div>
                <p className="text-xs text-[#71717A]">Arrangement</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F4F4F5]">
                  {activeTrack.sections.length} Dynamic Parts
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Full 3-4 Minute Song Timeline & English AI Vocal Mixer */}
        <FullSongTimeline
          track={activeTrack}
          bpm={bpm}
          playbackMode={playbackMode}
          isPlaying={isPlaying}
          currentBar={currentBar}
          currentSec={currentSec}
          activeSectionIndex={activeSectionIndex}
          vocalVolume={vocalVolume}
          leadVoice={leadVoice}
          hookVoice={hookVoice}
          isGeneratingVocals={isGeneratingVocals}
          vocalProgress={vocalProgress}
          vocalError={vocalError}
          isExportingFullSong={isExportingFullSong}
          onPlaybackModeChange={setPlaybackMode}
          onTogglePlay={handleTogglePlay}
          onRestartSong={handleRestartSong}
          onSeekToBar={handleSeekToBar}
          onVocalVolumeChange={setVocalVolume}
          onLeadVoiceChange={setLeadVoice}
          onHookVoiceChange={setHookVoice}
          onGenerateAllVocals={handleGenerateAllVocals}
          onExportFullSong={handleExportFullSongWav}
        />

        {/* Section 3: 16-Step Techno & Tamborzão Beat Sequencer */}
        <BeatSequencer
          pattern={pattern}
          bpm={bpm}
          swing={swing}
          musicalKey={activeTrack.musicalKey}
          isPlaying={isPlaying}
          activeStep={activeStep}
          muted={muted}
          isExportingWav={isExportingWav}
          onTogglePlay={handleTogglePlay}
          onToggleStep={handleToggleStep}
          onCycleBassNote={handleCycleBassNote}
          onToggleMute={handleToggleMute}
          onPreviewChannel={handlePreviewChannel}
          onBpmChange={setBpm}
          onSwingChange={setSwing}
          onFilterChange={(cutoff) =>
            setPattern((prev) => ({ ...prev, filterCutoff: cutoff }))
          }
          onDriveChange={(drive) => setPattern((prev) => ({ ...prev, drive }))}
          onResetPattern={handleResetPattern}
          onClearPattern={handleClearPattern}
          onExportWav={handleExportWav}
        />

        {/* Section 4: Lyrics Lab & Lyria 3 Renderer */}
        <LyricsAndLyriaPanel
          track={activeTrack}
          bpm={bpm}
          activeSectionIndex={activeSectionIndex}
          isPlayingSong={isPlaying && playbackMode === "song"}
          generatingSectionIndex={generatingSectionIndex}
          lyriaModel={lyriaModel}
          lyriaPrompt={lyriaPrompt}
          includeLyricsInAudio={includeLyricsInAudio}
          isGeneratingAudio={isGeneratingAudio}
          audioError={audioError}
          onLyriaModelChange={setLyriaModel}
          onLyriaPromptChange={setLyriaPrompt}
          onToggleIncludeLyrics={setIncludeLyricsInAudio}
          onGenerateAudio={handleGenerateLyriaAudio}
          onUpdateSectionLines={handleUpdateSectionLines}
          onJumpToSection={handleSeekToBar}
          onGenerateSectionVocal={handleGenerateSectionVocal}
          onPreviewSectionVocal={(url) => engineRef.current?.previewVocalStem(url)}
        />

        {/* Section 5: Track Vault & São Paulo Presets */}
        <section
          id="vault"
          className="border-t border-[#26262C] bg-[#0D0D10] py-16"
          aria-labelledby="vault-heading"
        >
          <div className="mx-auto max-w-[1320px] px-6 lg:px-8">
            <div className="flex flex-col gap-2 pb-8 border-b border-[#26262C] sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium text-[#A1A1AA]">
                  Full 3–4 Minute Presets &amp; Generated Sessions
                </p>
                <h2
                  id="vault-heading"
                  className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F5]"
                >
                  Track Vault
                </h2>
              </div>
              <p className="text-xs text-[#71717A] font-mono tabular-nums">
                {vault.length} {vault.length === 1 ? "Track" : "Tracks"} Loaded
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {vault.map((track) => {
                const isSelected = track.id === activeTrack.id;
                const { totalSeconds: trackDur } = buildSongTimeline(track.sections, track.bpm);
                return (
                  <article
                    key={track.id}
                    className={`flex flex-col justify-between rounded-xl border p-5 transition-colors ${
                      isSelected
                        ? "border-[#E11D48] bg-[#141418]"
                        : "border-[#26262C] bg-[#111114] hover:border-[#3F3F46]"
                    }`}
                  >
                    <div>
                      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-[#18181C]">
                        <img
                          src={track.coverImage}
                          alt={`${track.title} editorial artwork`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-[#E4E4E7]">
                          <span className="font-mono tabular-nums">
                            {track.bpm} BPM · {formatDuration(trackDur)}
                          </span>
                          <span>{track.musicalKey}</span>
                        </div>
                      </div>

                      <h3 className="mt-4 font-display text-lg font-bold tracking-tight text-[#F4F4F5]">
                        {track.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#A1A1AA]">
                        {track.style} · {track.language}
                      </p>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#D4D4D8] line-clamp-2">
                        {track.subtitle}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-[#222228] flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleLoadTrack(track, true)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1F1F26] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E11D48] transition-colors whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Load &amp; Play
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadTrack(track, false)}
                        className="rounded-lg border border-[#26262C] px-3.5 py-2 text-xs font-medium text-[#A1A1AA] hover:text-white hover:border-[#3F3F46] transition-colors whitespace-nowrap"
                      >
                        Open Lyrics
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#26262C] bg-[#09090B] py-8">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-3 px-6 text-xs text-[#71717A] sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <p className="font-display font-semibold text-[#A1A1AA]">Paulista 808</p>
          <p>Original São Paulo techno, baile funk, and EDM full-song studio.</p>
        </div>
      </footer>
    </div>
  );
}
