'use client';

import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { prefersReducedMotion } from '@/lib/browser';

// Keep the counter on screen long enough to read, even when everything is cached.
const MIN_SHOW = 1.3;
// Shortest run from wherever the counter is to 100 once the scene is ready.
const MIN_FINISH = 0.45;

/*
 * The counter is three columns of digits moved with `transform`, so the browser animates them on the
 * compositor. Building the 3D scene blocks the main thread for a few hundred milliseconds; a JS-driven
 * counter froze and then jumped during that, this one keeps ticking.
 */

// While the scene builds: ease out to 90 over 2.6s, then keep creeping towards 99 so it never looks stuck.
const CREEP_END = 14;
function creep(t: number) {
  if (t <= 2.6) return 90 * (1 - (1 - t / 2.6) ** 2);
  return 90 + 9 * (1 - Math.exp(-(t - 2.6) / 6));
}
function creepSpeed(t: number) {
  if (t <= 2.6) return (2 * 90 * (1 - t / 2.6)) / 2.6;
  return (9 / 6) * Math.exp(-(t - 2.6) / 6);
}

type Column = 'hundreds' | 'tens' | 'ones';
const COLUMNS: Column[] = ['hundreds', 'tens', 'ones'];
const DIGITS: Record<Column, number> = { hundreds: 2, tens: 10, ones: 10 };
const digitOf = (col: Column, n: number) =>
  col === 'hundreds' ? Math.floor(n / 100) : col === 'tens' ? Math.floor(n / 10) % 10 : n % 10;
const shift = (col: Column, d: number) => `translateY(${(-d * 100) / DIGITS[col]}%)`;

/** Each column's digit over time, as [offset 0..1, digit] steps, for a curve sampled over `duration`. */
function steps(curve: (t: number) => number, duration: number) {
  const out: Record<Column, [number, number][]> = { hundreds: [], tens: [], ones: [] };
  const push = (col: Column, offset: number, d: number) => {
    const list = out[col];
    if (list.length && list[list.length - 1][1] === d) return;
    list.push([offset, d]);
  };
  const samples = Math.ceil(duration * 1000);
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * duration;
    const n = Math.min(100, Math.floor(curve(t) + 1e-6));
    COLUMNS.forEach((col) => push(col, i / samples, digitOf(col, n)));
  }
  return out;
}

// The creep runs as a CSS animation so it starts with the first paint, before React has hydrated.
const CREEP_CSS = (() => {
  const s = steps(creep, CREEP_END);
  return COLUMNS.map((col) => {
    const frames = s[col].map(([o, d]) => `${(o * 100).toFixed(3)}%{transform:${shift(col, d)}}`).join('');
    return `@keyframes loader-${col}{${frames}100%{transform:${shift(col, s[col][s[col].length - 1][1])}}}`;
  }).join('');
})();

interface Props {
  /** True once the 3D scene has drawn its first frame. */
  ready: boolean;
  /** Called as the curtain starts to lift, so the page intro can begin underneath. */
  onReveal: () => void;
}

/**
 * Full-screen counter shown before the page. It creeps towards 90 on its own while the scene is
 * being built, and only completes to 100 once the scene is really ready.
 */
export default function Loader({ ready, onReveal }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  const strips = useRef<Partial<Record<Column, HTMLSpanElement | null>>>({});

  useEffect(() => {
    document.documentElement.classList.add('is-loading');
  }, []);

  useEffect(() => {
    if (!ready || !root.current) return;
    const el = root.current;
    const ones = strips.current.ones;
    const css = ones?.getAnimations()[0];
    // Where the creep is now, in seconds since it started.
    const t = Math.min(CREEP_END, Number(css?.currentTime ?? CREEP_END * 1000) / 1000);
    const v0 = creep(t);
    const speed = creepSpeed(t);
    const dur = Math.max(MIN_FINISH, MIN_SHOW - t);

    // Hermite curve from the current value and speed to 100 at rest, so the count never lurches.
    const finish = (s: number) => {
      const u = Math.min(1, s / dur);
      const h00 = 2 * u ** 3 - 3 * u ** 2 + 1;
      const h10 = u ** 3 - 2 * u ** 2 + u;
      const h01 = -2 * u ** 3 + 3 * u ** 2;
      return Math.max(v0, h00 * v0 + h10 * dur * speed + h01 * 100);
    };
    const s = steps(finish, dur);
    const anims = COLUMNS.map((col) => {
      const strip = strips.current[col];
      if (!strip) return null;
      strip.style.animation = 'none';
      return strip.animate(
        s[col].map(([offset, d]) => ({ offset, transform: shift(col, d), easing: 'step-end' })),
        { duration: dur * 1000, fill: 'forwards' },
      );
    });

    const done = () => {
      el.style.display = 'none';
      document.documentElement.classList.remove('is-loading');
    };
    const tl = gsap.timeline({ paused: true, onComplete: done });
    if (prefersReducedMotion()) {
      tl.add(onReveal).to(el, { autoAlpha: 0, duration: 0.3 });
    } else {
      tl.to(num.current, { yPercent: -60, autoAlpha: 0, duration: 0.55, ease: 'power3.in', delay: 0.15 })
        .add(onReveal, '-=0.1')
        .to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.9, ease: 'expo.inOut' }, '<');
    }

    let alive = true;
    const last = anims[anims.length - 1];
    const play = () => {
      if (alive) tl.play();
    };
    if (last) last.finished.then(play, () => {});
    else play();
    return () => {
      alive = false;
      anims.forEach((a) => a?.cancel());
      tl.kill();
    };
  }, [ready, onReveal]);

  return (
    <div ref={root} className="loader" role="progressbar" aria-label="Loading Ventis-75" aria-busy={!ready}>
      <style dangerouslySetInnerHTML={{ __html: CREEP_CSS }} />
      <span className="loader-num" ref={num} aria-hidden>
        {COLUMNS.map((col) => (
          <span className="loader-col" key={col}>
            <span
              className="loader-strip"
              ref={(n) => {
                strips.current[col] = n;
              }}
              style={{ animationName: `loader-${col}` }}
            >
              {Array.from({ length: DIGITS[col] }, (_, d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </div>
  );
}
