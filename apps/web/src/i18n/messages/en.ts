/**
 * English interface catalog: the source of truth for message keys. Strings are
 * the approved English copy, unchanged. Other catalogs must match its shape
 * (enforced by the Messages type). Incidental strings not listed here stay in
 * their components in English for now.
 */
export const en = {
  language: {
    groupLabel: 'Language',
  },
  nav: {
    skipToMain: 'Skip to main content',
    homeLink: 'Project Second Chance home',
    brandSubtitle: 'Guidance · Resources · Opportunity',
    primary: 'Primary',
    footer: 'Footer',
    about: 'About',
    resources: 'Resources',
    privacy: 'Privacy',
    signIn: 'Sign In',
    legalInformation: 'Legal information, not legal advice',
    backToFoundation: '← Back to the foundation page',
  },
  landing: {
    eyebrow: 'Your next chapter starts here',
    heading: 'Navigate life’s next steps with clarity and support.',
    lead: 'Understand documents, explore resources, find legal assistance and create a practical plan with Myra, your AI guidance assistant.',
    getStarted: 'Get Started',
    meetMyra: 'Meet Myra',
    myraTagline: 'Your AI guidance assistant.',
    playIntroAria: 'Play Myra introduction',
    pauseIntroAria: 'Pause Myra introduction',
    playIntro: 'Play introduction',
    play: 'Play',
    pause: 'Pause',
    replay: 'Replay',
    volume: 'Volume',
    captionsOn: 'Captions on',
    captionsOff: 'Captions off',
    playbackControls: 'Introduction playback controls',
    readTranscript: 'Read introduction transcript',
    /** Empty in English: the recording is already in the selected language. */
    introLanguageNote: '',
    videoError:
      'The prerecorded introduction could not play. Read the full transcript below; the text guide and live Myra remain separately available.',
    openLiveMyra: 'Open live Myra',
    capabilitiesHeading: 'Ways Project Second Chance can help',
    capabilities: {
      documents: 'Understand Documents',
      employment: 'Find Employment',
      legal: 'Access Legal Support',
      plan: 'Create an Action Plan',
    },
    fictionalDisclosure: 'Fictional classroom demonstration · No real records · No false hope',
    legalDisclaimer: 'Myra gives general legal information and does not decide eligibility, deadlines or outcomes.',
  },
  dashboard: {
    skipToContent: 'Skip to content',
    menu: 'Menu',
    mainNav: 'Main',
    tagline: 'Legal information · local synthetic preview',
    boundaryApi: 'Synthetic data only · local API',
    boundaryPreview: 'Fictional data only · UI-only preview',
    sidebarNote:
      'No legal advice. Nothing is filed. The optional live Anam avatar sends microphone audio only after you consent.',
    nav: {
      home: 'Dashboard',
      review: 'Document review',
      employment: 'Employment notice',
      'action-plan': 'Action plan',
      'court-records': 'Court records help',
      'legal-support': 'Legal support',
      privacy: 'Privacy',
      assistant: 'Myra assistant',
    },
    titles: {
      home: 'Welcome back',
      review: 'Document review',
      employment: 'Employment notice walkthrough',
      'action-plan': 'Your action plan',
      'court-records': 'Finding court records',
      'legal-support': 'Legal Support Center',
      privacy: 'Privacy and your data',
      assistant: 'Myra, your guide',
    },
  },
  guidance: {
    kicker: 'Local page guidance',
    choiceLabel: 'Page guidance choice',
    question: 'Would you like me to guide you through this page, or would you prefer to do it yourself?',
    guideMe: 'Guide me on this page',
    exploreChoice: 'I’ll explore on my own',
    explore: 'Explore on my own',
    available: 'Page guidance is available if you want it.',
    availableLabel: 'Page guidance available',
    show: 'Show page guidance',
    finished: 'You finished this page guide.',
    finishedDetail: 'Nothing was submitted or sent, and no live avatar session started.',
    restart: 'Restart guide',
    stepOf: 'Step {current} of {total} · Local text guide',
    stepsLabel: 'Page guidance steps',
    currentStep: 'Current step:',
    next: 'Next step',
    finish: 'Finish page guide',
    previous: 'Previous step',
    stopReading: 'Stop reading',
    readAloud: 'Read this step aloud with the browser voice',
    guides: {
      account: {
        title: 'Create an account or sign in',
        intro:
          'This page lets you create a fictional classroom account or sign in. These local guide steps are text; you can have your browser read them aloud. Your password is never sent to Myra. After signing in you can also delete this fictional account here; deletion is permanent with no recovery, undo or cancellation, and you confirm it yourself by typing DELETE and your password. Myra and voice commands cannot delete it for you.',
        steps: [
          'Choose Create account if you are new, or Sign in if you already have a fictional account.',
          'Use an email ending in @example.test and a password with at least 15 characters.',
          'Type your own password privately. Myra will not ask you for it.',
          'Select the button once and wait for the page to respond.',
          'If something does not work, read the message and try again; no real email is sent.',
        ],
        link: '',
      },
      cases: {
        title: 'Your private cases',
        intro:
          'This page lists fictional cases and their synthetic documents. These local guide steps explain the controls, and your browser can read them aloud, but the local guide cannot read your private case details.',
        steps: [
          'Choose a case to see its synthetic documents and current case details.',
          'Use the upload control only for a synthetic PDF that belongs in this fictional case.',
          'Use Download or Delete only when you understand which selected document the control will affect.',
          'Edit the case label or jurisdiction if you need to correct the displayed details.',
          'Open Document review from the dashboard when you want the document review workflow; this page does not provide legal advice.',
        ],
        link: 'Open Document review',
      },
      legal: {
        title: 'Legal information',
        intro:
          'This page gives general legal information, not legal advice. Your browser can read these guide steps aloud, but the local guide cannot read the whole page or decide your case.',
        steps: [
          'Read the plain-language explanation and the limits beside it.',
          'Check which state or jurisdiction the information covers.',
          'Write down a question for a qualified human if the information does not fit.',
          'Use the Legal Support Center link below to find an official referral directory.',
          'Do not treat a general answer as a deadline, eligibility decision or outcome.',
        ],
        link: 'Open the Legal Support Center',
      },
      general: {
        title: 'Using this page',
        intro:
          'This local guide explains the page’s purpose and a few supported steps, which your browser can read aloud. The local guide does not start a live avatar, request your microphone or see private information.',
        steps: [
          'Read the page heading and the notice near the top.',
          'Use the main labelled controls in order; you can switch back to independent at any time.',
          'If you are unsure, ask for a qualified human instead of guessing.',
          'Do not enter real records or information about another person.',
        ],
        link: '',
      },
    },
  },
  speech: {
    note: 'Local browser read-aloud, not Myra. It uses this browser’s speech-synthesis voice, which may be a remote voice depending on the browser.',
    blocked: 'Browser read-aloud is unavailable while Myra is speaking. Stop Myra or let her introduction finish first.',
  },
  companion: {
    title: 'Myra video companion',
    live: 'Live session open',
    notConnected: 'Not connected',
    sizeGroup: 'Companion size',
    sizes: { small: 'Small', medium: 'Medium', large: 'Large' },
    expand: 'Expand Myra',
    minimise: 'Minimise Myra',
    note: 'The live avatar is optional. It uses your microphone only after you tick consent and press Start, and Anam receives that audio. Your camera stays off. It stays connected while you move between pages; minimising does not end it. Use End live conversation to stop it. Page guidance and the short text guide are local: they use pre-written steps or a simulation, cannot see your case or documents, and do not start the live avatar.',
  },
  live: {
    disclosureLead: 'Live Anam AI avatar',
    disclosure:
      ' · Myra’s face and voice are generated by {provider}. The microphone is used only after you press Start. Your camera stays off. Synthetic demonstration only; legal information, not legal advice. Free-tier session capped at 2:30.',
    /** Empty in English: the live persona already speaks the selected language. */
    voiceLanguageNote: '',
    statusIdle: 'Not connected. Starting is your choice.',
    statusConnecting: 'Connecting the live avatar and requesting microphone permission...',
    statusLive: 'Live. {mic} {seconds}s remaining.',
    micMuted: 'Microphone muted.',
    micOn: 'Microphone on.',
    statusStopping: 'Ending the live session and releasing the connection...',
    statusStopped: 'Live session ended. The text guide below remains available.',
    statusClosing: 'Live session may still be closing. Reload before starting again.',
    statusUnavailable: 'Live avatar unavailable. The text guide below remains available.',
    consent:
      'I agree to a live Anam avatar session. I understand that Anam receives my microphone audio and typed messages to create Myra’s voice and animated face; my camera stays off; this is an AI, not a person; I will use synthetic information only and will not enter real personal or legal information; and I can end the session at any time.',
    start: 'Start live conversation',
    startNew: 'Start a new live session',
    connecting: 'Connecting...',
    ending: 'Ending...',
    end: 'End live conversation',
    mute: 'Mute microphone',
    unmute: 'Unmute microphone',
    textFormLabel: 'Send a text message to the live Myra',
    textLabel: 'Type to Myra instead of speaking',
    send: 'Send',
  },
  legal: {
    heading: 'Legal information research',
    disclaimer:
      'Synthetic demonstration. This is legal information, not legal advice, and it does not decide eligibility, deadlines or outcomes.',
    sourcesNotice:
      'Sources shown here are clearly labelled synthetic fixtures. They are not official legal authority and their example URLs must not be treated as real resources.',
    summaryHeading: 'Plain-language summary',
    /** Shown only when a non-English summary was requested and none was returned. */
    summaryUnavailable: '',
    /** Shown when the UI is not English: retrieved passages stay in their source language. */
    passagesLanguageNote: '',
  },
  deletion: {
    heading: 'Delete this account',
    start: 'Start deleting this account',
    dialogTitle: 'Delete this account permanently?',
    consequences: [
      'Deleting this account cannot be undone.',
      'Your access ends as soon as the request is accepted, and you will be signed out.',
      'There is no recovery, undo or cancellation after you confirm.',
      'Complete deletion is promised within seven calendar days at most. That is a maximum, not a verified result.',
      'Backup retention limits have not been verified, so no date is promised for backup copies.',
      'This is a fictional local demonstration account. Do not use real records.',
    ],
    spokenInstructions:
      'To continue, type your password yourself, type the word DELETE in capital letters, check the box, then select Delete my account permanently.',
    spokenDismissUncertain:
      'An earlier deletion request could not be confirmed, so your access may already be removed. To close this dialog, select Close this dialog or press Escape.',
    spokenDismiss: 'To keep your account, select Cancel and keep my account or press Escape.',
    readAloud: 'Read this confirmation aloud with the browser voice',
    stopReading: 'Stop reading',
    passwordLabel: 'Password',
    confirmLabel: 'Type DELETE to confirm',
    acknowledge: 'I understand this deletion is permanent.',
    confirm: 'Delete my account permanently',
    deleting: 'Deleting…',
    cancel: 'Cancel and keep my account',
    close: 'Close this dialog',
    verifying: 'Checking your password…',
    sending: 'Sending the deletion request…',
    errorPassword: 'Enter your password to confirm it is you.',
    errorConfirm: 'Type DELETE in capital letters to confirm.',
    errorAcknowledge: 'Check the box to confirm that you understand deletion cannot be undone.',
  },
};

/** The shape every catalog must match, with string leaves. */
export type Messages = typeof en;
