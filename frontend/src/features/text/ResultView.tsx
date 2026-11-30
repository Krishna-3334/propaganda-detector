import type { ReactNode } from "react";
import { Highlighted, Ring, ScoreBar } from "../../components/ui/data";
import { EmptyState, Panel, Tag } from "../../components/ui/primitives";
import type { MemeResult, TextResult, Verdict } from "../../lib/types";
import { fmt, usePrefs, verdictLabel } from "../../lib/util";

export function VerdictBlock({ verdict, confidence, tags, caption = "Confidence · highest sentence" }: { verdict: Verdict; confidence: number; tags: ReactNode; caption?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-8">
      <div className="min-w-0">
        <p className="label-caps-s text-bone-400">Verdict</p>
        <p className="display-l mt-4" data-testid="verdict">{verdictLabel[verdict]}</p>
        <div className="mt-4 flex flex-wrap gap-2.5">{tags}</div>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Ring value={confidence} label="Confidence" size={132} />
        <p className="label-caps-s text-bone-400">{caption}</p>
      </div>
    </div>
  );
}

/** Small caption that says where a block of content comes from. */
export function Source({ kind }: { kind: "model" | "rule_based" | "template" }) {
  const text = { model: "Model output", rule_based: "Rule-based · not model output", template: "Template · written from the scores" }[kind];
  return <span className={kind === "model" ? "text-bronze-300" : "text-bone-400"}>{text}</span>;
}

export function TechniqueBars({ result }: { result: TextResult | MemeResult }) {
  if (!result.techniques.length) {
    return <p className="text-[13px] text-bone-400">No technique reached the threshold{result.kind === "text" && result.model.thresholds ? ` of ${fmt.score(result.model.thresholds.tech)}` : ""}.</p>;
  }
  return (
    <div className="flex flex-col gap-6">
      {result.techniques.map((t) => (
        <ScoreBar key={t.name} label={t.label} value={t.score}
          sub={t.sentences?.length ? `Sentence${t.sentences.length > 1 ? "s" : ""} ${t.sentences.map((i) => i + 1).join(", ")}` : undefined} />
      ))}
    </div>
  );
}

export function SentenceList({ result }: { result: TextResult }) {
  return (
    <ol className="flex flex-col">
      {result.sentences.map((s) => (
        <li key={s.index} className="border-b border-graphite-700 py-4 first:pt-0">
          <p className="text-[13px] text-bone-200"><span className="data-m mr-3 text-bone-400">{String(s.index + 1).padStart(2, "0")}</span>{s.text}</p>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <span className={`data-m ${s.propaganda ? "text-bronze-300" : "text-bone-400"}`}>{fmt.score(s.confidence, 3)} · {s.propaganda ? "flagged" : "not flagged"}</span>
            {s.techniques.length ? <span className="label-caps-s text-bone-400">{s.techniques.map((t) => t.label).join(" · ")}</span> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The result of one text analysis, as shown in the Text Intelligence workspace. Honours the display settings. */
export default function ResultView({ result }: { result: TextResult }) {
  const prefs = usePrefs();
  if (result.stats.sentences === 0) return <EmptyState title="Nothing to read.">The input did not contain a sentence the model could score.</EmptyState>;
  return (
    <div className="flex flex-col gap-12 md:gap-14">
      <VerdictBlock verdict={result.verdict} confidence={result.confidence}
        tags={<>
          <Tag tone={result.verdict === "propaganda" ? "alert" : "clear"}>Flagged {result.stats.flagged} of {result.stats.sentences} sentence{result.stats.sentences === 1 ? "" : "s"}</Tag>
          <Tag>{result.model.name}</Tag>
        </>} />
      <Panel title="Highlighted fragments" meta={prefs.highlightFragments ? `${result.spans.length} span${result.spans.length === 1 ? "" : "s"}` : "Highlighting off"}>
        <Highlighted text={result.text} spans={result.spans} enabled={prefs.highlightFragments} className="display-m" />
      </Panel>
      <div className="grid gap-12 xl:grid-cols-2">
        <Panel title="Techniques detected" meta={<Source kind="model" />}><TechniqueBars result={result} /></Panel>
        {prefs.sentenceDetail && <Panel title="Sentence detail" meta={<Source kind="model" />}><SentenceList result={result} /></Panel>}
      </div>
      {prefs.explainVerdict && (
        <Panel title="Analysis explanation" meta={<Source kind="template" />}>
          <div className="flex max-w-[70ch] flex-col gap-3 text-bone-200">{result.explanation.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
          <p className="mt-5 max-w-[70ch] text-[13px] text-bone-400">{result.limitations[0]} {result.limitations[2]}</p>
        </Panel>
      )}
    </div>
  );
}
