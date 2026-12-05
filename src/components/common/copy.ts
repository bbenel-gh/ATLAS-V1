/**
 * Every line a pupil reads on the account screens, in one file (runbook S12),
 * so wording can be replaced without code changes.
 *
 * The AI notice is the approved text in specs/B2-ai-notice.md (D-43); the
 * data protection consultant still confirms it (specs/prd.md section 10).
 * Keep it under 80 words (FR-3); pupilCopy.test.ts checks.
 *
 * Calm, second person, short sentences. No exclamation marks, no em dashes
 * (CLAUDE.md rule 7).
 */
export const COPY = {
  notice: {
    title: 'Before you start',
    body:
      'ATLAS is a learning app. A computer program called AI reads some of your answers. ' +
      'It looks at what you write to see how you are thinking. It does not see your name. ' +
      'If you send a photo of your writing, the photo is deleted once your words are saved. ' +
      'The AI can make mistakes. A teacher can check its work. If something feels wrong, tell your teacher.',
    button: 'I understand',
  },
  waiting: {
    body: 'You are all set. Your teacher will let you start soon.',
    button: 'Check again',
  },
  lock: {
    notYou: 'Not you?',
  },
  signIn: {
    welcome: 'Welcome to ATLAS',
    typeCode: 'Type the code your teacher gave you.',
    next: 'Next',
    choosePin: 'Choose a 4-digit PIN. Keep it secret.',
    again: 'Type it again.',
    noMatchTwice: 'Those did not match. Try again.',
    typePin: 'Type your PIN.',
    wrong: 'That code and PIN did not match. Try again.',
    rateLimited: 'Too many tries. Please wait a minute and try again.',
    failed: 'Something went wrong on our side. Try again.',
    changeCode: 'Change code',
    locked: (minutes: number) =>
      `Too many tries. Please wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, or ask your teacher.`,
  },
  /**
   * Onboarding (runbook S14). The three "would you rather" questions and
   * their option labels are approved in specs/B3-playful.md (D-42).
   */
  onboarding: {
    progress: (step: number) => `Step ${step + 1} of 4`,
    next: 'Next',
    nameQuestion: 'What should I call you?',
    nameLabel: 'Your name',
    classQuestion: 'Which class are you in?',
    interestsQuestion: 'What do you enjoy? Pick up to 4.',
    tooMany: 'You can pick up to 4.',
    interestLabels: {
      football: 'Football',
      music: 'Music',
      farming: 'Farming',
      stories: 'Stories',
      cooking: 'Cooking',
      market: 'Market',
      animals: 'Animals',
      'phones and computers': 'Phones and computers',
    },
    choices: {
      radio: {
        question: 'Would you rather fix a broken radio, or find out why it broke?',
        options: { fix: 'Fix the radio', why: 'Find out why it broke' },
      },
      farm: {
        question: 'Would you rather plant a new farm, or sell at the market?',
        options: { plant: 'Plant a new farm', sell: 'Sell at the market' },
      },
      song: {
        question: 'Would you rather learn a new song, or write a new story?',
        options: { song: 'Learn a new song', story: 'Write a new story' },
      },
    },
    thanks: (name: string) => `Thank you, ${name}. Let's start.`,
    go: 'Go to my lessons',
  },
  /** Home (runbook S15, specs/framework.md stage 2, FR-8, FR-9). */
  home: {
    greeting: (name: string) => {
      const n = String(name).trim();
      return n ? `Hello, ${n}.` : 'Hello.';
    },
    recommended: 'Recommended for you',
    recommendedEmpty: 'Nothing here right now. Choose a topic below.',
    choose: 'Choose a topic',
    comingSoon: 'Coming soon',
    parts: (n: number) => `${n} ${n === 1 ? 'part' : 'parts'}`,
    progress: (done: number, total: number) => `${done} of ${total} parts done`,
    setByTeacher: 'From your class',
    reteach: "Let's look at this part again.",
    // S31: a part that lost marks in the latest exam.
    examRevise: 'Your exam showed this part is worth another look.',
    reteachLabel: (code: string) => `Part ${code}`,
    /** A moved-on part in Recommended (runbook S23 item 5). */
    waiting: 'Waiting for you',
    recheck: (title: string) => `Three quick questions on ${title}.`,
    recheckLabel: 'Check in',
    nudgeTitle: "I'd suggest this first, here's why.",
    nudgeReason: (titles: string) => `This topic builds on ${titles}. Starting there can make this one easier.`,
    nudgeGo: (title: string) => `Go to ${title}`,
    nudgeAnyway: 'Take me to the class topic anyway',
    refreshing: 'Updating',
  },
  /** The board video (specs/video-board.md P4, P5, P9, P10). */
  board: {
    tapToContinue: 'tap to continue',
    tapToPause: 'Lesson video. Tap to pause.',
    tapForSound: 'Tap for sound',
    watchAgain: 'Watch again',
    /** P12 (D-82): the stream stopped for lack of network. It carries on by itself when the connection returns. */
    waiting: 'Waiting for the internet. Your lesson will carry on.',
    tryAgain: 'Try again',
    /** P11 seek hints, shown for about a second in the board handwriting. */
    back10: 'back 10 s',
    forward10: 'forward 10 s',
    backHold: 'going back',
    forwardHold: 'going forward',
    /** P11 for screen readers, which cannot double tap the board. */
    a11yBack: 'Back 10 seconds',
    a11yForward: 'Forward 10 seconds',
    breadcrumb: (level: string, subject: string, topic: string) =>
      [level, String(subject ?? '').replace(/^Integrated /, '')].filter(Boolean).join(' ') + ` · ${topic ?? ''}`,
  },
  /** The topic screen. Lessons stream live (D-82); there is no download. */
  topic: {
    notFound: 'This topic is not ready yet.',
    overview: 'Overview',
    /** D-82: the quiet quality choice under the overview board (was on the download screen, D-46). */
    quality: 'Clearer video',
    qualityHint: 'Clearer video uses more data.',
    qualityLabel: (q: string) => `${q}p`,
    loadFailed: 'This topic did not open. Try again.',
    videoMissing: 'This video is not ready yet. Try again.',
    /** The parts list under the overview (runbook S23 item 6). Quiet words, no ticks. */
    parts: 'Parts',
    partStatus: { done: 'Done', inProgress: 'In progress', waiting: 'Waiting for you', notStarted: '' },
    openPart: (code: string, title: string) => `Part ${code}. ${title}`,
  },
  /** After the overview video (runbook S17, FR-11, FR-12). Never a grade. */
  overview: {
    tellFriend: 'Tell a friend what this video was about, in one or two sentences.',
    confusing: 'Which part felt confusing?',
    send: 'Send',
    skip: 'Skip',
    thanks: 'Thanks. That helps me choose how to teach this.',
    next: 'Go to the first part',
  },
  /** The segment screen, part 1 (runbook S21, FR-15). Never a verdict here. */
  segment: {
    part: (n: number, total: number) => `Part ${n} of ${total}`,
    yourTurn: 'Your turn',
    typeHint: 'Type your answer',
    chooseInstead: 'Choose an answer instead',
    typeInstead: 'Type my answer instead',
    next: 'Next',
    workedExample: 'Here is a worked example. Read it, then try the question.',
    workedExamplePhoto: 'A photo for the worked example',
    notReady: 'This part is not ready yet.',
    /** Outcomes (runbook S23, FR-19, FR-20, FR-24, FR-26a with D-48). */
    wellReasoned: 'Well reasoned.',
    anotherWay: "Let's look at it another way.",
    comeBack: "We'll come back to this one. You're not behind.",
    nextPart: 'Next part',
    relearn: 'Relearn',
  },
  offline: 'No connection. Check the data and try again.',
  /** S39: the screen error boundary (runbook S39 item 2, word for word) and an address with no page. */
  screenError: 'Something went wrong on this screen. Try again.',
  notFound: 'This page is not here.',
  notFoundButton: 'Go to my lessons',
  /** D-85: the pupil's own look, kept on this phone. */
  settings: {
    open: 'Change how ATLAS looks',
    title: 'Your look',
    intro: 'Choose how ATLAS looks on this phone. You can change it any time.',
    colours: 'Colours',
    style: 'Style',
    back: 'Back',
    previewTitle: 'Materials',
    previewLine: 'This is how your lessons will look.',
    previewButton: 'Continue',
    noBlur: 'On this phone, glass is frosted instead of blurred, so your lessons stay smooth.',
    palette: {
      night: { name: 'Night', hint: 'Navy, white and pink' },
      classic: { name: 'Classic', hint: 'Cream, ink and orange' },
    },
    styles: {
      flat: { name: 'Flat', hint: 'Clean and simple' },
      glass: { name: 'Glass', hint: 'Frosted glass' },
      soft: { name: 'Soft', hint: 'Gently raised' },
      clay: { name: 'Clay', hint: 'Round and puffy' },
      liquid: { name: 'Liquid glass', hint: 'Clear and shiny' },
    },
  },
} as const;
