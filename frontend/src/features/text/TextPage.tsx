import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { Button, EmptyState, Notice, PageHeader, Select, Tabs, Textarea } from "../../components/ui/primitives";
import { api, ApiError, errorMessage } from "../../lib/api";
import type { SourceType, TextResult } from "../../lib/types";
import { fmt } from "../../lib/util";
import ResultView from "./ResultView";

const MAX_CHARS = 20_000;
const EXAMPLES: Record<string, { label: string; text: string }> = {
  loaded: { label: "Loaded post", text: "These corrupt elites are destroying our great nation. Either you stand with us or you stand with the enemy!" },
  alarm: { label: "Alarm post", text: "They want you silent while radical traitors flood our streets and burn everything we built. Wake up before it is too late. Real patriots know the truth, and the so-called experts have lied to you again and again." },
  neutral: { label: "Neutral post", text: "The city council will meet on Tuesday to discuss the new bus routes. The agenda is available online." },
};

export default function TextPage() {
  const qc = useQueryClient();
  const [source, setSource] = useState<SourceType>("post");
  const [example, setExample] = useState("");
  const [text, setText] = useState("");
  const info = useQuery({ queryKey: ["models", "information"], queryFn: api.information });
  const analyse = useMutation({
    mutationFn: () => api.analyseText(text, source),
    onSuccess: () => { for (const k of ["history", "overview"]) qc.invalidateQueries({ queryKey: [k] }); },
  });
  const unavailable = info.data && !info.data.text.available;
  const tooLong = text.length > MAX_CHARS;
  const sentences = text.trim() ? (text.match(/[^.!?\n]+[.!?]*/g) ?? []).filter((s) => s.trim().length > 1).length : 0;
  const result = analyse.data?.result.kind === "text" ? (analyse.data.result as TextResult) : null;

  const pick = (key: string) => { setExample(key); if (EXAMPLES[key]) { setText(EXAMPLES[key].text); analyse.reset(); } };
  const clear = () => { setText(""); setExample(""); analyse.reset(); };

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      <PageHeader kicker="Text Intelligence" title="Read a post for technique." />
      {unavailable && <Notice title="Text model unavailable">{info.data?.text.reason}</Notice>}
      <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] xl:gap-16">
        <form className="flex min-w-0 flex-col gap-8" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !tooLong) analyse.mutate(); }}>
          <Tabs label="Source type" value={source} onChange={setSource} options={[{ value: "post", label: "Social post" }, { value: "article", label: "Article" }, { value: "comment", label: "Comment" }]} />
          <Select label="Example" value={example} onChange={(e) => pick(e.target.value)}
            options={[{ value: "", label: "Choose an example, or write your own" }, ...Object.entries(EXAMPLES).map(([value, e]) => ({ value, label: e.label }))]} />
          <div>
            <Textarea label="Source text" name="text" value={text} placeholder="Paste a post, comment or article paragraph…" error={tooLong ? `Text is limited to ${fmt.int(MAX_CHARS)} characters.` : undefined}
              onChange={(e) => { setText(e.target.value); setExample(""); }} />
            <p className="data-m mt-2 text-bone-400" aria-live="polite">{fmt.int(text.length)} / {fmt.int(MAX_CHARS)} characters · {sentences} sentence{sentences === 1 ? "" : "s"}</p>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
            <Button type="submit" loading={analyse.isPending} disabled={!text.trim() || tooLong || !!unavailable} className="w-full sm:w-auto">Analyse</Button>
            <Button type="button" variant="ghost" arrow={false} onClick={clear} disabled={!text && !analyse.data} className="self-start">Clear</Button>
          </div>
          <AnimatePresence>
            {analyse.isPending && (
              <motion.div role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="border-t border-graphite-700 pt-5">
                <p className="label-caps-s text-bone-400">Processing</p>
                <p className="mt-3 text-[13px] text-bone-200">Reading {sentences} sentence{sentences === 1 ? "" : "s"} with the model…</p>
                <div className="mt-3 h-0.5 overflow-hidden bg-graphite-600"><div className="pi-indeterminate h-full w-2/5 bg-bronze-300" /></div>
              </motion.div>
            )}
          </AnimatePresence>
        </form>

        <div className="min-w-0" aria-live="polite">
          {analyse.isError ? (
            <Notice title={analyse.error instanceof ApiError && analyse.error.code === "model_unavailable" ? "Text model unavailable" : "Analysis failed"}
              action={<Button variant="secondary" arrow={false} onClick={() => analyse.mutate()}>Try again</Button>}>
              {errorMessage(analyse.error)}
            </Notice>
          ) : result && analyse.data ? (
            <motion.div key={analyse.data.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="flex flex-col gap-12">
              <ResultView result={result} />
              <div className="flex flex-col gap-4 border-t border-graphite-700 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="data-m text-bone-400">Saved as {analyse.data.reference} · {analyse.data.duration_ms} ms · {result.model.version}</p>
                <Button variant="ghost" to={`/app/investigation/${analyse.data.id}`}>Open full investigation</Button>
              </div>
            </motion.div>
          ) : (
            <EmptyState title="No reading yet.">
              Paste text or choose an example, then press Analyse. The verdict, highlighted fragments and named techniques appear here, and the result is saved to your history.
            </EmptyState>
          )}
        </div>
      </div>
    </div>
  );
}
