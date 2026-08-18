/* Harvest Trend · รู้ทันราคา — real weather for the 4th signal (TMD via /api/weather).
   VerdictCard calls WeatherLive.start(provId) on every province change (it sets
   the current province + refreshes immediately, and keeps a 10-min interval that
   re-targets the latest province). The engine (src/lib/engine.ts signalsFor)
   falls back to the simulated wx rng whenever this has no data yet — so verdicts
   are always deterministic offline. */

export type WxState = 'wet' | 'normal' | 'dry';

export interface WeatherInfo {
  wxSt: WxState;
  rainPct: number;
  descTh: string;
  tempMax: number | null;
  tempMin: number | null;
  date: string;
  updated: string | null;
}

class WeatherLiveImpl {
  private map: Record<string, WeatherInfo> = {};
  private _fns: Array<() => void> = [];
  private currentProv: string | null = null;
  private _interval: number | null = null;

  /** Subscribe to updates. Returns an unsubscribe fn (used by components so
   *  the listener dies with the card instead of leaking per render). */
  onUpdate(fn: () => void): () => void {
    this._fns.push(fn);
    return () => {
      const i = this._fns.indexOf(fn);
      if (i >= 0) this._fns.splice(i, 1);
    };
  }

  get(provId: string): WeatherInfo | null {
    return this.map[provId] || null;
  }

  async refresh(provId: string): Promise<void> {
    try {
      const res = await fetch(`api/weather?prov=${encodeURIComponent(provId)}`, { cache: 'no-store' });
      if (!res.ok) return; // 404 (unknown prov) / 502 (TMD down) → keep simulated
      const d = await res.json();
      if (!d || d.ok !== true) return;
      const info: WeatherInfo = {
        wxSt: d.wxSt === 'wet' || d.wxSt === 'dry' ? d.wxSt : 'normal',
        rainPct: typeof d.rainPct === 'number' ? d.rainPct : 0,
        descTh: String(d.descTh || ''),
        tempMax: typeof d.tempMax === 'number' ? d.tempMax : null,
        tempMin: typeof d.tempMin === 'number' ? d.tempMin : null,
        date: String(d.date || ''),
        updated: typeof d.updated === 'string' ? d.updated : null
      };
      this.map[provId] = info;
      this._fns.forEach(f => { try { f(); } catch { /* noop */ } });
    } catch { /* offline — keep simulated */ }
  }

  /* Set the active province + refresh it now. Safe to call repeatedly on every
     province change (re-targets). The 10-min interval ticks the LATEST
     province, so switching crops/provinces always shows the right forecast. */
  start(provId: string): void {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    this.currentProv = provId;
    void this.refresh(provId);
    if (this._interval !== null) return;
    this._interval = window.setInterval(() => {
      if (!document.hidden && this.currentProv) void this.refresh(this.currentProv);
    }, 10 * 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.currentProv) void this.refresh(this.currentProv);
    });
  }
}

export const WeatherLive = new WeatherLiveImpl();
