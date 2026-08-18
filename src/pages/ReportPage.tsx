/* Harvest Trend · รู้ทันราคา — report the price you actually got (local, synced to Supabase when configured) */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CloudUpload, Trash2 } from 'lucide-react';
import { cropById, provById } from '@/lib/data';
import { CUR_WEEK, fmtVal, priceAt } from '@/lib/engine';
import { isSupabaseReady } from '@/lib/supabase';
import { trackEvent } from '@/lib/analytics';
import { useApp } from '@/lib/app-context';
import { T } from '@/lib/i18n';
import { getReports, setReports, type ReportItem } from '@/lib/storage';
import { enqueueReport, flushOutbox, pendingOutbox, registerOutboxSync } from '@/lib/outbox';
import { ProvincePicker } from '@/components/ProvincePicker';
import { CropChips } from '@/components/CropChips';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const SHOW = 5;

export function ReportPage() {
  const { lang, prov, crop, toast } = useApp();
  const t = T[lang];
  const [rProv, setRProv] = useState(prov);
  const [rCrop, setRCrop] = useState(crop);
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [reps, setReps] = useState(getReports());
  const [showAll, setShowAll] = useState(false);
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(false);
  /* PDPA consent: only required when the report actually leaves this device
     (Supabase configured). Local-only submissions need no consent. */
  const [consent, setConsent] = useState(false);

  /* offline outbox: refresh the pending badge + let Background Sync / the
     online event / manual retry flush the queue */
  const refreshPending = useCallback(() => {
    void pendingOutbox().then(list => setPending(list.length));
  }, []);

  useEffect(() => {
    refreshPending();
    const off = registerOutboxSync();
    const onMsg = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === 'rtp-outbox-flush') {
        void (async () => { await flushOutbox(); refreshPending(); })();
      }
    };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => { off(); navigator.serviceWorker?.removeEventListener('message', onMsg); };
  }, [refreshPending]);

  const c = cropById(rCrop);
  const est = c ? priceAt(rCrop, rProv, CUR_WEEK) : 0;

  const submit = async () => {
    const v = parseFloat(price);
    if (!(v > 0)) { toast(t.repBad, 'err'); return; }
    if (isSupabaseReady && !consent) { toast(t.repConsentRequired, 'err'); return; }
    const item: ReportItem = {
      p: rProv, c: rCrop, price: String(v),
      date: new Date().toISOString(), note: note.trim()
    };
    const next = [item, ...getReports()];
    setReports(next);
    setReps(next);
    setPrice('');
    setNote('');
    /* consent is per-submission — reset so the next share requires a fresh opt-in */
    setConsent(false);
    if (isSupabaseReady) {
      /* offline write queue: every report is enqueued (idempotent keyed on its
         timestamp) so a rural dead-zone never silently drops a submission;
         then flush immediately when online, else it waits for the next
         Background Sync / online event / manual retry. */
      await enqueueReport({
        id: item.date, crop: rCrop, province: rProv, price: v,
        unit: c ? c.unit.th : undefined, note: note.trim()
      });
      if (!navigator.onLine) {
        toast(t.outboxQueued);
        refreshPending();
        return;
      }
      setBusy(true);
      const r = await flushOutbox();
      setBusy(false);
      refreshPending();
      /* analytics fires only when at least one report actually reached the network */
      if (r.sent > 0) trackEvent('/report', 'submit');
      toast(r.failed > 0 ? t.repSyncFail : t.repShared, r.failed > 0 ? 'err' : undefined);
    } else {
      toast(t.repSaved);
    }
  };

  const retry = async () => {
    setBusy(true);
    const r = await flushOutbox();
    setBusy(false);
    refreshPending();
    toast(r.failed > 0 ? t.repSyncFail : t.repRetried, r.failed > 0 ? 'err' : undefined);
  };

  const remove = (i: number) => {
    const next = reps.filter((_, x) => x !== i);
    setReports(next);
    setReps(next);
  };

  const visible = showAll ? reps : reps.slice(0, SHOW);

  return (
    <div className="space-y-6 py-6">
      <section>
        <h1 className="font-display text-2xl font-extrabold">{t.reportTitle}</h1>
        <p className="text-[0.8438rem] text-moss">{t.reportSub}</p>
      </section>

      {isSupabaseReady && pending > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gold/50 bg-gold-soft px-4 py-3">
          <CloudUpload className="size-5 flex-none text-gold" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-[0.8438rem] font-semibold text-ink">
            {t.outboxPending.replace('{n}', String(pending))}
          </span>
          <Button variant="gold" size="sm" onClick={retry} disabled={busy}>
            {t.outboxRetry}
          </Button>
        </div>
      )}

      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <Label className="mb-1.5 block">{t.fProv}</Label>
            <ProvincePicker value={rProv} onChange={setRProv} />
          </div>
          <div>
            <Label className="mb-1.5 block">{t.fCrop}</Label>
            <CropChips prov={rProv} value={rCrop} onChange={setRCrop} />
          </div>
          <div>
            <Label className="mb-1.5 block" htmlFor="rep-price">{t.fPrice}</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id="rep-price"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={price}
                onChange={e => setPrice(e.target.value)}
                placeholder={t.fPricePh}
                className="max-w-52"
              />
              {c && (
                <Button type="button" variant="outline" size="sm" onClick={() => setPrice(fmtVal(est, c))}>
                  {t.repQuick.replace('{p}', fmtVal(est, c))}
                </Button>
              )}
            </div>
          </div>
          <div>
            <Label className="mb-1.5 block" htmlFor="rep-note">{t.fNote}</Label>
            <Textarea id="rep-note" value={note} onChange={e => setNote(e.target.value)} placeholder={t.fNotePh} />
          </div>
          {isSupabaseReady && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-ground/60 px-3.5 py-3">
              <input
                type="checkbox"
                checked={consent}
                onChange={e => setConsent(e.target.checked)}
                className="mt-0.5 size-5 flex-none accent-[#B8860B]"
                aria-describedby="rep-consent-note"
              />
              <span id="rep-consent-note" className="text-[0.7813rem] leading-relaxed text-moss">
                {t.repConsentLabel}{' '}
                <Link to="/privacy" className="font-semibold text-sky underline decoration-sky/40 underline-offset-2 hover:text-forest">
                  {t.navPrivacy}
                </Link>
              </span>
            </label>
          )}
          <Button variant="gold" onClick={submit} disabled={(isSupabaseReady && !consent) || busy}>{t.fSubmit}</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.repListT}</CardTitle>
          <CardDescription>{t.repTip}</CardDescription>
        </CardHeader>
        <CardContent>
          {reps.length === 0 ? (
            <p className="rounded-xl bg-ground px-4 py-6 text-center text-[0.8438rem] text-moss">{t.repEmpty}</p>
          ) : (
            <>
              <ul className="space-y-2">
                {visible.map((r, i) => {
                  const p = provById(r.p), c = cropById(r.c);
                  const d = new Date(r.date);
                  return (
                    <li key={i} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-paper px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-[0.875rem] font-bold">
                          {p ? p[lang] : r.p} · {c ? c[lang] : r.c}
                        </p>
                        <p className="text-[0.75rem] text-moss">
                          {d.toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-GB')}
                          {r.note ? ' · ' + r.note : ''}
                        </p>
                      </div>
                      <span className="tabular text-lg font-extrabold text-forest">{r.price}</span>
                      <Button variant="ghost" size="sm" onClick={() => remove(i)} aria-label={t.del}>
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
              {reps.length > SHOW && (
                <Button variant="ghost" size="sm" className="mt-3" onClick={() => setShowAll(x => !x)}>
                  {showAll ? t.repCollapse : t.repShowAll.replace('{n}', String(reps.length))}
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}