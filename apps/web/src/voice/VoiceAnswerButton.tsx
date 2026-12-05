import { useEffect, useId, useRef, useState } from 'react';
import DashIcon from '../dashboard/DashIcon';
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
  const [message, setMessage] = useState('');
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
    setMessage('Stopped listening. You can type, edit or speak again.');
  };

  const start = () => {
    const Recognition = recognitionConstructor();
    if (Recognition === null) {
      setFailed(true);
      setMessage('Speech recognition is not available in this browser. Type the answer instead.');
      return;
    }
    try {
      const recognition = new Recognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';
      recognition.onstart = () => {
        setFailed(false);
        setListening(true);
        setMessage('Listening for one answer. Press Stop listening to stop.');
      };
      recognition.onresult = (event) => {
        const transcripts: string[] = [];
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (result?.isFinal) transcripts.push(result[0].transcript);
        }
        const text = transcripts.join(' ').trim();
        if (text.length > 0) {
          onText(text);
          setFailed(false);
          setMessage(`Heard: ${text}. Check and edit it, then use Next question when it is right.`);
        }
      };
      recognition.onerror = (event) => {
        setListening(false);
        setFailed(true);
        const reason = event.error ?? 'unknown';
        if (reason === 'not-allowed' || reason === 'service-not-allowed') {
          setMessage('The microphone is blocked. Allow it in the browser or type the answer instead.');
        } else if (reason === 'no-speech') {
          setMessage('I did not hear an answer. Press Speak this answer to try again or type it.');
        } else {
          setMessage('The browser could not hear the answer. Type it or try again.');
        }
      };
      recognition.onend = () => {
        setListening(false);
      };
      recognitionRef.current = recognition;
      setFailed(false);
      setMessage('Requesting microphone access for this one answer...');
      recognition.start();
    } catch {
      setListening(false);
      setFailed(true);
      setMessage('Voice input could not start. Type the answer instead.');
    }
  };

  return (
    <div className="voice-answer">
      <div className="voice-answer-actions">
        {!listening ? (
          <button type="button" className="button-quiet" onClick={start} disabled={disabled || !supported}>
            <DashIcon name="sparkle" size={15} /> Speak this answer
          </button>
        ) : (
          <button type="button" className="button-quiet voice-answer-stop" onClick={stop}>
            Stop listening
          </button>
        )}
      </div>
      <p className="voice-answer-warning">Do not say passwords, sign-in information, account numbers, government identifiers or any secret here. Speak only the fictional document detail.</p>
      <p id={statusId} className="voice-answer-status" data-error={failed ? 'true' : undefined} role="status" aria-live="polite">
        {!supported
          ? 'Speech input is not available here. You can type the answer instead.'
          : message.length > 0
            ? message
            : `You can say the ${label.toLowerCase()}. The browser speech service may send this microphone audio to the browser vendor for processing; Project Second Chance does not send it to Anam or its application server. Typed text stays in this browser. Read-aloud uses the browser’s speech-synthesis service, which may use a remote voice depending on the browser. Nothing is saved until you use the visible Next and Save controls.`}
      </p>
    </div>
  );
}
