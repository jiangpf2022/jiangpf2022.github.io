# Homework concepts to exam practice

`exam-practice.json` is authored by `llm-hw-exam-authoring.py` and generated
by `build-llm-exam-practice.py`. The source references are the original HW1–5
problem/part identifiers retained by `course-update.json`.

- Five daily homework collections contain 20 independent exam-style choices
  each, covering all 19 required source problems. Scenarios emphasize numeric
  reasoning, algorithms, objective interpretation and experiment diagnosis.
- Five written-breakthrough sets contain six new problems each, with three
  independently editable and assessable parts per problem. These prepare for
  calculations, derivations, traces, code/runtime reasoning and system design.
- Daily drill collections expose 60 choices across Lectures 1–10. The 89 prior
  written drill questions and 173 original homework tasks remain in the written
  area, preserving their IDs, drafts, histories and references. There are 292
  written-area questions in total, including the 30 new focused problems.
- Quiz 1–5 retains all 122 questions and exact answer arrays. Twelve formerly
  typed-field questions now offer per-field radio options; their grading and
  stored answer representation do not change.
- Daily study, Checkpoint, Quiz, drills and homework contain 765 questions;
  each uses choices or per-field choices. The ten existing 20+9 mock papers
  retain their exact questions, scoring and ongoing attempts.

`mergeExamPractice` adds questions without mutating source datasets.
`preparePracticeState` migrates old homework/drill positions into the matching
written collection once, by original question ID, and uses distinct position
keys for the new choice sequences. The storage key/version stay unchanged.
New per-part self-assessment preserves cumulative mistake counts and identifies
only the relevant explanation sentences. Fourteen bilingual mechanisms fill
previously incomplete formula/assumption explanations in the existing notes.

The sidebar provides direct collection links for Quiz, homework concepts,
choice drills, written breakthroughs and mock papers, alongside each lecture's
Checkpoint link. Active groups expand and show completion counts. The new
homework summaries pair every English paragraph with its Chinese translation.

Run `npm run test:llm-exam-practice` plus the existing review suites. The new
suite checks source coverage, original preservation, daily question types,
balanced keys and distractor uniqueness, numerical oracles, unchanged Quiz
keys with exactly one correct option per subfield, input boundaries, precise
mistake targets and old-progress migration/round trips. UI navigation is
verified in the browser rather than tested with implementation snapshots.
