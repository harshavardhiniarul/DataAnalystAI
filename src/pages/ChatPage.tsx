import React, { useEffect, useRef, useState } from "react";
import { Send, Loader2, Trash2, CheckCircle2, AlertCircle, ChevronDown, ChevronUp } from "lucide-react";
import type {
  AgentStep,
  AiSpeedMode,
  AnalysisPlan,
  AppSettings,
  ChartConfig,
  ChatMessage,
  ComputedResult,
  DatasetRecord,
  PageId,
} from "../types/data";
import {
  buildChartData,
  buildSchemaSummaryForAi,
  executeAnalysisOperation,
} from "../lib/dataEngine";
import { tryFastPlan } from "../lib/fastPlanner";
import { SafeMarkdown } from "../components/SafeMarkdown";
import { ChartRenderer } from "../components/ChartRenderer";
import { EmptyDatasetState } from "../components/EmptyDatasetState";

interface ChatPageProps {
  dataset: DatasetRecord | null;
  messages: ChatMessage[];
  settings: AppSettings;
  onChangeSpeedMode: (mode: AiSpeedMode) => void;
  onUpdateMessages: (datasetId: string, messages: ChatMessage[]) => void;
  onLogHistory: (title: string, summary: string) => void;
  onNavigate: (page: PageId) => void;
}

function buildSuggestedPrompts(dataset: DatasetRecord): string[] {
  const num = dataset.profile.numericColumns[0];
  const cat = dataset.profile.categoricalColumns[0];
  const cat2 = dataset.profile.categoricalColumns[1];
  const date = dataset.profile.dateColumns[0];

  const prompts: string[] = [
    "What are the main insights from this dataset?",
    "Explain this dataset in simple language.",
  ];
  if (cat && num) prompts.push(`Which ${cat} generated the highest total ${num}?`);
  if (num) prompts.push(`What is the average and median ${num}?`);
  if (date && num) prompts.push(`Which month had the highest ${num} performance?`);
  if (cat2 && num) prompts.push(`Compare ${num} across different ${cat2} groups.`);
  prompts.push("Are there any unusual patterns or outliers?");
  prompts.push("What recommendations can you provide based on these numbers?");
  return prompts.slice(0, 6);
}

export function ChatPage({
  dataset,
  messages,
  settings,
  onChangeSpeedMode,
  onUpdateMessages,
  onLogHistory,
  onNavigate,
}: ChatPageProps) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [expandedData, setExpandedData] = useState<Record<string, boolean>>({});
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, busy]);

  if (!dataset) {
    return <EmptyDatasetState onUploadClick={() => onNavigate("upload")} />;
  }

  const suggestions = buildSuggestedPrompts(dataset);

  const handleSend = async (questionText?: string) => {
    const question = (questionText ?? input).trim();
    if (!question || busy) return;

    setInput("");
    setBusy(true);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: question,
      timestamp: new Date().toISOString(),
    };

    const assistantId = `a_${Date.now() + 1}`;
    const initialSteps: AgentStep[] = [
      { label: "Inspect dataset schema", status: "active" },
      { label: "Plan analytical operations", status: "skipped" },
      { label: "Compute verified results on actual rows", status: "skipped" },
      { label: "Synthesize explanation with Gemini", status: "skipped" },
    ];

    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      timestamp: new Date().toISOString(),
      isStreaming: true,
      agentSteps: initialSteps,
    };

    const workingMessages = [...messages, userMsg, assistantPlaceholder];
    onUpdateMessages(dataset.id, workingMessages);

    const patchAssistant = (patch: Partial<ChatMessage>) => {
      const idx = workingMessages.findIndex((m) => m.id === assistantId);
      if (idx >= 0) {
        workingMessages[idx] = { ...workingMessages[idx], ...patch };
        onUpdateMessages(dataset.id, [...workingMessages]);
      }
    };

    try {
      const schemaSummary = buildSchemaSummaryForAi(dataset.profile, dataset.rows, settings.maskPiiForAi);
      const historyContext = messages
        .filter((m) => !m.error && m.content)
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      // Step 1: Use instant local query planner in Fast mode for clear intents,
      // skipping the first Gemini round-trip entirely. Fall back to Gemini planner otherwise.
      let plan: AnalysisPlan | null =
        settings.speedMode === "fast" ? tryFastPlan(question, dataset) : null;
      const usedFastPlanner = Boolean(plan);

      if (!plan) {
        patchAssistant({
          agentSteps: [
            { label: "Inspect dataset schema", status: "done", detail: `${dataset.profile.rowCount} rows · ${dataset.profile.columnCount} cols` },
            { label: "Plan analytical operations", status: "active" },
            { label: "Compute verified results on actual rows", status: "skipped" },
            { label: "Synthesize explanation with Gemini", status: "skipped" },
          ],
        });

        const planRes = await fetch("/api/ai/plan-analysis", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question,
            schemaSummary,
            history: historyContext,
            speedMode: settings.speedMode,
          }),
        });

        const planJson = await planRes.json();
        if (!planRes.ok) {
          throw new Error(planJson?.error || "Failed to plan dataset analysis.");
        }

        plan = planJson as AnalysisPlan;
      }

      if (!plan.canAnswer) {
        patchAssistant({
          isStreaming: false,
          cannotAnswer: true,
          content:
            plan.cannotAnswerReason ||
            "This question cannot be answered from the columns available in the current dataset.",
          agentSteps: [
            { label: "Inspect dataset schema", status: "done" },
            { label: "Plan analytical operations", status: "done", detail: "Column check failed" },
            { label: "Compute verified results on actual rows", status: "skipped" },
            { label: "Synthesize explanation with Gemini", status: "skipped" },
          ],
        });
        setBusy(false);
        return;
      }

      // Step 2: Execute deterministic operations on ACTUAL uploaded rows
      patchAssistant({
        agentSteps: [
          { label: "Inspect dataset schema", status: "done" },
          { label: "Plan analytical operations", status: "done", detail: `${plan.operations.length} operation${plan.operations.length === 1 ? "" : "s"}` },
          { label: "Compute verified results on actual rows", status: "active" },
          { label: "Synthesize explanation with Gemini", status: "skipped" },
        ],
      });

      const computedResults: ComputedResult[] = plan.operations.slice(0, 4).map((op) =>
        executeAnalysisOperation(op, dataset.rows, dataset.headers, dataset.profile)
      );

      let chartConfig: ChartConfig | undefined;
      let chartData: Record<string, string | number>[] | undefined;
      if (plan.hasChart && plan.recommendedChart) {
        const rc = plan.recommendedChart;
        const validX = dataset.headers.includes(rc.xColumn) ? rc.xColumn : undefined;
        const validY = dataset.headers.includes(rc.yColumn) ? rc.yColumn : validX;
        if (validX && validY) {
          chartConfig = {
            id: `chat_${Date.now()}`,
            type: rc.type,
            title: rc.title || `${rc.yColumn} by ${rc.xColumn}`,
            xColumn: validX,
            yColumn: validY,
            aggregation: rc.aggregation || "sum",
            limit: 12,
          };
          const built = buildChartData(dataset.rows, chartConfig, dataset.profile);
          if (built.length > 0) chartData = built;
          else chartConfig = undefined;
        }
      }

      const planStepLabel = usedFastPlanner
        ? "Instant local query plan"
        : "Plan analytical operations";

      // Step 3: Stream natural-language explanation grounded in computed results
      patchAssistant({
        computedResults,
        chartConfig,
        chartData,
        agentSteps: [
          { label: "Inspect dataset schema", status: "done" },
          { label: planStepLabel, status: "done", detail: plan.intentSummary },
          { label: "Compute verified results on actual rows", status: "done", detail: `${computedResults.length} verified calculation${computedResults.length === 1 ? "" : "s"}` },
          { label: "Synthesize explanation with Gemini", status: "active" },
        ],
      });

      const explainRes = await fetch("/api/ai/explain-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          datasetName: dataset.name,
          intentSummary: plan.intentSummary,
          computedResults: computedResults.map((r) => ({
            operation: r.operation.label,
            summary: r.summary,
            metrics: r.metrics,
            table: r.table ? { ...r.table, rows: r.table.rows.slice(0, 12) } : undefined,
          })),
          schemaSummary,
          history: historyContext,
          speedMode: settings.speedMode,
        }),
      });

      if (!explainRes.ok || !explainRes.body) {
        const errText = await explainRes.text();
        let errMsg = "AI explanation stream failed.";
        try {
          const parsedErr = JSON.parse(errText);
          if (parsedErr?.error) errMsg = parsedErr.error;
        } catch {
          if (errText) errMsg = errText.slice(0, 220);
        }
        throw new Error(errMsg);
      }

      const reader = explainRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          const line = rawEvent.trim();
          if (!line.startsWith("data:")) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr) continue;
          try {
            const payload = JSON.parse(payloadStr) as { text?: string; error?: string; done?: boolean };
            if (payload.error) {
              throw new Error(payload.error);
            }
            if (payload.text) {
              accumulated += payload.text;
              patchAssistant({ content: accumulated, isStreaming: true });
            }
          } catch (streamErr) {
            if (streamErr instanceof Error && !streamErr.message.includes("JSON")) {
              throw streamErr;
            }
          }
        }
      }

      patchAssistant({
        content: accumulated || computedResults.map((r) => r.summary).join("\n\n"),
        isStreaming: false,
        agentSteps: [
          { label: "Inspect dataset schema", status: "done" },
          { label: planStepLabel, status: "done", detail: plan.intentSummary },
          { label: "Compute verified results on actual rows", status: "done", detail: `${computedResults.length} verified calculation${computedResults.length === 1 ? "" : "s"}` },
          { label: "Synthesize explanation with Gemini", status: "done" },
        ],
      });

      onLogHistory(
        question.length > 64 ? `${question.slice(0, 64)}…` : question,
        plan.intentSummary || `Analyzed ${dataset.name}`
      );
    } catch (err) {
      patchAssistant({
        isStreaming: false,
        error: err instanceof Error ? err.message : "An unexpected error occurred during analysis.",
        agentSteps: [
          { label: "Inspect dataset schema", status: "done" },
          { label: "Plan analytical operations", status: "error" },
          { label: "Compute verified results on actual rows", status: "skipped" },
          { label: "Synthesize explanation with Gemini", status: "error" },
        ],
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-118px)] min-h-[540px] rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] overflow-hidden">
      {/* Chat Header */}
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#192642] flex items-center justify-between gap-4 shrink-0">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
            Analyzing: {dataset.name}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
            {dataset.profile.rowCount.toLocaleString("en-US")} rows · {dataset.profile.numericColumns.length} numeric · {dataset.profile.categoricalColumns.length} categorical
            {dataset.isDemo ? " · Demo data" : ""}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B1325] border border-slate-200 dark:border-[#243456]">
            {(
              [
                { id: "fast", label: "Fast" },
                { id: "balanced", label: "Balanced" },
                { id: "deep", label: "Deep" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={busy}
                onClick={() => onChangeSpeedMode(opt.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  settings.speedMode === opt.id
                    ? "bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onUpdateMessages(dataset.id, [])}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#243456] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-8 text-center">
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Ask anything about {dataset.name}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              Every answer is computed deterministically from your real spreadsheet values, then explained clearly with supporting tables and charts.
            </p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {suggestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void handleSend(prompt)}
                  className="px-4 py-3 rounded-lg border border-slate-200 dark:border-[#1E2E4D] hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/70 dark:bg-[#0B1325] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              {msg.role === "user" ? (
                <div className="max-w-[78%] rounded-xl px-4 py-3 bg-blue-600 text-white text-sm leading-relaxed">
                  {msg.content}
                </div>
              ) : (
                <div className="w-full max-w-[92%] space-y-4">
                  {/* Agent Workflow Trace */}
                  {msg.agentSteps && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {msg.agentSteps.map((step, i) => (
                        <span key={i} className="inline-flex items-center gap-1">
                          {step.status === "done" ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                          ) : step.status === "active" ? (
                            <Loader2 className="w-3 h-3 text-blue-500 animate-spin" />
                          ) : step.status === "error" ? (
                            <AlertCircle className="w-3 h-3 text-rose-500" />
                          ) : (
                            <span className="w-2.5 h-2.5 rounded-full border border-slate-400/50 inline-block" />
                          )}
                          <span className={step.status === "active" ? "text-blue-600 dark:text-blue-400 font-medium" : ""}>
                            {step.label}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-slate-50/70 dark:bg-[#0B1325] p-5 space-y-4">
                    {msg.error ? (
                      <div className="flex items-start gap-2.5 text-sm text-rose-600 dark:text-rose-400">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <div>
                          <p className="font-medium">Unable to complete AI analysis</p>
                          <p className="text-xs mt-1 opacity-90">{msg.error}</p>
                        </div>
                      </div>
                    ) : msg.cannotAnswer ? (
                      <div className="flex items-start gap-2.5 text-sm text-amber-700 dark:text-amber-300">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <div>
                          <p className="font-medium">Cannot answer from this dataset</p>
                          <p className="text-xs mt-1 opacity-90">{msg.content}</p>
                        </div>
                      </div>
                    ) : (
                      <>
                        {msg.content ? (
                          <SafeMarkdown content={msg.content} />
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                            Computing verified numbers and drafting response…
                          </div>
                        )}
                      </>
                    )}

                    {/* Inline Verified Chart */}
                    {msg.chartConfig && msg.chartData && msg.chartData.length > 0 && (
                      <div className="pt-4 border-t border-slate-200 dark:border-[#192642]">
                        <ChartRenderer
                          config={msg.chartConfig}
                          data={msg.chartData}
                          isDark={settings.theme === "dark"}
                          palette={settings.chartPalette}
                          height={280}
                          showDownload
                        />
                      </div>
                    )}

                    {/* Collapsible Verified Data Tables */}
                    {msg.computedResults && msg.computedResults.length > 0 && (
                      <div className="pt-3 border-t border-slate-200 dark:border-[#192642]">
                        <button
                          type="button"
                          onClick={() => setExpandedData((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {expandedData[msg.id] ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          {expandedData[msg.id] ? "Hide verified calculations" : "View verified calculations & tables"}
                        </button>

                        {expandedData[msg.id] && (
                          <div className="mt-3 space-y-4">
                            {msg.computedResults.map((res, rIdx) => (
                              <div key={rIdx} className="space-y-2">
                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                  {res.operation.label}
                                </p>
                                {res.metrics.length > 0 && (
                                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                                    {res.metrics.map((m, mi) => (
                                      <span key={mi} className="text-slate-600 dark:text-slate-300">
                                        {m.label}: <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">{m.value}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {res.table && res.table.rows.length > 0 && (
                                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#192642]">
                                    <table className="w-full text-xs">
                                      <thead>
                                        <tr className="bg-slate-100/80 dark:bg-[#0E172A] text-left text-slate-500 dark:text-slate-400">
                                          {res.table.columns.map((c) => (
                                            <th key={c} className="py-2 px-3 font-medium">{c}</th>
                                          ))}
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-200/70 dark:divide-[#192642]">
                                        {res.table.rows.slice(0, 10).map((tr, ti) => (
                                          <tr key={ti}>
                                            {tr.map((cell, ci) => (
                                              <td key={ci} className="py-1.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                                {String(cell)}
                                              </td>
                                            ))}
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="px-5 py-3.5 border-t border-slate-200 dark:border-[#192642] bg-slate-50/70 dark:bg-[#0B1325] shrink-0"
      >
        <div className="flex items-center gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
            placeholder={`Ask a question about ${dataset.name}…`}
            className="flex-1 h-10 px-4 rounded-lg border border-slate-200 dark:border-[#243456] bg-white dark:bg-[#0E172A] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
