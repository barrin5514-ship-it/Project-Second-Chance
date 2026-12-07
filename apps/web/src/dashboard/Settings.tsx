import { useEffect, useId, useState } from 'react';
import LanguageSelector from '../i18n/LanguageSelector';
import type { Language } from '../i18n/languages';
import { useI18n } from '../i18n/useI18n';

interface Window {
  readonly usedSeconds: number;
  readonly limitSeconds: number;
}

type Usage =
  | { readonly daily: Window; readonly monthly: Window; readonly sessionCap: number | null }
  | 'loading'
  | 'signed-out'
  | 'unavailable';

const COPY: Record<
  Language,
  {
    language: string;
    minutes: string;
    day: (used: string, limit: string) => string;
    month: (used: string, limit: string) => string;
    checking: string;
    unavailable: string;
    signIn: string;
    counted: (cap: string) => string;
    scope: string;
    more: string;
    account: string;
    privacy: string;
    textGuide: string;
  }
> = {
  en: {
    language: 'Language',
    minutes: 'Live Myra minutes',
    day: (used, limit) => `Last 24 hours: ${used} of ${limit}`,
    month: (used, limit) => `Last 31 days: ${used} of ${limit}`,
    checking: 'Checking usage…',
    unavailable: 'Live minute usage is not available right now.',
    signIn: 'Sign in to see live minute usage',
    counted: (cap) => `Each conversation you start counts as ${cap}, even if you end it sooner.`,
    scope:
      'This counts only calls started from this app, and these limits are provisional. Your Anam account is the record of what is billed.',
    more: 'More',
    account: 'Account',
    privacy: 'Privacy and security',
    textGuide: 'Myra text guide',
  },
  es: {
    language: 'Idioma',
    minutes: 'Minutos en vivo con Myra',
    day: (used, limit) => `Últimas 24 horas: ${used} de ${limit}`,
    month: (used, limit) => `Últimos 31 días: ${used} de ${limit}`,
    checking: 'Consultando el uso…',
    unavailable: 'El uso de minutos en vivo no está disponible en este momento.',
    signIn: 'Inicie sesión para ver el uso de minutos en vivo',
    counted: (cap) => `Cada conversación que inicia cuenta como ${cap}, aunque la termine antes.`,
    scope:
      'Solo cuenta las llamadas iniciadas desde esta aplicación, y estos límites son provisionales. Su cuenta de Anam es el registro de lo que se factura.',
    more: 'Más',
    account: 'Cuenta',
    privacy: 'Privacidad y seguridad',
    textGuide: 'Guía de texto de Myra',
  },
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function isWindow(value: unknown): value is Window {
  const candidate = value as Window | null;
  return Number.isSafeInteger(candidate?.usedSeconds) && Number.isSafeInteger(candidate?.limitSeconds);
}

/** Read only when this page is open; nothing here contacts the avatar service. */
function useLiveUsage(): Usage {
  const [usage, setUsage] = useState<Usage>('loading');
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const response = await fetch('/api/anam/usage', { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
        if (response.status === 401) {
          if (current) setUsage('signed-out');
          return;
        }
        const body = (await response.json()) as { daily?: unknown; monthly?: unknown; sessionCapSeconds?: unknown };
        if (!response.ok || !isWindow(body.daily) || !isWindow(body.monthly)) throw new Error('unavailable');
        const sessionCap = Number.isSafeInteger(body.sessionCapSeconds) ? (body.sessionCapSeconds as number) : null;
        if (current) setUsage({ daily: body.daily, monthly: body.monthly, sessionCap });
      } catch {
        if (current) setUsage('unavailable');
      }
    })();
    return () => {
      current = false;
    };
  }, []);
  return usage;
}

export default function Settings(): JSX.Element {
  const { lang } = useI18n();
  const copy = COPY[lang];
  const usage = useLiveUsage();
  const languageId = useId();
  const minutesId = useId();
  const moreId = useId();
  return (
    <div className="dash-settings" lang={lang}>
      <section className="dash-card" aria-labelledby={languageId}>
        <h2 id={languageId}>{copy.language}</h2>
        <LanguageSelector />
      </section>
      <section className="dash-card" aria-labelledby={minutesId}>
        <h2 id={minutesId}>{copy.minutes}</h2>
        {usage === 'loading' ? <p role="status">{copy.checking}</p> : null}
        {usage === 'unavailable' ? <p role="status">{copy.unavailable}</p> : null}
        {usage === 'signed-out' ? (
          <p>
            <a href="/account">{copy.signIn}</a>
          </p>
        ) : null}
        {typeof usage === 'object' ? (
          <>
            <p>{copy.day(clock(usage.daily.usedSeconds), clock(usage.daily.limitSeconds))}</p>
            <p>{copy.month(clock(usage.monthly.usedSeconds), clock(usage.monthly.limitSeconds))}</p>
            {usage.sessionCap === null ? null : <p>{copy.counted(clock(usage.sessionCap))}</p>}
          </>
        ) : null}
        <p className="dash-settings-note">{copy.scope}</p>
      </section>
      <section className="dash-card" aria-labelledby={moreId}>
        <h2 id={moreId}>{copy.more}</h2>
        <ul>
          <li>
            <a href="/account">{copy.account}</a>
          </li>
          <li>
            <a href="/dashboard/privacy">{copy.privacy}</a>
          </li>
          <li>
            <a href="/dashboard/assistant">{copy.textGuide}</a>
          </li>
        </ul>
      </section>
    </div>
  );
}
