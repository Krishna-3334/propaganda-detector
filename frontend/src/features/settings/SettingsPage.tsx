import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Loading, PageHeader, Tag, Toggle } from "../../components/ui/primitives";
import { ThemePreviewGrid } from "../../components/ui/ThemeSwitcher";
import { api } from "../../lib/api";
import { fmt, setPrefs, usePrefs } from "../../lib/util";

function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="grid gap-6 border-t border-graphite-500 pt-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-16">
      <div><h2 className="display-s">{title}</h2><p className="mt-3 text-[13px] text-bone-400">{note}</p></div>
      <div>{children}</div>
    </section>
  );
}

function Row({ name, note, control }: { name: string; note: string; control: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-graphite-700 py-4">
      <div className="min-w-0"><p className="text-sm font-medium">{name}</p><p className="mt-1 text-[13px] text-bone-400">{note}</p></div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

const Value = ({ children }: { children: ReactNode }) => <span className="data-m inline-block rounded-[2px] border border-graphite-600 bg-ink-900 px-3.5 py-2.5">{children}</span>;

export default function SettingsPage() {
  const prefs = usePrefs();
  const info = useQuery({ queryKey: ["models", "information"], queryFn: api.information });
  const t = info.data?.text;
  const m = info.data?.meme;

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      <PageHeader kicker="Settings" title="Tune the instrument." />

      <Section title="Analysis" note="What the result view shows after each reading. Saved in this browser.">
        <Row name="Highlight fragments" note="Underline the spans the model marked." control={<Toggle label="Highlight fragments" checked={prefs.highlightFragments} onChange={(v) => setPrefs({ highlightFragments: v })} />} />
        <Row name="Sentence detail" note="List each sentence with its score and techniques." control={<Toggle label="Sentence detail" checked={prefs.sentenceDetail} onChange={(v) => setPrefs({ sentenceDetail: v })} />} />
        <Row name="Explain the verdict" note="Add the template explanation under the result." control={<Toggle label="Explain the verdict" checked={prefs.explainVerdict} onChange={(v) => setPrefs({ explainVerdict: v })} />} />
      </Section>

      <Section title="Thresholds" note="Chosen on validation articles during training and stored with the model. They are shown for reference and cannot be changed here.">
        {info.isPending ? <Loading label="Reading model settings" /> : t?.available && t.thresholds ? (
          <>
            <Row name="Decision threshold" note="A sentence is flagged at or above this score." control={<Value>{fmt.score(t.thresholds.binary)}</Value>} />
            <Row name="Technique threshold" note="A technique is named at or above this score." control={<Value>{fmt.score(t.thresholds.tech)}</Value>} />
            <Row name="Span threshold" note="A token joins a highlighted fragment at or above this score." control={<Value>{fmt.score(t.thresholds.span)}</Value>} />
          </>
        ) : <p className="py-4 text-[13px] text-bone-400">{t?.reason ?? "Model settings are unavailable."}</p>}
      </Section>

      <Section title="Models" note="What the workspace has available for inference.">
        {info.isPending ? <Loading label="Checking models" /> : (
          <>
            <Row name="Text model" note={t?.available ? `Version ${t.version}${t.trained_at ? ` · trained ${fmt.date(t.trained_at)}` : ""}` : t?.reason ?? "Unavailable"}
              control={t?.available ? <Value>{t.name}</Value> : <Tag tone="accent">Not trained</Tag>} />
            <Row name="Inference device" note="Detected when the model is first used." control={<Value>{t?.device ?? (t?.loaded ? "—" : "Not loaded yet")}</Value>} />
            <Row name="Meme model" note={m?.available ? `Version ${m.version}` : "Needs the SemEval-2024 Task 4 data."} control={m?.available ? <Value>{m.name}</Value> : <Tag tone="accent">Not trained</Tag>} />
          </>
        )}
      </Section>

      <Section title="Appearance" note="Motion, display, and theme customization.">
        <Row name="Reduce motion" note="Turn off transitions, chart animation and background movement. Your system setting is always respected." control={<Toggle label="Reduce motion" checked={prefs.reduceMotion} onChange={(v) => setPrefs({ reduceMotion: v })} />} />
        <Row name="Collapse sidebar" note="Show the desktop sidebar as an icon rail." control={<Toggle label="Collapse sidebar" checked={prefs.sidebarCollapsed} onChange={(v) => setPrefs({ sidebarCollapsed: v })} />} />
        <div className="border-b border-graphite-700 py-6">
          <div className="mb-4">
            <p className="text-sm font-medium">Theme</p>
            <p className="mt-1 text-[13px] text-bone-400">Select an interface theme or synchronize with your operating system preference.</p>
          </div>
          <ThemePreviewGrid />
        </div>
      </Section>
    </div>
  );
}
