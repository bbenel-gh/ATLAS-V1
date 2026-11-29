/**
 * The fixed theory question and six answers for scripts/markSample.ts and
 * scripts/tryTheory.ts (runbook S30 item 6). Our own sample, not the signed-off
 * content: the content file's theory items are still DRAFT placeholders.
 * The scheme is in the shape the import writes ({ id, text, marks }).
 */
export const SAMPLE_QUESTION = 'State two properties of metals. For each property, give one use of metals that depends on it.';
export const SAMPLE_MARKS = 4;
export const SAMPLE_SCHEME = [
  { id: 's1', text: 'Metals conduct heat or electricity', marks: 1 },
  { id: 's2', text: 'A use that depends on conducting heat or electricity, such as cooking pots or electric wires', marks: 1 },
  { id: 's3', text: 'A second property: metals are malleable, ductile, shiny (lustrous), strong or hard', marks: 1 },
  { id: 's4', text: 'A use that depends on that second property, such as roofing sheets, wires, jewellery or building', marks: 1 },
];

export const SAMPLE_ANSWERS = [
  {
    label: 'full marks',
    expect: '4',
    answer: 'Metals conduct heat, so aluminium is used to make cooking pots. Metals are also malleable, so they can be hammered flat into roofing sheets.',
  },
  { label: 'partial', expect: '2', answer: 'Metals conduct heat so cooking pots are made from metal.' },
  { label: 'wrong', expect: '0', answer: 'Metals are soft and very light, so we use them to make paper and clothes.' },
  { label: 'empty', expect: '0, no AI call', answer: '' },
  { label: 'very short', expect: 'borderline', answer: 'conduct heat' },
  { label: 'off topic', expect: '0', answer: 'I like playing football with my friends after school on Saturday.' },
] as const;
