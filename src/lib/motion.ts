// Spring motion in the way UIKit and SwiftUI describe it: a perceptual
// `duration` and a `bounce` (0 = no overshoot, 0.3 = a little), turned into
//   - an easing function for Svelte transitions and the Web Animations API, and
//   - a CSS `linear()` easing for plain CSS transitions,
// both normalised over the time the spring takes to settle.

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Spring {
  /** Easing over [0, 1] of `ms`. May overshoot 1. */
  ease: (t: number) => number;
  /** Real time until the spring has settled, in ms. */
  ms: number;
  /** The same curve as a CSS `linear()` function. */
  css: string;
}

/** A spring with SwiftUI's parameters (mass 1). */
export function spring(duration = 0.5, bounce = 0): Spring {
  const omega = (2 * Math.PI) / duration; // natural frequency
  const zeta = 1 - Math.max(-0.99, Math.min(0.99, bounce)); // damping ratio
  const x = (t: number): number => {
    if (zeta < 1) {
      const wd = omega * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
    }
    return 1 - Math.exp(-omega * t) * (1 + omega * t); // critically damped
  };
  // Settled when it stays within 0.1 % of the target.
  let end = duration;
  for (let t = 0, last = 0; t < duration * 6; t += 1 / 120) {
    if (Math.abs(1 - x(t)) > 0.001) last = t;
    end = last + 1 / 120;
  }
  const ease = (t: number) => (t >= 1 ? 1 : x(t * end));
  const steps = 40;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) pts.push(String(Math.round(ease(i / steps) * 10000) / 10000));
  return { ease, ms: Math.round(end * 1000), css: `linear(${pts.join(', ')})` };
}

/** The app's springs. */
export const springs = {
  /** Default UI motion: quick, no overshoot (UIKit's `.smooth`). */
  smooth: spring(0.42, 0),
  /** Things that pop: menus, buttons released, the artwork growing back (`.snappy`/`.bouncy`). */
  bouncy: spring(0.5, 0.28),
  /** Larger moves. */
  sheet: spring(0.5, 0.06),
};

/** Puts the springs on :root as `--spring-*` (easing) and `--spring-*-ms` (duration). */
export function installSpringVars(root: HTMLElement = document.documentElement) {
  for (const [name, s] of Object.entries(springs)) {
    root.style.setProperty(`--spring-${name}`, s.css);
    root.style.setProperty(`--spring-${name}-ms`, `${s.ms}ms`);
  }
}

// ── Svelte transitions ─────────────────────────────────────────────────────

interface TransitionConfig {
  duration: number;
  delay?: number;
  easing?: (t: number) => number;
  css: (t: number, u: number) => string;
}

const easeIn = (t: number) => t * t * t;

/** Content arriving: a short fade up. */
export function rise(_: Element, { delay = 0, y = 10 }: { delay?: number; y?: number } = {}): TransitionConfig {
  if (reducedMotion()) return { duration: 150, delay, css: (t) => `opacity: ${t}` };
  const s = springs.smooth;
  return { duration: s.ms, delay, easing: s.ease, css: (t) => `opacity: ${Math.min(1, t * 1.6)}; transform: translateY(${(1 - t) * y}px)` };
}

/** Plain fade, for scrims. */
export function fade(_: Element, { duration = 220 }: { duration?: number } = {}): TransitionConfig {
  return { duration, css: (t) => `opacity: ${t}` };
}

/** A panel taking the lyrics' place: it rises into focus out of a slight blur. */
export function panelIn(_: Element, { delay = 0 }: { delay?: number } = {}): TransitionConfig {
  if (reducedMotion()) return { duration: 150, delay, css: (t) => `opacity: ${t}` };
  const s = springs.smooth;
  return {
    duration: s.ms,
    delay,
    easing: s.ease,
    css: (t) =>
      `opacity: ${Math.min(1, t * 1.4)}; transform: translateY(${(1 - t) * 28}px) scale(${0.98 + 0.02 * t}); filter: blur(${(1 - t) * 8}px)`,
  };
}

/** …and leaves by sinking back out of focus. */
export function panelOut(_: Element): TransitionConfig {
  if (reducedMotion()) return { duration: 120, css: (t) => `opacity: ${t}` };
  return {
    duration: 220,
    easing: easeIn,
    css: (t) => `opacity: ${t}; transform: scale(${0.96 + 0.04 * t}); filter: blur(${(1 - t) * 8}px)`,
  };
}
