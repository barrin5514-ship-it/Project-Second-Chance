import { useEffect, useId, useRef, useState } from 'react';
import DashIcon from '../dashboard/DashIcon';
import type { Language } from '../i18n/languages';
import { SPEECH_TAGS, useI18n } from '../i18n/useI18n';
import './voice.css';

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
  readonly length: number;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorLike {
  readonly error?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function recognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const candidate = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null;
}

const en = {
  stopped: 'Stopped listening. You can type, edit or speak again.',
  noRecognition: 'Speech recognition is not available in this browser. Type the answer instead.',
  listening: 'Listening for one answer. Press Stop listening to stop.',
  heard: (text: string): string => `Heard: ${text}. Check and edit it, then use Next question when it is right.`,
  blocked: 'The microphone is blocked. Allow it in the browser or type the answer instead.',
  noSpeech: 'I did not hear an answer. Press Speak this answer to try again or type it.',
  couldNotHear: 'The browser could not hear the answer. Type it or try again.',
  requesting: 'Requesting microphone access for this one answer...',
  couldNotStart: 'Voice input could not start. Type the answer instead.',
  speak: 'Speak this answer',
  stop: 'Stop listening',
  warning:
    'Do not say passwords, sign-in information, account numbers, government identifiers or any secret here. Speak only the fictional document detail.',
  unsupported: 'Speech input is not available here. You can type the answer instead.',
  idle: (label: string): string =>
    `You can say the ${label.toLowerCase()}. The browser speech service may send this microphone audio to the browser vendor for processing; Project Second Chance does not send it to Anam or its application server. Typed text stays in this browser. Read-aloud uses the browser’s speech-synthesis service, which may use a remote voice depending on the browser. Nothing is saved until you use the visible Next and Save controls.`,
};

type Message = Exclude<keyof typeof en, 'idle'>;

const COPY: Record<Language, typeof en> = {
  en,
  es: {
    stopped: 'Se dejó de escuchar. Puede escribir, editar o hablar otra vez.',
    noRecognition: 'Este navegador no tiene reconocimiento de voz. Escriba la respuesta.',
    listening: 'Escuchando una respuesta. Pulse Dejar de escuchar para parar.',
    heard: (text) => `Se escuchó: ${text}. Revíselo y corríjalo; cuando esté bien, use Siguiente pregunta.`,
    blocked: 'El micrófono está bloqueado. Permítalo en el navegador o escriba la respuesta.',
    noSpeech: 'No escuché una respuesta. Pulse Decir esta respuesta para intentarlo otra vez o escríbala.',
    couldNotHear: 'El navegador no pudo oír la respuesta. Escríbala o inténtelo otra vez.',
    requesting: 'Pidiendo permiso para usar el micrófono en esta respuesta...',
    couldNotStart: 'No se pudo iniciar la entrada de voz. Escriba la respuesta.',
    speak: 'Decir esta respuesta',
    stop: 'Dejar de escuchar',
    warning:
      'No diga contraseñas, datos de inicio de sesión, números de cuenta, identificadores del gobierno ni ningún secreto. Diga solo el dato del documento ficticio.',
    unsupported: 'La entrada de voz no está disponible aquí. Puede escribir la respuesta.',
    idle: (label) =>
      `Puede decir: ${label.toLowerCase()}. El servicio de voz del navegador puede enviar este audio al proveedor del navegador para procesarlo; Project Second Chance no lo envía a Anam ni a su servidor. El texto escrito se queda en este navegador. La lectura en voz alta usa la síntesis de voz del navegador, que puede usar una voz remota. No se guarda nada hasta que use los controles visibles Siguiente pregunta y Guardar.`,
  },
};

interface VoiceAnswerButtonProps {
  readonly label: string;
  readonly onText: (text: string) => void;
  readonly disabled?: boolean;
}

/**
 * One supported answer field can be dictated with the browser's
 * speech-recognition service, which may process audio at the browser vendor. The visitor must press Speak this answer first, can stop at any
 * time, and must still use the visible question controls to read back and save.
 * Nothing is submitted automatically and no password field uses this control.
 */
export default function VoiceAnswerButton({ label, onText, disabled = false }: VoiceAnswerButtonProps): JSX.Element {
  const statusId = useId();
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [heard, setHeard] = useState('');
  const { lang } = useI18n();
  const copy = COPY[lang];
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setSupported(recognitionConstructor() !== null);
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  const stop = () => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition !== null) {
      try {
        recognition.stop();
      } catch {
        // The browser may already have stopped after silence.
      }
    }
    setListening(false);
    setMessage('stopped');
  };

  const start = () => {
    const Recognition = recognitionConstructor();
    if (Recognition === null) {
      setFailed(true);
      setMessage('noRecognition');
      return;
    }
    try {
      const recognition = new Recognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = SPEECH_TAGS[lang];
      // A recognizer that was stopped or replaced can still report; only the one in use counts.
      const inUse = () => recognitionRef.current === recognition;
      recognition.onstart = () => {
        if (!inUse()) return;
        setFailed(false);
        setListening(true);
        setMessage('listening');
      };
      recognition.onresult = (event) => {
        if (!inUse()) return;
        const transcripts: string[] = [];
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (result?.isFinal) transcripts.push(result[0].transcript);
        }
        const text = transcripts.join(' ').trim();
        if (text.length > 0) {
          onText(text);
          setFailed(false);
          setHeard(text);
          setMessage('heard');
        }
      };
      recognition.onerror = (event) => {
        if (!inUse()) return;
        setListening(false);
        setFailed(true);
        const reason = event.error ?? 'unknown';
        if (reason === 'not-allowed' || reason === 'service-not-allowed') {
          setMessage('blocked');
        } else if (reason === 'no-speech') {
          setMessage('noSpeech');
        } else {
          setMessage('couldNotHear');
        }
      };
      recognition.onend = () => {
        if (!inUse()) return;
        setListening(false);
      };
      recognitionRef.current = recognition;
      setFailed(false);
      setMessage('requesting');
      recognition.start();
    } catch {
      setListening(false);
      setFailed(true);
      setMessage('couldNotStart');
    }
  };

  // A dictated answer is kept as heard; every other message follows the language on screen.
  const status =
    message === null ? copy.idle(label) : message === 'heard' ? copy.heard(heard) : copy[message];

  return (
    <div className="voice-answer" lang={lang}>
      <div className="voice-answer-actions">
        {!listening ? (
          <button type="button" className="button-quiet" onClick={start} disabled={disabled || !supported}>
            <DashIcon name="sparkle" size={15} /> {copy.speak}
          </button>
        ) : (
          <button type="button" className="button-quiet voice-answer-stop" onClick={stop}>
            {copy.stop}
          </button>
        )}
      </div>
      <p className="voice-answer-warning">{copy.warning}</p>
      <p id={statusId} className="voice-answer-status" data-error={failed ? 'true' : undefined} role="status" aria-live="polite">
        {!supported ? copy.unsupported : status}
      </p>
    </div>
  );
}
