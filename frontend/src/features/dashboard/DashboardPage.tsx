import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisTick, chartColors, ChartTooltip, Highlighted, ScoreBar } from "../../components/ui/data";
import { Button, EmptyState, KeyValue, Loading, Metric, Notice, PageHeader, Panel, Tag } from "../../components/ui/primitives";
import { TiltCard } from "../../components/ui/TiltCard";
import { api, errorMessage } from "../../lib/api";
import type { TextResult } from "../../lib/types";
import { fmt, usePrefs, verdictLabel } from "../../lib/util";

export default function DashboardPage() {
  const prefs = usePrefs();
  const q = useQuery({ queryKey: ["overview"], queryFn: api.overview });
  if (q.isPending) return <Loading label="Loading overview" />;
  if (q.isError) return <Notice title="Could not load the overview" action={<Button variant="secondary" arrow={false} onClick={() => q.refetch()}>Try again</Button>}>{errorMessage(q.error)}</Notice>;
  const o = q.data;
  const latest = o.latest;
  const text = latest?.result.kind === "text" ? (latest.result as TextResult) : null;
  const hasActivity = o.activity.some((d) => d.total > 0);
  const maxFreq = Math.max(1, ...o.technique_frequency.map((t) => t.count));
  const tm = o.models.text;

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      <PageHeader kicker="Overview" title="Today's reading." action={<Button to="/app/text">New analysis</Button>} />

      <div className="grid grid-cols-2 gap-x-8 gap-y-10 xl:grid-cols-4 xl:gap-x-12">
        <Metric label="Investigations" value={fmt.int(o.counts.analyses)} note="In your history" />
        <Metric label="Flagged" value={fmt.int(o.counts.flagged)} note={o.counts.analyses ? `${fmt.pct(o.counts.flagged / o.counts.analyses)} of readings` : "No readings yet"} />
        <Metric label="Reports" value={fmt.int(o.counts.reports)} note="Exported" />
        <Metric label="Model sentence F1" value={o.model ? fmt.score(o.model.sentence_f1) : "—"}
          note={o.model ? (o.model.baseline_sentence_f1 != null ? `Lexical baseline ${fmt.score(o.model.baseline_sentence_f1)}` : o.model.model) : "No evaluation on disk"} />
      </div>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-16">
        <div className="flex min-w-0 flex-col gap-12 md:gap-16">
          <Panel title="Latest investigation" meta={latest ? `${latest.reference} · ${latest.kind}` : undefined}>
            {latest ? (
              <TiltCard maxTilt={5} className="border border-graphite-600 bg-graphite-800/40 p-6 md:p-8">
                {text ? <Highlighted text={text.text.length > 420 ? text.text.slice(0, 420) + "…" : text.text} spans={text.spans.filter((s) => s.end <= 420)} enabled={prefs.highlightFragments} className="display-m" />
                  : <p className="display-m text-bone-200">{latest.result.kind === "meme" ? latest.result.caption || "Meme without caption" : ""}</p>}
                <div className="mt-6 flex flex-wrap gap-2.5">
                  <Tag tone={latest.result.verdict === "propaganda" ? "alert" : "clear"}>{verdictLabel[latest.result.verdict]} · {fmt.score(latest.result.confidence, 3)}</Tag>
                  {latest.result.techniques.slice(0, 3).map((t, i) => <Tag key={t.name} tone={i === 0 ? "accent" : "neutral"}>{t.label} · {fmt.score(t.score)}</Tag>)}
                </div>
                <Button variant="ghost" to={`/app/investigation/${latest.id}`} className="mt-8">Open investigation</Button>
              </TiltCard>
            ) : <EmptyState title="No investigations yet." action={<Button to="/app/text">Analyse your first text</Button>}>Your most recent reading appears here with its highlighted fragments.</EmptyState>}
          </Panel>

          <Panel title="Readings per day" meta="Last 14 days">
            {hasActivity ? (
              <div className="h-[220px]" role="img" aria-label={`Readings per day over the last 14 days. Total ${o.activity.reduce((s, d) => s + d.total, 0)}, flagged ${o.activity.reduce((s, d) => s + d.flagged, 0)}.`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={o.activity.map((d) => ({ day: new Date(d.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }), Clear: d.total - d.flagged, Flagged: d.flagged }))} margin={{ top: 8, right: 0, bottom: 0, left: -24 }}>
                    <CartesianGrid stroke={chartColors.grid} vertical={false} />
                    <XAxis dataKey="day" tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                    <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "rgba(243,238,228,0.04)" }} content={<ChartTooltip />} />
                    <Bar dataKey="Flagged" stackId="a" fill={chartColors.bronze} maxBarSize={28} isAnimationActive={!prefs.reduceMotion} />
                    <Bar dataKey="Clear" stackId="a" fill={chartColors.bronzeDeep} maxBarSize={28} isAnimationActive={!prefs.reduceMotion} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="text-[13px] text-bone-400">No readings in the last 14 days.</p>}
            {hasActivity && <p className="label-caps-s mt-4 flex gap-6 text-bone-400"><span className="flex items-center gap-2"><i className="size-2 bg-bronze-400 shadow-[0_0_8px_var(--color-bronze-400)]" />Flagged</span><span className="flex items-center gap-2"><i className="size-2 bg-bronze-700" />Clear</span></p>}
          </Panel>

          <Panel title="Techniques in your readings" meta="Count of investigations">
            {o.technique_frequency.length ? (
              <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">{o.technique_frequency.map((t) => <ScoreBar key={t.label} label={t.label} value={t.count} max={maxFreq} display={String(t.count)} />)}</div>
            ) : <p className="text-[13px] text-bone-400">No technique has been named in your readings yet.</p>}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-12 md:gap-16">
          <Panel title="Activity" meta="Most recent">
            {o.recent.length ? (
              <ul>
                {o.recent.map((r) => (
                  <li key={r.id}>
                    <Link to={`/app/investigation/${r.id}`} className="group flex min-h-11 gap-4 border-b border-graphite-700 py-4 transition-all duration-200 hover:translate-x-1">
                      <span className="data-m shrink-0 text-bone-400">{fmt.time(r.created_at)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-bone-50 group-hover:text-bronze-200">{r.excerpt}</span>
                        <span className="mt-1 block text-[13px] text-bone-400">{r.reference} · {r.kind === "text" ? `${r.flagged_count} of ${r.sentence_count} flagged` : "meme"}</span>
                      </span>
                      <span className={`data-m shrink-0 ${r.verdict === "propaganda" ? "text-bronze-300 drop-shadow-[0_0_8px_rgba(191,150,94,0.3)]" : "text-bone-400"}`}>{fmt.pct(r.confidence)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[13px] text-bone-400">Nothing yet. Analyses you run are listed here.</p>}
          </Panel>

          <Panel title="Models" meta={tm.available ? tm.version : undefined}>
            {tm.available && tm.thresholds ? (
              <dl>
                <KeyValue k="Text model" v={tm.name} />
                <KeyValue k="Decision threshold" v={fmt.score(tm.thresholds.binary)} />
                <KeyValue k="Technique threshold" v={fmt.score(tm.thresholds.tech)} />
                <KeyValue k="Span threshold" v={fmt.score(tm.thresholds.span)} />
                <KeyValue k="Max length" v={`${tm.max_len} tokens`} />
                <KeyValue k="Meme model" v={o.models.meme.available ? o.models.meme.name : "Not trained"} />
              </dl>
            ) : <Notice title="Text model unavailable">{tm.reason}</Notice>}
          </Panel>
        </div>
      </div>
    </div>
  );
}
