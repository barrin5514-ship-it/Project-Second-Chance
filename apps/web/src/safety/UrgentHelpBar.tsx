import { useEffect, useId, useRef, useState } from 'react';
import { accountClient } from '../account/accountClient';
import { useI18n } from '../i18n/useI18n';
import { cancelBrowserSpeech } from '../voice/browserSpeech';
import type { UrgentConcern } from './detectUrgentConcern';
import { urgentResourcesFor } from './urgentResources';
import { subscribeUrgentHelp } from './urgentSignal';
import { subscribeSessionChange } from '../session/sessionSignal';
import './urgentHelp.css';

/** An unrelated public page, so the screen no longer shows this service. */
const LEAVE_TO = 'https://www.weather.gov/';
const SIGN_OUT_WAIT_MS = 1500;

const COPY = {
  en: {
    help: 'Urgent help',
    exit: 'Leave quickly',
    close: 'Close',
    danger: 'If someone is in danger now, call 911.',
    adults:
      'This service is for adults. If you are under 18, tell an adult you trust, or call one of the numbers here.',
    exitNote:
      'Leave quickly goes to a weather page and tries to sign you out. It does not erase your browser history, anything saved in your account, or anything already sent.',
    seen: 'Calls, texts and visited pages may be visible to someone who can see your phone, bill or browser. Use a safer phone if you can.',
    page: 'Official page',
  },
  es: {
    help: 'Ayuda urgente',
    exit: 'Salir rápido',
    close: 'Cerrar',
    danger: 'Si alguien corre peligro ahora, llame al 911.',
    adults:
      'Este servicio es para personas adultas. Si tiene menos de 18 años, avise a un adulto de confianza o llame a uno de estos números.',
    exitNote:
      'Salir rápido abre una página del tiempo e intenta cerrar su sesión. No borra el historial del navegador, lo guardado en su cuenta ni lo que ya se haya enviado.',
    seen: 'Las llamadas, los mensajes y las páginas visitadas pueden quedar a la vista de quien tenga acceso a su teléfono, factura o navegador. Si puede, use un teléfono más seguro.',
    page: 'Página oficial',
  },
} as const;

async function signOutNow(): Promise<void> {
  await accountClient.logout(await accountClient.csrf());
}

export default function UrgentHelpBar({
  leave = (url: string) => window.location.replace(url),
  signOut = signOutNow,
}: {
  readonly leave?: (url: string) => void;
  readonly signOut?: () => Promise<void>;
}): JSX.Element {
  const { lang } = useI18n();
  const copy = COPY[lang];
  const [open, setOpen] = useState(false);
  const [concern, setConcern] = useState<UrgentConcern | null>(null);
  const toggle = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const id = useId();

  useEffect(
    () =>
      subscribeUrgentHelp((next) => {
        setConcern(next);
        setOpen(true);
        // Focus once the panel is on screen, so it is announced.
        window.setTimeout(() => heading.current?.focus(), 0);
      }),
    [],
  );

  // The next person at this screen must not see what the last one was shown, or
  // find the panel open. The button stays.
  useEffect(
    () =>
      subscribeSessionChange(() => {
        setOpen(false);
        setConcern(null);
      }),
    [],
  );

  const close = () => {
    setOpen(false);
    setConcern(null);
    toggle.current?.focus();
  };

  const quickExit = () => {
    // Blank the screen first; the rest takes a moment.
    document.body.setAttribute('data-session-suspended', 'true');
    cancelBrowserSpeech();
    const waited = new Promise<void>((resolve) => window.setTimeout(resolve, SIGN_OUT_WAIT_MS));
    void Promise.race([signOut().catch(() => undefined), waited]).then(() => leave(LEAVE_TO));
  };

  return (
    <div className="urgent">
      <div className="urgent-bar">
        <button
          ref={toggle}
          type="button"
          className="urgent-open"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => (open ? close() : setOpen(true))}
        >
          {copy.help}
        </button>
        <button type="button" className="urgent-exit" onClick={quickExit}>
          {copy.exit}
        </button>
      </div>
      {open ? (
        <section
          id={id}
          className="urgent-panel"
          aria-label={copy.help}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            close();
          }}
        >
          <h2 ref={heading} tabIndex={-1}>
            {copy.danger}
          </h2>
          <ul>
            {urgentResourcesFor(concern).map((resource) => (
              <li key={resource.id}>
                <h3>{resource.name[lang]}</h3>
                <p>{resource.about[lang]}</p>
                <p className="urgent-actions">
                  {resource.actions.map((action) => (
                    <a key={action.href} href={action.href}>
                      {action.label[lang]}
                    </a>
                  ))}
                  {resource.page === null ? null : (
                    <a href={resource.page} target="_blank" rel="noopener noreferrer">
                      {copy.page}
                    </a>
                  )}
                </p>
              </li>
            ))}
          </ul>
          <p>{copy.adults}</p>
          <p>{copy.exitNote}</p>
          <p>{copy.seen}</p>
          <button type="button" className="urgent-close" onClick={close}>
            {copy.close}
          </button>
        </section>
      ) : null}
    </div>
  );
}
