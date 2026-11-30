import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Modal } from "../../components/ui/brand";
import { axisTick, chartColors, ChartTooltip, Highlighted } from "../../components/ui/data";
import { Button, EmptyState, KeyValue, Loading, Notice, PageHeader, Panel, Tag } from "../../components/ui/primitives";
import { api, ApiError, errorMessage, saveBlob } from "../../lib/api";
import type { AnalysisDetail, MemeResult, TextResult } from "../../lib/types";
import { fmt, usePrefs, verdictLabel } from "../../lib/util";
import { SentenceList, Source, TechniqueBars } from "../text/ResultView";

/** /app/investigation with no id opens the most recent investigation, or explains how to start one. */
function LatestRedirect() {
  const latest = useQuery({ queryKey: ["history", { page: 1, page_size: 1 }], queryFn: () => api.history({ page: 1, page_size: 1 }) });
  if (latest.isPending) return <Loading label="Finding your latest investigation" />;
  if (latest.isError) return <Notice title="Could not load investigations">{errorMessage(latest.error)}</Notice>;
  const first = latest.data.items[0];
  if (first) return <Navigate to={`/app/investigation/${first.id}`} replace />;
  return (
    <div className="flex flex-col gap-12">
      <PageHeader kicker="Investigation" title="Nothing to investigate yet." />
      <EmptyState title="Run an analysis first." action={<Button to="/app/text">Open Text Intelligence</Button>}>
        Every analysis is saved as an investigation. Once you have one, this page breaks it down sentence by sentence.
      </EmptyState>
    </div>
  );
}

function MemeImage({ id }: { id: number }) {
  const img = useQuery({ queryKey: ["analysis-image", id], queryFn: () => api.analysisImage(id), staleTime: Infinity });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!img.data) return;
    const u = URL.createObjectURL(img.data);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [img.data]);
  if (img.isError) return <p className="text-[13px] text-bone-400">The image is no longer stored.</p>;
  return url ? <img src={url} alt="Analysed meme" className="max-h-[520px] w-full max-w-[520px] object-contain" /> : <Loading label="Loading image" />;
}

export default function InvestigationPage() {
  const { id } = useParams();
  if (!id) return <LatestRedirect />;
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) return <Navigate to="/app/history" replace />;
  return <Investigation key={n} id={n} />;
}

function Investigation({ id }: { id: number }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const prefs = usePrefs();
  const [confirm, setConfirm] = useState(false);
  const q = useQuery({ queryKey: ["analysis", id], queryFn: () => api.analysis(id) });
  const report = useMutation({
    mutationFn: async () => {
      const r = await api.generateReport({ kind: "investigation", analysis_id: id });
      saveBlob(await api.downloadReport(r.id), `${q.data?.reference ?? "investigation"}.pdf`);
      return r;
    },
    onSuccess: () => { for (const k of ["reports", "overview"]) qc.invalidateQueries({ queryKey: [k] }); },
  });
  const del = useMutation({
    mutationFn: () => api.deleteAnalysis(id),
    onSuccess: () => {
      for (const k of ["history", "overview"]) qc.invalidateQueries({ queryKey: [k] });
      qc.removeQueries({ queryKey: ["analysis", id] });
      navigate("/app/history", { replace: true });
    },
  });

  if (q.isPending) return <Loading label="Loading investigation" />;
  if (q.isError) {
    const missing = q.error instanceof ApiError && q.error.status === 404;
    return (
      <div className="flex flex-col gap-10">
        <PageHeader kicker="Investigation" title={missing ? "Investigation not found." : "Could not load the investigation."} />
        <Notice title={missing ? "It may have been deleted" : "Request failed"} action={<Button variant="secondary" to="/app/history">Back to history</Button>}>{errorMessage(q.error)}</Notice>
      </div>
    );
  }
  const a: AnalysisDetail = q.data;
  const text = a.result.kind === "text" ? (a.result as TextResult) : null;
  const meme = a.result.kind === "meme" ? (a.result as MemeResult) : null;
  const headline = a.verdict === "propaganda"
    ? (text ? `${text.stats.flagged} of ${text.stats.sentences} sentence${text.stats.sentences === 1 ? "" : "s"} flagged.` : "Flagged as propagandistic.")
    : "Nothing flagged.";
  const thr = text?.model.thresholds;

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      <PageHeader kicker={`Investigation · ${a.reference}`} title={headline}
        action={<div className="flex flex-col gap-3 sm:flex-row">
          <Button variant="secondary" onClick={() => report.mutate()} loading={report.isPending}>Export report</Button>
          <Button variant="ghost" arrow={false} onClick={() => setConfirm(true)}>Delete</Button>
        </div>} />
      {report.isError && <Notice title="Report failed">{errorMessage(report.error)}</Notice>}
      {report.isSuccess && <Notice tone="accent" title="Report downloaded">{report.data.title} is also saved in the Reports centre.</Notice>}

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-16">
        <Panel title="Investigation summary" meta={<Source kind={text ? "template" : "model"} />}>
          {text ? <div className="body-l flex flex-col gap-3 text-bone-200">{text.explanation.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
            : <p className="body-l text-bone-200">The image and caption were read together as one message. Verdict: {verdictLabel[a.verdict].toLowerCase()}, confidence {fmt.score(a.confidence, 3)}.</p>}
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Tag tone={a.verdict === "propaganda" ? "alert" : "clear"}>{verdictLabel[a.verdict]}</Tag>
            {a.result.techniques.slice(0, 3).map((t) => <Tag key={t.name}>{t.label} · {fmt.score(t.score)}</Tag>)}
          </div>
        </Panel>
        <Panel title="Analysis metadata">
          <dl>
            <KeyValue k="Reference" v={a.reference} />
            <KeyValue k="Analysed" v={fmt.dateTime(a.created_at)} />
            <KeyValue k="Source" v={a.source_type} />
            <KeyValue k="Confidence" v={fmt.score(a.confidence, 3)} />
            <KeyValue k="Model" v={a.model_name} />
            <KeyValue k="Model version" v={a.model_version} />
            <KeyValue k="Inference time" v={`${a.duration_ms} ms`} />
            {thr && <KeyValue k="Thresholds" v={`${fmt.score(thr.binary)} / ${fmt.score(thr.tech)} / ${fmt.score(thr.span)}`} />}
          </dl>
          {thr && <p className="mt-3 text-[12px] text-bone-400">Thresholds: sentence decision / technique / fragment.</p>}
        </Panel>
      </div>

      {text && (
        <>
          <Panel title="Evidence highlighting" meta={<><Source kind="model" /> · {text.spans.length} span{text.spans.length === 1 ? "" : "s"}</>}>
            <Highlighted text={text.text} spans={text.spans} enabled={prefs.highlightFragments} className="display-m max-w-[40ch] md:max-w-none" />
          </Panel>

          <div className="grid gap-12 lg:grid-cols-2">
            <Panel title="Propaganda technique indicators" meta={<Source kind="model" />}><TechniqueBars result={text} /></Panel>
            <Panel title="Emotional language pattern" meta={<Source kind="model" />}>
              <p className="mb-4 text-[13px] text-bone-400">Model score for each sentence. The line marks the decision threshold{thr ? ` (${fmt.score(thr.binary)})` : ""}.</p>
              <div className="h-[220px]" role="img" aria-label={`Sentence scores: ${text.sentences.map((s) => `sentence ${s.index + 1}, ${fmt.score(s.confidence, 3)}`).join("; ")}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={text.sentences.map((s) => ({ name: `S${s.index + 1}`, score: s.confidence, flagged: s.propaganda }))} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid stroke={chartColors.grid} vertical={false} />
                    <XAxis dataKey="name" tick={axisTick} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 1]} ticks={[0, 0.5, 1]} tick={axisTick} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "rgba(243,238,228,0.04)" }} content={<ChartTooltip format={(v) => v.toFixed(3)} />} />
                    {thr && <ReferenceLine y={thr.binary} stroke={chartColors.bone} strokeDasharray="3 3" />}
                    <Bar dataKey="score" name="Score" maxBarSize={56} isAnimationActive={!prefs.reduceMotion}>
                      {text.sentences.map((s) => <Cell key={s.index} fill={s.propaganda ? chartColors.bronze : chartColors.bronzeDeep} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="grid gap-12 lg:grid-cols-2">
            <Panel title="Linguistic indicators" meta={<Source kind="rule_based" />}>
              {text.indicators.items.length ? (
                <dl>{text.indicators.items.map((i) => <KeyValue key={i.key} k={`${i.label} · ${i.count}`} v={i.examples.map((e) => `“${e}”`).join(", ")} />)}</dl>
              ) : <p className="text-[13px] text-bone-400">None of the tracked wording patterns appear in this text.</p>}
              <p className="mt-4 text-[12px] text-bone-400">{text.indicators.note}</p>
            </Panel>
            <Panel title="Sentence detail" meta={<Source kind="model" />}><SentenceList result={text} /></Panel>
          </div>
        </>
      )}

      {meme && (
        <div className="grid gap-12 lg:grid-cols-2">
          <Panel title="Image and caption"><MemeImage id={a.id} /><p className="display-s mt-6">{meme.caption || "No caption entered."}</p></Panel>
          <Panel title="Persuasion techniques" meta={<Source kind="model" />}><TechniqueBars result={meme} /></Panel>
        </div>
      )}

      <Panel title="Context" meta="Read before reporting">
        <p className="max-w-[70ch] text-bone-200">The model reads each sentence on its own. It does not know who posted this, when, or what it replies to. Treat the result as a reading of the wording, and check the claims against sources before drawing a conclusion.</p>
      </Panel>
      <Panel title="Model limitations">
        <ol className="grid gap-x-12 gap-y-8 md:grid-cols-2 xl:grid-cols-4">
          {a.result.limitations.map((l, i) => (
            <li key={l}><span className="data-m text-bronze-300">{String(i + 1).padStart(2, "0")}</span><p className="mt-3 text-[13px] text-bone-200">{l}</p></li>
          ))}
        </ol>
      </Panel>

      <Modal open={confirm} onClose={() => setConfirm(false)} kicker="Delete" title={`Delete ${a.reference}?`}
        actions={<>
          <Button variant="secondary" arrow={false} onClick={() => setConfirm(false)}>Cancel</Button>
          <Button arrow={false} loading={del.isPending} onClick={() => del.mutate()}>Delete investigation</Button>
        </>}>
        <p>The investigation and its stored input are removed permanently. Reports already generated from it stay in the Reports centre.</p>
        {del.isError && <p role="alert" className="mt-3 text-ember-400">{errorMessage(del.error)}</p>}
      </Modal>
    </div>
  );
}
