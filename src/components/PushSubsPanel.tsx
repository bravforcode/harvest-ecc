/* Harvest Trend · รู้ทันราคา — my push subscriptions panel (per-user RLS).
   Lists the CURRENT user's push_subs rows read directly through the
   per-user RLS policy (auth.uid() = user_id) — no service-role on the
   client. Lets the user edit each subscription's threshold and delete
   subscriptions they no longer want. Degrades to nothing when Supabase
   isn't configured (isSupabaseReady false), matching the rest of the app. */
import { useCallback, useEffect, useState } from 'react';
import { Bell, Save, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cropById, provById } from '@/lib/data';
import { useApp } from '@/lib/app-context';
import { T } from '@/lib/i18n';
import {
  isSupabaseReady,
  ensureAnonSession,
  getMyPushSubs,
  setMyPushThreshold,
  setMyPushInterval,
  removeMyPushSub,
  type PushSub
} from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export function PushSubsPanel() {
  const { lang, toast } = useApp();
  const t = T[lang];
  const [subs, setSubs] = useState<PushSub[] | null>(null); // null = loading
  const [sessionOk, setSessionOk] = useState<boolean | null>(null); // null = unknown
  const [queryErr, setQueryErr] = useState(false); // schema/network failure, not "no subs"
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null); // endpoint being edited

  const load = useCallback(async () => {
    /* surface the anon-sign-in prerequisite honestly: if Supabase is
       configured but we can't get a session (anonymous sign-in disabled in
       the dashboard), the panel shows WHY it's empty instead of implying
       the user has no subscriptions. */
    const uid = await ensureAnonSession();
    setSessionOk(!!uid);
    setQueryErr(false);
    if (!uid) { setSubs([]); return; }
    const list = await getMyPushSubs();
    if (list === null) { setQueryErr(true); setSubs([]); return; }
    setSubs(list);
  }, []);

  useEffect(() => {
    if (!isSupabaseReady) return;
    void load();
  }, [load]);

  if (!isSupabaseReady) return null; // feature disabled at build time

  const save = async (sub: PushSub) => {
    /* a sub registered without a threshold has no crop/province context —
       saving one would write empty strings the cron can never match */
    if (!sub.crop || !sub.province) { toast(t.pushSubsNoCtx, 'err'); return; }
    const raw = drafts[sub.endpoint] ?? '';
    const price = Number(raw);
    if (!raw || !Number.isFinite(price) || price <= 0) {
      toast(t.pushSubsBadPrice, 'err');
      return;
    }
    setBusy(sub.endpoint);
    const ok = await setMyPushThreshold(sub.endpoint, sub.crop, sub.province, price);
    setBusy(null);
    if (!ok) { toast(t.pushSubsFail, 'err'); return; }
    toast(t.pushSubsSaved);
    void load();
  };

  const setFreq = async (sub: PushSub, interval: 'daily' | 'weekly') => {
    setBusy(sub.endpoint);
    const ok = await setMyPushInterval(sub.endpoint, interval);
    setBusy(null);
    if (!ok) { toast(t.pushSubsFail, 'err'); return; }
    toast(t.pushSubsFreqSaved);
    void load();
  };

  const remove = async (sub: PushSub) => {
    setBusy(sub.endpoint);
    const ok = await removeMyPushSub(sub.endpoint);
    setBusy(null);
    if (!ok) { toast(t.pushSubsFail, 'err'); return; }
    setDrafts((d) => { const n = { ...d }; delete n[sub.endpoint]; return n; });
    toast(t.pushSubsDeleted);
    void load();
  };

  const name = (id: string | null, lookup: (x: string) => { th: string; en: string } | undefined) =>
    id ? (lookup(id)?.[lang] ?? id) : '—';

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.pushSubsTitle}</CardTitle>
        <CardDescription>{t.pushSubsSub}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {sessionOk === false ? (
          <p className="rounded-xl bg-ground px-4 py-6 text-center text-[0.8438rem] text-moss">{t.pushSubsNoSession}</p>
        ) : queryErr ? (
          <p className="rounded-xl bg-ground px-4 py-6 text-center text-[0.8438rem] text-moss">{t.pushSubsLoadErr}</p>
        ) : subs === null ? (
          <p className="rounded-xl bg-ground px-4 py-6 text-center text-[0.8438rem] text-moss">{t.pushSubsLoading}</p>
        ) : subs.length === 0 ? (
          <div className="rounded-xl bg-ground px-4 py-6 text-center">
            <p className="text-[0.8438rem] text-moss">{t.pushSubsEmpty}</p>
            <Link to="/line" className="mt-3 inline-block">
              <Button variant="gold">{t.pushSubsEnable}</Button>
            </Link>
          </div>
        ) : (
          subs.map((sub) => {
            const cropName = name(sub.crop, cropById);
            const provName = name(sub.province, provById);
            return (
              <div
                key={sub.endpoint}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-paper p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[0.9375rem] font-bold leading-tight">
                    <Bell className="mr-1 inline size-4 text-gold" aria-hidden="true" />
                    {provName} · {cropName}
                  </p>
                  <p className="text-[0.7813rem] text-moss">
                    {sub.threshold_price != null ? `${t.pushSubsThr} ≥ ${sub.threshold_price} บาท` : t.pushSubsNoThr}
                  </p>
                  <p className="text-[0.7188rem] text-moss/70">
                    {sub.last_sent_at
                      ? t.pushSubsLastSent.replace(
                          '{t}',
                          new Date(sub.last_sent_at).toLocaleString(lang === 'th' ? 'th-TH' : 'en-GB', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })
                        )
                      : t.pushSubsNeverSent}
                  </p>
                  {sub.crop && sub.province ? (
                    <label className="mt-1 flex items-center gap-1.5 text-[0.7188rem] text-moss/70">
                      <span>{t.pushSubsFreq}</span>
                      <select
                        value={sub.re_alert_interval === 'weekly' ? 'weekly' : 'daily'}
                        onChange={(e) => setFreq(sub, e.target.value === 'weekly' ? 'weekly' : 'daily')}
                        disabled={busy === sub.endpoint}
                        aria-label={t.pushSubsFreqAria}
                        className="cursor-pointer rounded-lg border border-line bg-paper px-1.5 py-0.5 text-[0.7188rem] font-semibold text-ink"
                      >
                        <option value="daily">{t.pushSubsFreqDaily}</option>
                        <option value="weekly">{t.pushSubsFreqWeekly}</option>
                      </select>
                    </label>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  {sub.crop && sub.province ? (
                    <>
                      <Input
                        type="number"
                        min="1"
                        step="0.5"
                        inputMode="decimal"
                        aria-label={t.pushSubsThrAria}
                        placeholder={t.pushSubsThrPh}
                        value={drafts[sub.endpoint] ?? ''}
                        onChange={(e) => setDrafts((d) => ({ ...d, [sub.endpoint]: e.target.value }))}
                        className="w-28"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => save(sub)}
                        disabled={busy === sub.endpoint}
                        aria-label={t.pushSubsSaveAria}
                      >
                        <Save className="size-4" aria-hidden="true" />
                        <span className="sr-only">{t.pushSubsSave}</span>
                      </Button>
                    </>
                  ) : (
                    /* subscription registered without a threshold — can't set
                       one here (no crop/province context); delete only */
                    <span className="text-[0.75rem] text-moss/80">{t.pushSubsNoCtx}</span>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => remove(sub)}
                    disabled={busy === sub.endpoint}
                    aria-label={t.del}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    <span className="sr-only">{t.del}</span>
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
