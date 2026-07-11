import * as fs from "fs/promises";
import * as path from "path";
import type { IStorage } from "./storage";

const GEMINI_BASE = "https://generativelanguage.googleapis.com";

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function getGeminiApiKey(storage: IStorage): Promise<string | null> {
  try {
    const settings = await storage.getSettings(["geminiApiKey"]);
    return settings.geminiApiKey || null;
  } catch {
    return null;
  }
}

async function getVideoBytes(videoUrl: string): Promise<Buffer | null> {
  try {
    // Local file: videoUrl like "/uploads/videos/filename.mp4"
    if (videoUrl.startsWith("/uploads/")) {
      const localPath = path.join(process.cwd(), videoUrl.slice(1));
      const buf = await fs.readFile(localPath);
      return buf;
    }
    // Remote URL (GCS or other)
    if (videoUrl.startsWith("http")) {
      const res = await fetch(videoUrl);
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      return Buffer.from(ab);
    }
    return null;
  } catch (e) {
    console.error("[Gemini] Erro ao ler vídeo:", e);
    return null;
  }
}

async function uploadToGeminiFiles(
  apiKey: string,
  videoBytes: Buffer,
  displayName: string
): Promise<string | null> {
  try {
    // Initiate resumable upload
    const initRes = await fetch(
      `${GEMINI_BASE}/upload/v1beta/files?uploadType=resumable`,
      {
        method: "POST",
        headers: {
          "X-Goog-Api-Key": apiKey,
          "X-Goog-Upload-Protocol": "resumable",
          "X-Goog-Upload-Command": "start",
          "X-Goog-Upload-Header-Content-Length": String(videoBytes.length),
          "X-Goog-Upload-Header-Content-Type": "video/mp4",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ file: { displayName } }),
      }
    );

    if (!initRes.ok) {
      console.error("[Gemini] Falha ao iniciar upload:", await initRes.text());
      return null;
    }

    const uploadUrl = initRes.headers.get("x-goog-upload-url");
    if (!uploadUrl) return null;

    // Send bytes
    const uploadRes = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        "Content-Length": String(videoBytes.length),
        "X-Goog-Upload-Offset": "0",
        "X-Goog-Upload-Command": "upload, finalize",
      },
      body: videoBytes,
    });

    if (!uploadRes.ok) {
      console.error("[Gemini] Falha no upload:", await uploadRes.text());
      return null;
    }

    const fileData = await uploadRes.json();
    const fileName = fileData.file?.name;
    const fileUri = fileData.file?.uri;

    if (!fileName || !fileUri) return null;

    // Poll until ACTIVE
    let state = fileData.file?.state;
    let attempts = 0;
    while (state === "PROCESSING" && attempts < 20) {
      await sleep(3000);
      attempts++;
      const pollRes = await fetch(`${GEMINI_BASE}/v1beta/${fileName}`, {
        headers: { "X-Goog-Api-Key": apiKey },
      });
      const pollData = await pollRes.json();
      state = pollData.state;
    }

    if (state !== "ACTIVE") {
      console.error("[Gemini] Arquivo não ficou ativo:", state);
      return null;
    }

    return fileUri;
  } catch (e) {
    console.error("[Gemini] Erro no upload:", e);
    return null;
  }
}

interface AIAnalysis {
  isGoal: boolean;
  playType: string;
  summary: string;
}

const ANALYSIS_PROMPT = `Você é um analista especialista em esportes (futebol, futsal, society, basquete, vôlei).
Assista o vídeo COMPLETO, do início ao fim, prestando atenção especial nos últimos segundos onde frequentemente ocorre o desfecho da jogada (gol, defesa, bola saindo etc).

Responda APENAS no seguinte formato JSON (sem markdown, sem texto extra):

{
  "isGoal": true ou false,
  "playType": "um dos tipos: gol | chute a gol | jogada perigosa | desarme | falta | escanteio | lateral | tiro de meta | dribles | passe | outro",
  "summary": "Resumo em até 2 frases curtas em português descrevendo TODA a jogada, incluindo o desfecho final. Se foi gol, diga como a bola entrou."
}

Regras CRÍTICAS:
- Analise o vídeo inteiro — o gol pode ocorrer nos últimos frames
- isGoal = true se a bola CLARAMENTE cruzou a linha do gol em qualquer momento do vídeo
- Se houver comemoração de gol, jogadores comemorando ou bola dentro da rede: isGoal = true
- playType "gol" deve ser usado SEMPRE que isGoal = true
- summary deve descrever o que aconteceu do início ao fim, especialmente o resultado final da jogada
- Seja preciso: não confunda bola saindo com gol, mas também não ignore gols que ocorrem no final`;

async function callGenerateContent(
  apiKey: string,
  fileUri: string
): Promise<AIAnalysis | null> {
  const models = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash-latest"];

  for (const model of models) {
    try {
      const res = await fetch(
        `${GEMINI_BASE}/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { fileData: { mimeType: "video/mp4", fileUri } },
                  { text: ANALYSIS_PROMPT },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 512,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        const code = data?.error?.code;
        if (code === 429 || code === 403) {
          // Quota exceeded, try next model
          continue;
        }
        console.error(`[Gemini] Erro no modelo ${model}:`, data?.error?.message);
        continue;
      }

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) continue;

      // Parse JSON response — handle fenced code blocks and trailing text
      try {
        const cleaned = text.replace(/```json|```/g, "").trim();
        // Extract only the JSON object part
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (!jsonMatch) continue;
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          isGoal: parsed.isGoal === true,
          playType: String(parsed.playType || "outro"),
          summary: String(parsed.summary || ""),
        };
      } catch (parseErr) {
        console.error(`[Gemini] Erro ao parsear JSON do modelo ${model}:`, parseErr);
        continue;
      }
    } catch (e) {
      console.error(`[Gemini] Exceção no modelo ${model}:`, e);
    }
  }

  return null;
}

export async function analyzeReplayVideo(
  replayId: string,
  videoUrl: string,
  storage: IStorage
): Promise<void> {
  console.log(`[Gemini] Iniciando análise do replay ${replayId}`);

  const apiKey = await getGeminiApiKey(storage);
  if (!apiKey) {
    console.log("[Gemini] Chave API não configurada. Análise ignorada.");
    return;
  }

  // Get video bytes
  const videoBytes = await getVideoBytes(videoUrl);
  if (!videoBytes) {
    console.error("[Gemini] Não foi possível obter os bytes do vídeo:", videoUrl);
    return;
  }

  console.log(`[Gemini] Vídeo carregado (${(videoBytes.length / 1024 / 1024).toFixed(1)} MB). Fazendo upload...`);

  // Upload to Gemini Files API
  const fileUri = await uploadToGeminiFiles(apiKey, videoBytes, `replay-${replayId}.mp4`);
  if (!fileUri) {
    console.error("[Gemini] Falha no upload para Gemini Files API");
    return;
  }

  console.log(`[Gemini] Arquivo pronto. Analisando com IA...`);

  // Analyze
  const analysis = await callGenerateContent(apiKey, fileUri);
  if (!analysis) {
    console.error("[Gemini] Falha na análise do vídeo");
    return;
  }

  console.log(`[Gemini] Análise concluída para ${replayId}:`, analysis);

  // Save to DB
  await storage.updateReplayAI(replayId, {
    aiProcessed: "true",
    aiIsGoal: analysis.isGoal ? "true" : "false",
    aiPlayType: analysis.playType,
    aiSummary: analysis.summary,
  });

  console.log(`[Gemini] Replay ${replayId} atualizado com análise de IA`);
}
