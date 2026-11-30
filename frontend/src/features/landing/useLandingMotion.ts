/**
 * Scroll choreography for the landing page (GSAP ScrollTrigger).
 *
 * Nothing here pins sections or alters the scroll position: every effect is a transform or opacity change
 * driven by where the page already is, so wheel, touch, keyboard and anchor links behave normally.
 * With reduced motion the hook does nothing and the page is simply static.
 *
 * Markup contract:
 *   [data-hero]            the hero section; its scroll progress is written to the returned ref (for the globe)
 *   [data-line] > span     headline lines, revealed once on load
 *   [data-scrub-words]     a block whose [data-word] children brighten as it crosses the viewport
 *   [data-parallax="0.2"]  drifts vertically by that fraction of its travel
 *   [data-rise]            scales up slightly as it enters (used for section-opening visuals)
 */
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { RefObject } from "react";
import { useLayoutEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);

export function useLandingMotion(scope: RefObject<HTMLElement>, reduced: boolean) {
  const heroProgress = useRef(0);

  useLayoutEffect(() => {
    const root = scope.current;
    if (!root || reduced) { heroProgress.current = 0; return; }
    const ctx = gsap.context(() => {
      const hero = root.querySelector<HTMLElement>("[data-hero]");
      if (hero) ScrollTrigger.create({ trigger: hero, start: "top top", end: "bottom top", onUpdate: (s) => { heroProgress.current = s.progress; } });

      gsap.from("[data-line] > span", { yPercent: 115, duration: 1.25, ease: "expo.out", stagger: 0.12, delay: 0.15 });
      gsap.from("[data-hero-fade]", { opacity: 0, y: 18, duration: 1, ease: "power3.out", stagger: 0.08, delay: 0.75 });

      root.querySelectorAll<HTMLElement>("[data-scrub-words]").forEach((block) => {
        gsap.fromTo(block.querySelectorAll("[data-word]"), { opacity: 0.16 }, { opacity: 1, ease: "none", stagger: 0.08,
          scrollTrigger: { trigger: block, start: "top 82%", end: "bottom 55%", scrub: 0.6 } });
      });

      root.querySelectorAll<HTMLElement>("[data-parallax]").forEach((el) => {
        const k = Number(el.dataset.parallax) || 0.15;
        gsap.fromTo(el, { yPercent: k * 60 }, { yPercent: -k * 60, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
      });

      root.querySelectorAll<HTMLElement>("[data-rise]").forEach((el) => {
        gsap.fromTo(el, { scale: 1.12, opacity: 0.35 }, { scale: 1, opacity: 1, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "center center", scrub: 0.8 } });
      });
    }, root);
    return () => ctx.revert();
  }, [scope, reduced]);

  return heroProgress;
}
