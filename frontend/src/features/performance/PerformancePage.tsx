import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisTick, chartColors, ChartTooltip, ScoreBar } from "../../components/ui/data";
import { Button, EmptyState, KeyValue, Loading, Metric, Notice, PageHeader, Panel } from "../../components/ui/primitives";
import { api, errorMessage } from "../../lib/api";
import type { MemeMetrics, MemeModality, Performance, TextPerformance } from "../../lib/types";
import { cx, fmt, usePrefs } from "../../lib/util";

/** Plain-language notes derived from the numbers themselves, so they stay true if the model is retrained. */
function readings(t: TextPerformance, b: Performance["baseline"]): { title: string; body: string }[] {
  const out: { title: string; body: string }[] = [];
  const { precision: p, recall: r } = t.sentence;
  if (r - p > 0.05) out.push({ title: "It over-flags.", body: `Recall (${fmt.score(r)}) is well above precision (${fmt.score(p)}), so expect false alarms more often than misses.` });
  else if (p - r > 0.05) out.push({ title: "It under-flags.", body: `Precision (${fmt.score(p)}) is well above recall (${fmt.score(r)}), so expect misses more often than false alarms.` });
  else out.push({ title: "Errors are balanced.", body: `Precision (${fmt.score(p)}) and recall (${fmt.score(r)}) are close.` });
  const zero = t.per_technique.filter((x) => x.f1 === 0).length;
  if (zero) out.push({ title: "Rare techniques are missed.", body: `${zero} of the ${t.per_technique.length} techniques score 0.00, which is why macro-F1 sits at ${fmt.score(t.techniques.macro_f1)}.` });
  if (b) {
    const d = t.sentence.f1 - b.sentence.f1;
    const macro = b.techniques.macro_f1 > t.techniques.macro_f1 ? ` On technique macro-F1 the baseline is ahead (${fmt.score(b.techniques.macro_f1)} against ${fmt.score(t.techniques.macro_f1)}).` : "";
    out.push({ title: d > 0 ? "It beats the lexical baseline." : "The lexical baseline is not beaten.", body: `Sentence F1 is ${fmt.score(t.sentence.f1)} against ${fmt.score(b.sentence.f1)} for ${b.model}.${macro}` });
  }
  return out;
}

export default function PerformancePage() {
  const prefs = usePrefs();
  const q = useQuery({ queryKey: ["models", "performance"], queryFn: api.performance });
  const info = useQuery({ queryKey: ["models", "information"], queryFn: api.information });
  if (q.isPending) return <Loading label="Loading evaluation" />;
  if (q.isError) return <Notice title="Could not load the evaluation" action={<Button variant="secondary" arrow={false} onClick={() => q.refetch()}>Try again</Button>}>{errorMessage(q.error)}</Notice>;
  const { text: t, baseline: b, meme } = q.data;

  if (!t) {
    return (
      <div className="flex flex-col gap-12">
        <PageHeader kicker="Model performance" title="No evaluation on disk." />
        <EmptyState title="Train the text model to see its scores.">This page only shows figures written by the training and evaluation scripts in the ml folder. None were found.</EmptyState>
      </div>
    );
  }
  const cm = t.confusion_matrix;
  const maxF1 = Math.max(0.5, ...t.per_technique.map((x) => Math.max(x.f1, x.baseline_f1 ?? 0)));
  const sizes = t.dataset.sizes;

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      <PageHeader kicker="Model performance" title="How far to trust the reading." note="Scores written by the training scripts. Each is measured on data the model did not see in training." />

      <div className="grid grid-cols-2 gap-x-8 gap-y-10 xl:grid-cols-4 xl:gap-x-12">
        <Metric label="Sentence F1" value={fmt.score(t.sentence.f1)} note={b ? `Baseline ${fmt.score(b.sentence.f1)}` : undefined} />
        <Metric label="Precision" value={fmt.score(t.sentence.precision)} note="Flagged that were right" />
        <Metric label="Recall" value={fmt.score(t.sentence.recall)} note="Propaganda that was found" />
        <Metric label="Accuracy" value={fmt.score(t.sentence.accuracy)} note={sizes ? `${fmt.int(sizes.test)} sentences` : undefined} />
      </div>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-16">
        <Panel title="Performance comparison" meta="Same test split">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] border-collapse text-left">
              <caption className="sr-only">F1 scores: sentence detection, technique micro-average, technique macro-average and span overlap</caption>
              <thead>
                <tr className="label-caps-s border-b border-graphite-500 text-bone-400">
                  <th scope="col" className="pb-3 font-normal">Model</th>
                  {["Sentence", "Micro", "Macro", "Span"].map((h) => <th key={h} scope="col" className="w-[84px] pb-3 text-right font-normal">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-graphite-700"><th scope="row" className="py-4 font-normal">{t.model}</th>
                  {[t.sentence.f1, t.techniques.micro_f1, t.techniques.macro_f1, t.spans.f1].map((v, i) => <td key={i} className="data-m py-4 text-right">{fmt.score(v)}</td>)}</tr>
                {b && <tr className="border-b border-graphite-700"><th scope="row" className="py-4 font-normal text-bone-200">{b.model}</th>
                  {[b.sentence.f1, b.techniques.micro_f1, b.techniques.macro_f1].map((v, i) => <td key={i} className="data-m py-4 text-right text-bone-200">{fmt.score(v)}</td>)}<td className="data-m py-4 text-right text-bone-400">—</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[12px] text-bone-400">F1 for sentence detection, techniques (micro and macro average) and span overlap.</p>
          <div className="mt-8 flex flex-col gap-6">
            <ScoreBar label={`${t.model} · sentence F1`} value={t.sentence.f1} />
            {b && <ScoreBar label={`${b.model} · sentence F1`} value={b.sentence.f1} tone="deep" />}
          </div>
        </Panel>
        <Panel title="Model and dataset">
          <dl>
            <KeyValue k="Model" v={t.model} />
            <KeyValue k="Version" v={info.data?.text.version ?? "—"} />
            <KeyValue k="Evaluated" v={fmt.dateTime(t.evaluated_at)} />
            <KeyValue k="Dataset" v="PTC · SemEval-2020 Task 11" />
            {sizes && <><KeyValue k="Train" v={`${fmt.int(sizes.train)} sentences`} /><KeyValue k="Validation" v={`${fmt.int(sizes.val)} sentences`} /><KeyValue k="Test" v={`${fmt.int(sizes.test)} sentences`} /></>}
            {t.dataset.test_positive != null && sizes && <KeyValue k="Propaganda share, test" v={fmt.pct(t.dataset.test_positive / sizes.test)} />}
          </dl>
          <p className="mt-3 text-[12px] text-bone-400">{t.dataset.split}.</p>
        </Panel>
      </div>

      <div className="grid gap-12 lg:grid-cols-2 xl:gap-16">
        <Panel title="Confusion matrix" meta={t.thresholds ? `Threshold ${fmt.score(t.thresholds.binary)}` : undefined}>
          {cm ? (
            <>
              <table className="w-full border-separate border-spacing-1 text-center" aria-label="Confusion matrix, sentence level">
                <thead><tr><td /><th scope="col" className="label-caps-s pb-2 font-normal text-bone-400">Predicted propaganda</th><th scope="col" className="label-caps-s pb-2 font-normal text-bone-400">Predicted not</th></tr></thead>
                <tbody>
                  {([["Actual propaganda", [["True positive", cm.tp, true], ["False negative", cm.fn, false]]], ["Actual not", [["False positive", cm.fp, false], ["True negative", cm.tn, true]]]] as const).map(([row, cells]) => (
                    <tr key={row}>
                      <th scope="row" className="label-caps-s w-[84px] pr-2 text-left font-normal text-bone-400 md:w-[120px]">{row}</th>
                      {cells.map(([name, n, good]) => (
                        <td key={name} className={cx("p-4 md:p-6", good ? "bg-bronze-900" : "bg-graphite-800")}>
                          <span className="display-m block">{fmt.int(n)}</span><span className={cx("label-caps-s mt-2 block", good ? "text-bronze-300" : "text-bone-400")}>{name}</span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-4 text-[13px] text-bone-400">Counted on {fmt.int(cm.tp + cm.fn + cm.fp + cm.tn)} held-out sentences by re-running the saved model.</p>
            </>
          ) : <p className="text-[13px] text-bone-400">Not computed yet. Run <code className="data-m text-bone-200">python -m src.evaluate</code> in the ml folder to add it.</p>}
        </Panel>

        <Panel title="ROC curve" meta={t.roc ? `AUC ${fmt.score(t.roc.auc, 3)}` : undefined}>
          {t.roc ? (
            <>
              <div className="h-[280px]" role="img" aria-label={`ROC curve for sentence-level detection. Area under the curve ${fmt.score(t.roc.auc, 3)}.`}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={t.roc.points} margin={{ top: 8, right: 8, bottom: 18, left: -8 }}>
                    <CartesianGrid stroke={chartColors.grid} />
                    <XAxis dataKey="x" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tick={axisTick} axisLine={false} tickLine={false} label={{ value: "False positive rate", position: "insideBottom", offset: -10, ...axisTick }} />
                    <YAxis dataKey="y" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tick={axisTick} axisLine={false} tickLine={false} label={{ value: "True positive rate", angle: -90, position: "insideLeft", offset: 18, style: { textAnchor: "middle" }, ...axisTick }} />
                    <Tooltip content={<ChartTooltip format={(v) => v.toFixed(3)} />} labelFormatter={(v) => `FPR ${Number(v).toFixed(3)}`} />
                    <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke={chartColors.bone} strokeDasharray="3 3" />
                    <Line type="linear" dataKey="y" name="TPR" stroke={chartColors.bronze} strokeWidth={1.5} dot={false} isAnimationActive={!prefs.reduceMotion} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-[13px] text-bone-400">The dashed diagonal is chance.{t.pr ? ` Average precision ${fmt.score(t.pr.average_precision, 3)}.` : ""}</p>
            </>
          ) : <p className="text-[13px] text-bone-400">Not computed yet. Run <code className="data-m text-bone-200">python -m src.evaluate</code> in the ml folder to add it.</p>}
        </Panel>
      </div>

      <Panel title="F1 by technique" meta={`${t.per_technique.length} labels · test set`}>
        <div className="grid gap-x-12 gap-y-5 md:grid-cols-2">
          {t.per_technique.map((x) => <ScoreBar key={x.name} label={x.label} value={x.f1} max={maxF1} sub={`${x.support} test sentences${x.baseline_f1 != null ? ` · baseline ${fmt.score(x.baseline_f1)}` : ""}`} />)}
        </div>
      </Panel>

      {t.history.length > 1 && (
        <Panel title="Training history" meta="Validation F1 by epoch">
          <div className="h-[240px]" role="img" aria-label={`Validation scores by epoch: ${t.history.map((h) => `epoch ${h.epoch} sentence F1 ${fmt.score(h.val_sentence_f1)}`).join(", ")}.`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={t.history} margin={{ top: 8, right: 28, bottom: 0, left: -18 }}>
                <CartesianGrid stroke={chartColors.grid} vertical={false} />
                <XAxis dataKey="epoch" tick={axisTick} axisLine={false} tickLine={false} tickFormatter={(v) => `Epoch ${v}`} padding={{ left: 24, right: 24 }} />
                <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tick={axisTick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip format={(v) => v.toFixed(3)} />} labelFormatter={(v) => `Epoch ${v}`} />
                <Line dataKey="val_sentence_f1" name="Sentence F1" stroke={chartColors.bronze} strokeWidth={1.5} dot={{ r: 3, fill: chartColors.bronze }} isAnimationActive={!prefs.reduceMotion} />
                <Line dataKey="val_span_f1" name="Span F1" stroke="#E6CFA8" strokeWidth={1.5} strokeDasharray="5 4" dot={{ r: 3, fill: "#E6CFA8" }} isAnimationActive={!prefs.reduceMotion} />
                <Line dataKey="val_technique_micro_f1" name="Technique micro-F1" stroke={chartColors.bone} strokeWidth={1.5} strokeDasharray="2 3" dot={{ r: 3, fill: chartColors.bone }} isAnimationActive={!prefs.reduceMotion} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="label-caps-s mt-4 flex flex-wrap gap-x-6 gap-y-2 text-bone-400"><span>— Sentence F1</span><span>- - Span F1</span><span>· · Technique micro-F1</span></p>
        </Panel>
      )}

      <Panel title="Reading the scores" meta="Derived from the figures above">
        <ol className="grid gap-x-12 gap-y-10 md:grid-cols-3">
          {readings(t, b).map((r, i) => (
            <li key={r.title}><span className="data-m text-bronze-300">{String(i + 1).padStart(2, "0")}</span><p className="display-s mt-3">{r.title}</p><p className="mt-3 text-[13px] text-bone-200">{r.body}</p></li>
          ))}
        </ol>
      </Panel>

      <Panel title="Meme track" meta={meme.available ? `Trained · ${info.data?.meme.name ?? "CLIP + MLP head"}` : "Not trained"}>
        {meme.available && (meme.binary || meme.techniques) ? <MemeScoresView binary={meme.binary} techniques={meme.techniques} />
          : meme.available ? <p className="text-bone-200">A meme model is trained, but its metrics.json files were not found in ml/models.</p>
          : <p className="max-w-[70ch] text-bone-400">No meme model has been trained, so there are no meme scores to show. Training needs the SemEval-2024 Task 4 data; see ml/README.md.</p>}
      </Panel>
    </div>
  );
}

const pctOr = (v: number | undefined) => (v == null ? "—" : fmt.pct(v));
const MODALITIES: { key: MemeModality; label: string }[] = [
  { key: "text", label: "Caption only" },
  { key: "image", label: "Image only" },
  { key: "both", label: "Caption + image" },
];

/** Meme scores from ml/models/meme_*\/metrics.json, shown as percentages. */
function MemeScoresView({ binary: mb, techniques: mt }: { binary: MemeMetrics | null; techniques: MemeMetrics | null }) {
  const b = mb?.both;
  const t = mt?.both;
  return (
    <div className="flex flex-col gap-12">
      {b && (
        <section aria-labelledby="meme-binary">
          <h3 id="meme-binary" className="label-caps text-bone-400">Propaganda or not · caption + image</h3>
          <div className="mt-6 grid grid-cols-2 gap-x-8 gap-y-10 xl:grid-cols-4 xl:gap-x-12">
            <Metric label="Accuracy" value={pctOr(b.accuracy)} note={mb?.sizes ? `${fmt.int(mb.sizes.test)} test memes` : undefined} />
            <Metric label="Precision" value={pctOr(b.precision)} note="Flagged that were right" />
            <Metric label="Recall" value={pctOr(b.recall)} note="Propaganda that was found" />
            <Metric label="Macro-F1" value={pctOr(b.macro_f1)} note="Both classes weighted equally" />
          </div>
        </section>
      )}
      {t && (
        <section aria-labelledby="meme-techniques">
          <h3 id="meme-techniques" className="label-caps text-bone-400">Which techniques · caption + image</h3>
          <div className="mt-6 grid grid-cols-2 gap-x-8 gap-y-10 xl:grid-cols-4 xl:gap-x-12">
            <Metric label="Micro-F1" value={pctOr(t.micro_f1)} note={mt?.sizes ? `${fmt.int(mt.sizes.test)} test memes` : undefined} />
            <Metric label="Macro-F1" value={pctOr(t.macro_f1)} note="Rare techniques count equally" />
          </div>
        </section>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] border-collapse text-left">
          <caption className="sr-only">Meme scores by input: caption only, image only, and caption with image</caption>
          <thead>
            <tr className="label-caps-s border-b border-graphite-500 text-bone-400">
              <th scope="col" className="pb-3 font-normal">Input</th>
              <th scope="col" className="w-[160px] pb-3 text-right font-normal">Propaganda · macro-F1</th>
              <th scope="col" className="w-[160px] pb-3 text-right font-normal">Techniques · micro-F1</th>
            </tr>
          </thead>
          <tbody>
            {MODALITIES.map(({ key, label }) => (
              <tr key={key} className="border-b border-graphite-700">
                <th scope="row" className={cx("py-4 font-normal", key !== "both" && "text-bone-200")}>{label}</th>
                <td className="data-m py-4 text-right">{pctOr(mb?.[key]?.macro_f1)}</td>
                <td className="data-m py-4 text-right">{pctOr(mt?.[key]?.micro_f1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-[12px] text-bone-400">Each row is a separate model trained on that input alone. The caption + image model is the one the Meme page uses.</p>
      </div>

      {(mb?.dev || mt?.dev) && (
        <section aria-labelledby="meme-dev">
          <h3 id="meme-dev" className="label-caps text-bone-400">Second check · dev set, never used in training or tuning</h3>
          <dl className="mt-4">
            {mb?.dev && <KeyValue k="Propaganda or not" v={`${pctOr(mb.dev.accuracy)} accuracy · ${pctOr(mb.dev.macro_f1)} macro-F1 · ${fmt.int(mb.dev.size)} memes`} />}
            {mt?.dev && <KeyValue k="Which techniques" v={`${pctOr(mt.dev.micro_f1)} micro-F1 · ${pctOr(mt.dev.macro_f1)} macro-F1 · ${fmt.int(mt.dev.size)} memes`} />}
          </dl>
        </section>
      )}

      <p className="max-w-[80ch] text-[12px] text-bone-400">
        Measured on the labelled SemEval-2024 Task 4 validation and dev files, not the hidden official test set, and with micro- and macro-F1
        rather than the shared task&apos;s hierarchical F1. Do not compare these figures directly with the leaderboard.
      </p>
    </div>
  );
}
