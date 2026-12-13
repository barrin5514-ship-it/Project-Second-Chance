/**
 * English interface catalog: the source of truth for message keys. Strings are
 * the approved English copy, unchanged. Other catalogs must match its shape
 * (enforced by the Messages type). Incidental strings not listed here stay in
 * their components in English for now.
 */
import { DEFAULT_SESSION_SECONDS, formatClock } from '../../myra/sessionLimit';

/** The length of one live conversation (4:30), written once, from the app's own limit. */
const SESSION_CLOCK = formatClock(DEFAULT_SESSION_SECONDS);

export const en = {
  /** The one app-wide demonstration notice. */
  demoNotice: 'Demonstration mode — all case information is fictional.',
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
    backToFoundation: '← Back to home',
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
    tagline: 'Legal information',
    boundaryApi: 'Fictional data only',
    accountLink: 'Account and sign out',
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Expand sidebar',
    sidebarNote:
      'No legal advice. Nothing is filed. The optional live Anam avatar sends microphone audio only after you consent.',
    nav: {
      home: 'Dashboard',
      review: 'Document review',
      employment: 'Employment notice',
      'action-plan': 'Action plan',
      documents: 'Document assistance',
      'court-records': 'Court records',
      'legal-support': 'Legal support',
      privacy: 'Privacy and security',
      assistant: 'Myra assistant',
      settings: 'Settings',
      'case-review': 'Case Review',
    },
    titles: {
      home: 'Welcome',
      review: 'Document review',
      employment: 'Employment notice walkthrough',
      'action-plan': 'Your action plan',
      'court-records': 'Finding court records',
      'legal-support': 'Legal Support Center',
      privacy: 'Privacy and your data',
      assistant: 'Myra, your guide',
      settings: 'Settings',
      'case-review': 'Case Review',
    },
  },
  guidance: {
    guideMe: 'Guide me on this page',
    explore: 'Explore on my own',
    available: 'Page guidance is available if you want it.',
    availableLabel: 'Page guidance available',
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
      employment: {
        title: 'Employment notice, step by step',
        intro: 'This page practises on made-up notices. The local guide explains the steps; it does not read your own papers.',
        steps: [
          'Choose a made-up sample document.',
          'Read what the notice says, then look at the evidence behind each detail.',
          'Correct anything that is wrong. The original stays beside your correction.',
          'On the summary, say why you are writing and what you want to happen, then read the draft.',
          'Copy only when the words are right. Nothing is sent for you.',
        ],
      },
      review: {
        title: 'Checking a document',
        intro: 'This page lets you check each detail found in a made-up document.',
        steps: [
          'Open a made-up document first, if none is shown.',
          'Read each detail and compare it with the paper.',
          'Correct a wrong detail and save it; the original is kept.',
          'Ask a qualified person what any date means for you.',
        ],
      },
      actionPlan: {
        title: 'Your action plan',
        intro: 'This page keeps your next steps in one place.',
        steps: [
          'Read the first step you have not finished.',
          'Do it outside the app if it needs a person or an office.',
          'Mark it done only after you have done it.',
          'Come back to the next step when you are ready.',
        ],
      },
      legalSupport: {
        title: 'Finding legal help',
        intro: 'This page lists topics and official places to get help. It is information, not advice.',
        steps: [
          'Choose the topic closest to your situation.',
          'Read which state each listing covers.',
          'Open an official link and write down your questions before you call.',
          'If someone is in danger now, use Urgent help.',
        ],
      },
      courtRecords: {
        title: 'Finding court records',
        intro: 'This page offers official lookup links and a clearly labelled practice search with made-up records.',
        steps: [
          'Use an official court link for a real record.',
          'The practice search uses made-up records only.',
          'A matching name does not prove a record is about you.',
          'Take anything you are unsure about to the court or a lawyer.',
        ],
      },
      caseReview: {
        title: 'Reviewing the practice case',
        intro: 'This page works with one made-up case whose timeline was prepared in advance. It does not read your files.',
        steps: [
          'Open the practice case.',
          'Read the timeline; each event shows its paper and page.',
          'Read the questions for an attorney and the missing information.',
          'Correct anything that is wrong.',
          'Preview the report and approve it only if it is right.',
        ],
      },
      privacy: {
        title: 'Your privacy and data',
        intro: 'This page says what the app and the optional live avatar receive, and has your controls.',
        steps: [
          'Read what the live avatar receives before you start it.',
          'Check what is saved in your account.',
          'Use a delete or clear control only for what you mean to remove.',
          'Ending a conversation cannot erase what was already received.',
        ],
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
    title: 'Myra',
    live: 'Live session open',
    modeLegend: 'How Myra helps',
    modeVideo: 'Video call',
    modeText: 'Text only (less data)',
    textOnlyNote: 'Myra answers in writing. No video call is open and none starts.',
    textOnly: 'Text only',
    notConnected: 'Ready when you are',
    portraitLabel: 'Myra, an AI guide',
    intro: 'I’m here to help you understand your options, work through documents and plan your next steps. How would you like to get started today?',
    disclosure: 'AI guide · Legal information, not legal advice.',
    greeting: 'Hi, I’m Myra.',
    invite: 'Talk with Myra',
    typeMessage: 'Type a message',
    ask: 'Ask Myra',
    close: 'Close Myra',
    reopen: 'Show Myra',
    minimise: 'Minimise Myra',
    jumpTo: 'Go to the Myra video companion',
    note: 'The live avatar is optional. It uses your microphone only after you tick consent and press Start, and Anam receives that audio. Your camera stays off. It stays connected while you move between pages; minimising does not end it. Use End live conversation to stop it. Page guidance and the short text guide are local: they use pre-written steps or a simulation, cannot see your case or documents, and do not start the live avatar.',
  },
  live: {
    disclosureLead: 'Live Anam AI avatar',
    disclosure:
      ' · Myra’s face and voice are generated by {provider}. The microphone is used only after you press Start. Your camera stays off. Synthetic demonstration only; legal information, not legal advice. This page ends each session after ' + SESSION_CLOCK + ', using a timer in your browser.',
    /** Empty in English: the live persona already speaks the selected language. */
    voiceLanguageNote: '',
    /** Spoken by Myra when a call connects. */
    greeting:
      "Hello, I'm Myra, your AI guidance assistant with Project Second Chance. Navigating the legal system can feel overwhelming. I'm here to help you understand the information in front of you, explore your options, and identify your next steps. How can I support you today?",
    draftNotOpenNote:
      'Nothing has been drafted yet. The draft box is at the last step of Document assistance, after you check the notice details. Nothing is ever sent for you.',
    draftAskWords: 'Nothing was added yet. To add your own words, say or type: “Add to my draft:” and then your words.',
    addToDraftDescription: 'Add these words to your draft',
    openDraftDescription: 'Open Document assistance to start a draft',
    statusIdle: 'Ready when you are. Nothing is listening until you press Start.',
    statusConnecting: 'Connecting the live avatar and requesting microphone permission...',
    statusLive: 'Live. {mic}',
    /** Read by a timer, which screen readers do not announce every second. */
    timeLeft: 'Time left: {time}',
    /** Shown once, 30 seconds before the end. Anam gives no warning of its own. */
    timeWarning:
      'About {seconds} seconds left. This conversation will end by itself at {limit}. After it ends, press “Continue with Myra” to carry on.',
    endedLimit: 'The conversation reached its time limit ({limit}) and ended. The text guide below remains available.',
    micMuted: 'Microphone muted.',
    micOn: 'Microphone on.',
    statusStopping: 'Ending the live session and releasing the connection...',
    quietWarning: 'Still there? To save minutes, this call will end soon if it stays quiet.',
    keepTalking: 'Keep talking',
    endedQuiet: 'The call ended after a minute of quiet, to save minutes. The text guide below remains available.',
    endedHidden: 'The call ended because the page was left in the background. The text guide below remains available.',
    /** The live connection to Anam dropped (network or browser), not a choice by anyone. */
    endedConnection:
      'The live conversation stopped because the connection to Anam was lost. This can happen when the network or browser connection drops. No new session was started. The text guide below remains available.',
    /** Anam closed the session from its side; {reason} is Anam's own short text, or empty. */
    endedProvider:
      'Anam ended the live conversation from its side.{reason} No new session was started. The text guide below remains available.',
    endedUsage:
      'Anam ended the live conversation because a usage limit was reached.{reason} No new session was started. The text guide below remains available.',
    providerSaid: ' Anam said: “{reason}”.',
    /** Myra says these herself, once each, near the end of a live conversation. */
    spoken: {
      minuteLeft:
        'Just so you know, we have about one minute left in this live conversation. If there is something important, now is a good time to ask.',
      finalWarning:
        'We have about fifteen seconds left, so I will wrap up here. Thank you for talking with me. You can keep going in the text guide on this page, and you can start a new live conversation whenever you choose.',
    },
    statusStopped: 'Live session ended. The text guide below remains available.',
    statusClosing: 'Live session may still be closing. Reload before starting again. The text guide below remains available.',
    statusUnavailable: 'Live avatar unavailable. The text guide below remains available.',
    consent:
      'I agree to a live Anam avatar session. I understand that Anam receives my microphone audio and typed messages to create Myra’s voice and animated face; my camera stays off; this is an AI, not a person; I will use synthetic information only and will not enter real personal or legal information; and I can end the session at any time.',
    start: 'Start live conversation',
    startNew: 'Start a new live session',
    continueButton: 'Continue with Myra',
    continueHeading: 'Continue with Myra',
    continueIntro:
      'A new conversation is a new live session. It starts only when you tick the consent box and press Start, and Myra does not remember the last one. You can give her a short note so she knows where you were.',
    continueNoteLabel: 'The note, exactly as it would be sent (in English, which is how Myra is told):',
    continueIncludeSaid: 'Also include the last few things I said (they appear in the note)',
    continueSendNote: 'Send this note to Myra',
    continueAnamReceives:
      'If you tick this, Anam receives the note, like anything else you type to Myra. The note is kept only in this browser tab and is dropped after 10 minutes, when you sign out or leave the page, or if something urgent comes up.',
    continueNext: 'Next: tick the consent box and press “Start a new live session”.',
    continueCancel: 'Do not continue',
    connecting: 'Connecting...',
    ending: 'Ending...',
    end: 'End live conversation',
    mute: 'Mute microphone',
    unmute: 'Unmute microphone',
    urgentBefore:
      "Your speech is sent to Anam, an outside company. For danger, abuse or anything about a child, use Urgent help at the top of the screen instead of a live call.",
    pausedSpoken:
      "Your microphone is off. What you already said was sent to Anam; turning the microphone off does not take it back. Urgent help is at the top of the screen. You can turn the microphone back on when you choose.",
    pausedTyped:
      "That message was not sent to Anam, and your microphone is off. Urgent help is at the top of the screen. The text guide answers inside your browser.",
    resumedSpoken:
      "Your microphone is on again, so what you say now is sent to Anam. What you already said was sent too and cannot be taken back. Urgent help is at the top of the screen.",
    resumedTyped:
      "That message was not sent to Anam. Your microphone is on, so what you say is sent to Anam. Urgent help is at the top of the screen.",
    endedSpoken:
      "What you already said was sent to Anam; ending the call does not take it back. Urgent help is at the top of the screen.",
    endedTyped:
      "That message was not sent to Anam. Urgent help is at the top of the screen. The text guide answers inside your browser.",
    urgentUnclosed:
      "The call may not have closed. Close or reload this page to make sure your microphone is off.",
    showUrgent:
      "Show urgent help",
    textFormLabel: 'Send a text message to the live Myra',
    textLabel: 'Type to Myra instead of speaking',
    send: 'Send',
    regionLabel: 'Live Myra avatar',
    videoLabel: 'Myra, a live AI avatar',
    placeholderConnecting: 'Connecting live Myra...',
    placeholderEnding: 'Ending live conversation...',
    placeholderIdle: 'Live Myra is ready when you are',
    detailsHeading: 'What Anam receives and keeps',
    /** Must match ANAM_PLAIN_LANGUAGE_SUMMARY in myra/anamDisclosure.ts. */
    detailsSummary:
      "When you start a live conversation, Anam receives your microphone audio and any typed messages so it can create Myra's voice and animated face. Your camera stays off. This app asks Anam to turn off session recording and transcripts, but that is not Anam's Zero Data Retention. Anam says it may still keep the rest of the session report, analytics and operational data. Anam's Privacy Policy and Terms of Service apply.",
    detailsItems: [
      'Anam receives microphone audio while the session is connected and unmuted, plus any text you send.',
      'This app does not turn on your camera. The video you see is Myra’s generated avatar.',
      'This app asks Anam to turn off recording and transcripts. Anam’s documentation explains that this is not Zero Data Retention and that other session information may still be kept.',
      'Project Second Chance does not save live audio, video or captions on its servers. Captions stay in this browser tab until you clear them or leave the page.',
      'The live avatar does not receive your documents or saved case details. It is told when you confirmed or declined something it asked the app to do, and whether it worked. If you turn on guidance, it is also told which page is open and, on Case Review, short labels, counts and report status for the made-up practice case.',
    ],
    /** The policy sentence is assembled around the three links, in this order. */
    policiesBefore: 'Read Anam’s ',
    privacyPolicy: 'Privacy Policy',
    policiesBetweenFirst: ', ',
    terms: 'Terms of Service',
    policiesBetweenSecond: ' and ',
    dpa: 'Data Processing Addendum',
    policiesAfter: '. Anam’s policies apply in addition to this app’s synthetic-only rules.',
    textPlaceholder: 'Ask about a notice or what to do next',
    outsideDescription: 'Mark as done on your action plan',
    outsideNote: 'Confirm only if you have actually done this. You can undo it on the action plan.',
    outsideSaved: 'Marked as done on your action plan.',
    outsideAlready: 'That step is already marked as done.',
    outsideNoStep: 'Your current action plan has no step for that, so nothing was marked.',
    outsideSignedOut: 'Sign in to record this on your action plan. Nothing was marked.',
    outsideChanged: 'Your sign-in changed. Nothing was marked.',
    outsideFailed: 'It may not have been saved. Check your action plan.',
    actionHeading: 'Myra is asking to make a change',
    actionNote:
      'Nothing changes until you confirm. You can speak your answer, but the app still asks you to review and press Confirm change. You can also cancel.',
    /** Assistance session: the person lets Myra open pages and point at things without asking each time. */
    assistLabel: 'Let Myra guide me around the site',
    assistOffNote:
      'Off. Myra asks you first each time. Turn it on and she can open pages and point things out for you without asking each time. She still asks before anything is saved, changed or deleted. It turns off when the call ends or if urgent help opens.',
    assistOnNote:
      'On for this call only. Myra can open pages and point things out. She still asks before anything is saved, changed or deleted. Turn it off at any time.',
    assistOnBadge: 'Guidance on',
    assistPointing: 'Myra is pointing at: {label}',
    /** Stage 2: field proposals, saves and guided walkthroughs. */
    assistFieldNote:
      'These are the words Myra is offering. Check they are what you told her. Confirming puts them in the box only. Nothing is saved.',
    assistSaveNote: 'Confirming saves the words shown above as your correction.',
    assistNextNote: 'Confirming moves the guided walkthrough on to its next step.',
    assistCaseOpenNote: 'Confirming keeps a practice case in your account. It uses made-up papers only.',
    workflowRegion: 'Guided walkthrough',
    workflowProgress: '{name}. Step {step} of {total}: {label}',
    workflowBlocked: 'The app could not confirm this step. Press Next step to go on, or Stop.',
    workflowNext: 'Next step',
    workflowStop: 'Stop walkthrough',
    workflowFinished: 'The walkthrough is finished.',
    workflowStopped: 'The walkthrough was stopped.',
    actionCancel: 'Cancel',
    actionConfirm: 'Confirm change',
    /** Shown after a spoken reply to a pending change; must name actionConfirm. */
    voiceConfirm: 'I heard a possible confirmation. Review the action and press Confirm change.',
    voiceCancel: 'Cancelled by voice. Nothing was changed.',
    voiceCorrection: 'I heard a request to change this action. Nothing was applied. Myra can propose a corrected version.',
    captionsLabel: 'Live Myra captions',
    captionYou: 'You: ',
    captionMyra: 'Myra: ',
    clearTranscript: 'Clear live transcript',
    limitsTextLead: 'Local text guide:',
    limitsText:
      ' the written guide below uses pre-written or local simulated answers and does not use your microphone or contact Anam. ',
    limitsLiveLead: 'Live avatar:',
    limitsLive:
      ' only starts if you tick the box and press Start. Ending the live session stops new audio and closes the connection, but it cannot erase information Anam already received. Do not share real personal information.',
    /** Microphone setup before a live session (owner directive 2026-12-13). Nothing here contacts Anam. */
    mic: {
      heading: 'Microphone check',
      intro:
        'Check your microphone before talking to Myra. This check stays in your browser: nothing is sent to Anam until you start a live session.',
      enable: 'Enable microphone',
      retry: 'Try again',
      off: 'Turn microphone off',
      requesting: 'Waiting for your browser to allow the microphone. If Edge asks, choose Allow.',
      choose: 'Microphone',
      level: 'Microphone level',
      speakPrompt: 'Say a few words. The bar moves when your voice is heard.',
      heard: 'Your voice is being detected. You can start a live session.',
      needed: 'Enable your microphone and say a few words before starting a live session.',
      browserSaid: 'Browser said: {detail}',
      errors: {
        denied:
          'The browser blocked the microphone. Click the icon at the left of the address bar, set Microphone to Allow, then press Try again.',
        busy: 'The microphone is in use by another app or could not start. Close other apps that use it, then press Try again.',
        notFound: 'No microphone was found. Connect one, then press Try again.',
        unsupported: 'This browser cannot use a microphone on this page.',
        other: 'The microphone could not start. Press Try again.',
      },
    },
    /** Live panel alerts. "closing" must keep its uncertainty and the reload instruction. */
    errors: {
      startFailed: 'The live avatar did not start. The text guide below still works.',
      closing: 'The live session may still be closing. Reload the page before starting another live session.',
      unavailable: 'The live avatar is unavailable right now. The text guide below still works.',
      previousClosing: 'The previous live session is still closing. Reload the page before starting another one.',
      connectTimeout: 'The live avatar did not connect in time. The text guide below still works.',
      micDenied: 'Microphone permission was denied. You can still use the text guide below.',
      micFailed:
        'Myra could not use your microphone, although your browser allows it. Close other apps that may be using the microphone, reload the page and start again. The text guide below still works.',
      usageLimit: 'The live minutes set for this app are used up for now. The text guide below still works.',
      sendFailed: 'That text could not be sent to the live avatar. Try again or use the text guide below.',
      actionUnavailable: 'That action was not available on this page. Nothing was changed.',
    },
  },
  legal: {
    heading: 'Legal information research',
    disclaimer:
      'This is legal information, not legal advice, and it does not decide eligibility, deadlines or outcomes.',
    sourcesNotice:
      'Sources shown here are samples, not official legal authority. Their example links are not real resources.',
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
    googleOnlyNote:
      'This account signs in with Google, so no password is needed here. If the five-minute reauthentication window has expired, reauthenticate with Google first.',
    googleReauthenticate: 'Reauthenticate with Google',
    spokenInstructionsGoogle:
      'To continue, type the word DELETE in capital letters, check the box, then select Delete my account permanently. Reauthenticate with Google first if the five-minute window has expired.',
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
    errorNotReady: 'The page is not ready. Refresh and try again.',
    /**
     * Failure text. "Nothing was deleted" appears only before any deletion
     * request may have been sent; once one may have reached the server without
     * a confirmed outcome, every later message keeps that uncertainty.
     */
    failure: {
      unconfirmed:
        'We could not confirm whether the deletion request was received. Your access may already be removed. Enter your password and confirm again to resend the same request, or refresh the page to check.',
      stillUnconfirmed:
        'The earlier deletion request could not be confirmed, so your access may already be removed. Refresh the page to check whether you are still signed in.',
      /** Each retry lead below is followed by stillUnconfirmed. */
      retryRateLimited: 'Too many attempts. Wait a few minutes before trying again.',
      retryPasswordRejected: 'Your password was not accepted on this retry.',
      retryPasswordUnchecked: 'Your password could not be checked right now.',
      retryRefused: 'This retry was not accepted.',
      passwordRateLimited: 'Too many attempts. Wait a few minutes, then try again. Nothing was deleted.',
      passwordRejected: 'Your password was not accepted. Nothing was deleted. Check it and try again.',
      passwordUnchecked: 'Your password could not be checked right now. Nothing was deleted. Try again shortly.',
      requestRateLimited: 'Too many attempts. The deletion request was refused. Wait a few minutes, then try again.',
      requestIncomplete: 'The deletion request was incomplete and was refused.',
      googleReauthNeeded:
        'Reauthenticate with Google before deleting this account. Nothing was deleted.',
      requestRejected:
        'The deletion request was refused because your password was not accepted or the five-minute confirmation window ended. Try again.',
      requestConflict:
        'This account already has a different deletion request or its state changed. Refresh the page to see the current status.',
    },
    /** The post-request status: accepted, never claimed complete. */
    result: {
      heading: 'Account deletion requested',
      announcement: 'Account deletion requested. You have been signed out and this account can no longer be used.',
      status: 'Status: requested, not yet completed.',
      statusDetail: 'The local service accepted the request. It has not reported that deletion is complete.',
      maximum:
        'Complete deletion is promised within seven calendar days at most. That is a maximum, not a verified result. There is no recovery, undo or cancellation.',
      requestedAt: 'Requested at',
      purgeTarget: 'Purge target reported by the service (not a completion confirmation)',
      reference: 'Request reference',
      notProvided: 'Not provided by the service',
      backupLimitation:
        'Limitation: backup retention limits have not been verified, so this page cannot say when any backup copy stops existing.',
    },
  },
  legalSearch: {
    queryLabel: 'Question or search phrase',
    queryPlaceholder: 'Example: notice copy request',
    jurisdictionLabel: 'Jurisdiction',
    jurisdictions: { GA: 'Georgia (sample)', NE: 'Nebraska (sample)' },
    asOfLabel: 'As of date',
    help: 'Maximum 200 characters. Results come from sample sources only.',
    submit: 'Search sample sources',
    submitting: 'Searching sample sources…',
    loading: 'Loading sample legal passages…',
    signInRequired: 'Sign in is required.',
    signInLink: 'Go to the account page',
    confirming: 'Confirming your sign-in session before showing the result.',
    errors: {
      emptyQuery: 'Enter a short question or search phrase.',
      tooLong: 'Use 200 characters or fewer.',
      unconfirmed: 'We could not confirm your sign-in session, so no result is shown.',
      unavailable: 'Legal retrieval is unavailable. No answer was produced.',
      sessionChanged: 'Your sign-in session changed, so no result is shown. Search again.',
      rateLimited: 'Too many legal searches. Wait briefly and try again.',
    },
    abstainedHeading: 'No supported passage returned',
    reasons: {
      noSources: 'No reviewed sample source is available for this jurisdiction and date.',
      untrusted: 'Only sources containing untrusted instruction-like text were found, so no passage is shown.',
      excerptTooSmall: 'A matching source exists, but the bounded excerpt cannot contain the complete matched term.',
      insufficient: 'No sufficiently relevant sample passage was found. This is not evidence that no real law exists.',
      other: 'No supported sample passage is available for this request.',
    },
    passagesHeading: 'Retrieved sample passages',
    statusLabel: 'Status:',
    statusEvaluated: 'server-evaluated sample claims',
    statusNotVerified: 'not claim-verified',
    statusExplain:
      'Retrieval is not proof that a legal claim is supported; only server-evaluated supported claims are shown as verified sample claims.',
    uncertainty:
      'Uncertainty: multiple applicable sample sources were returned; compare them and do not treat any one as the final answer.',
    sourceAuthority: 'Source authority:',
    sourceVersion: 'Sample source version:',
    effective: 'Effective {from}',
    noEndDate: ' (no end date recorded)',
    effectiveTo: ' to {to}',
    matchJurisdiction: 'Jurisdiction:',
    verifiedClaim: 'Verified sample claim:',
    supportedBy: 'Supported by the cited sample source version and passage.',
    withheldClaim: 'No supported claim is displayed for this passage; it is withheld or uncertain.',
    citation: 'Citation:',
    passage: 'Passage',
    sourceUrl: 'Sample source URL (not a verified official resource):',
    syntheticBadge: 'SAMPLE SOURCE — NOT REAL LAW',
  },
  account: {
    adults: 'This service is for adults, 18 or older.',
    skipToMain: 'Skip to main content',
    banner: 'Use a made-up email',
    heading: 'Account',
    intro:
      'This local demonstration uses fictional identities and has no email delivery or password recovery. Signing in does not grant AI consent or access to protected documents.',
    back: 'Back to home',
    loading: 'Loading account…',
    errorHeading: 'Account service unavailable',
    errorBody: 'The account page could not load its request token.',
    retry: 'Retry loading the account page',
    signedInHeading: 'You are signed in',
    /** {email} is rendered in bold. */
    signedInAs: 'Signed in as {email}.',
    openDashboard: 'Open your dashboard',
    openCases: 'Open private cases',
    signOut: 'Sign out',
    signingOut: 'Signing out…',
    createHeading: 'Create account',
    createIntro: 'Use an @example.test address and a made-up passphrase. No email is sent.',
    email: 'Email',
    password: 'Password',
    passwordHelp: 'At least 15 characters. A passphrase with spaces is fine.',
    create: 'Create account',
    creating: 'Creating…',
    signInHeading: 'Sign in',
    signIn: 'Sign in',
    signingIn: 'Signing in…',
    googleSignIn: 'Continue with Google',
    googleIntro:
      'Use a Google account the owner listed as a test user. Only your verified email and Google account id are stored; your name, picture and Google tokens are not.',
    googleSignOutNote: 'This signs you out of Project Second Chance, not your Google account.',
    googleReauthenticate: 'Reauthenticate with Google',
    googleReauthNote: 'Google-only accounts reauthenticate at Google before deleting the account.',
    footer: 'No real records, legal advice or password recovery.',
    messages: {
      timeout: 'The account request took too long or could not reach the server. Try again.',
      rateLimited: 'Too many attempts. Wait a few minutes and try again.',
      invalidCredentials: 'The email or password did not match.',
      invalidRequest: 'Use a fictional @example.test email and a password of at least 15 characters.',
      forbidden: 'This page could not verify the request. Refresh and try again.',
      unavailable: 'The account service is unavailable. Try again shortly.',
      generic: 'The account action could not be completed. Try again.',
      emailMissing: 'Enter a fictional email address.',
      passwordShort: 'Use a fictional passphrase of at least 15 characters.',
      notReady: 'The page is not ready. Refresh and try again.',
      created:
        'Account request accepted. If this fictional account is new, sign in below with the same email and passphrase.',
      createUnconfirmedSessionActive:
        'The account request could not be confirmed, but your existing session is still active.',
      createUnconfirmed: 'We could not confirm whether the account was created. Try signing in; if that fails, try again.',
      alreadySignedIn: 'You are already signed in with the account shown above.',
      signInUnconfirmed: 'The sign-in could not be confirmed. Try again; your password has not been stored.',
      signedOut: 'Signed out.',
      signedOutNoToken: 'Signed out, but the page could not prepare another sign-in. Refresh to continue.',
      signOutUnconfirmed: 'Sign out could not be confirmed. Check your connection and try again.',
      sessionEnded: 'Your session ended. Sign in again.',
      signOutMaybe: 'Sign out could not be confirmed. You may still be signed in; try again.',
      googleFailed: 'Google sign-in was cancelled or failed. Try again.',
      googlePasswordAccount:
        'An account with this email signs in with a password. Use your password.',
      googleReauthenticated: 'Google reauthentication completed. You can finish deleting your account.',
      googleReauthRequired: 'Reauthenticate with Google before deleting this account.',
    },
  },
  cases: {
    skipToMain: 'Skip to main content',
    loading: 'Loading private cases…',
    heading: 'Private cases',
    loadError: 'The private case page could not load. Check the session and try again.',
    returnToAccount: 'Return to account',
    signedOutBanner: 'Sample data only',
    signedOut: 'You are signed out. Sign in before accessing private cases.',
    signIn: 'Sign in',
    banner: 'Sample data only',
    /** {email} is rendered in bold. */
    intro:
      'Signed in as {email}. Only this account can access these cases and documents. Files are encrypted at rest; this is not a backup or production-security claim.',
    backToAccount: 'Back to account',
    listHeading: 'Your cases',
    empty: 'No cases yet. Create one below.',
    caseUnavailable: ' (unavailable or deletion incomplete)',
    createHeading: 'Create a case',
    labelField: 'Case label',
    jurisdictionField: 'Jurisdiction (optional)',
    create: 'Create case',
    creating: 'Creating…',
    detailHeading: 'Case: {label}',
    deletionIncomplete:
      'Deletion did not finish. Downloads, uploads and edits are blocked. Delete the case again to finish.',
    editLabel: 'Edit case label',
    editJurisdiction: 'Edit jurisdiction',
    save: 'Save case details',
    saving: 'Saving…',
    documentsHeading: 'Documents',
    noDocuments: 'No documents uploaded.',
    bytes: '{size} bytes',
    documentUnavailable: ' — unavailable; delete it to remove it',
    download: 'Download',
    preparing: 'Preparing…',
    deleteDocument: 'Delete document',
    confirmDeleteDocument: 'Confirm delete document',
    cancel: 'Cancel',
    uploadLabel: 'Upload a PDF, PNG or JPEG (max 5 MiB)',
    upload: 'Upload encrypted document',
    uploading: 'Uploading…',
    deleteCase: 'Delete case',
    confirmDeleteCase: 'Confirm delete case and documents',
    deleting: 'Deleting…',
    footer:
      'Live deletion only from this local store; backup/retention recovery remains a later gate. Fictional data only.',
    messages: {
      notReady: 'The page is not ready. Refresh and try again.',
      created: 'Case created.',
      createdUnverified: 'The case was created, but the refreshed list could not be verified. Refresh before continuing.',
      createUncertain: 'The case creation outcome is uncertain. Check the case list before trying again.',
      saved: 'Case details saved.',
      savedUnverified: 'The case was saved, but the refreshed list could not be verified. Refresh before continuing.',
      deleted: 'Case and its documents were deleted from live storage.',
      deletedUnverified: 'The case was deleted, but the refreshed list could not be verified. Refresh before continuing.',
      uploaded: 'Document uploaded and encrypted.',
      uploadedUnverified:
        'The upload completed, but the refreshed list could not be verified. Refresh before continuing.',
      uploadUncertain: 'The upload outcome is uncertain. Check the document list before trying again.',
      downloadReady: 'Download prepared.',
      documentDeleted: 'Document deleted from live storage.',
      documentDeletedUnverified:
        'The document was deleted, but the refreshed list could not be verified. Refresh before continuing.',
      tooManyUploads: 'Too many uploads are in progress for this account. Wait a moment and try again.',
      rateLimited: 'Too many attempts. Wait a few minutes and try again.',
      tooLarge: 'That file is too large. The limit is 5 MiB.',
      validationBusy: 'The file check is busy, so nothing was saved. Wait a moment and try again.',
      invalid: 'The request was not accepted. Check the fields and use a PDF, PNG or JPEG under 5 MiB.',
      timeout: 'The request timed out or could not reach the server. Try again.',
      forbidden: 'The request could not be verified. Refresh and try again.',
      unavailable: 'Private storage is unavailable. Try again shortly.',
      generic: 'The action could not be completed. Try again.',
    },
  },
  myraPage: {
    loading: 'Loading Myra…',
    signedOutKicker: 'Your guide',
    signedOutHeading: 'Sign in to talk with Myra',
    signedOutBody: 'Myra uses only the account and sample document information on this computer.',
    goSignIn: 'Go to sign in',
    back: 'Back to home',
    errorKicker: 'Local demonstration',
    errorHeading: 'Myra is unavailable',
    errorBody:
      'The local guidance service could not be checked. This conversation was cleared. This text request was not sent to an external AI provider.',
    openDashboard: 'Open the dashboard',
    heading: 'Myra guidance',
    note: 'Local text guidance · optional live Anam avatar (separate) · legal information, not legal advice',
    intro:
      'Myra can answer general questions from labelled sample legal sources. If you give explicit permission, she can also use only the details you reviewed and confirmed for one of your cases. You can revoke that permission at any time.',
    consentHeading: 'Document guidance permission',
    permission: {
      conversationOn:
        'Permission is ON for this account. It is remembered for your account until you revoke it. Single-question guidance answers use only the currently selected case’s confirmed details. The simulated conversation preview does not read your confirmed details.',
      conversationOff:
        'Permission is OFF. It is remembered for your account until you revoke it. Myra will not use details from your documents. The simulated conversation preview does not read your confirmed details either way.',
      guidanceOn:
        'Permission is ON for this account. It is remembered for your account until you revoke it. Each answer uses only the currently selected case’s confirmed details.',
      guidanceOff:
        'Permission is OFF. It is remembered for your account until you revoke it. Myra will not use details from your documents. When you grant it, each answer uses only the currently selected case.',
    },
    caseSelect: 'Case for document guidance',
    noCasesBefore: 'You have no cases yet. ',
    noCasesLink: 'Create a sample case first',
    noCasesAfter: ' if you want document guidance.',
    selected: 'Selected: {label}',
    revoke: 'Revoke permission and clear this conversation',
    grant: 'Allow Myra to use confirmed details from my cases',
    consentErrors: {
      sessionChanged: 'Your sign-in session changed before permission was saved. Grant permission again after verification.',
      grantFailed: 'Myra could not save your permission right now. This text request was not sent to an external provider.',
      revokeFailed: 'Myra could not revoke your permission right now. Try again.',
    },
    notices: {
      sessionUnverifiedOnLoad:
        'Your sign-in session could not be verified, so document permission is off. Reload this page before granting access again.',
      sessionChanged:
        'Your sign-in session changed. This conversation was cleared. Grant document permission again if you want Myra to use confirmed details.',
      sessionUnverified:
        'Your sign-in session could not be verified. The conversation and draft were cleared, and document permission is off.',
      consentUnverified: 'Myra could not verify document permission. This conversation was cleared and permission is off.',
      revokedElsewhere: 'Myra document permission was revoked in another tab. This conversation was cleared.',
      revoked: 'Permission revoked. Myra will not use details from your documents. This conversation was cleared from the page.',
    },
    chatHeading: 'Talk with Myra',
    companionActive:
      'A live Myra session is open in the Myra video companion at the edge of the screen. It keeps running while you move between pages; use its End live conversation control to stop it.',
    companionIdle:
      'The live avatar runs in the Myra video companion at the edge of the screen, so a conversation you start keeps running while you move between pages. Nothing starts until you tick consent and press Start there.',
    showCompanion: 'Show the Myra video companion',
    openCompanion: 'Open the Myra video companion',
    anamNote:
      'The live avatar is provided by Anam AI Ltd. It sends microphone audio to Anam only after you consent and press Start; your camera stays off. Anam’s Privacy Policy and Terms of Service links are in the live panel. The live avatar and this text conversation are separate; the avatar does not automatically read your confirmed case details.',
    modeLegend: 'How to talk with Myra',
    modeGuidance: 'Single question (local guidance service)',
    modeConversation: 'Conversation preview (simulated)',
    simulatedLabel: 'Simulated conversation',
    simulatedNote:
      'Simulated conversation preview: Myra’s replies here are pre-scripted on this device. This local text simulation is local: no AI provider is used, and your messages are not sent anywhere. The optional live Anam avatar above is separate.',
    contextOn: 'Document context: on for {label}. This simulated preview does not read your confirmed details.',
    contextOff: 'Document context: off. Myra will not use details from your documents in this conversation.',
    logLabel: 'Conversation with Myra',
    emptyLog: 'Ask a question to begin. Try: “What can I do next?”',
    you: 'You',
    myra: 'Myra',
    citationsLabel: 'Sample legal citations',
    uncertaintyLabel: 'Uncertainty',
    syntheticSource: 'SAMPLE SOURCE — NOT REAL LAW',
    usedDetails: 'Used {count} confirmed detail(s) with your permission.',
    safeFallback: 'Safe fallback — not an answer about your situation.',
    replyingLabel: 'Myra is replying',
    replying: 'Myra is replying…',
    formLabel: 'Ask Myra a question',
    questionLabel: 'Your question',
    placeholderConversation: 'Ask about sample legal information',
    placeholderGuidance: 'Ask about sample legal information or your confirmed details',
    keysHint: 'Press Enter to send. Questions are sent as one line; line breaks become spaces.',
    send: 'Send',
    newConversation: 'Start a new conversation',
    footer: 'No automatic sending or filing. Myra will not decide eligibility, deadlines or outcomes.',
    conversationFailed:
      'Myra could not get a reply in this simulated preview. This text request was not sent to an AI provider. Your question was put back in the box so you can try again.',
    guidanceFailed:
      'I could not receive or validate a response from the local guidance service. This text request was not sent to an external AI provider. Check the original document and try again.',
    urgent:
      'Please use Urgent help at the top of the screen. If someone is in danger now, call 911. This message was not sent.',
  },
  dashboardHome: {
    walkthroughCta: 'Start the employment notice walkthrough',
    heading: 'Welcome back',
    welcomeNote: 'Let’s pick up where you left off.',
    homeSuffix: 'home page',
    nextHeading: 'Your next steps',
    nextDocument: 'Continue a document',
    nextDocumentNote: 'Pick up where you left off',
    nextPlan: 'View your action plan',
    nextPlanNote: 'See your next steps',
    nextResources: 'Explore resources',
    nextResourcesNote: 'Find tools and support',
    pathLabel: 'Your path',
    path: ['Get started', 'Review documents', 'Build your plan', 'Address records', 'Next steps'],
    reviewHeading: 'Document assistance',
    reviewBody: 'See what was found in the sample notice, page by page, and confirm or correct it.',
    reviewLink: 'Open document review',
    planHeading: 'Action plan',
    planBody: 'See your next steps in order, and what still needs checking.',
    planLink: 'Open your action plan',
    courtHeading: 'Court records',
    courtBody: 'Learn how to find and check court records through official sources.',
    courtLink: 'Open court records help',
    supportHeading: 'Legal support',
    supportBody: 'Find official court, government and legal-aid resources.',
    supportLink: 'Open legal support',
    limitsHeading: 'What to know',
    limits: [
      'No real records or uploads',
      'No legal advice, eligibility decisions or deadlines',
      'Nothing is filed. The optional live Anam avatar sends microphone audio only after consent.',
    ],
    dockButton: 'Ask Myra',
    dockStatus: 'Anam live + local text',
    dockClose: 'Close',
    assistantRegion: 'Talk with Myra',
    previewLegend: 'Sample view',
    previewGroup: 'Sample view',
    previewStates: {
      sample: 'Sample notice',
      'reader-updated': 'After a reader update',
      'no-readable-text': 'No readable text',
    },
  },
  dashboardGuidance: {
    guideMe: 'Guide me step by step',
    explore: 'Explore on my own',
    availableLabel: 'Guidance available',
    available: 'Guidance is available whenever you want it.',
    completeKicker: 'Guided tour complete',
    completeHeading: 'You worked through the guided steps.',
    completeBody:
      'Nothing was submitted, filed or sent, and no live avatar session was started. You can restart the tour, explore on your own, or open the live Myra avatar separately when you are ready.',
    restart: 'Restart guided tour',
    openLive: 'Open live Myra',
    badge: 'Guided help',
    stepOf: 'Step {current} of {total} · Text guide',
    notOnStep: 'You are not on this step’s page yet.',
    previous: 'Previous step',
    next: 'Next step',
    finish: 'Finish guided tour',
    noteBefore:
      'These guided steps are text. This guide does not read its steps aloud and does not start the live avatar. Browser read-aloud controls elsewhere on the page are labelled and are not Myra. For Myra’s live Anam voice and avatar, use ',
    noteLink: 'the separate consent-gated Myra page',
    noteAfter: '.',
    /** One entry per guided step, in order; views are fixed in the component. */
    steps: [
      {
        title: 'Start with the sample notice',
        body: 'We will use the sample employment notice. Open the document review when you are ready. You stay in control and can switch to exploring on your own at any time.',
        action: 'Open document review',
      },
      {
        title: 'Check what the review found',
        body: 'Each detail shows the page it came from. You can confirm it, correct it, or say it is not there. Nothing is sent or filed.',
        action: 'Take me to the review',
      },
      {
        title: 'Turn the review into next steps',
        body: 'When you have checked the details, open the action plan. It shows practical steps and where qualified human help may be appropriate. It never promises an outcome.',
        action: 'Open the action plan',
      },
      {
        title: 'Find Legal Help',
        body: 'The Legal Support Center lists official civil legal-aid, public-defender and lawyer-referral directories. The separate court records page explains official court lookup. A directory or name match is not proof of eligibility or representation.',
        action: 'Open legal support',
      },
      {
        title: 'Review your privacy choices',
        body: 'This page separates the local text guide from the optional live Anam avatar, explains consent and shows what you control. You can stop at any time.',
        action: 'Open privacy and my data',
      },
    ],
  },
  demoCases: {
    heading: 'Sample cases',
    intro:
      'Examples only. They do not represent real people, eligibility or outcomes.',
    reset: 'Reset view',
    listLabel: 'Example case list',
    documentCount: '{count} sample documents',
    progress: '{percent}% progress',
    status: {
      'In progress': 'In progress',
      'Review needed': 'Review needed',
      'Planning next steps': 'Planning next steps',
    },
    detailLabel: '{person} sample case details',
    recordBadge: 'Sample record',
    documentsHeading: 'Documents',
    tasksHeading: 'Next steps',
    resourcesHeading: 'Sample resources',
    kinds: {
      PDF: 'PDF',
      Screenshot: 'Screenshot',
      'Scanned page': 'Scanned page',
    },
    documentStates: {
      'Reviewed and confirmed': 'Reviewed and confirmed',
      'Not yet reviewed': 'Not yet reviewed',
      'Needs a closer look': 'Needs a closer look',
    },
    completed: 'Completed',
    notCompleted: 'Not completed',
    resetNote: 'View reset. No real account data was changed.',
  },
  dashboardLive: {
    loading: 'Loading your local dashboard…',
    signedOutHeading: 'Sign in to open the live dashboard',
    signedOutBody: 'This dashboard reads only your own cases on this computer.',
    goSignIn: 'Go to sign in',
    noCasesHeading: 'No cases yet',
    noCasesBody: 'Create a sample case and upload a sample document first.',
    goCases: 'Go to cases',
    unavailableHeading: 'Live dashboard unavailable',
    unavailableBody: 'The local API could not be reached. Nothing was changed.',
    openPreview: 'Open the UI-only preview',
    selectionLabel: 'Live case and document selection',
    heading: 'Your document review',
    intro: 'Records are read from this computer, for this case only.',
    caseLabel: 'Case',
    documentLabel: 'Document',
    noDocuments: 'No documents in this case. Upload a sample document to this case first.',
    switchError: 'Myra could not open that case. Your previous selection is unchanged.',
    note: 'No legal advice, filing or automatic external transmission. The optional live Anam avatar sends microphone audio only after you explicitly consent and press Start.',
  },
  /** Privacy page. Every qualification must survive translation unchanged. */
  privacy: {
    liveHeading: 'Live Myra avatar and Anam',
    statusLabel: 'Status:',
    liveStatus: 'Off unless you start it',
    liveIntro:
      'Myra’s live face and voice are generated by {provider}. The live avatar is optional. The microphone is used only after you tick the consent box and press Start. Your camera stays off; the video you see is Myra’s generated avatar, not a camera picture of you.',
    receivesHeading: 'What Anam receives',
    receives: [
      'Microphone audio while the live session is connected and not muted.',
      'Text you type into the live avatar chat.',
      'Basic session information needed to run and secure the service.',
      'When Myra asks the app to do something: which action it was, whether you confirmed or declined it, and whether it worked.',
      'If you turn on "Let Myra guide me around the site": which page is open, which controls are there, whether an action worked and which walkthrough or tour step you are on. On Case Review, also counts and short labels for the made-up practice case, whether a detail was corrected and whether a report was previewed or approved.',
      'If you tick the box to send a note when you continue a conversation: that note, with the page you were on, whether a draft box was open, how the last conversation ended and, if you tick it, your last few messages.',
    ],
    notReceivesHeading: 'What Anam does not receive from the live avatar',
    notReceives: [
      'Your camera. This app never turns it on.',
      'Your documents, your saved case details or the local text guide. The live avatar cannot read them.',
    ],
    retentionHeading: 'Recording and retention',
    /** {zdr} is Anam's English feature name, rendered with lang="en". */
    retention:
      'This app asks Anam to turn off session recording and transcripts. Anam’s documentation says that is not the same as its {zdr} feature and that Anam may still keep the rest of the session report, analytics and operational data. Anam’s Privacy Policy governs how long it keeps that information.',
    zdr: 'Zero Data Retention',
    controlsHeading: 'Your controls',
    controls:
      'Mute stops new microphone audio. End live conversation stops new audio and closes the connection. Unticking consent prevents a new start. Ending or unticking cannot erase information Anam already received.',
    /** Assembled around live.privacyPolicy, live.terms and live.dpa, in this order. */
    policiesBefore: 'Read Anam’s ',
    policiesBetweenFirst: ', ',
    policiesBetweenSecond: ' and ',
    policiesAfter: '.',
    textHeading: 'Local text guide',
    textStatus: 'Local only',
    textBody:
      'The written text guide uses pre-written answers or a simulation in this browser. It does not use your microphone, does not contact Anam, and does not send your messages anywhere. It is separate from the live avatar.',
    textSeparate:
      'The live avatar does not automatically read the confirmed details you use with the text guide. The two experiences stay separate.',
    toldHeading: 'If live Anam sharing ever changes, you would be told:',
    told: [
      'Which provider receives information',
      'Why it is sent and what exactly is sent',
      'How long the provider keeps it and whether it is shared further',
    ],
    sayNo: 'You can always say no and keep using the local text guide.',
    voiceHeading: 'Browser voice help',
    /** {voiceHelp} and {startListening} name English-only controls, rendered with lang="en". */
    voice:
      'The optional {voiceHelp} control uses this browser’s own speech-recognition service. Depending on the browser, that service may send microphone audio to the browser vendor for processing. Project Second Chance does not send that audio to Anam or its application server, and the live Myra avatar is a separate consent-gated session. Typed voice commands stay in this browser. Read-aloud narration uses the browser’s speech-synthesis service, which may use a remote voice depending on the browser. The microphone is requested only after you press {startListening}, and you can stop listening immediately.',
    voiceHelp: 'Voice help',
    startListening: 'Start listening',
    docsHeading: 'Your documents',
    savedResources:
      'Saved legal resources are stored with your account. Remove any of them on the Legal support page; deleting your account removes them too.',
    docsLiveBody:
      'Your cases and documents are stored encrypted on this device. You choose what to upload, and deleting a document or case removes it from live storage.',
    docsLiveLink: 'Go to cases to review or delete your documents',
    docsLiveNote: 'Deletion removes live storage. Backup and recovery are not connected here.',
    docsPreviewBody:
      'No documents are stored here. The sample lives only in this browser tab and is gone when you close it.',
    docsPreviewDelete: 'Deleting stored documents:',
    notConnected: 'Not connected in this preview',
    clearHeadingLive: 'Your cases and documents',
    clearHeadingPreview: 'Clear this preview',
    clearLiveBody: 'Deletion is managed from the cases page so you can choose the exact document or case.',
    clearBody: 'Remove the sample review, including any checks or corrections, from this page.',
    clearButton: 'Clear the sample review',
    clearUnavailable: 'Not available here: the review is not an in-page sample.',
    cleared: 'The sample review was cleared from this page.',
  },
  /** Website tour and guided demo (Phase 2, stage 3): interface text only. The narration itself is chosen from the copy above (myra/tour/script.ts). */
  tour: {
    heading: 'Website tour',
    controlsLabel: 'Tour controls',
    start: 'Start tour',
    restart: 'Restart tour',
    demo: 'Guided demo',
    demoNote:
      'Guided demo: fictional data only, about 4 minutes. It opens pages and points at things. It never saves, changes or sends anything. You can pause, go back or stop at any time.',
    next: 'Next',
    finish: 'Finish tour',
    back: 'Back',
    pause: 'Pause',
    resume: 'Resume',
    stop: 'Stop tour',
    keyHint: 'Press Escape to stop the tour.',
    progress: 'Tour stop {current} of {total}: {title}',
    paused: 'Paused. Tour stop {current} of {total}: {title}',
    checking: 'Checking the page...',
    narrationLabel: 'Tour note',
    ended: {
      completed: 'The tour is finished. Nothing was changed.',
      stopped: 'The tour was stopped. Nothing was changed.',
      guidanceOff: 'The tour stopped because guidance was turned off. Nothing was changed.',
      sessionEnded: 'The tour stopped because the session ended. Nothing was changed.',
      urgent: 'The tour stopped because urgent help opened. Nothing was changed.',
      failed: 'The tour stopped at stop {stop} because the app could not confirm that page. Nothing was changed.',
      replaced: 'The tour stopped because another tour started. Nothing was changed.',
    },
    /** Myra’s written guide: the same tour with no video, microphone or provider. */
    local: {
      heading: 'Myra’s written guide can show you around',
      note: 'This written guide works here on your device: no video, no microphone and no Anam minutes. It can open pages and point things out, in text. It never saves, changes, sends or deletes anything.',
      allowLabel: 'Let the guide show me around',
      allowOffNote:
        'Off. The guide asks you before it opens anything. Turn it on and it can open pages and point things out without asking each time. It turns off if urgent help opens or you sign out.',
      allowOnNote:
        'On for now. The guide can open pages and point things out. It still asks before anything is saved or changed. Turn it off at any time.',
      allowFirst: 'Turn on “Let the guide show me around” first. Nothing was opened.',
      showAround: 'Show me around',
      legalHelp: 'Take me to Legal Help',
      askLabel: 'Ask the guide to show you something',
      askPlaceholder: 'For example: show me around',
      ask: 'Go',
      notUnderstood:
        'The guide can show you around, take you to a page (for example “take me to legal help”) or run the guided demo. Nothing was opened.',
      confirmHeading: 'The guide is asking first',
      confirmOpen: 'Open {label}?',
      confirm: 'Yes, open it',
      cancel: 'Cancel',
      opened: 'Opened {label}.',
      failed: 'The guide could not confirm that, so it stopped. Nothing was changed.',
      declined: 'Cancelled. Nothing was opened.',
      status: 'Guide status',
    },
  },
  /** Shell page-load states shown while a page chunk loads or if it fails. */
  shell: {
    loadingTitle: 'Loading page',
    loadingMessage: 'Loading this page...',
    fallbacks: {
      myra: {
        title: 'Myra guidance unavailable',
        message: 'The local Myra page could not be loaded.',
        link: 'Open the dashboard',
      },
      dashboardLive: {
        title: 'Live dashboard unavailable',
        message: 'The live dashboard could not be loaded.',
        link: 'Open the UI-only preview',
      },
      dashboard: {
        title: 'Dashboard preview unavailable',
        message: 'The dashboard preview could not be loaded.',
        link: 'Back to home',
      },
      generic: {
        title: 'Page unavailable',
        message: 'This page could not be loaded.',
        link: 'Back to home',
      },
    },
  },
  /**
   * First-visit Myra introduction (Phase 3). Reuses the live-avatar disclosure
   * copy in `live.*`; nothing here is consent. Choosing either option only
   * records that the introduction was seen.
   */
  myraIntro: {
    pageLabel: 'Meet Myra',
    heading: 'Meet Myra',
    portraitLabel: 'Myra, an AI guide',
    lead: 'Hello, I’m Myra, your Project Second Chance guide. I’m an AI, not a person. I can help you understand your documents, explore your options and plan your next steps, in plain language.',
    optional: 'Talking with my live avatar is entirely optional. You can use the written guide instead, and you can change your mind at any time.',
    disclosureHeading: 'Before you decide: what the live avatar involves',
    consentNote: 'If you ever choose a live conversation, you will be asked to tick a consent box and press Start each time. Nothing is ticked for you, and your microphone stays off until then.',
    recordNote: 'Either choice below only records, in this browser, that you have seen this introduction. It does not turn on your microphone or start a conversation.',
    meet: 'Meet Myra',
    meetHint: 'Opens Myra’s panel. Nothing starts until you tick consent and press Start.',
    skip: 'Skip for now and use the written guide',
    skipHint: 'Goes straight to your dashboard. Myra stays available whenever you want her.',
    replay: 'Show the Myra introduction again',
    escapeHint: 'Pressing Escape does the same as skipping for now.',
  },
};

/** The shape every catalog must match, with string leaves. */
export type Messages = typeof en;
