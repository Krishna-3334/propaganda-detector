/**
 * Liquid Glass Wordmark Footer (Propaganda Intelligence)
 *
 * A luxury liquid-glass footer with interactive 3D chromatic glass wordmark,
 * specular reflection, fluid ambient dispersion lighting, and comprehensive
 * fallback handling for non-WebGL/reduced-motion environments.
 */

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowUpRight, Check, Copy, Globe, Shield, Sparkles, Terminal } from "lucide-react";
import type { FormEvent } from "react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as THREE from "three";
import { useReducedMotion } from "../../three/capability";
import { Logo, Mark } from "../ui/brand";
import { cx, useTheme } from "../../lib/util";

// Register GSAP plugins
gsap.registerPlugin(useGSAP);

interface LiquidGlassWordmarkFooterProps {
  wordmark?: string;
  className?: string;
  compact?: boolean;
}

/* =========================================================================
   WebGL Liquid Glass Wordmark Canvas
   ========================================================================= */

function WebGLLiquidGlassCanvas({
  text = "INTEL",
  themeId = "midnight-dark",
  onUnsupported,
}: {
  text: string;
  themeId: string;
  onUnsupported: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameId = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 280;

    // Never call getContext() on the render canvas itself: a canvas can only hold one
    // context type, and three.js needs to request its own (webgl2). Let the renderer
    // constructor be the capability check and fall back to the 2D wordmark on failure.
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      onUnsupported();
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0, 4.8);
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    // Dynamic color selection based on active theme
    const isLight = themeId === "clean-light";
    const isBlue = themeId === "midnight-blue";

    const primaryColor = isBlue ? 0x38bdf8 : isLight ? 0x9f7942 : 0xbf965e;
    const secondaryColor = isBlue ? 0x0284c7 : isLight ? 0xc2410c : 0x8577d6;

    // Render 2D Wordmark into a high-res texture for the glass refraction map
    const textCanvas = document.createElement("canvas");
    textCanvas.width = 2048;
    textCanvas.height = 512;
    const ctx = textCanvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "rgba(0,0,0,0)";
      ctx.fillRect(0, 0, 2048, 512);

      // Clean Serif typography with high letter spacing
      ctx.font = "900 240px 'Instrument Serif', Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Gradients for text fill
      const grad = ctx.createLinearGradient(0, 100, 2048, 400);
      if (isLight) {
        grad.addColorStop(0, "#14161a");
        grad.addColorStop(0.5, "#9f7942");
        grad.addColorStop(1, "#2d323b");
      } else if (isBlue) {
        grad.addColorStop(0, "#f0f6ff");
        grad.addColorStop(0.5, "#38bdf8");
        grad.addColorStop(1, "#bae6fd");
      } else {
        grad.addColorStop(0, "#f3eee4");
        grad.addColorStop(0.5, "#e6cfa8");
        grad.addColorStop(1, "#bf965e");
      }

      ctx.fillStyle = grad;
      ctx.fillText(text.slice(0, 12).toUpperCase(), 1024, 256);
    }

    const textTexture = new THREE.CanvasTexture(textCanvas);
    textTexture.minFilter = THREE.LinearFilter;
    textTexture.magFilter = THREE.LinearFilter;

    // Custom Glass Shader Plane
    const geometry = new THREE.PlaneGeometry(5.2, 1.3, 64, 64);

    const vertexShader = `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      uniform float uTime;
      
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        
        // Fluid subtle undulation across glass surface
        vec3 pos = position;
        float wave = sin(pos.x * 2.5 + uTime * 0.8) * cos(pos.y * 3.0 + uTime * 0.6) * 0.055;
        pos.z += wave;
        
        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        vViewPosition = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
      }
    `;

    const fragmentShader = `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      uniform sampler2D uTexture;
      uniform float uTime;
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;
      uniform float uIsLight;

      void main() {
        // Refraction offset based on fluid waves
        vec2 distortedUv = vUv;
        float offset = sin(vUv.y * 14.0 + uTime * 1.2) * 0.008;
        distortedUv.x += offset;
        distortedUv.y += cos(vUv.x * 12.0 + uTime * 1.0) * 0.008;

        // Chromatic aberration / dispersion sampling
        float r = texture2D(uTexture, distortedUv + vec2(0.006, 0.0)).r;
        float g = texture2D(uTexture, distortedUv).g;
        float b = texture2D(uTexture, distortedUv - vec2(0.006, 0.0)).b;
        float a = texture2D(uTexture, distortedUv).a;

        if (a < 0.02) {
          discard;
        }

        // Specular fresnel highlight
        vec3 viewDir = normalize(vViewPosition);
        float fresnel = pow(1.0 - abs(dot(vNormal, viewDir)), 2.8);

        vec3 baseColor = vec3(r, g, b);
        vec3 sheen = mix(uPrimaryColor, uSecondaryColor, sin(uTime * 0.5 + vUv.x * 3.14) * 0.5 + 0.5);

        vec3 finalColor = mix(baseColor, sheen, 0.25) + sheen * fresnel * 0.65;
        gl_FragColor = vec4(finalColor, a);
      }
    `;

    const glassMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uTexture: { value: textTexture },
        uPrimaryColor: { value: new THREE.Color(primaryColor) },
        uSecondaryColor: { value: new THREE.Color(secondaryColor) },
        uIsLight: { value: isLight ? 1.0 : 0.0 },
      },
    });

    const mesh = new THREE.Mesh(geometry, glassMaterial);
    scene.add(mesh);

    // Floating ambient dispersion orbs behind wordmark
    const orbGroup = new THREE.Group();
    scene.add(orbGroup);

    const orbGeo = new THREE.SphereGeometry(0.24, 24, 24);
    const orbMat1 = new THREE.MeshBasicMaterial({ color: primaryColor, transparent: true, opacity: 0.35 });
    const orbMat2 = new THREE.MeshBasicMaterial({ color: secondaryColor, transparent: true, opacity: 0.3 });

    const orb1 = new THREE.Mesh(orbGeo, orbMat1);
    orb1.position.set(-1.8, 0.2, -0.6);
    orbGroup.add(orb1);

    const orb2 = new THREE.Mesh(orbGeo, orbMat2);
    orb2.position.set(1.6, -0.1, -0.8);
    orbGroup.add(orb2);

    let mouseX = 0;
    let mouseY = 0;

    const onPointerMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      mouseX = x * 0.6;
      mouseY = -y * 0.4;
    };

    window.addEventListener("pointermove", onPointerMove);

    const clock = new THREE.Clock();

    const animate = () => {
      animFrameId.current = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();

      glassMaterial.uniforms.uTime.value = elapsedTime;

      // Smooth interactive camera parallax
      camera.position.x += (mouseX - camera.position.x) * 0.05;
      camera.position.y += (mouseY - camera.position.y) * 0.05;
      camera.lookAt(0, 0, 0);

      // Orb drifting
      orb1.position.x = -1.8 + Math.sin(elapsedTime * 0.7) * 0.4;
      orb1.position.y = 0.2 + Math.cos(elapsedTime * 0.9) * 0.3;
      orb2.position.x = 1.6 + Math.cos(elapsedTime * 0.6) * 0.5;
      orb2.position.y = -0.1 + Math.sin(elapsedTime * 0.8) * 0.3;

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 280;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      if (animFrameId.current) cancelAnimationFrame(animFrameId.current);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", handleResize);
      geometry.dispose();
      glassMaterial.dispose();
      textTexture.dispose();
      orbGeo.dispose();
      orbMat1.dispose();
      orbMat2.dispose();
      renderer.dispose();
    };
  }, [text, themeId, onUnsupported]);

  return (
    <div ref={containerRef} className="relative size-full min-h-[220px] md:min-h-[280px]">
      <canvas ref={canvasRef} className="size-full" />
    </div>
  );
}

/* =========================================================================
   Main Component: LiquidGlassWordmarkFooter
   ========================================================================= */

export function LiquidGlassWordmarkFooter({
  wordmark = "INTEL",
  className,
  compact = false,
}: LiquidGlassWordmarkFooterProps) {
  const { effectiveTheme } = useTheme();
  const reducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [intelStatus, setIntelStatus] = useState("OPERATIONAL");
  const [subscribed, setSubscribed] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [webglFailed, setWebglFailed] = useState(false);
  const onWebglUnsupported = useCallback(() => setWebglFailed(true), []);
  const subscribeId = useId();

  // Subtle GSAP entrance effect when visible
  useGSAP(
    () => {
      if (reducedMotion || !rootRef.current) return;
      gsap.fromTo(
        rootRef.current.querySelectorAll("[data-footer-stagger]"),
        { opacity: 0, y: 16 },
        {
          opacity: 1,
          y: 0,
          duration: 0.8,
          stagger: 0.08,
          ease: "power2.out",
          scrollTrigger: {
            trigger: rootRef.current,
            start: "top 90%",
          },
        }
      );
    },
    { scope: rootRef, dependencies: [reducedMotion] }
  );

  const copyRefToClipboard = () => {
    navigator.clipboard?.writeText("GDGU-SES-PI-PHASE2");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const onNewsletterSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (emailInput.trim()) {
      setSubscribed(true);
      setTimeout(() => setSubscribed(false), 4000);
      setEmailInput("");
    }
  };

  return (
    <footer
      ref={rootRef}
      aria-label="Liquid Glass Intelligence Footer"
      className={cx(
        "relative overflow-hidden border-t border-graphite-700 bg-ink-950/90 text-bone-50 transition-colors duration-300",
        compact ? "py-10 px-5 md:px-12" : "pt-16 pb-12 px-5 md:px-12 xl:px-16",
        className
      )}
    >
      {/* Liquid Glass Ambient Gradient Underlay */}
      <div
        ref={glowRef}
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 -z-10 h-96 w-[120%] -translate-x-1/2 opacity-35 blur-[140px]"
        style={{
          background:
            effectiveTheme === "midnight-blue"
              ? "radial-gradient(circle, rgba(56,189,248,0.22) 0%, rgba(14,28,54,0.1) 70%, transparent 100%)"
              : effectiveTheme === "clean-light"
              ? "radial-gradient(circle, rgba(163,122,66,0.18) 0%, rgba(226,221,211,0.2) 60%, transparent 100%)"
              : "radial-gradient(circle, rgba(191,150,94,0.2) 0%, rgba(133,119,214,0.12) 50%, transparent 100%)",
        }}
      />

      {/* Primary Top Section: Brand Matrix & Navigation Columns */}
      <div className="mx-auto max-w-[1360px]">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr] lg:gap-14">
          {/* Col 1: System Info & Intelligence Identity */}
          <div data-footer-stagger className="flex flex-col gap-6">
            <Link to="/" className="flex items-center gap-3">
              <Logo />
            </Link>
            <p className="max-w-[340px] text-[13px] leading-relaxed text-bone-400">
              High-precision cognitive NLP architecture for sentence-level persuasion audits,
              rhetorical technique detection, and multi-modal manipulation analysis.
            </p>

            {/* Live Operational Status Pill */}
            <div className="flex items-center gap-3 text-xs">
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
              </span>
              <span className="label-caps-s tracking-wider text-bone-300">
                Core Engine: {intelStatus}
              </span>
            </div>
          </div>

          {/* Col 2: Navigation: Platforms */}
          <div data-footer-stagger className="flex flex-col gap-4">
            <p className="label-caps-s text-bronze-300">Instruments</p>
            <ul className="flex flex-col gap-2.5 text-[13px]">
              <li>
                <Link to="/app/text" className="text-bone-400 transition-colors hover:text-bone-50">
                  Text Intelligence
                </Link>
              </li>
              <li>
                <Link to="/app/meme" className="text-bone-400 transition-colors hover:text-bone-50">
                  Meme Intelligence
                </Link>
              </li>
              <li>
                <Link to="/app/investigation" className="text-bone-400 transition-colors hover:text-bone-50">
                  Advanced Investigation
                </Link>
              </li>
              <li>
                <Link to="/app/performance" className="text-bone-400 transition-colors hover:text-bone-50">
                  Model Evaluation Matrix
                </Link>
              </li>
              <li>
                <Link to="/app/reports" className="text-bone-400 transition-colors hover:text-bone-50">
                  Dossier PDF Reports
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Technical & Academic References */}
          <div data-footer-stagger className="flex flex-col gap-4">
            <p className="label-caps-s text-bronze-300">Corpora & Specs</p>
            <ul className="flex flex-col gap-2.5 text-[13px]">
              <li>
                <a
                  href="https://propaganda.qcri.org/ptc/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-bone-400 transition-colors hover:text-bone-50"
                >
                  <span>PTC Corpus (14 Classes)</span>
                  <ArrowUpRight size={13} className="opacity-60" />
                </a>
              </li>
              <li>
                <a
                  href="https://semeval.github.io/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-bone-400 transition-colors hover:text-bone-50"
                >
                  <span>SemEval-2020 Task 11</span>
                  <ArrowUpRight size={13} className="opacity-60" />
                </a>
              </li>
              <li>
                <a
                  href="https://propaganda.math.unipd.it/semeval2024task4/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-bone-400 transition-colors hover:text-bone-50"
                >
                  <span>SemEval-2024 Task 4</span>
                  <ArrowUpRight size={13} className="opacity-60" />
                </a>
              </li>
              <li>
                <Link to="/app/settings" className="text-bone-400 transition-colors hover:text-bone-50">
                  Inference Thresholds
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 4: Intelligence Dispatch / Analyst Subscription */}
          <div data-footer-stagger className="flex flex-col gap-4">
            <p className="label-caps-s text-bronze-300">Analyst Dispatch</p>
            <p className="text-[12px] leading-relaxed text-bone-400">
              Subscribe for periodic adversarial technique updates, corpus updates and model weights.
            </p>
            <form onSubmit={onNewsletterSubmit} className="flex flex-col gap-2">
              <div className="relative flex items-center">
                <input
                  id={subscribeId}
                  type="email"
                  required
                  placeholder="analyst@agency.gov"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full rounded-[2px] border border-graphite-600 bg-ink-900 px-3.5 py-2.5 text-xs text-bone-50 placeholder:text-bone-600 focus:border-bronze-500 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Subscribe to intelligence dispatch"
                  className="label-caps-s absolute right-1.5 flex h-7 items-center rounded-xs bg-bronze-400 px-3 text-ink-950 transition-colors hover:bg-bronze-300"
                >
                  Join
                </button>
              </div>
              {subscribed && (
                <span className="label-caps-s flex items-center gap-1.5 text-sage-400">
                  <Check size={12} /> Dispatch request recorded.
                </span>
              )}
            </form>
          </div>
        </div>

        {/* Central Centerpiece: Liquid Glass Chromatic Wordmark */}
        <div data-footer-stagger className="relative my-8 border-y border-graphite-700/60 py-6 md:my-12">
          {reducedMotion || webglFailed ? (
            // Accessible 2D Fallback when reduced motion is preferred or WebGL is disabled
            <div className="flex h-44 items-center justify-center text-center">
              <span className="font-serif text-6xl tracking-widest text-bone-200/90 uppercase md:text-8xl drop-shadow-[0_4px_16px_rgba(0,0,0,0.5)]">
                {wordmark}
              </span>
            </div>
          ) : (
            <WebGLLiquidGlassCanvas text={wordmark} themeId={effectiveTheme} onUnsupported={onWebglUnsupported} />
          )}

          {/* Subtitle Telemetry Badge */}
          <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2">
            <span className="label-caps-s rounded-full border border-graphite-600/70 bg-ink-950/80 px-4 py-1 text-[10px] text-bone-400 backdrop-blur-md">
              PROPAGANDA INTELLIGENCE ENGINE · COGNITIVE ANALYSIS
            </span>
          </div>
        </div>

        {/* Bottom Metadata & Provenance Row */}
        <div data-footer-stagger className="flex flex-col gap-6 text-[12px] text-bone-400 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span>School of Engineering and Sciences, GD Goenka University</span>
            <span className="hidden text-graphite-600 md:inline">|</span>
            <span>Project Phase-II Academic Release</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={copyRefToClipboard}
              className="flex items-center gap-1.5 transition-colors hover:text-bronze-300"
              title="Copy verification hash"
            >
              {copied ? <Check size={13} className="text-sage-400" /> : <Copy size={13} />}
              <span className="data-m text-[11px]">{copied ? "COPIED" : "REF: GDGU-SES-PI"}</span>
            </button>
            <span className="data-m text-[11px]">© {new Date().getFullYear()}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default LiquidGlassWordmarkFooter;
