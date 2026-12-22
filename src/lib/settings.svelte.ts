// User settings, kept in localStorage.
import type { Script } from './lyrics/chinese.ts';
import { PROVIDERS, type ProviderInfo } from './lyrics/providers.ts';

const KEY = 'verse.settings';
/** Version of the lyric selection rules: lyrics cached under older ones are looked up again, except pinned ones. */
const SELECTION = 2;

export type Timing = 'word' | 'line';

export interface SettingsData {
  /** Provider ids, highest priority first. */
  order: string[];
  disabled: string[];
  /** Per-provider values of their `settings` fields. */
  config: Record<string, Record<string, string>>;
  /** Stop at the first result with at least this timing (lower timings are kept as a fallback). */
  preferred: Timing;
  /** Show translations under the lyrics when the source has them. */
  translation: boolean;
  /** While translations are shown, keep looking for lyrics that have them, as `preferred` does for timing. */
  preferTranslations: boolean;
  /** Show Chinese translations as sent, or converted to Traditional (Taiwan) or Simplified (Mainland). Display only, like `translation`. */
  chinese: 'sent' | Script;
}

/** Readers of Chinese get translations in their script unless they choose otherwise: the browser's first Chinese language decides. */
function preferredChinese(): SettingsData['chinese'] {
  if (typeof navigator === 'undefined') return 'sent';
  const zh = (navigator.languages ?? [navigator.language]).find((l) => /^zh\b/i.test(l));
  if (!zh) return 'sent';
  if (/^zh-(tw|hant)\b/i.test(zh)) return 'hant';
  if (/^zh-(cn|sg|hans)\b/i.test(zh)) return 'hans';
  return 'sent';
}

/** The saved choice, or the old on/off `traditional` setting it replaced. */
function savedChinese(saved: Partial<SettingsData> & { traditional?: boolean }): SettingsData['chinese'] | undefined {
  if (saved.chinese === 'sent' || saved.chinese === 'hant' || saved.chinese === 'hans') return saved.chinese;
  if (typeof saved.traditional === 'boolean') return saved.traditional ? 'hant' : 'sent';
}

function defaults(): SettingsData {
  return {
    order: PROVIDERS.map((p) => p.id),
    disabled: PROVIDERS.filter((p) => p.defaultDisabled).map((p) => p.id),
    config: {},
    preferred: 'word',
    translation: true,
    preferTranslations: false,
    chinese: preferredChinese(),
  };
}

function load(): SettingsData {
  const d = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (Partial<SettingsData> & { traditional?: boolean }) | null;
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
      preferTranslations: saved.preferTranslations ?? d.preferTranslations,
      chinese: savedChinese(saved) ?? d.chinese,
    };
  } catch {
    return d;
  }
}

class Settings {
  data = $state<SettingsData>(load());

  save() {
    // `traditional` is kept for builds from before `chinese` (an open tab, or a cached
    // service worker), so they still show 繁體中文 or As Sent as chosen. This build reads `chinese` first.
    localStorage.setItem(KEY, JSON.stringify({ ...this.data, traditional: this.data.chinese === 'hant' }));
  }

  /** Enabled providers in priority order. */
  get providers(): ProviderInfo[] {
    return this.data.order.map((id) => PROVIDERS.find((p) => p.id === id)!).filter((p) => p && !this.data.disabled.includes(p.id));
  }

  /** Whether lyric selection should prefer translated lyrics: only while translations are shown. */
  get wantsTranslations(): boolean {
    return this.data.translation && this.data.preferTranslations;
  }

  /** A string that changes whenever lyric selection would, for cache keys. Raise `SELECTION` when the rules in resolve.ts change. */
  get signature(): string {
    return JSON.stringify([SELECTION, this.providers.map((p) => p.id), this.data.preferred, ...(this.wantsTranslations ? ['translations'] : [])]);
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
