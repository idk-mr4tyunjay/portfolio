"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { ScreenCorners } from "./StudioScene";
import { SITE } from "@/data/site";
import styles from "./Hero.module.css";

const StudioScene = dynamic(() => import("./StudioScene"), { ssr: false });
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smoothstep = (value: number) => {
  const clamped = clamp(value);
  return clamped * clamped * (3 - 2 * clamped);
};

/** A rough layout resolves into the real product on the same monitor. */
function ScreenSketch() {
  return (
    <svg className={styles.sketchDrawing} viewBox="0 0 1280 720" fill="none" aria-hidden="true">
      <g className={styles.sketchLines} strokeLinecap="round" strokeLinejoin="round">
        <path d="M65 51 L181 48 M406 40 L690 41 M1080 20 Q1080 16 1100 16 L1196 16 Q1220 17 1218 38 Q1220 57 1196 56 L1100 57 Q1078 55 1080 20" />
        <path d="M67 166 L495 164 M65 244 L518 241" />
        <path d="M66 311 Q54 332 68 353 L190 354 Q206 334 192 310 Z M224 310 L355 310 Q368 333 355 354 L224 353 Q211 334 224 310" />
        <path d="M65 397 L530 397 M66 430 L435 431 M80 486 L356 485" />
        <path d="M83 521 L690 522 Q711 523 710 543 L709 590 Q710 608 689 609 L84 608 Q63 608 64 589 L63 542 Q64 522 83 521 M85 567 L204 567 M503 567 L523 567 L516 560 M523 567 L516 575" />
        <path d="M810 135 Q790 134 786 161 L773 669 Q772 705 808 707 L1172 706 Q1205 707 1209 676 L1223 172 Q1224 143 1194 142 Z" />
        <path d="M817 177 L928 179 M815 209 L1186 218 M814 289 L926 293 M812 362 L998 367 M812 441 L1177 452 M809 494 L1178 507 M806 599 L1173 611" />
        <path d="M1110 283 L1152 283 L1152 326 L1110 325 Z M812 535 l10 11 20 -22 M849 541 L1058 544" />
      </g>
    </svg>
  );
}

/** Project the same HTML work section onto the monitor's four world-space corners. */
function screenTransform(corners: ScreenCorners, width: number, height: number, sourceWidth = 1280, sourceHeight = 720) {
  const [p0, p1, p2, p3] = corners.map(([x, y]) => [x * width, y * height]);
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0];
  const dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1];
  const dx3 = p0[0] - p1[0] + p2[0] - p3[0];
  const dy3 = p0[1] - p1[1] + p2[1] - p3[1];
  const determinant = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(determinant) < 0.001) return null;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = (dx1 * dy3 - dx3 * dy1) / determinant;
  const matrix = [
    (p1[0] - p0[0] + g * p1[0]) / sourceWidth, (p1[1] - p0[1] + g * p1[1]) / sourceWidth, 0, g / sourceWidth,
    (p3[0] - p0[0] + h * p3[0]) / sourceHeight, (p3[1] - p0[1] + h * p3[1]) / sourceHeight, 0, h / sourceHeight,
    0, 0, 1, 0, p0[0], p0[1], 0, 1,
  ];
  return matrix.every(Number.isFinite) ? `matrix3d(${matrix.join(",")})` : null;
}

export function Hero({ destination }: { destination: ReactNode }) {
  const journey = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const sceneContent = useRef<HTMLDivElement>(null);
  const posterFrame = useRef<HTMLDivElement>(null);
  const sceneReady = useRef(false);
  const fallbackToWork = useRef(false);
  const intro = useRef<HTMLDivElement>(null);
  const cue = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const sketch = useRef<HTMLDivElement>(null);
  const product = useRef<HTMLDivElement>(null);
  const handoff = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const lastCorners = useRef<ScreenCorners>([]);
  const projection = useRef({ width: 1, height: 1, renderHeight: 1, scale: 1, x: 0, y: 0 });
  const [motion, setMotion] = useState(false);
  const [preferenceKnown, setPreferenceKnown] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [camera, setCamera] = useState(0);
  const [visibleFrame, setVisibleFrame] = useState<{ width: number; height: number; portrait: boolean }>();
  const animated = motion && !failed;
  const handleReady = useCallback(() => { sceneReady.current = true; setReady(true); }, []);
  const handleError = useCallback(() => {
    fallbackToWork.current = progress.current > 0 && progress.current < 1;
    sceneReady.current = false;
    setReady(false);
    setFailed(true);
  }, []);

  const placeHandoff = useCallback(() => {
    const surface = handoff.current;
    if (!surface) return;
    const { width, height } = projection.current;
    const corners = lastCorners.current;
    const reveal = smoothstep((progress.current - 0.65) / 0.05);
    if (corners.length !== 4 || reveal === 0) {
      surface.style.visibility = "hidden";
      return;
    }
    // Render the final section at its actual responsive width throughout.
    // Initially only a 16:9 slice is visible inside the monitor; its projected
    // corners and crop then open to the viewport. Text never has two positions.
    const sourceHeight = width * 9 / 16;
    const surfaceHeight = Math.max(height, sourceHeight);
    const expand = smoothstep((progress.current - 0.86) / 0.11);
    const full: ScreenCorners = [[0, 0], [1, 0], [1, sourceHeight / height], [0, sourceHeight / height]];
    const quad: ScreenCorners = corners.map(([x, y], index) => [
      x + (full[index][0] - x) * expand,
      y + (full[index][1] - y) * expand,
    ]);
    const transform = screenTransform(quad, width, height, width, sourceHeight);
    const cropHeight = sourceHeight + (height - sourceHeight) * expand;
    surface.style.width = `${width}px`;
    surface.style.height = `${surfaceHeight}px`;
    surface.style.clipPath = `inset(0 ${(1 - reveal) * width}px ${Math.max(0, surfaceHeight - cropHeight)}px 0)`;
    surface.style.visibility = transform ? "visible" : "hidden";
    if (transform) surface.style.transform = transform;
  }, []);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      if (preference.matches) {
        fallbackToWork.current = progress.current > 0 && progress.current < 1;
        sceneReady.current = false;
        setReady(false);
      }
      setMotion(!preference.matches);
      setPreferenceKnown(true);
    };
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!preferenceKnown) return;
    const id = window.location.hash.slice(1);
    if (!["index", "selected", "about", "notes", "contact"].includes(id)) return;
    let cancelled = false;
    let raf = 0;
    // Native hash restoration can run before the animated hero reserves its
    // scroll distance. Resolve it again once the layout and fonts are ready.
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(() => {
          if (cancelled) return;
          const target = document.getElementById(id);
          if (!target) return;
          if (window.__lenis) {
            // Native anchoring can move the page when the hero expands while
            // Lenis still holds the previous scroll position and size. Sync
            // both before Lenis resolves the target's document coordinates.
            window.__lenis.resize();
            window.__lenis.scrollTo(target, { immediate: true, offset: 0 });
          } else {
            window.scrollTo({ top: window.scrollY + target.getBoundingClientRect().top, behavior: "instant" });
          }
        });
      });
    });
    return () => { cancelled = true; cancelAnimationFrame(raf); };
  }, [preferenceKnown]);

  useEffect(() => {
    const container = journey.current, viewport = stage.current, panel = frame.current;
    if (!container || !viewport || !panel) return;
    let raf = 0, immersed = false;
    function draw() {
      raf = 0;
      const bounds = container!.getBoundingClientRect();
      const width = viewport!.clientWidth, height = viewport!.clientHeight;
      const distance = Math.max(1, bounds.height - height);
      // Browsers preserve fractional scroll/viewport geometry even when the
      // work section is already visually at zero. Release at that geometric
      // endpoint, rather than leaving an inert preview above real links.
      const reachedEnd = animated && bounds.bottom <= height + 1;
      const p = animated ? reachedEnd ? 1 : clamp(-bounds.top / distance) : 0;
      progress.current = p;
      const grow = smoothstep(p / 0.23);
      const mobile = width < 700;
      const compact = width >= 500 && height < 560;
      const gutter = mobile ? 12 : 24;
      const top = compact ? 90 : mobile
        ? Math.max(Math.min(300, height * 0.40), (intro.current?.offsetTop ?? 112) + (intro.current?.offsetHeight ?? 160) + 32)
        : (intro.current?.offsetTop ?? 110) + (intro.current?.offsetHeight ?? 160) + 32;
      const bottom = compact ? 44 : mobile ? 58 : 48;
      const openingLeft = compact ? width * 0.49 : gutter;
      const leftInset = openingLeft * (1 - grow);
      const rightInset = gutter * (1 - grow);
      const topInset = top * (1 - grow);
      const bottomInset = bottom * (1 - grow);
      const cropWidth = width - leftInset - rightInset;
      const cropHeight = height - topInset - bottomInset;
      const scale = cropWidth / width;
      // A tall opening crop needs overscan on short landscape screens. Reserve
      // it once per viewport so the canvas still never resizes during scroll.
      const renderHeight = Math.max(height, Math.ceil((height - top - bottom) * width / (width - openingLeft - gutter)));
      const contentY = topInset + (cropHeight - renderHeight * scale) / 2;
      projection.current = { width, height, renderHeight, scale, x: leftInset, y: contentY };
      panel!.style.clipPath = `inset(${topInset}px ${rightInset}px ${bottomInset}px ${leftInset}px round ${4 * (1 - grow)}px)`;
      if (sceneContent.current) {
        if (sceneContent.current.style.height !== `${renderHeight}px`) sceneContent.current.style.height = `${renderHeight}px`;
        sceneContent.current.style.transform = `translate3d(${leftInset}px,${contentY}px,0) scale(${scale})`;
      }
      if (!sceneReady.current && posterFrame.current) {
        Object.assign(posterFrame.current.style, { left: `${leftInset}px`, top: `${topInset}px`, width: `${cropWidth}px`, height: `${cropHeight}px` });
      }
      setVisibleFrame((previous) => previous?.width === cropWidth && previous.height === cropHeight && previous.portrait === (height > width) ? previous : { width: cropWidth, height: cropHeight, portrait: height > width });
      if (intro.current) {
        intro.current.style.opacity = String(1 - clamp(grow * 1.7));
        intro.current.style.transform = `translate3d(0,${-grow * 90}px,0)`;
        intro.current.inert = grow > 0.5;
      }
      if (cue.current) {
        cue.current.style.opacity = String(1 - clamp(grow * 2));
        cue.current.inert = grow > 0.5;
      }
      // At the end both copies occupy the exact same viewport coordinates.
      // Reveal the real section without a second scroll or a loading boundary.
      viewport!.style.visibility = p >= 1 ? "hidden" : "visible";
      viewport!.style.opacity = p >= 1 ? "0" : "1";
      viewport!.style.pointerEvents = p >= 1 ? "none" : "";
      viewport!.inert = p >= 1;
      container!.style.pointerEvents = p >= 1 ? "none" : "";
      placeHandoff();
      setCamera(clamp((p - 0.23) / 0.69));
      // The sketch, finished interface and work index share one perspective.
      // Every property is scrubbed, so reversing scroll reverses the story.
      const build = smoothstep((p - 0.33) / 0.21);
      if (sketch.current) {
        const drawing = sketch.current.querySelector<SVGSVGElement>("svg");
        if (drawing) drawing.style.opacity = String(1 - build);
      }
      if (product.current) {
        product.current.style.clipPath = `inset(0 ${(1 - build) * 100}% 0 0)`;
      }
      const nextImmersed = animated && p > 0.08 && p < 0.985;
      if (nextImmersed !== immersed) {
        immersed = nextImmersed;
        document.documentElement.dataset.studioImmersed = String(immersed);
        window.dispatchEvent(new CustomEvent("studio:immersion", { detail: immersed }));
      }
    }
    const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const observer = new ResizeObserver(schedule);
    observer.observe(viewport);
    if (intro.current) observer.observe(intro.current);
    window.addEventListener("scroll", schedule, { passive: true });
    draw();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      delete document.documentElement.dataset.studioImmersed;
      window.dispatchEvent(new CustomEvent("studio:immersion", { detail: false }));
    };
  }, [animated, placeHandoff]);

  useEffect(() => {
    if (animated || !fallbackToWork.current) return;
    fallbackToWork.current = false;
    // If motion stops mid-journey, continue at the work instead of landing
    // partway down a project after the long scroll region collapses.
    const raf = requestAnimationFrame(() => {
      const target = document.getElementById("index");
      if (!target) return;
      if (window.__lenis) window.__lenis.scrollTo(target, { immediate: true });
      else window.scrollTo({ top: window.scrollY + target.getBoundingClientRect().top, behavior: "instant" });
    });
    return () => cancelAnimationFrame(raf);
  }, [animated]);

  const placeScreen = useCallback((corners: ScreenCorners) => {
    const { width, height, renderHeight, scale, x, y } = projection.current;
    lastCorners.current = corners.map(([cx, cy]) => [(cx * width * scale + x) / width, (cy * renderHeight * scale + y) / height]);
    placeHandoff();
    const plane = screen.current, panel = frame.current;
    if (!plane || !panel) return;
    if (corners.length !== 4) { plane.style.visibility = "hidden"; return; }
    const transform = screenTransform(corners, width, renderHeight);
    plane.style.visibility = transform ? "visible" : "hidden";
    if (transform) plane.style.transform = transform;
  }, [placeHandoff]);

  function skipToWork() {
    const target = document.getElementById("index");
    if (!target) return;
    if (window.__lenis) window.__lenis.scrollTo(target, { immediate: true });
    else window.scrollTo({ top: window.scrollY + target.getBoundingClientRect().top, behavior: "instant" });
    target.focus({ preventScroll: true });
  }

  return (
    <section ref={journey} id="top" className={`${styles.journey} ${animated ? styles.animated : ""}`} aria-labelledby="hero-heading">
      <div ref={stage} className={styles.stage}>
        <div ref={intro} className={styles.intro}>
          <h1 id="hero-heading">{SITE.heroHeadline.lead}<br />{SITE.heroHeadline.continuation}</h1>
          <div className={styles.introAside}>
            <p>Full-stack developer.<br />Products, tools, and the<br className={styles.desktopBreak} /> details that make them work.</p>
            <a href="#index" onClick={(event) => { event.preventDefault(); skipToWork(); }}>Explore the work <span aria-hidden="true">↗</span></a>
          </div>
        </div>
        <div ref={frame} className={styles.frame} aria-label="An illustrated developer at a minimal workstation">
          <div ref={posterFrame} className={styles.posterFrame} style={{ opacity: ready && animated ? 0 : 1 }}>
            <picture>
              <source media="(max-width: 699px) and (max-height: 700px) and (orientation: portrait)" srcSet="/studio/poster-mobile-compact.webp?v=window-3" type="image/webp" />
              <source media="(max-width: 699px) and (orientation: portrait)" srcSet="/studio/poster-mobile.webp?v=window-3" type="image/webp" />
              <source media="(orientation: portrait)" srcSet="/studio/poster-tablet.webp?v=window-3" type="image/webp" />
              <Image src="/studio/poster.webp?v=window-3" alt="An anonymous illustrated developer at a desk, with an interface sketch on the monitor." fill sizes="100vw" loading="eager" fetchPriority="high" className={styles.poster} />
            </picture>
          </div>
          <div ref={sceneContent} className={styles.sceneContent}>
            {animated && <StudioScene progress={camera} visibleFrame={visibleFrame} portraitFraming={visibleFrame?.portrait} onReady={handleReady} onError={handleError} onScreenChange={placeScreen} className={styles.scene} />}
            {animated && (
              <div ref={screen} className={styles.monitorPlane} style={{ opacity: ready ? 1 : 0 }} aria-hidden="true" inert>
                <div ref={sketch} className={styles.screenSketch}><ScreenSketch /></div>
                <div ref={product} className={styles.screenProduct}>
                  <Image src="/images/case-studies/case-payflip.png" alt="" fill sizes="1280px" loading="eager" />
                </div>
              </div>
            )}
          </div>
          {animated && <div ref={handoff} className={styles.handoff} aria-hidden="true" inert>{destination}</div>}
        </div>
        <div ref={cue} className={styles.cue}>
          <span>Independent mind. Hands-on builder.</span>
          <a href="#index" onClick={(event) => { event.preventDefault(); skipToWork(); }}>{animated ? "Scroll to step inside" : "Discover the work"}<span aria-hidden="true">↓</span></a>
        </div>
      </div>
    </section>
  );
}
