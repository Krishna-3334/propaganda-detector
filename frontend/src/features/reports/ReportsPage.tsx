import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Trash2 } from "lucide-react";
import { useState } from "react";
import { Modal } from "../../components/ui/brand";
import { Button, EmptyState, Loading, Notice, PageHeader, Select, Tabs } from "../../components/ui/primitives";
import { api, errorMessage, saveBlob } from "../../lib/api";
import type { Report } from "../../lib/types";
import { fmt } from "../../lib/util";

type Kind = "investigation" | "evaluation";

export default function ReportsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("investigation");
  const [analysisId, setAnalysisId] = useState("");
  const [target, setTarget] = useState<Report | null>(null);
  const reports = useQuery({ queryKey: ["reports"], queryFn: api.reports });
  const recent = useQuery({ queryKey: ["history", { page: 1, page_size: 50 }], queryFn: () => api.history({ page: 1, page_size: 50 }), enabled: open });
  const invalidate = () => { for (const k of ["reports", "overview"]) qc.invalidateQueries({ queryKey: [k] }); };

  const generate = useMutation({
    mutationFn: () => api.generateReport(kind === "evaluation" ? { kind } : { kind, analysis_id: Number(analysisId) }),
    onSuccess: () => { invalidate(); setOpen(false); setAnalysisId(""); },
  });
  const download = useMutation({ mutationFn: async (r: Report) => saveBlob(await api.downloadReport(r.id), r.filename.split("|")[1] ?? "report.pdf") });
  const del = useMutation({ mutationFn: (id: number) => api.deleteReport(id), onSuccess: () => { invalidate(); setTarget(null); } });
  const close = () => { setOpen(false); generate.reset(); };
  const options = recent.data?.items ?? [];

  return (
    <div className="flex flex-col gap-10 md:gap-14">
      <PageHeader kicker="Reports centre" title="Findings, ready to hand over." action={<Button onClick={() => setOpen(true)}>New report</Button>} />
      {download.isError && <Notice title="Download failed">{errorMessage(download.error)}</Notice>}

      {reports.isPending ? <Loading label="Loading reports" /> : reports.isError ? (
        <Notice title="Could not load reports" action={<Button variant="secondary" arrow={false} onClick={() => reports.refetch()}>Try again</Button>}>{errorMessage(reports.error)}</Notice>
      ) : reports.data.length === 0 ? (
        <EmptyState title="No reports yet." action={<Button variant="secondary" onClick={() => setOpen(true)}>Create the first report</Button>}>
          Export an investigation or the model evaluation as a PDF. Everything you generate is kept here for download.
        </EmptyState>
      ) : (
        <ol className="border-t border-graphite-500">
          {reports.data.map((r, i) => (
            <li key={r.id} className="flex flex-col gap-5 border-b border-graphite-700 py-7 md:flex-row md:items-center md:gap-10 md:py-8">
              <span className="data-m hidden w-8 shrink-0 text-bone-400 md:block">{String(reports.data.length - i).padStart(2, "0")}</span>
              <div className="min-w-0 flex-1">
                <h2 className="display-m">{r.title}</h2>
                <p className="mt-2 line-clamp-2 text-[13px] text-bone-400">{r.summary}</p>
              </div>
              <dl className="flex shrink-0 gap-6 md:w-[170px] md:flex-col md:gap-1.5">
                <dt className="sr-only">Type</dt><dd className="label-caps-s text-bronze-300">{r.kind}</dd>
                <dt className="sr-only">Generated</dt><dd className="data-m text-bone-400">{fmt.dateTime(r.created_at)}</dd>
                <dt className="sr-only">Size</dt><dd className="data-m text-bone-400">{fmt.bytes(r.size_bytes)}</dd>
              </dl>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="ghost" arrow={false} icon={<Download size={14} aria-hidden />} loading={download.isPending && download.variables?.id === r.id} onClick={() => download.mutate(r)}>Download PDF</Button>
                <button type="button" onClick={() => setTarget(r)} aria-label={`Delete report ${r.title}`} className="grid size-11 place-items-center text-bone-400 hover:text-ember-400"><Trash2 size={15} strokeWidth={1.5} /></button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="text-[13px] text-bone-400">Every report carries the model limitations statement and the date it was generated.</p>

      <Modal open={open} onClose={close} kicker="New report" title="What should the report cover?"
        actions={<>
          <Button variant="secondary" arrow={false} onClick={close}>Cancel</Button>
          <Button loading={generate.isPending} disabled={kind === "investigation" && !analysisId} onClick={() => generate.mutate()}>Generate PDF</Button>
        </>}>
        <div className="flex flex-col gap-6">
          <Tabs label="Report type" value={kind} onChange={(k) => { setKind(k); generate.reset(); }} options={[{ value: "investigation", label: "One investigation" }, { value: "evaluation", label: "Model evaluation" }]} />
          {kind === "investigation" ? (
            recent.isPending ? <Loading label="Loading investigations" /> : options.length ? (
              <Select label="Investigation" value={analysisId} onChange={(e) => setAnalysisId(e.target.value)}
                options={[{ value: "", label: "Choose an investigation" }, ...options.map((a) => ({ value: String(a.id), label: `${a.reference} · ${a.excerpt.slice(0, 48)}${a.excerpt.length > 48 ? "…" : ""}` }))]} />
            ) : <p className="text-[13px] text-bone-400">You have no investigations yet. Run an analysis first.</p>
          ) : <p className="text-[13px]">Sentence, technique and span scores, the confusion matrix and the per-technique breakdown, read from the evaluation files.</p>}
          {generate.isError && <p role="alert" className="text-[13px] text-ember-400">{errorMessage(generate.error)}</p>}
        </div>
      </Modal>

      <Modal open={!!target} onClose={() => setTarget(null)} kicker="Delete" title="Delete this report?"
        actions={<>
          <Button variant="secondary" arrow={false} onClick={() => setTarget(null)}>Cancel</Button>
          <Button arrow={false} loading={del.isPending} onClick={() => target && del.mutate(target.id)}>Delete report</Button>
        </>}>
        <p>{target?.title} will be removed from the Reports centre. The investigation it was made from is not affected.</p>
        {del.isError && <p role="alert" className="mt-3 text-ember-400">{errorMessage(del.error)}</p>}
      </Modal>
    </div>
  );
}
