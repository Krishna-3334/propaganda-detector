import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Upload, X } from "lucide-react";
import type { DragEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { Button, EmptyState, Input, Loading, Notice, PageHeader, Panel, Tag } from "../../components/ui/primitives";
import { api, ApiError, errorMessage } from "../../lib/api";
import type { MemeResult } from "../../lib/types";
import { cx, fmt } from "../../lib/util";
import { Source, TechniqueBars, VerdictBlock } from "../text/ResultView";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp"];

export default function MemePage() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dims, setDims] = useState<string>("");
  const [caption, setCaption] = useState("");
  const [drag, setDrag] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const info = useQuery({ queryKey: ["models", "information"], queryFn: api.information });
  const analyse = useMutation({
    mutationFn: () => api.analyseMeme(file!, caption),
    onSuccess: () => { for (const k of ["history", "overview"]) qc.invalidateQueries({ queryKey: [k] }); },
  });
  const meme = info.data?.meme;
  const unavailable = meme ? !meme.available : false;

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const accept = (f: File | undefined) => {
    analyse.reset();
    if (!f) return;
    if (!TYPES.includes(f.type)) { setFileError("Upload a PNG, JPG or WEBP image."); return; }
    if (f.size > MAX_BYTES) { setFileError(`That file is ${fmt.bytes(f.size)}. Images are limited to 10 MB.`); return; }
    setFileError(null);
    setDims("");
    setFile(f);
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); accept(e.dataTransfer.files[0]); };
  const remove = () => { setFile(null); setFileError(null); analyse.reset(); if (input.current) input.current.value = ""; };
  const result = analyse.data?.result.kind === "meme" ? (analyse.data.result as MemeResult) : null;

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      <PageHeader kicker="Meme Intelligence" title="Read the image and the caption together." />
      {info.isPending ? <Loading label="Checking the meme model" /> : unavailable ? (
        <Notice tone="accent" title="Meme model not trained yet">
          <p>{meme?.reason}</p>
          <p className="mt-2">You can still upload an image and check it passes validation. No verdict is shown until a trained model is in place, because none would be real.</p>
        </Notice>
      ) : null}

      <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] xl:gap-16">
        <form className="flex min-w-0 flex-col gap-6" onSubmit={(e) => { e.preventDefault(); if (file && !unavailable) analyse.mutate(); }}>
          <input ref={input} type="file" accept={TYPES.join(",")} className="sr-only" aria-label="Meme image" onChange={(e) => accept(e.target.files?.[0])} />
          {preview && file ? (
            <figure>
              <figcaption className="mb-3 flex items-baseline justify-between gap-4">
                <span className="label-caps-s text-bone-400">Image preview</span>
                <span className="data-m truncate text-bone-400">{file.name} · {fmt.bytes(file.size)}{dims ? ` · ${dims}` : ""}</span>
              </figcaption>
              <div className="relative bg-ink-900">
                <img src={preview} alt="Uploaded meme" className="max-h-[620px] w-full object-contain" onLoad={(e) => setDims(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`)} />
                <button type="button" onClick={remove} aria-label="Remove image" className="absolute top-2 right-2 grid size-11 place-items-center bg-ink-950/80 text-bone-200 hover:text-bone-50"><X size={18} /></button>
              </div>
              <button type="button" onClick={() => input.current?.click()} className="label-caps mt-3 min-h-11 text-bone-400 hover:text-bronze-300">Replace image</button>
            </figure>
          ) : (
            <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
              className={cx("flex min-h-[300px] flex-col items-center justify-center gap-4 rounded-[2px] border border-dashed px-6 text-center transition-colors duration-200 md:min-h-[420px]",
                drag ? "border-bronze-500 bg-bronze-900" : "border-graphite-500 bg-ink-900 hover:border-bronze-500")}>
              <Upload size={28} strokeWidth={1.5} className={drag ? "text-bronze-300" : "text-bone-400"} aria-hidden />
              <span className="display-s">{drag ? "Release to add the image" : "Drop a meme image"}</span>
              <span className="text-[13px] text-bone-400">or tap to browse · PNG, JPG or WEBP · up to 10 MB</span>
            </button>
          )}
          {fileError && <p role="alert" className="text-[13px] text-ember-400">{fileError}</p>}
          <Input label="Text written on the meme" name="caption" value={caption} maxLength={1000} placeholder="Type the caption exactly as it appears" onChange={(e) => setCaption(e.target.value)} />
          <Button type="submit" loading={analyse.isPending} disabled={!file || unavailable} className="w-full sm:w-auto sm:self-start">Analyse meme</Button>
          {unavailable && file && <p className="text-[13px] text-bone-400">Analysis is disabled until the meme model is trained.</p>}
        </form>

        <div className="min-w-0" aria-live="polite">
          {analyse.isError ? (
            <Notice title={analyse.error instanceof ApiError && analyse.error.code === "model_unavailable" ? "Meme model unavailable" : "Analysis failed"}>{errorMessage(analyse.error)}</Notice>
          ) : result && analyse.data ? (
            <div className="flex flex-col gap-12">
              <VerdictBlock verdict={result.verdict} confidence={result.confidence} caption="Confidence" tags={<><Tag tone={result.verdict === "propaganda" ? "alert" : "clear"}>Image + caption</Tag><Tag>{result.model.name}</Tag></>} />
              <Panel title="Persuasion techniques" meta={<Source kind="model" />}><TechniqueBars result={result} /></Panel>
              <Panel title="Limitations"><ul className="flex flex-col gap-2 text-[13px] text-bone-200">{result.limitations.map((l) => <li key={l}>{l}</li>)}</ul></Panel>
              <Button variant="ghost" to={`/app/investigation/${analyse.data.id}`} className="self-start">Open full investigation</Button>
            </div>
          ) : unavailable ? (
            <Panel title="Result" meta="Unavailable">
              <EmptyState title="No verdict to show.">
                The multimodal model (CLIP image and caption embeddings with a trained classification head) has not been trained on this installation. Train it with the
                SemEval-2024 Task 4 data, following ml/README.md, and this panel will show the verdict, confidence and techniques.
              </EmptyState>
            </Panel>
          ) : (
            <EmptyState title="No reading yet.">Add an image and its caption, then press Analyse meme.</EmptyState>
          )}
        </div>
      </div>
    </div>
  );
}
