import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please check Settings > Secrets in AI Studio."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Dedicated v1beta client required for Gemini 3.8 TTS speechMetadata / speechConfig
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function classifyGeminiError(err: unknown): { status: number; message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      code: "QUOTA_EXCEEDED",
      message:
        "Quota limit reached for this model on the current API key. Lyria 3 music generation requires a billing-enabled key in Settings > Secrets, while the live beat synthesizer, Gemini lyrics composer, and TTS vocal engine remain available.",
    };
  }
  if (
    lower.includes("permission_denied") ||
    lower.includes("403") ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid")
  ) {
    return {
      status: 403,
      code: "AUTH_ERROR",
      message:
        "The configured API key does not have access to this model or is invalid. Verify your key in Settings > Secrets.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      code: "MODEL_NOT_FOUND",
      message: "The requested model endpoint is currently unavailable for this key.",
    };
  }
  return {
    status: 500,
    code: "GENERATION_FAILED",
    message: raw || "Unexpected generation error.",
  };
}

const app = express();
app.use(express.json({ limit: "8mb" }));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

/**
 * Free-tier compatible Gemini composition endpoint (gemini-4-hydrogen).
 * Generates a full 3-4 minute (10-section, ~120-bar) São Paulo techno / baile funk / EDM
 * song structure with original English or bilingual lyrics and a playable 16-step beat pattern.
 */
app.post("/api/studio/compose", async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      prompt?: string;
      style?: string;
      language?: string;
      bpm?: number;
      vocalStyle?: string;
    };

    const userPrompt = (body.prompt || "").trim().slice(0, 800);
    const style = (body.style || "Baile Techno").trim().slice(0, 80);
    const language = (body.language || "English").trim().slice(0, 60);
    const targetBpm = Math.min(155, Math.max(118, Number(body.bpm) || 136));
    const vocalStyle = (body.vocalStyle || "Dark Male Falsetto + Hypnotic Female Hook")
      .trim()
      .slice(0, 120);

    const ai = getGeminiClient();

    const systemInstruction = [
      "You are an underground São Paulo electronic music producer and hit club songwriter specializing in dark warehouse techno, Brazilian baile funk (tamborzão / mandelão), and stadium synth-EDM.",
      "Write a COMPLETE, FULL-LENGTH 3 to 4 minute original song (exactly 10 sections totaling 116 to 128 bars at 128-142 BPM).",
      "Section order MUST follow a club anthem arc: Intro (8 bars, role: intro), Hook 1 (8 bars, role: hook), Verse 1 (16 bars, role: verse), Pre-Drop 1 (8 bars, role: predrop), Drop 1 (16 bars, role: drop), Verse 2 (16 bars, role: verse), Breakdown Bridge (12 bars, role: bridge), Pre-Drop 2 (8 bars, role: predrop), Final Drop (20 bars, role: drop), Outro (8 bars, role: outro).",
      "Write 100% ORIGINAL lyrics. NEVER copy or quote existing copyrighted songs verbatim. Make the lyrics dark, hypnotic, nocturnal, rhythmic, and club-ready.",
      "Assign speaker to either 'Lead' (dark male falsetto/baritone lead) or 'Hook' (hypnotic female club chant/counter-vocal) for each section.",
      "Every step array in pattern MUST have exactly 16 items (0 or 1 integers) representing one 16th-note bar.",
      "bassNotes MUST have exactly 16 integers representing semitone offsets relative to root (-12 to +12).",
    ].join(" ");

    const promptText = [
      `Create a complete 3-to-4 minute original ${style} song at ${targetBpm} BPM.`,
      `Lyrics language: ${language}. (If English, write ALL lyrics strictly in English.)`,
      `Vocal pairing: ${vocalStyle}.`,
      userPrompt
        ? `Creative brief: ${userPrompt}`
        : "Creative brief: 3 AM concrete warehouse rave in São Paulo, red laser beams, pounding tamborzão percussion colliding with industrial Berlin techno synth stabs, dark seductive English verses, and an explosive hypnotic club drop.",
    ].join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: promptText,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Evocative club track title" },
            subtitle: { type: Type.STRING, description: "Short 4-7 word sonic mood summary" },
            bpm: { type: Type.INTEGER, description: "Tempo between 124 and 146" },
            musicalKey: { type: Type.STRING, description: "Musical key, e.g. F# Minor" },
            energyNotes: { type: Type.STRING, description: "Sound design & mix breakdown in 2 sentences" },
            lyriaPrompt: {
              type: Type.STRING,
              description: "Detailed production prompt for a 3-4 minute track optimized for Lyria 3 music generation",
            },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING, description: "Section name e.g. Intro, Hook 1, Verse 1, Pre-Drop 1, Drop 1, Verse 2, Bridge, Final Drop, Outro" },
                  bars: { type: Type.STRING, description: "Bar label e.g. 16 Bars" },
                  barsCount: { type: Type.INTEGER, description: "Exact integer bar count: 8, 12, 16, or 20" },
                  sectionType: {
                    type: Type.STRING,
                    description: "One of: intro, hook, verse, predrop, drop, bridge, outro",
                  },
                  speaker: {
                    type: Type.STRING,
                    description: "Either 'Lead' (male lead vocal) or 'Hook' (female hypnotic vocal)",
                  },
                  vocalist: { type: Type.STRING, description: "Vocal delivery cue e.g. Dark Male Falsetto, Hypnotic Female Chant" },
                  lines: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ["label", "bars", "barsCount", "sectionType", "speaker", "vocalist", "lines"],
              },
            },
            pattern: {
              type: Type.OBJECT,
              properties: {
                kick: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                tamborzao: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                clap: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                hat: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                reese: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                stab: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                bassNotes: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                filterCutoff: { type: Type.INTEGER, description: "Filter cutoff Hz between 220 and 4200" },
                drive: { type: Type.INTEGER, description: "Distortion drive 10 to 95" },
              },
              required: [
                "kick",
                "tamborzao",
                "clap",
                "hat",
                "reese",
                "stab",
                "bassNotes",
                "filterCutoff",
                "drive",
              ],
            },
          },
          required: [
            "title",
            "subtitle",
            "bpm",
            "musicalKey",
            "energyNotes",
            "lyriaPrompt",
            "sections",
            "pattern",
          ],
        },
      },
    });

    const rawText = (response.text ?? "").trim();
    if (!rawText) {
      res.status(502).json({ error: "Empty response from Gemini." });
      return;
    }

    const parsed = JSON.parse(rawText);

    const normalizeSteps = (arr: unknown, fallback: number[]): boolean[] => {
      if (!Array.isArray(arr) || arr.length === 0) {
        return fallback.map((n) => n === 1);
      }
      const out: boolean[] = [];
      for (let i = 0; i < 16; i++) {
        out.push(Boolean(arr[i % arr.length]));
      }
      return out;
    };

    const normalizeNotes = (arr: unknown): number[] => {
      const defaults = [0, 0, 0, 3, 0, 0, 5, 0, 0, 0, 3, 0, -2, 0, 0, 3];
      if (!Array.isArray(arr) || arr.length === 0) return defaults;
      const out: number[] = [];
      for (let i = 0; i < 16; i++) {
        const val = Number(arr[i % arr.length]);
        out.push(Number.isFinite(val) ? Math.max(-12, Math.min(12, Math.round(val))) : 0);
      }
      return out;
    };

    const validTypes = new Set(["intro", "hook", "verse", "predrop", "drop", "bridge", "outro"]);
    const normalizedSections = Array.isArray(parsed.sections)
      ? parsed.sections.map((s: Record<string, unknown>) => {
          const barsCount = Math.min(24, Math.max(4, Number(s.barsCount) || 12));
          const sectionType = validTypes.has(String(s.sectionType))
            ? String(s.sectionType)
            : "drop";
          return {
            label: String(s.label || "Section"),
            bars: `${barsCount} Bars`,
            barsCount,
            sectionType,
            speaker: String(s.speaker) === "Hook" ? "Hook" : "Lead",
            vocalist: String(s.vocalist || "Club Lead Vocal"),
            lines: Array.isArray(s.lines) ? s.lines.map(String) : [],
          };
        })
      : [];

    const safeBpm = Math.min(155, Math.max(118, Number(parsed.bpm) || targetBpm));

    res.json({
      title: String(parsed.title || "Midnight Overdrive"),
      subtitle: String(parsed.subtitle || "Full-length dark baile techno anthem"),
      bpm: safeBpm,
      musicalKey: String(parsed.musicalKey || "F# Minor"),
      energyNotes: String(parsed.energyNotes || ""),
      lyriaPrompt: String(parsed.lyriaPrompt || ""),
      sections: normalizedSections,
      pattern: {
        kick: normalizeSteps(parsed.pattern?.kick, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
        tamborzao: normalizeSteps(parsed.pattern?.tamborzao, [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0]),
        clap: normalizeSteps(parsed.pattern?.clap, [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1]),
        hat: normalizeSteps(parsed.pattern?.hat, [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0]),
        reese: normalizeSteps(parsed.pattern?.reese, [1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
        stab: normalizeSteps(parsed.pattern?.stab, [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0]),
        bassNotes: normalizeNotes(parsed.pattern?.bassNotes),
        filterCutoff: Math.min(4800, Math.max(200, Number(parsed.pattern?.filterCutoff) || 1400)),
        drive: Math.min(95, Math.max(10, Number(parsed.pattern?.drive) || 55)),
      },
      model: "gemini-4-hydrogen",
    });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ error: info.message, code: info.code });
  }
});

/**
 * Free-tier compatible Gemini TTS Vocal Stem generator (gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts).
 * Generates rhythmic English club vocal audio (WAV) for a song section so the browser
 * Web Audio mixer can layer real AI vocals across the entire 3-4 minute techno arrangement.
 */
app.post("/api/studio/vocals", async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY is not configured. Check Settings > Secrets in AI Studio.",
      });
      return;
    }

    const body = req.body as {
      text?: string;
      speaker?: "Lead" | "Hook";
      styleCue?: string;
      voiceName?: string;
    };

    const rawLines = (body.text || "").trim().slice(0, 1400);
    if (!rawLines) {
      res.status(400).json({ error: "Vocal lines are required." });
      return;
    }

    const speaker = body.speaker === "Hook" ? "Hook" : "Lead";
    const allowedVoices = new Set(["Puck", "Charon", "Kore", "Fenrir", "Zephyr"]);
    const defaultVoice = speaker === "Hook" ? "Kore" : "Charon";
    const voiceName = allowedVoices.has(String(body.voiceName))
      ? String(body.voiceName)
      : defaultVoice;

    const deliveryStyle =
      (body.styleCue || "").trim().slice(0, 160) ||
      (speaker === "Hook"
        ? "Hypnotic, sultry, rhythmic electronic club vocalist chanting smoothly over a dark 136 BPM techno beat"
        : "Dark, atmospheric, smooth late-night synth-pop male vocalist delivering rhythmic nocturnal club lyrics");

    const response = await ttsAi.models.generateContent({
      model: "gemini-3.8-flash-lite-tts",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: rawLines,
              speechMetadata: {
                style: deliveryStyle,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      res.status(502).json({
        error: "Vocal model did not return audio data.",
        code: "NO_VOCAL_AUDIO",
      });
      return;
    }

    res.json({
      audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
      voiceName,
      model: "gemini-3.8-flash-lite-tts",
    });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ error: info.message, code: info.code });
  }
});

/**
 * Lyria 3 music generation endpoint (lyria-3-clip-preview or lyria-3-pro-preview).
 * Streams MP3 audio chunks and generated lyrics from Google GenAI server-side.
 */
app.post("/api/studio/music", async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      prompt?: string;
      lyrics?: string;
      model?: string;
      bpm?: number;
      style?: string;
    };

    const allowedModels = new Set(["lyria-3-clip-preview", "lyria-3-pro-preview"]);
    const model = allowedModels.has(String(body.model))
      ? String(body.model)
      : "lyria-3-clip-preview";

    const basePrompt = (body.prompt || "").trim().slice(0, 1500);
    const customLyrics = (body.lyrics || "").trim().slice(0, 2000);
    const bpm = Math.min(155, Math.max(118, Number(body.bpm) || 136));
    const style = (body.style || "São Paulo Baile Funk Techno EDM").trim().slice(0, 120);

    const fullPromptParts = [
      model === "lyria-3-clip-preview"
        ? `Generate a high-impact 30-second ${style} club track at ${bpm} BPM.`
        : `Generate a full-length ${style} club track at ${bpm} BPM.`,
      basePrompt ||
        "Heavy distorted Brazilian baile funk tamborzão percussion fused with dark Berlin warehouse techno four-on-the-floor kick, aggressive analog Reese sub-bass, sharp atmospheric synth stabs, and hypnotic bilingual club vocals.",
    ];

    if (customLyrics) {
      fullPromptParts.push(`Incorporate these original lyrics and vocal cadence:\n${customLyrics}`);
    }

    const ai = getGeminiClient();
    const stream = await ai.models.generateContentStream({
      model,
      contents: fullPromptParts.join("\n\n"),
    });

    const audioChunks: Buffer[] = [];
    let streamedLyrics = "";
    let mimeType = "audio/mpeg";

    for await (const chunk of stream) {
      const parts = chunk.candidates?.[0]?.content?.parts;
      if (!parts) continue;
      for (const part of parts) {
        if (part.inlineData?.data) {
          if (audioChunks.length === 0 && part.inlineData.mimeType) {
            mimeType = part.inlineData.mimeType;
          }
          audioChunks.push(Buffer.from(part.inlineData.data, "base64"));
        }
        if (part.text) {
          streamedLyrics += part.text;
        }
      }
    }

    if (audioChunks.length === 0) {
      res.status(502).json({
        error: "Lyria completed without returning audio data. Try refining your prompt.",
        code: "NO_AUDIO_RETURNED",
      });
      return;
    }

    const audioBase64 = Buffer.concat(audioChunks).toString("base64");
    const audioDataUrl = `data:${mimeType};base64,${audioBase64}`;

    res.json({
      audioDataUrl,
      lyrics: streamedLyrics.trim(),
      mimeType,
      model,
    });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({ error: info.message, code: info.code });
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Paulista 808 server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
