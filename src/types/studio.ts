export type ChannelKey = "kick" | "tamborzao" | "clap" | "hat" | "reese" | "stab";

export type SectionType =
  | "intro"
  | "hook"
  | "verse"
  | "predrop"
  | "drop"
  | "bridge"
  | "outro";

export type VocalSpeaker = "Lead" | "Hook";

export type PlaybackMode = "song" | "loop";

export interface BeatPattern {
  kick: boolean[];
  tamborzao: boolean[];
  clap: boolean[];
  hat: boolean[];
  reese: boolean[];
  stab: boolean[];
  bassNotes: number[]; // 16 semitone offsets from root
  filterCutoff: number; // Hz (200 - 4800)
  drive: number; // 10 - 95
}

export interface LyricSection {
  label: string;
  bars: string;
  barsCount: number;
  sectionType: SectionType;
  speaker: VocalSpeaker;
  vocalist: string;
  lines: string[];
  vocalAudioUrl?: string;
}

export interface StudioTrack {
  id: string;
  title: string;
  subtitle: string;
  style: string;
  language: string;
  bpm: number;
  musicalKey: string;
  energyNotes: string;
  lyriaPrompt: string;
  sections: LyricSection[];
  pattern: BeatPattern;
  coverImage: string;
  audioDataUrl?: string;
  audioModel?: string;
  audioLyrics?: string;
  createdAt: string;
}

export interface ChannelMeta {
  key: ChannelKey;
  label: string;
  shortLabel: string;
  role: string;
}

export const CHANNELS: ChannelMeta[] = [
  { key: "kick", label: "Warehouse 909 Kick", shortLabel: "Kick", role: "Sub Four-on-Floor" },
  { key: "tamborzao", label: "Tamborzão Knock", shortLabel: "Tamborzão", role: "Baile Syncopation" },
  { key: "clap", label: "Industrial Clap", shortLabel: "Clap", role: "Warehouse Backbeat" },
  { key: "hat", label: "Metallic Hat", shortLabel: "Hat", role: "16th Drive" },
  { key: "reese", label: "Dark Reese Bass", shortLabel: "Reese", role: "Distorted Sub" },
  { key: "stab", label: "Nocturne Stab", shortLabel: "Stab", role: "Minor Rave Chord" },
];

export interface SongTimelineSection {
  index: number;
  label: string;
  sectionType: SectionType;
  speaker: VocalSpeaker;
  startBar: number;
  endBar: number; // exclusive
  barsCount: number;
  startSec: number;
  endSec: number;
}

export function buildSongTimeline(sections: LyricSection[], bpm: number): {
  timeline: SongTimelineSection[];
  totalBars: number;
  totalSeconds: number;
} {
  const secPerBar = (60 / Math.max(80, bpm)) * 4;
  let barCursor = 0;
  const timeline: SongTimelineSection[] = sections.map((s, index) => {
    const barsCount = Math.max(4, s.barsCount || 12);
    const startBar = barCursor;
    const endBar = barCursor + barsCount;
    barCursor = endBar;
    return {
      index,
      label: s.label,
      sectionType: s.sectionType || "drop",
      speaker: s.speaker || "Lead",
      startBar,
      endBar,
      barsCount,
      startSec: startBar * secPerBar,
      endSec: endBar * secPerBar,
    };
  });
  return {
    timeline,
    totalBars: barCursor,
    totalSeconds: barCursor * secPerBar,
  };
}

export function formatDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
