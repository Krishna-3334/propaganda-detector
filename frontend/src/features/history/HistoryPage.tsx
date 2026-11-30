import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Modal } from "../../components/ui/brand";
import { Button, EmptyState, Loading, Notice, PageHeader, Select, Tabs } from "../../components/ui/primitives";
import { api, errorMessage } from "../../lib/api";
import type { AnalysisSummary, HistoryQuery } from "../../lib/types";
import { cx, fmt, useDebounced, verdictLabel } from "../../lib/util";

type Kind = "all" | "text" | "meme";
const PAGE_SIZE = 10;

export default function HistoryPage() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [kind, setKind] = useState<Kind>("all");
  const [verdict, setVerdict] = useState("");
  const [sort, setSort] = useState<NonNullable<HistoryQuery["sort"]>>("newest");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AnalysisSummary | null>(null);
  const q = useDebounced(search.trim(), 300);

  // The top-bar search navigates here with ?q=…; pick it up when it changes.
  useEffect(() => { const v = params.get("q"); if (v !== null) setSearch(v); }, [params]);
  useEffect(() => setPage(1), [q, kind, verdict, sort]);

  const query: HistoryQuery = { q: q || undefined, kind: kind === "all" ? undefined : kind, verdict: (verdict || undefined) as HistoryQuery["verdict"], sort, page, page_size: PAGE_SIZE };
  const list = useQuery({ queryKey: ["history", query], queryFn: () => api.history(query), placeholderData: keepPreviousData });
  const del = useMutation({
    mutationFn: (id: number) => api.deleteAnalysis(id),
    onSuccess: () => { setTarget(null); for (const k of ["history", "overview"]) qc.invalidateQueries({ queryKey: [k] }); },
  });
  const data = list.data;
  const filtered = !!q || kind !== "all" || !!verdict;
  const reset = () => { setSearch(""); setKind("all"); setVerdict(""); setSort("newest"); setParams({}); };

  return (
    <div className="flex flex-col gap-10 md:gap-14">
      <PageHeader kicker="Investigation history" title="Everything read so far." />

      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <Tabs label="Type" value={kind} onChange={setKind} options={[{ value: "all", label: "All" }, { value: "text", label: "Text" }, { value: "meme", label: "Meme" }]} />
          <p className="data-m text-bone-400" aria-live="polite">{data ? `${fmt.int(data.total)} investigation${data.total === 1 ? "" : "s"}` : ""}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_200px_220px]">
          <div className="flex flex-col gap-2">
            <label htmlFor="history-search" className="label-caps-s text-bone-400">Search</label>
            <div className="flex h-[50px] items-center gap-3 rounded-[2px] border border-graphite-600 bg-ink-900 px-4 focus-within:border-bronze-500">
              <Search size={15} className="shrink-0 text-bone-400" aria-hidden />
              <input id="history-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Text or reference, e.g. INV-0002"
                className="w-full bg-transparent text-[15px] placeholder:text-bone-600 focus:outline-none" />
            </div>
          </div>
          <Select label="Verdict" value={verdict} onChange={(e) => setVerdict(e.target.value)} options={[{ value: "", label: "Any verdict" }, { value: "propaganda", label: "Propaganda" }, { value: "not_propaganda", label: "Not propaganda" }]} />
          <Select label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}
            options={[{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }, { value: "confidence_desc", label: "Highest confidence" }, { value: "confidence_asc", label: "Lowest confidence" }]} />
        </div>
      </div>

      {list.isPending ? <Loading label="Loading history" /> : list.isError ? (
        <Notice title="Could not load history" action={<Button variant="secondary" arrow={false} onClick={() => list.refetch()}>Try again</Button>}>{errorMessage(list.error)}</Notice>
      ) : data && data.items.length === 0 ? (
        filtered ? <EmptyState title="No investigations match." action={<Button variant="secondary" arrow={false} onClick={reset}>Clear filters</Button>}>Try a different search or remove a filter.</EmptyState>
          : <EmptyState title="No investigations yet." action={<Button to="/app/text">Analyse a text</Button>}>Each analysis you run is saved here and can be reopened.</EmptyState>
      ) : data ? (
        <div className={cx("transition-opacity", list.isPlaceholderData && "opacity-60")}>
          {/* Table from tablet up */}
          <table className="hidden w-full border-collapse text-left md:table">
            <thead>
              <tr className="label-caps-s border-b border-graphite-500 text-bone-400">
                <th scope="col" className="w-[92px] pb-3 font-normal">ID</th><th scope="col" className="pb-3 font-normal">Excerpt</th>
                <th scope="col" className="hidden w-[70px] pb-3 font-normal lg:table-cell">Type</th><th scope="col" className="w-[140px] pb-3 font-normal">Verdict</th>
                <th scope="col" className="w-[64px] pb-3 font-normal">Conf.</th><th scope="col" className="hidden w-[110px] pb-3 font-normal xl:table-cell">Date</th><th scope="col" className="w-11 pb-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id} className="group border-b border-graphite-700">
                  <td className="data-m py-4 text-bone-400">{a.reference}</td>
                  <td className="max-w-0 py-4 pr-6"><Link to={`/app/investigation/${a.id}`} className="block truncate text-bone-50 group-hover:text-bronze-200">{a.excerpt}</Link></td>
                  <td className="label-caps-s hidden py-4 text-bone-400 lg:table-cell">{a.kind}</td>
                  <td className={cx("label-caps-s py-4", a.verdict === "propaganda" ? "text-ember-400" : "text-sage-400")}>{verdictLabel[a.verdict]}</td>
                  <td className="data-m py-4 text-bone-200">{fmt.pct(a.confidence)}</td>
                  <td className="data-m hidden py-4 text-bone-400 xl:table-cell">{fmt.date(a.created_at)}</td>
                  <td className="py-1"><button type="button" onClick={() => setTarget(a)} aria-label={`Delete ${a.reference}`} className="grid size-11 place-items-center text-bone-400 hover:text-ember-400"><Trash2 size={15} strokeWidth={1.5} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {/* Stacked rows on mobile */}
          <ul className="border-t border-graphite-500 md:hidden">
            {data.items.map((a) => (
              <li key={a.id} className="flex items-start gap-2 border-b border-graphite-700 py-4">
                <Link to={`/app/investigation/${a.id}`} className="min-w-0 flex-1">
                  <span className="flex justify-between gap-4"><span className="data-m text-bone-400">{a.reference}</span><span className="data-m text-bone-400">{fmt.date(a.created_at)}</span></span>
                  <span className="mt-2 line-clamp-2 block text-bone-50">{a.excerpt}</span>
                  <span className="mt-3 flex items-center gap-4"><span className={cx("label-caps-s", a.verdict === "propaganda" ? "text-ember-400" : "text-sage-400")}>{verdictLabel[a.verdict]}</span><span className="data-m text-bone-200">{fmt.pct(a.confidence)}</span><span className="label-caps-s text-bone-400">{a.kind}</span></span>
                </Link>
                <button type="button" onClick={() => setTarget(a)} aria-label={`Delete ${a.reference}`} className="grid size-11 shrink-0 place-items-center text-bone-400"><Trash2 size={16} strokeWidth={1.5} /></button>
              </li>
            ))}
          </ul>
          <nav aria-label="Pagination" className="mt-8 flex items-center justify-between gap-4">
            <p className="data-m text-bone-400">{(data.page - 1) * data.page_size + 1} – {(data.page - 1) * data.page_size + data.items.length} of {fmt.int(data.total)}</p>
            <div className="flex gap-3">
              <Button variant="secondary" arrow={false} disabled={data.page <= 1} onClick={() => setPage((p) => p - 1)} className="!min-h-11 !px-5">Previous</Button>
              <Button variant="secondary" arrow={false} disabled={data.page >= data.pages} onClick={() => setPage((p) => p + 1)} className="!min-h-11 !px-5">Next</Button>
            </div>
          </nav>
        </div>
      ) : null}

      <Modal open={!!target} onClose={() => { setTarget(null); del.reset(); }} kicker="Delete" title={`Delete ${target?.reference ?? ""}?`}
        actions={<>
          <Button variant="secondary" arrow={false} onClick={() => { setTarget(null); del.reset(); }}>Cancel</Button>
          <Button arrow={false} loading={del.isPending} onClick={() => target && del.mutate(target.id)}>Delete investigation</Button>
        </>}>
        <p className="line-clamp-3">“{target?.excerpt}”</p>
        <p className="mt-3">This removes the investigation and its stored input permanently.</p>
        {del.isError && <p role="alert" className="mt-3 text-ember-400">{errorMessage(del.error)}</p>}
      </Modal>
    </div>
  );
}
