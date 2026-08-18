/* Harvest Trend · รู้ทันราคา — live/simulated data badge (polls /api/prices) */
import { useEffect, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { T } from '@/lib/i18n';
import { LiveData } from '@/lib/live';

interface LiveBadgeProps {
  /** crop + province being viewed — badge reflects THIS combo's live status,
      not just whether the last global fetch succeeded (that lied for
      combos with no live-data coverage, e.g. mangosteen/tilapia/onion). */
  crop: string;
  prov: string;
}

export function LiveBadge({ crop, prov }: LiveBadgeProps) {
  const { lang } = useApp();
  const t = T[lang];
  const [, force] = useState(0);

  useEffect(() => {
    const fn = () => force(x => x + 1);
    LiveData.onUpdate(fn);
    return () => {
      /* noop — singleton keeps the callback; page unmounts are rare */
    };
  }, []);

  const entry = LiveData.get(crop, prov);
  const live = LiveData.ok && !!entry && entry.price > 0;
  /* API is up but this crop+province has no official price yet (NABC/BOT/OAE
     don't cover it) — the card shows the seasonal model estimate. Distinguish
     this from a real network/API outage so we never claim "cannot connect"
     when the price service is fine. */
  const model = LiveData.ok && !live;
  const fileMode = typeof location !== 'undefined' && location.protocol === 'file:';
  let title: string, meta: string;
  if (live) {
    title = t.lbLiveTitle;
    meta = t.lbLiveMeta.replace('{t}', new Date().toTimeString().slice(0, 8));
  } else if (model) {
    title = t.lbModelTitle;
    meta = t.lbModelMeta;
  } else if (fileMode) {
    title = t.lbFileTitle;
    meta = t.lbFileMeta;
  } else {
    title = t.lbOffTitle;
    meta = t.lbOffMeta;
  }

  return (
    <div className="flex flex-col items-center">
      <div
        role="status"
        aria-live="polite"
        className={`mt-3 flex w-fit max-w-full items-center gap-2 rounded-full border px-3.5 py-1.5 text-[0.75rem] ${
          live
            ? 'border-leaf/40 bg-leaf-tint text-forest'
            : model
              ? 'border-gold/40 bg-gold-soft text-gold'
              : fileMode
                ? 'border-line bg-paper text-moss'
                : 'border-clay/40 bg-clay-soft text-clay'
        }`}
      >
        <span className={`size-2 flex-none rounded-full ${live ? 'bg-leaf' : model ? 'bg-gold' : fileMode ? 'bg-moss/50' : 'bg-clay'}`} aria-hidden="true" />
        <span className="font-semibold">{title}</span>
        <span className="opacity-75">{meta}</span>
      </div>
      <p className="mt-1.5 max-w-md text-center text-[0.6875rem] leading-snug text-moss/70">{t.freshWarn}</p>
    </div>
  );
}
