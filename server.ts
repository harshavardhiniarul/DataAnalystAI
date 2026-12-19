import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";
const GEMINI_FAST_JSON_MODEL = "gemini-3.5-flash-lite";
const GEMINI_STREAM_MODEL = "gemini-helium";

type SpeedMode = "fast" | "balanced" | "deep";

function resolveSpeedConfig(rawMode: unknown, task: "json_light" | "stream" | "insights"): {
  model: string;
  thinking_level?: "minimal" | "low" | "medium";
} {
  const mode: SpeedMode =
    rawMode === "balanced" || rawMode === "deep" ? rawMode : "fast";

  if (mode === "fast") {
    if (task === "json_light") {
      // gemini-3.5-flash-lite defaults to minimal (no thinking) for lowest latency
      return { model: GEMINI_FAST_JSON_MODEL };
    }
    return { model: GEMINI_STREAM_MODEL, thinking_level: "minimal" };
  }

  if (mode === "balanced") {
    return { model: GEMINI_STREAM_MODEL, thinking_level: "low" };
  }

  return { model: GEMINI_STREAM_MODEL, thinking_level: "medium" };
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedAiClient;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 403,
      message: "The Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message: "Gemini API rate limit or quota reached. Please wait a moment and try again, or check your API key billing tier in Settings > Secrets.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      message: "The requested Gemini model endpoint was not found. Please check server configuration.",
    };
  }
  return {
    status: 500,
    message: msg.length > 260 ? `${msg.slice(0, 260)}...` : msg || "Unexpected AI service error.",
  };
}

function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  const withoutFences = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(withoutFences) as T;
  } catch {
    return fallback;
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Lightweight status endpoint (does NOT leak API key value)
  app.get("/api/health", (_req, res) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY");
    res.json({
      ok: true,
      aiConfigured: hasKey,
      fastJsonModel: GEMINI_FAST_JSON_MODEL,
      streamModel: GEMINI_STREAM_MODEL,
    });
  });

  // Step 1 of Agent Workflow: Plan deterministic operations from user question + schema summary
  app.post("/api/ai/plan-analysis", async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: "Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.",
        });
      }

      const { question, schemaSummary, history, speedMode } = req.body ?? {};
      if (!question || typeof question !== "string" || !question.trim()) {
        return res.status(400).json({ error: "Please provide a valid question string." });
      }
      if (!schemaSummary || typeof schemaSummary !== "object") {
        return res.status(400).json({ error: "Missing dataset schema summary." });
      }

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .filter((h) => h && typeof h.role === "string" && typeof h.content === "string")
            .map((h) => ({
              role: h.role === "user" ? "User" : "Analyst",
              content: h.content.slice(0, 600),
            }))
        : [];

      const systemInstruction = `You are DataMind AI's analytical query planner.
Your job is strictly to translate a user's natural language question about an uploaded tabular dataset into a safe, typed deterministic execution plan.
Rules:
- NEVER fabricate numbers or answer the question directly.
- ONLY reference column names that exist verbatim in the provided dataset schema.
- If the question asks for information that does NOT exist in the columns (e.g., asking for weather when there is no weather column, or customer emails when none exist), set canAnswer=false and explain clearly in cannotAnswerReason.
- Choose 1 to 3 deterministic operations from: "summary", "group_aggregate", "top_n", "correlation", "trend_over_time", "compare_categories", "outlier_detection", "distribution", "data_quality", "filter_count", "explain_dataset".
- For aggregation, ONLY use: "sum", "avg", "count", "min", "max", "median".
- Recommend an appropriate chart type ONLY when it genuinely clarifies the result: "bar", "line", "pie", "donut", "area", "scatter", "histogram". Otherwise set hasChart=false.
- Keep sortDir as "desc" or "asc", and limit between 3 and 20.`;

      const prompt = JSON.stringify({
        conversationContext: safeHistory,
        userQuestion: question.trim().slice(0, 1000),
        datasetSchema: schemaSummary,
      });

      const cfg = resolveSpeedConfig(speedMode, "json_light");
      const interaction = await ai.interactions.create({
        model: cfg.model,
        system_instruction: systemInstruction,
        input: prompt,
        store: false,
        ...(cfg.thinking_level ? { generation_config: { thinking_level: cfg.thinking_level } } : {}),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              canAnswer: { type: "boolean" },
              cannotAnswerReason: { type: "string" },
              intentSummary: { type: "string" },
              operations: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    type: {
                      type: "string",
                      enum: [
                        "summary",
                        "group_aggregate",
                        "top_n",
                        "correlation",
                        "trend_over_time",
                        "compare_categories",
                        "outlier_detection",
                        "distribution",
                        "data_quality",
                        "filter_count",
                        "explain_dataset",
                      ],
                    },
                    label: { type: "string" },
                    groupBy: { type: "string" },
                    metric: { type: "string" },
                    secondaryMetric: { type: "string" },
                    aggregation: {
                      type: "string",
                      enum: ["sum", "avg", "count", "min", "max", "median"],
                    },
                    limit: { type: "integer" },
                    sortDir: { type: "string", enum: ["desc", "asc"] },
                    filterColumn: { type: "string" },
                    filterOperator: {
                      type: "string",
                      enum: ["equals", "contains", "gt", "gte", "lt", "lte", "neq"],
                    },
                    filterValue: { type: "string" },
                  },
                  required: ["type", "label"],
                },
              },
              hasChart: { type: "boolean" },
              recommendedChart: {
                type: "object",
                properties: {
                  type: {
                    type: "string",
                    enum: ["bar", "line", "pie", "donut", "area", "scatter", "histogram"],
                  },
                  title: { type: "string" },
                  xColumn: { type: "string" },
                  yColumn: { type: "string" },
                  aggregation: {
                    type: "string",
                    enum: ["sum", "avg", "count", "min", "max", "median"],
                  },
                },
              },
            },
            required: ["canAnswer", "cannotAnswerReason", "intentSummary", "operations", "hasChart"],
          },
        },
      });

      const parsed = safeParseJson(interaction.output_text, null);
      if (!parsed) {
        return res.status(502).json({ error: "Failed to parse analytical plan from AI model." });
      }
      return res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // Step 2 of Agent Workflow: Stream natural language explanation strictly grounded in deterministic results
  app.post("/api/ai/explain-results", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.",
      });
    }

    const { question, datasetName, intentSummary, computedResults, schemaSummary, history, speedMode } = req.body ?? {};
    if (!question || typeof question !== "string") {
      return res.status(400).json({ error: "Missing question." });
    }

    const safeHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .filter((h) => h && typeof h.role === "string" && typeof h.content === "string")
          .map((h) => `${h.role === "user" ? "User" : "DataMind AI"}: ${h.content.slice(0, 500)}`)
          .join("\n")
      : "";

    const systemInstruction = `You are DataMind AI, a senior data analyst explaining verified analytical computations clearly and concisely to a business user.
CRITICAL ACCURACY RULES:
1. Every single number, percentage, category name, date, and statistic you mention MUST come verbatim from the provided computedResults or schemaSummary. NEVER invent, estimate, or hallucinate missing figures.
2. Never present correlation as causation. Explicitly note when a relationship is correlational.
3. Structure your answer cleanly using short Markdown sections:
   - Direct Answer (1–2 crisp sentences with exact numbers)
   - Key Findings (3–5 tight bullet points citing exact computed values)
   - Context & Caveats (mention any missing data, outliers, or correlation caveat if relevant)
   - Recommended Next Step (1–2 practical, actionable suggestions)
4. Write in plain, executive-friendly language. Keep total length concise (around 150–280 words unless the user asks for an in-depth explanation).
5. Avoid meta commentary about JSON payloads or internal tools.`;

    const prompt = `Dataset: ${String(datasetName || "Uploaded Dataset").slice(0, 120)}
Conversation context:
${safeHistory || "None (first question)"}

User question: ${question.trim().slice(0, 1000)}
Analysis intent: ${String(intentSummary || "").slice(0, 300)}

Verified deterministic computation results:
${JSON.stringify(computedResults ?? {}, null, 0).slice(0, 18000)}

Dataset overview:
${JSON.stringify(schemaSummary ?? {}, null, 0).slice(0, 6000)}`;

    // Configure SSE streaming headers
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let clientClosed = false;
    req.on("close", () => {
      clientClosed = true;
    });

    try {
      const cfg = resolveSpeedConfig(speedMode, "stream");
      const stream = await ai.interactions.create({
        model: cfg.model,
        system_instruction: systemInstruction,
        input: prompt,
        stream: true,
        store: false,
        ...(cfg.thinking_level ? { generation_config: { thinking_level: cfg.thinking_level } } : {}),
      });

      for await (const event of stream) {
        if (clientClosed) break;
        if (event.event_type === "step.delta" && event.delta.type === "text" && event.delta.text) {
          res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
        }
      }

      if (!clientClosed) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      }
    } catch (err) {
      if (!clientClosed) {
        const { message } = formatGeminiError(err);
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // Automated Insights endpoint: interprets deterministic stats into structured insights
  app.post("/api/ai/generate-insights", async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: "Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.",
        });
      }

      const { datasetName, profileSummary, speedMode } = req.body ?? {};
      if (!profileSummary || typeof profileSummary !== "object") {
        return res.status(400).json({ error: "Missing dataset statistical profile." });
      }

      const systemInstruction = `You are DataMind AI's senior data scientist generating executive business insights from a precomputed deterministic statistical profile.
Rules:
- Generate 7 to 10 high-value insights covering: kpi, performance (highest & lowest categories), trend, correlation, anomaly (outliers), quality (missing/duplicates/inconsistencies), and recommendation.
- EVERY numerical figure cited in "evidence" and "explanation" MUST match the provided profileSummary verbatim. Do not fabricate metrics.
- NEVER claim correlation implies causation. For correlation insights, explicitly state the Pearson r value and note that correlation does not establish causation.
- Write clear, concrete "businessImpact" and actionable "recommendedAction" statements.`;

      const prompt = JSON.stringify({
        datasetName: String(datasetName || "Dataset").slice(0, 120),
        statisticalProfile: profileSummary,
      }).slice(0, 26000);

      const cfg = resolveSpeedConfig(speedMode, "insights");
      const interaction = await ai.interactions.create({
        model: cfg.model,
        system_instruction: systemInstruction,
        input: prompt,
        store: false,
        ...(cfg.thinking_level ? { generation_config: { thinking_level: cfg.thinking_level } } : {}),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              executiveSummary: { type: "string" },
              conclusion: { type: "string" },
              insights: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    category: {
                      type: "string",
                      enum: [
                        "kpi",
                        "performance",
                        "trend",
                        "correlation",
                        "anomaly",
                        "quality",
                        "recommendation",
                      ],
                    },
                    severity: {
                      type: "string",
                      enum: ["info", "positive", "warning", "critical"],
                    },
                    explanation: { type: "string" },
                    evidence: { type: "string" },
                    businessImpact: { type: "string" },
                    recommendedAction: { type: "string" },
                  },
                  required: [
                    "title",
                    "category",
                    "severity",
                    "explanation",
                    "evidence",
                    "businessImpact",
                    "recommendedAction",
                  ],
                },
              },
            },
            required: ["executiveSummary", "conclusion", "insights"],
          },
        },
      });

      const parsed = safeParseJson(interaction.output_text, null);
      if (!parsed) {
        return res.status(502).json({ error: "Failed to parse structured insights from AI model." });
      }
      return res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // Data Cleaning AI Advisor: suggests rationale & priority for detected data quality issues
  app.post("/api/ai/cleaning-suggestions", async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error: "Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.",
        });
      }

      const { datasetName, issues, speedMode } = req.body ?? {};
      if (!Array.isArray(issues)) {
        return res.status(400).json({ error: "Missing issues list." });
      }

      const systemInstruction = `You are DataMind AI's data quality engineer. Review the deterministically detected data quality issues and provide concise, safe cleaning guidance for each issue ID.
Rules:
- Only reference issue IDs provided in the input.
- Never instruct destructive removal without noting data loss risk.
- Recommend the safest strategy (e.g., median imputation for skewed numerics, mode/"Unknown" for categoricals, trimming/standardizing casing before deduplication).`;

      const cfg = resolveSpeedConfig(speedMode, "json_light");
      const interaction = await ai.interactions.create({
        model: cfg.model,
        system_instruction: systemInstruction,
        input: JSON.stringify({
          datasetName: String(datasetName || "Dataset").slice(0, 120),
          issues: issues.slice(0, 30),
        }),
        store: false,
        ...(cfg.thinking_level ? { generation_config: { thinking_level: cfg.thinking_level } } : {}),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              overallAssessment: { type: "string" },
              recommendations: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    issueId: { type: "string" },
                    priority: { type: "string", enum: ["high", "medium", "low"] },
                    rationale: { type: "string" },
                    riskNote: { type: "string" },
                  },
                  required: ["issueId", "priority", "rationale", "riskNote"],
                },
              },
            },
            required: ["overallAssessment", "recommendations"],
          },
        },
      });

      const parsed = safeParseJson(interaction.output_text, null);
      if (!parsed) {
        return res.status(502).json({ error: "Failed to parse cleaning guidance from AI model." });
      }
      return res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.resolve(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DataMind AI server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start DataMind AI server:", err);
  process.exit(1);
});
