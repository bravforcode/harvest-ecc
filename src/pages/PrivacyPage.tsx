import { useApp } from '@/lib/app-context';
import { T } from '@/lib/i18n';
import { Card, CardContent } from '@/components/ui/card';

export function PrivacyPage() {
  const { lang } = useApp();
  const t = T[lang];

  return (
    <div className="space-y-6 py-6">
      <section>
        <h1 className="font-display text-2xl font-extrabold">{t.privacyTitle}</h1>
        <p className="mt-1 text-[0.8125rem] text-moss/70">{t.privacyUpdated}</p>
      </section>

      <Card>
        <CardContent className="space-y-4 p-5 text-[0.9063rem] leading-relaxed">
          <p>{t.privacyIntro}</p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <h2 className="font-display text-base font-bold">{t.privacyCollectTitle}</h2>
          <ul className="mt-2 space-y-2 text-[0.8438rem] leading-relaxed text-moss">
            <li>{t.privacyCollectLine}</li>
            <li>{t.privacyCollectPush}</li>
            <li>{t.privacyCollectReport}</li>
            <li>{t.privacyCollectLocal}</li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <h2 className="font-display text-base font-bold">{t.privacyStorageTitle}</h2>
          <p className="mt-2 text-[0.8438rem] leading-relaxed text-moss">{t.privacyStorageBody}</p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <h2 className="font-display text-base font-bold">{t.privacyRetentionTitle}</h2>
          <p className="mt-2 text-[0.8438rem] leading-relaxed text-moss">{t.privacyRetentionBody}</p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <h2 className="font-display text-base font-bold">{t.privacyRightsTitle}</h2>
          <p className="mt-2 text-[0.8438rem] leading-relaxed text-moss">{t.privacyRightsBody}</p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <h2 className="font-display text-base font-bold">{t.privacyThirdPartyTitle}</h2>
          <p className="mt-2 text-[0.8438rem] leading-relaxed text-moss">{t.privacyThirdPartyBody}</p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <h2 className="font-display text-base font-bold">{t.privacyContactTitle}</h2>
          <p className="mt-2 text-[0.8438rem] leading-relaxed text-moss">{t.privacyContactBody}</p>
        </CardContent>
      </Card>
    </div>
  );
}
