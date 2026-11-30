import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { lazy, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Logo, Network } from "../../components/ui/brand";
import { Highlighted, Reveal, ScoreBar } from "../../components/ui/data";
import { Button, Metric, Tag } from "../../components/ui/primitives";
import { ThemeSwitcher } from "../../components/ui/ThemeSwitcher";
import { TiltCard } from "../../components/ui/TiltCard";
import { api } from "../../lib/api";
import { fmt } from "../../lib/util";
import { useReducedMotion } from "../../three/capability";
import SceneFrame from "../../three/SceneFrame";
import { LiquidGlassWordmarkFooter } from "../../components/ui/liquid-glass-wordmark-footer";
import { useAuth } from "../auth/AuthContext";
import { useLandingMotion } from "./useLandingMotion";

// The 3D scenes live in their own chunks and are fetched only on devices that will render them.
const GlobeScene = lazy(() => import("../../three/GlobeScene"));
const LatticeScene = lazy(() => import("../../three/LatticeScene"));

const EASE = [0.22, 1, 0.36, 1] as const;
const NAV = [["Platform", "#platform"], ["Evidence", "#evidence"], ["Techniques", "#index"]] as const;

const TECHNIQUES = ["Loaded language", "Name calling, labelling", "Repetition", "Exaggeration, minimisation", "Doubt", "Appeal to fear / prejudice", "Flag-waving",
  "Causal oversimplification", "Slogans", "Appeal to authority", "Black-and-white fallacy", "Thought-terminating clichés", "Whataboutism, straw men, red herring", "Bandwagon, reductio ad Hitlerum"];

/* A recorded output of the trained roberta-base model for this exact post. It is a fixed specimen, labelled as such on the page;
   live analysis happens in the workspace. */
const SPECIMEN = {
  text: "These corrupt elites are destroying our great nation. Either you stand with us or you stand with the enemy!",
  spans: [{ start: 0, end: 52, text: "" }, { start: 54, end: 107, text: "" }],
  confidence: 0.98,
  techniques: [["Flag-waving", 0.91], ["Appeal to fear / prejudice", 0.67], ["Black-and-white fallacy", 0.67]] as [string, number][],
};

function Kicker({ children }: { children: string }) {
  return <p className="label-caps text-bronze-300 drop-shadow-[0_1px_4px_rgba(191,150,94,0.25)]">{children}</p>;
}

export default function LandingPage() {
  const { user } = useAuth();
  const [menu, setMenu] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const heroProgress = useLandingMotion(pageRef, reduced);
  const summary = useQuery({ queryKey: ["summary"], queryFn: api.summary, staleTime: 5 * 60_000 });
  const m = summary.data?.metrics ?? null;
  const enter = user ? "/app" : "/auth";

  return (
    <div ref={pageRef} className="overflow-x-clip">
      {/* HERO */}
      <section data-hero className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden px-5 md:px-12 xl:px-16">
        <div className="absolute inset-0 bg-[linear-gradient(200deg,var(--color-navy-800),var(--color-navy-900)_45%,var(--color-ink-950)_85%)]" aria-hidden />
        <div className="absolute top-[8%] right-[-10%] size-[min(760px,90vw)] rounded-full bg-bronze-400/20 blur-[170px] md:right-[4%]" aria-hidden />
        <div className="absolute bottom-[-10%] left-[18%] size-[min(620px,80vw)] rounded-full bg-violet-700/30 blur-[180px]" aria-hidden />
        {/* Signature visual: the 3D globe, with the static network as its fallback and loading state */}
        <SceneFrame scene={GlobeScene} progress={heroProgress}
          className="!absolute top-[4%] right-[-38%] aspect-square w-[135%] md:top-[-2%] md:right-[-22%] md:w-[92%] lg:right-[-12%] lg:w-[74%] xl:top-[-6%] xl:right-[-6%] xl:w-[66%] 2xl:w-[62%]"
          fallback={<Network className="size-full" drift={!reduced} />} />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-ink-950)_90%,transparent),color-mix(in_srgb,var(--color-ink-950)_35%,transparent)_46%,transparent_70%)]" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-b from-transparent to-ink-950" aria-hidden />

        <motion.nav aria-label="Primary" className="relative z-30 flex items-center justify-between py-5 md:py-8"
          initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE }}>
          <Link to="/"><Logo /></Link>
          <div className="hidden items-center gap-12 lg:flex">
            {NAV.map(([l, h]) => <a key={h} href={h} className="label-caps-s py-3 text-bone-400 transition-colors hover:text-bone-50">{l}</a>)}
          </div>
          <div className="hidden items-center gap-8 md:flex">
            <ThemeSwitcher compact />
            <Link to="/auth" className="label-caps-s py-3 text-bone-200 hover:text-bone-50">{user ? "Workspace" : "Sign in"}</Link>
            {!user && <Button variant="secondary" to="/auth?mode=register">Request access</Button>}
          </div>
          <div className="flex items-center gap-2 md:hidden">
            <ThemeSwitcher compact showLabel={false} />
            <button type="button" className="grid size-11 place-items-center" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
              {menu ? <X size={22} strokeWidth={1.5} /> : <Menu size={22} strokeWidth={1.5} />}
            </button>
          </div>
        </motion.nav>
        {menu && (
          <div className="relative z-10 -mt-1 flex flex-col border-y border-graphite-600 bg-ink-950/95 py-2 md:hidden">
            {NAV.map(([l, h]) => <a key={h} href={h} onClick={() => setMenu(false)} className="display-s flex min-h-12 items-center">{l}</a>)}
            <Link to={enter} className="display-s flex min-h-12 items-center text-bronze-200">{user ? "Open workspace" : "Sign in"}</Link>
          </div>
        )}

        <div className="relative z-10 pb-0">
          <div>
            <div data-hero-fade><Kicker>AI intelligence platform</Kicker></div>
            {/* Each line sits in a clipping box so it can rise into view; the heading text itself is unchanged for screen readers. */}
            <h1 className="display-hero mt-6 uppercase drop-shadow-[0_8px_24px_rgba(0,0,0,0.6)] md:mt-10">
              <span data-line className="block overflow-hidden pb-[0.06em]"><span className="block">Understand</span></span>
              <span data-line className="block overflow-hidden pb-[0.06em]"><span className="block text-bronze-200 drop-shadow-[0_0_20px_rgba(191,150,94,0.3)]">the narrative.</span></span>
            </h1>
            <div className="mt-8 flex flex-col gap-8 md:mt-10 md:flex-row md:items-end md:gap-16">
              <p data-hero-fade className="body-l max-w-[500px] text-bone-200 drop-shadow-[0_2px_8px_rgba(0,0,0,0.4)]">Advanced AI-powered intelligence for analysing propaganda, influence and manipulation across digital media.</p>
              <div data-hero-fade className="flex flex-col gap-3 sm:flex-row sm:gap-4">
                <Button to={enter} magnetic>Explore Intelligence</Button>
                <Button variant="secondary" href="#platform" magnetic>View Platform</Button>
              </div>
            </div>
          </div>
          <div className="mt-12 flex items-center justify-between gap-6 border-t border-graphite-500/60 py-5 md:mt-20">
            <a href="#premise" className="label-caps-s flex min-h-11 items-center gap-3 text-bone-400 hover:text-bone-50">
              <span className="relative block h-7 w-px overflow-hidden bg-graphite-500" aria-hidden><span className="pi-scroll-cue absolute inset-x-0 top-0 h-3 bg-bronze-300" /></span>
              Scroll
            </a>
            {m ? (
              <dl className="flex flex-wrap justify-end gap-x-10 gap-y-2">
                {[["Model", m.model], ["Sentence F1", fmt.score(m.sentence_f1)], ["Techniques", "14"], ["Corpus", "PTC"]].map(([k, v], i) => (
                  <div key={k} className={i > 1 ? "hidden items-baseline gap-3 md:flex" : "flex items-baseline gap-3"}>
                    <dt className="label-caps-s text-bone-400">{k}</dt><dd className="data-m text-bone-200">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : <span className="label-caps-s text-bone-400">Detect the influence</span>}
          </div>
        </div>
      </section>

      {/* PREMISE */}
      <section id="premise" className="scroll-mt-0 bg-navy-900 px-5 py-20 md:px-12 md:py-28 xl:px-16 xl:py-40">
        <div className="grid gap-8 xl:grid-cols-[288px_1fr] xl:gap-16">
          <Reveal><Kicker>01 — Premise</Kicker></Reveal>
          <div>
            <h2 data-scrub-words aria-label="Propaganda rarely lies outright. It selects, repeats and frames." className="display-xl max-w-[960px] text-balance">
              {"Propaganda rarely lies outright.".split(" ").map((w, i) => <span key={i} data-word aria-hidden>{w} </span>)}
              {"It selects, repeats and frames.".split(" ").map((w, i) => <span key={`b${i}`} data-word aria-hidden className="text-bronze-300 drop-shadow-[0_0_12px_rgba(191,150,94,0.3)]">{w} </span>)}
            </h2>
            <Reveal delay={0.1} className="mt-10 grid max-w-[930px] gap-6 md:mt-16 md:grid-cols-2 md:gap-12">
              <p className="body-l text-bone-200">Most persuasion online is built from ordinary sentences. What marks it is technique: loaded words, false choices, appeals to fear and to the flag.</p>
              <p className="body-l text-bone-200">Propaganda Intelligence reads for those techniques. It marks the sentence, names the device and shows the fragment, so the judgement stays with the analyst.</p>
            </Reveal>
          </div>
        </div>
      </section>

      {/* PLATFORM */}
      <section id="platform" className="scroll-mt-8 px-5 py-20 md:px-12 md:py-28 xl:px-16 xl:py-40">
        <Reveal>
          <Kicker>02 — Platform</Kicker>
          <h2 className="display-l mt-8 max-w-[700px]">Three instruments.<br />One reading of the text.</h2>
        </Reveal>
        <div className="mt-16 flex flex-col gap-20 md:mt-24 xl:mt-32 xl:gap-32">
          <Reveal className="grid items-center gap-10 xl:grid-cols-[448px_1fr] xl:gap-24">
            <Copy n="01" title="Text Intelligence" cta="Open text analysis" to={user ? "/app/text" : "/auth"}>
              Paste a post, a comment or an article paragraph. Each sentence is scored, the persuasive fragments are underlined and the techniques behind them are named.
            </Copy>
            <TiltCard maxTilt={6} className="border-l border-bronze-500 bg-graphite-800/30 py-4 pl-5 md:py-12 md:pl-16">
              <figcaption className="label-caps-s text-bone-400">Recorded model output · roberta-base</figcaption>
              <Highlighted text={SPECIMEN.text} spans={SPECIMEN.spans} className="display-m mt-8" />
              <div className="mt-8 flex flex-wrap gap-2.5">
                <Tag tone="alert">Propaganda · {fmt.pct(SPECIMEN.confidence)}</Tag>
                {SPECIMEN.techniques.map(([l, s], i) => <Tag key={l} tone={i === 0 ? "accent" : "neutral"}>{l} · {fmt.score(s)}</Tag>)}
              </div>
            </TiltCard>
          </Reveal>

          <Reveal className="grid items-center gap-10 xl:grid-cols-[1fr_448px] xl:gap-24">
            <div className="order-2 flex flex-col gap-6 md:flex-row md:items-end md:gap-8 xl:order-1">
              <TiltCard maxTilt={8} className="relative aspect-[4/5] w-full max-w-[420px] overflow-hidden bg-[linear-gradient(150deg,var(--color-navy-700),var(--color-navy-900)_60%,var(--color-bronze-900))] shadow-[0_20px_50px_rgba(0,0,0,0.6)]">
                <div className="absolute top-[10%] left-[30%] size-[85%] rounded-full bg-bronze-400/35 blur-[100px]" />
                <div data-parallax="0.18" className="absolute -top-[5%] -left-[10%] w-[120%] opacity-70"><Network seed={21} count={46} drift={false} className="w-full" /></div>
                <p className="display-m absolute inset-x-4 bottom-10 text-center uppercase drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]">They don't want<br />you to know</p>
                {["top-4 left-4 border-t border-l", "top-4 right-4 border-t border-r", "bottom-4 right-4 border-b border-r", "bottom-4 left-4 border-b border-l"].map((c) => <span key={c} className={`absolute size-5 border-bronze-300 ${c}`} />)}
              </TiltCard>
              <dl className="flex w-full flex-col gap-5 md:w-[220px]">
                {[["Input", "Image + caption"], ["Encoder", "CLIP ViT-B/32"], ["Output", "Verdict · techniques"]].map(([k, v]) => (
                  <div key={k} className="border-b border-graphite-700 pb-4"><dt className="label-caps-s text-bone-400">{k}</dt><dd className="mt-1.5 text-[13px] text-bone-200">{v}</dd></div>
                ))}
              </dl>
            </div>
            <div className="order-1 xl:order-2">
              <Copy n="02" title="Meme Intelligence" cta="Open meme analysis" to={user ? "/app/meme" : "/auth"}>
                Memes persuade with picture and caption together. Upload the image, type the text written on it and both are read as one message.
              </Copy>
            </div>
          </Reveal>

          <Reveal className="grid items-center gap-10 xl:grid-cols-[448px_1fr] xl:gap-24">
            <Copy n="03" title="Advanced Investigation" cta="Open an investigation" to={user ? "/app/investigation" : "/auth"}>
              Go sentence by sentence. Compare techniques, read the emotional register of the language and keep the model's limits in view while you write the finding.
            </Copy>
            <TiltCard maxTilt={5} className="flex max-w-[640px] flex-col gap-7 border border-graphite-700 bg-graphite-800/30 p-6 md:p-10 xl:pl-16">
              <p className="label-caps-s text-bone-400">Technique scores · recorded example</p>
              {[["Flag-waving", 0.91], ["Loaded language", 0.73], ["Appeal to fear / prejudice", 0.67], ["Black-and-white fallacy", 0.67]].map(([l, v]) => <ScoreBar key={l as string} label={l as string} value={v as number} />)}
            </TiltCard>
          </Reveal>
        </div>
      </section>

      {/* EVIDENCE */}
      <section id="evidence" className="scroll-mt-8 bg-navy-950 px-5 py-20 md:px-12 md:py-24 xl:px-16 xl:py-32">
        <Reveal>
          <Kicker>03 — Evidence</Kicker>
          <h2 className="display-l mt-8 max-w-[820px] text-balance">Measured on articles the model has never read.</h2>
        </Reveal>
        {m ? (
          <Reveal delay={0.1} className="mt-12 grid grid-cols-2 gap-x-8 gap-y-10 md:mt-24 xl:grid-cols-4 xl:gap-x-12">
            <Metric label="Sentence F1" value={fmt.score(m.sentence_f1)} note={m.baseline_sentence_f1 != null ? `Lexical baseline ${fmt.score(m.baseline_sentence_f1)}` : undefined} />
            <Metric label="Span F1" value={fmt.score(m.span_f1)} note="Character overlap" />
            <Metric label="Technique micro-F1" value={fmt.score(m.technique_micro_f1)} note="14 labels" />
            <Metric label="Test sentences" value={m.test_sentences != null ? fmt.int(m.test_sentences) : "—"} note="Held-out articles" />
          </Reveal>
        ) : (
          <p className="mt-12 max-w-[52ch] text-bone-400">{summary.isPending ? "Loading the evaluation figures…" : "Evaluation figures are not available right now. They appear here once a trained model and the API are running."}</p>
        )}
      </section>

      {/* INDEX */}
      <section id="index" className="scroll-mt-8 px-5 py-20 md:px-12 md:py-28 xl:px-16 xl:py-40">
        <div className="grid gap-10 xl:grid-cols-[416px_1fr] xl:gap-16">
          <Reveal>
            <Kicker>04 — Index</Kicker>
            <h2 className="display-l mt-8">Fourteen techniques, named.</h2>
            <p className="mt-8 max-w-[416px] text-bone-400">The inventory follows the Propaganda Techniques Corpus used to train the text model.</p>
          </Reveal>
          <Reveal delay={0.1}>
            <ol className="grid md:grid-cols-2 md:gap-x-12">
              {TECHNIQUES.map((t, i) => (
                <li key={t} className="flex items-baseline gap-5 border-b border-graphite-700 py-4 transition-all duration-200 hover:translate-x-1 md:py-5">
                  <span className="data-m text-bone-400">{String(i + 1).padStart(2, "0")}</span>
                  <span className="display-s">{t}</span>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </section>

      {/* CLOSING */}
      <section className="relative flex min-h-[560px] flex-col items-center justify-center gap-10 overflow-hidden bg-navy-900 px-5 py-24 text-center md:min-h-[760px]">
        <div className="absolute top-1/2 left-1/2 size-[min(700px,90vw)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-bronze-400/20 blur-[170px]" aria-hidden />
        <div className="absolute top-1/2 left-1/2 aspect-[16/10] w-[min(1280px,180vw)] -translate-x-1/2 -translate-y-1/2">
          <div data-rise className="size-full">
            <SceneFrame scene={LatticeScene} className="size-full" fallback={<Network seed={3} count={90} drift={!reduced} className="mx-auto h-full opacity-50" />} />
          </div>
        </div>
        <div className="absolute inset-0 bg-[radial-gradient(circle,transparent_20%,var(--color-navy-900)_78%)]" aria-hidden />
        <Reveal className="relative flex flex-col items-center gap-10">
          <Kicker>Begin</Kicker>
          <h2 className="display-xl drop-shadow-[0_8px_24px_rgba(0,0,0,0.6)]">See what the text<br />is doing.</h2>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:gap-4">
            <Button to={enter} magnetic>Explore Intelligence</Button>
            <Button variant="secondary" href="#platform" magnetic>View Platform</Button>
          </div>
        </Reveal>
      </section>

      {/* Liquid Glass Wordmark Footer (Phase 1 Integration) */}
      <LiquidGlassWordmarkFooter wordmark="INTEL" />
    </div>
  );
}

function Copy({ n, title, cta, to, children }: { n: string; title: string; cta: string; to: string; children: string }) {
  return (
    <div className="flex max-w-[448px] flex-col items-start gap-6">
      <span className="data-m text-bronze-300 drop-shadow-[0_1px_4px_rgba(191,150,94,0.3)]">{n}</span>
      <h3 className="display-m drop-shadow-[0_2px_8px_rgba(0,0,0,0.4)]">{title}</h3>
      <p className="text-bone-200">{children}</p>
      <Button variant="ghost" to={to}>{cta}</Button>
    </div>
  );
}
