"use client";

import { useEffect, useRef, useState } from "react";
import { SITE } from "@/data/site";
import { smoothScrollTo } from "@/lib/scroll";
import { clamp01, descentState } from "@/lib/alpine-motion";
import type { AlpineFrame } from "./alpine-scene";
import styles from "./Alpine.module.css";

export function AlpineExperience({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const hashAligned = useRef(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(preference.matches);
    change(); preference.addEventListener("change", change);
    return () => preference.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    if (!root.current || !hero.current || !stage.current) return;
    const el = root.current, heroEl = hero.current, host = stage.current;
    el.dataset.enhanced = "true";
    const calm = paused || reduced;
    let disposed = false, raf = 0, scene: Awaited<ReturnType<typeof import("./alpine-scene").mountAlpine>> | undefined;
    let width = innerWidth, height = innerHeight, heroHeight = 0, contactTop = 0, contactHeight = 0, total = 0;
    const pointer = { x: 0, y: 0 };
    const measure = () => {
      width = innerWidth; height = innerHeight; heroHeight = heroEl.offsetHeight;
      const contact = document.getElementById("contact");
      contactTop = (contact?.getBoundingClientRect().top ?? 0) + scrollY;
      contactHeight = contact?.offsetHeight ?? 0;
      total = document.documentElement.scrollHeight - height;
      window.__lenis?.resize();
    };
    const observer = new ResizeObserver(measure); observer.observe(el);
    window.addEventListener("resize", measure);
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || calm) return;
      pointer.x = event.clientX / width * 2 - 1; pointer.y = event.clientY / height * 2 - 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    measure();
    if (!hashAligned.current && location.hash) {
      hashAligned.current = true;
      // The enhanced hero is taller than the no-JS layout. Correct a deep link
      // after that change, rather than leaving the browser at the old offset.
      let id = location.hash.slice(1);
      try { id = decodeURIComponent(id); } catch { /* Leave malformed hashes alone. */ }
      const target = document.getElementById(id);
      if (target) {
        const offset = -(parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
        if (window.__lenis) window.__lenis.scrollTo(target,{immediate:true,offset});
        else window.scrollTo(0, target.getBoundingClientRect().top + scrollY + offset);
      }
    }
    const getFrame = (): AlpineFrame => {
      const y = scrollY;
      const progress = clamp01(y / Math.max(1, heroHeight - height));
      return { progress, y, width, height, calm, pointer, contact: clamp01((y + height - contactTop) / height), contactOffset:contactTop-y, contactHeight, journey: clamp01((y - heroHeight + height) / Math.max(1, contactTop - heroHeight)), total };
    };
    const tick = () => {
      if (disposed || document.hidden) return;
      const frame = getFrame();
      const state = descentState(frame.progress, calm);
      if (backdrop.current) backdrop.current.style.opacity = String(calm ? clamp01(1 - frame.y / height) : 1 - state.white);
      if (copy.current) { copy.current.style.opacity = String(calm ? 1 : state.copy); copy.current.style.transform = calm ? "none" : `translateY(${-frame.progress * 60}px)`; copy.current.inert = !calm && state.copy < 0.05; }
      if (caption.current) { caption.current.style.opacity = String(calm ? 0 : Math.sin(Math.PI * clamp01((frame.progress - 0.22) / 0.58))); caption.current.style.color = state.white < .38 ? "#eef3f1" : "#263c43"; }
      el.dataset.phase = frame.contact > 0.1 ? "landing" : frame.progress > 0.95 ? "work" : "peak";
      scene?.update(frame);
      raf = requestAnimationFrame(tick);
    };
    void import("./alpine-scene").then(({ mountAlpine }) => {
      if (disposed) return;
      scene = mountAlpine(host, () => { if (!disposed) el.dataset.scene = "ready"; }, () => { if (!disposed) el.dataset.scene = "fallback"; });
    }).catch(() => { if (!disposed) el.dataset.scene = "fallback"; });
    tick();
    const visibility = () => { cancelAnimationFrame(raf); if (!document.hidden) { measure(); tick(); } };
    document.addEventListener("visibilitychange", visibility);
    const reveals = el.querySelectorAll<HTMLElement>("[data-reveal]");
    const reveal = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.setAttribute("data-visible", "true"); reveal.unobserve(entry.target); }
    }), { threshold: 0.15 });
    reveals.forEach(node => reveal.observe(node));
    return () => { disposed = true; cancelAnimationFrame(raf); scene?.dispose(); observer.disconnect(); reveal.disconnect(); document.removeEventListener("visibilitychange",visibility); window.removeEventListener("resize", measure); window.removeEventListener("pointermove", move); };
  }, [paused, reduced]);

  const goToWork = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!smoothScrollTo("index")) return;
    event.preventDefault();
    document.getElementById("index")?.focus({preventScroll:true});
  };

  return <div ref={root} className={styles.experience} data-calm={paused || reduced}>
    <div ref={backdrop} className={styles.backdrop} aria-hidden="true" />
    <div ref={stage} className={styles.scene} aria-hidden="true" />
    <section ref={hero} id="top" className={styles.hero} aria-labelledby="hero-heading">
      <div className={styles.heroSticky}>
        <div className={styles.poster} aria-hidden="true" />
        <div ref={copy} className={styles.heroCopy}>
          <p className={styles.heroEyebrow}><span /> Independent mind. Full-stack developer.</p>
          <h1 id="hero-heading">{SITE.name}<span>.</span></h1>
          <p className={styles.heroRole}>Full-stack developer.<br />A different perspective.</p>
          <p className={styles.heroDescription}>I build apps, tools, and the systems<br />that make them work.</p>
          <a href="#index" className={styles.heroLink} onClick={goToWork}>Explore my work <span aria-hidden="true">↘</span></a>
        </div>
        <div ref={caption} className={styles.descentCaption} aria-hidden="true"><span>Follow the curiosity.</span><span>See where it leads.</span></div>
        <div className={styles.heroBottom}><span>Inspired by the Himalayas</span><a href="#index" onClick={goToWork}>Scroll to explore <span aria-hidden="true">↓</span></a><button type="button" onClick={() => setPaused(!paused)} aria-pressed={paused || reduced} disabled={reduced}>{paused || reduced ? "Motion off" : "Motion on"}<span aria-hidden="true">{paused || reduced ? " ◦" : " ⏸"}</span></button></div>
      </div>
    </section>
    <div className={styles.content}>{children}</div>
  </div>;
}
