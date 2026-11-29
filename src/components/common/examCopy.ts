/**
 * Exam copy (runbook S29; CLAUDE.md rules 6 and 7; FR-27 to FR-29). Calm,
 * second person, short. No feedback of any kind before the paper is handed
 * in. Time pressure is allowed in the exam only, and even here it is quiet.
 */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const EXAM_COPY = {
  takeExam: 'Take the topic exam',
  title: 'Topic exam',
  unlocked: 'You have worked through every part. When you are ready, you can take the topic exam.',
  rules: {
    heading: 'Before you start',
    sections: (objective: number, theory: number) =>
      `${plural(objective, 'objective question', 'objective questions')}, then ${plural(theory, 'theory question', 'theory questions')}`,
    time: (minutes: number) => plural(minutes, 'minute', 'minutes'),
    move: 'You can move between questions in a section',
    results: 'You will see your results after you finish',
    timeUp: 'When time is up, a sound plays and your paper is handed in',
  },
  start: 'Start exam',
  starting: 'Getting your paper ready',
  timeLeft: 'Time left',
  objective: 'Objective questions',
  theory: 'Theory questions',
  questionOf: (n: number, total: number) => `Question ${n} of ${total}`,
  marks: (n: number) => plural(n, 'mark', 'marks'),
  typeHint: 'Type your answer',
  previous: 'Previous',
  next: 'Next',
  toTheory: 'Go to the theory section',
  toTheoryNote: 'After this you cannot go back to the objective questions.',
  goOn: 'Go on',
  stay: 'Stay here',
  handIn: 'Hand in my paper',
  confirmHandIn: (unanswered: number) =>
    unanswered === 0
      ? 'Every question has an answer. Hand in your paper now?'
      : `${unanswered === 1 ? '1 question has' : `${unanswered} questions have`} no answer yet. Hand in your paper now?`,
  handInNow: 'Hand in',
  keepWorking: 'Keep working',
  handingIn: 'Handing in your paper',
  timeIsUp: 'Time is up. Your paper has been handed in.',
  handedIn: 'Your paper has been handed in. Your results will show here.',
  savedOffline: 'Your paper is saved. Results will show when you are back online.',
  backToTopic: 'Back to the topic',
  // S31: results.
  seeResults: 'See your results',
  yourResults: 'Your exam results',
  leave: 'Leave the exam? Your time keeps running.',
  leaveYes: 'Leave',
  leaveNo: 'Stay in the exam',
  notOpen: 'The exam opens when you have worked through every part.',
  anotherOpen: 'You have another exam open. Finish that one first.',
} as const;
