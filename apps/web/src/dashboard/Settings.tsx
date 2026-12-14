import { useEffect, useId, useState } from 'react';
import LanguageSelector from '../i18n/LanguageSelector';
import type { Language } from '../i18n/languages';
import { useI18n } from '../i18n/useI18n';

interface UsageWindow {
  readonly usedSeconds: number;
}

type Usage =
  | { readonly daily: UsageWindow; readonly monthly: UsageWindow }
  | 'loading'
  | 'signed-out'
  | 'unavailable';

const COPY: Record<
  Language,
  {
    language: string;
    minutes: string;
    day: (used: string) => string;
    month: (used: string) => string;
    planLimits: string;
    checking: string;
    unavailable: string;
    signIn: string;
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
    day: (used) => `Used today: ${used}`,
    month: (used) => `Used in the last 31 days: ${used}`,
    planLimits: "Anam's plan sets the limits.",
    checking: 'Checking usage…',
    unavailable: 'Live minute usage is not available right now.',
    signIn: 'Sign in to see live minute usage',
    scope: 'Recorded by this app only. Your Anam account is the record of what is billed.',
    more: 'More',
    account: 'Account',
    privacy: 'Privacy and security',
    textGuide: 'Myra text guide',
  },
  es: {
    language: 'Idioma',
    minutes: 'Minutos en vivo con Myra',
    day: (used) => `Usado hoy: ${used}`,
    month: (used) => `Usado en los últimos 31 días: ${used}`,
    planLimits: 'El plan de Anam establece los límites.',
    checking: 'Consultando el uso…',
    unavailable: 'El uso de minutos en vivo no está disponible en este momento.',
    signIn: 'Inicie sesión para ver el uso de minutos en vivo',
    scope: 'Registrado solo por esta aplicación. Su cuenta de Anam es el registro de lo que se factura.',
    more: 'Más',
    account: 'Cuenta',
    privacy: 'Privacidad y seguridad',
    textGuide: 'Guía de texto de Myra',
  },
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function isWindow(value: unknown): value is UsageWindow {
  const candidate = value as UsageWindow | null;
  return Number.isSafeInteger(candidate?.usedSeconds) && (candidate?.usedSeconds ?? -1) >= 0;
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
        const body = (await response.json()) as { daily?: unknown; monthly?: unknown };
        if (!response.ok || !isWindow(body.daily) || !isWindow(body.monthly)) throw new Error('unavailable');
        if (current) setUsage({ daily: body.daily, monthly: body.monthly });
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
            <p>{copy.day(clock(usage.daily.usedSeconds))}</p>
            <p>{copy.month(clock(usage.monthly.usedSeconds))}</p>
          </>
        ) : null}
        <p className="dash-settings-note">{copy.scope}</p>
        <p className="dash-settings-note">{copy.planLimits}</p>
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
