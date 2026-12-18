"use client";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "@/lib/gsap";
import { useApp } from "./AppProvider";
import { LEAF_PATHS } from "./ui/LeafMark";
import { Logo } from "./ui/Logo";

/**
 * Opening sequence: "The first pour".
 *
 * 4:58 AM on Beach Road, before the doors open. A lamp flickers on over the counter
 * and catches flour dust in its beam. A cup and saucer sketch themselves in leaf-green
 * line, then turn into ceramic as the light comes up. An espresso shot pulls (the
 * corner timer counts the extraction to 27 s), crema swirls, and the milk is poured
 * as Cha's own two-leaf mark, finished with the barista's pull-through. Steam rises,
 * a coaster ring turns with Cha's facts (Hafa Adai Roasting Co., baked before sunrise,
 * milk tea since 2012), and the line "From leaf to cup, before sunrise." rises.
 * Exit: the camera dives into the cup. The coffee opens into the hero (pre-dawn navy,
 * the same colour as this scene) while the rim and saucer fly past the lens.
 *
 * Performance: plain HTML/SVG/CSS animated with transform and opacity, starting at
 * first paint before any JS. JS only times the exit (GSAP, already in the bundle) and
 * then unmounts everything. The scene holds (steam, crema swirl) until the page has
 * hydrated, so it doubles as a real loader on slow connections.
 *
 * Shown once per browser session; add ?intro to the URL to replay it. Hidden before
 * paint for reduced motion, the pause-motion setting and repeat views in a session
 * (inline script in layout.tsx + CSS in globals.css). Any key, scroll, tap or the
 * Skip button goes straight to the exit.
 */

const SEQUENCE_MS = 2900; // matches the .op-timer animation in globals.css
const LINE = [["From", "leaf", "to", "cup,"], ["before", "sunrise."]];
const RING = "Hafa Adai Roasting Co. • Roasted in-house • Baked before sunrise • Milk tea since 2012 •\u00a0\u00a0";
// Flour dust in the lamp beam: [left %, size px, duration s, delay s]
const DUST: [number, number, number, number][] = [
  [44, 2, 7, -1], [52, 3, 9, -4], [58, 2, 6, -2], [40, 2, 8, -6], [48, 1.5, 6.5, -3],
  [55, 2.5, 10, -7], [62, 1.5, 7.5, -5], [37, 2, 9, -2.5], [50, 1.5, 8, -0.5], [46, 2.5, 11, -8],
];

export function Preloader() {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<HTMLElement>(null);
  const exiting = useRef(false);
  const [gone, setGone] = useState(false);
  const { setIntroDone } = useApp();

  const done = useCallback(() => {
    setIntroDone(true);
    setGone(true);
  }, [setIntroDone]);

  /** The exit: dive into the cup. A hole opens from the coffee and the cup scales past the lens. */
  const exit = useCallback(
    (fast = false) => {
      const el = ref.current;
      if (!el || exiting.current) return;
      exiting.current = true;
      const cup = el.querySelector<HTMLElement>("[data-cup]")!;
      const liquid = el.querySelector<HTMLElement>("[data-liquid]")!.getBoundingClientRect();
      const box = cup.getBoundingClientRect();
      const cx = liquid.left + liquid.width / 2;
      const cy = liquid.top + liquid.height / 2;
      const r0 = liquid.width / 2;
      const rEnd = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 24;

      // A circular window in the scene, centred on the coffee; --r is its radius.
      el.style.setProperty("--r", "0px");
      const mask = `radial-gradient(circle at ${cx}px ${cy}px, transparent calc(var(--r) - 1px), #000 var(--r))`;
      el.style.maskImage = mask;
      el.style.setProperty("-webkit-mask-image", mask);
      el.style.pointerEvents = "none";
      cup.style.transformOrigin = `${cx - box.left}px ${cy - box.top}px`;
      cup.style.willChange = "transform";

      const hole = { r: 0 };
      const tl = gsap.timeline({ onComplete: done });
      if (fast) tl.timeScale(1.4);
      tl.to(el.querySelectorAll("[data-out]"), { opacity: 0, y: -14, duration: 0.4, ease: "power2.in", stagger: 0.03 }, 0)
        .to(el.querySelector("[data-latte]"), { opacity: 0, scale: 1.15, duration: 0.35, ease: "power2.in" }, 0)
        .to(el.querySelector("[data-beam]"), { opacity: 0, duration: 0.8, ease: "power1.in" }, 0.1)
        // Hand over now, so the hero's own entrance plays as the window opens onto it.
        .add(() => setIntroDone(true), 0.15)
        .to(
          hole,
          {
            r: rEnd,
            duration: 1.25,
            ease: "power3.in",
            onUpdate: () => {
              el.style.setProperty("--r", `${hole.r}px`);
              // The coffee's edge stays on the window's edge: the rim and saucer fly past.
              cup.style.transform = `scale(${Math.max(1, hole.r / r0)})`;
            },
          },
          0.2,
        );
    },
    [done, setIntroDone],
  );

  useEffect(() => {
    // Once the opener is gone, stop listening: this component stays mounted, so without
    // this the skip handlers below would keep cancelling every scroll on the page.
    if (gone) return;
    const root = document.documentElement;
    if (root.classList.contains("visited") || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done();
      return;
    }
    try {
      sessionStorage.setItem("cha:intro", "1");
    } catch {}

    // Start the exit once the CSS sequence has played (or right away if hydration was slow).
    let fallback = 0;
    const anim = timer.current?.getAnimations?.()[0];
    if (anim && anim.playState !== "finished") anim.finished.then(() => exit(), () => exit());
    else if (anim) exit();
    else fallback = window.setTimeout(() => exit(), SEQUENCE_MS);

    // Scroll, swipe or a scrolling key skips ahead instead of moving the page underneath.
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent && !["Escape", "Enter", " ", "ArrowDown", "PageDown", "End", "Home"].includes(e.key)) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      exit(true);
    };
    const opts = { capture: true, passive: false } as const;
    window.addEventListener("wheel", skip, opts);
    window.addEventListener("touchmove", skip, opts);
    window.addEventListener("keydown", skip, opts);
    return () => {
      clearTimeout(fallback);
      window.removeEventListener("wheel", skip, opts);
      window.removeEventListener("touchmove", skip, opts);
      window.removeEventListener("keydown", skip, opts);
    };
  }, [done, exit, gone]);

  if (gone) return null;
  return (
    <div id="preloader" ref={ref} data-chrome className="op-root fixed inset-0 z-[100] overflow-hidden bg-predawn text-paper" onClick={() => exit(true)}>
      <i ref={timer} className="op-timer" aria-hidden />

      {/* The lamp over the counter, and flour dust drifting in its light */}
      <div data-beam aria-hidden className="absolute inset-0">
        <div className="op-beam absolute left-1/2 top-0 h-full" />
        <div className="op-dust-wrap absolute inset-0">
          {DUST.map(([x, s, d, delay], i) => (
            <span key={i} className="op-dust absolute rounded-full" style={{ left: `${x}%`, width: s, height: s, animationDuration: `${d}s`, animationDelay: `${delay}s` }} />
          ))}
        </div>
      </div>

      <div className="op-stage absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <div data-cup aria-hidden className="op-cup relative">
          <div className="op-pool absolute rounded-full" />

          {/* Coaster ring with Cha's facts */}
          <svg data-out className="op-ring absolute" viewBox="-60 -60 120 120">
            <defs>
              <path id="op-ring-path" d="M0-56a56 56 0 1 1 0 112a56 56 0 1 1 0-112" />
            </defs>
            <g className="op-ring-spin">
              <text className="op-ring-text">
                <textPath href="#op-ring-path" textLength={346} lengthAdjust="spacing">
                  {RING.toUpperCase()}
                </textPath>
              </text>
            </g>
          </svg>

          {/* Ceramic: saucer, handle, cup, inner wall */}
          <div className="op-ceramic absolute inset-0">
            <div className="op-saucer absolute inset-0 rounded-full" />
            <div className="op-saucer-well absolute rounded-full" />
            <div className="op-handle absolute" />
            <div className="op-mug absolute rounded-full" />
            <div className="op-wall absolute rounded-full" />
          </div>

          {/* Espresso, crema and the latte-art leaf */}
          <div data-liquid className="op-liquid absolute overflow-hidden rounded-full">
            <div className="op-crema absolute inset-0 rounded-full" />
            <div className="op-swirl absolute rounded-full" />
            <div data-latte className="op-latte absolute">
              <div className="op-milk">
                <svg viewBox="0 0 64 66" className="h-full w-full">
                  <path d={LEAF_PATHS.light} fill="#f1e2cc" />
                  <path d={LEAF_PATHS.dark} fill="#fbf4e8" />
                  <path className="op-pull" pathLength={1} d={LEAF_PATHS.ribDark} fill="none" stroke="#9a5d31" strokeWidth={1.6} strokeLinecap="round" />
                  <path className="op-pull op-pull-b" pathLength={1} d={LEAF_PATHS.ribLight} fill="none" stroke="#9a5d31" strokeWidth={1.3} strokeLinecap="round" />
                  <path d={LEAF_PATHS.stem} stroke="#f1e2cc" strokeWidth={2.4} strokeLinecap="round" />
                </svg>
              </div>
            </div>
          </div>

          {/* Line sketch that draws first, in the site's leaf-draw style */}
          <svg className="op-sketch absolute inset-0" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="49.5" pathLength={1} />
            <circle cx="50" cy="50" r="31" pathLength={1} />
            <circle cx="50" cy="50" r="24.5" pathLength={1} />
            <rect x="80" y="45.5" width="16" height="9" rx="4.5" pathLength={1} />
          </svg>

          {/* Steam */}
          <svg data-out className="op-steam absolute" viewBox="0 0 60 100" fill="none">
            <defs>
              <linearGradient id="op-steam-g" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stopColor="#faf8f3" stopOpacity="0" />
                <stop offset=".35" stopColor="#faf8f3" stopOpacity=".55" />
                <stop offset="1" stopColor="#faf8f3" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path className="op-wisp" d="M30 100C18 82 40 70 28 52S20 24 32 6" stroke="url(#op-steam-g)" strokeWidth={2.4} strokeLinecap="round" />
            <path className="op-wisp op-wisp-b" d="M22 100C34 84 12 72 24 56S36 30 22 12" stroke="url(#op-steam-g)" strokeWidth={1.8} strokeLinecap="round" />
            <path className="op-wisp op-wisp-c" d="M38 100C28 86 48 74 38 58S30 34 42 18" stroke="url(#op-steam-g)" strokeWidth={1.5} strokeLinecap="round" />
          </svg>
        </div>

        <p data-out className="op-kicker label text-[10px] tracking-[0.4em] text-sprout">
          Cha Cafe &amp; Bistro · Garapan, Saipan
        </p>
        <p data-out className="display op-line mt-3">
          {LINE.map((row, r) => (
            <span key={r} className="block">
              {row.map((w, i) => (
                <Fragment key={w}>
                  <span className="op-word">
                    <span style={{ animationDelay: `${2.15 + r * 0.22 + i * 0.06}s` }}>{w}</span>
                  </span>{" "}
                </Fragment>
              ))}
            </span>
          ))}
        </p>
      </div>

      {/* Corners: logo, the clock, the shot timer */}
      <div data-out className="op-meta op-meta-top absolute left-4 sm:left-6 lg:left-10">
        {/* Cha's own logo file, never redrawn (see Logo.tsx) */}
        <Logo size={40} chip />
      </div>
      <div data-out aria-hidden className="op-meta op-meta-top label absolute right-4 flex flex-col items-end gap-1 text-[10px] sm:right-6 lg:right-10">
        <span className="text-paper/45">Espresso · HARC</span>
        <span className="op-shot tnum text-sprout" />
      </div>
      <div data-out aria-hidden className="op-meta op-meta-bottom label tnum absolute left-4 text-[10px] text-paper/60 sm:left-6 lg:left-10">
        4:58 AM · Beach Road
      </div>

      <button
        type="button"
        data-out
        className="op-skip label absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 inline-flex min-h-11 items-center gap-2 px-3 text-[10px] text-paper/60 hover:text-paper sm:right-5 lg:right-9"
        onClick={(e) => (e.stopPropagation(), exit(true))}
      >
        Skip intro <span aria-hidden>→</span>
      </button>
    </div>
  );
}
