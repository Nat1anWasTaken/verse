// User settings, kept in localStorage.
import { PROVIDERS, type ProviderInfo } from './lyrics/providers.ts';

const KEY = 'verse.settings';

export type Timing = 'word' | 'line';

export interface SettingsData {
  /** Provider ids, highest priority first. */
  order: string[];
  disabled: string[];
  /** Per-provider values of their `settings` fields. */
  config: Record<string, Record<string, string>>;
  /** Stop at the first result with at least this timing (lower timings are kept as a fallback). */
  preferred: Timing;
  /** Show translations under the lyrics when the source has them. Display only: lyrics are found the same way. */
  translation: boolean;
  /** Convert translations from Simplified to Traditional Chinese (Taiwan). Display only, like `translation`. */
  traditional: boolean;
}

/** Readers of Traditional Chinese (Taiwan) get translations converted unless they turn it off. */
const prefersTraditional = () =>
  typeof navigator !== 'undefined' && (navigator.languages ?? [navigator.language]).some((l) => /^zh-(tw|hant)\b/i.test(l));

function defaults(): SettingsData {
  return {
    order: PROVIDERS.map((p) => p.id),
    disabled: PROVIDERS.filter((p) => p.defaultDisabled).map((p) => p.id),
    config: {},
    preferred: 'word',
    translation: true,
    traditional: prefersTraditional(),
  };
}

function load(): SettingsData {
  const d = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SettingsData> | null;
    if (!saved) return d;
    const known = new Set(d.order);
    // Keep the saved order, drop removed providers, append new ones.
    const order = (saved.order ?? []).filter((id) => known.has(id));
    for (const id of d.order) if (!order.includes(id)) order.push(id);
    return {
      order,
      disabled: saved.disabled ?? d.disabled,
      config: saved.config ?? {},
      preferred: saved.preferred ?? d.preferred,
      translation: saved.translation ?? d.translation,
      traditional: saved.traditional ?? d.traditional,
    };
  } catch {
    return d;
  }
}

class Settings {
  data = $state<SettingsData>(load());

  save() {
    localStorage.setItem(KEY, JSON.stringify(this.data));
  }

  /** Enabled providers in priority order. */
  get providers(): ProviderInfo[] {
    return this.data.order.map((id) => PROVIDERS.find((p) => p.id === id)!).filter((p) => p && !this.data.disabled.includes(p.id));
  }

  /** A string that changes whenever lyric selection would, for cache keys. */
  get signature(): string {
    return JSON.stringify([this.providers.map((p) => p.id), this.data.preferred]);
  }

  configOf(id: string): Record<string, string> {
    return this.data.config[id] ?? {};
  }

  setConfig(id: string, key: string, value: string) {
    this.data.config[id] = { ...this.configOf(id), [key]: value };
    this.save();
  }

  toggle(id: string) {
    const d = this.data.disabled;
    this.data.disabled = d.includes(id) ? d.filter((x) => x !== id) : [...d, id];
    this.save();
  }

  move(id: string, by: number) {
    const o = [...this.data.order];
    const i = o.indexOf(id);
    const j = Math.max(0, Math.min(o.length - 1, i + by));
    o.splice(i, 1);
    o.splice(j, 0, id);
    this.data.order = o;
    this.save();
  }

  reset() {
    this.data = defaults();
    this.save();
  }
}

export const settings = new Settings();
