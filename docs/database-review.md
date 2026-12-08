# Database final review

The standalone study tool is published at `/blog/review/database/` by the existing
`.github/workflows/pages.yml` workflow. Pushing `main` builds the Jekyll homepage
and Hexo blog, merges both, and deploys the combined Pages artifact.

`blog-src/source/review/database/` is copied unchanged by Hexo `skip_render`.
The navigation, My Learning page and review announcement all link to it.

The source PDF is retained byte-for-byte as `review.pdf`. `content.json` includes
all 150 visible page texts and 104 structured topics with 312 questions, original
choices, answer keys and rationales. Page JPEGs preserve formulas and table layout.

To regenerate static content after replacing the PDF, install PyMuPDF in a Python
environment, then run `python tools/build-database-review.py` from the repository
root. The script asserts 150 pages, 104 consecutive topics, 10 lessons and three
valid question/answer groups per topic. Python is not needed in CI.

Progress uses the versioned localStorage key `coms-w4111-final-review-v1`. Each
question keeps its latest 50 timestamped submissions. Rationales appear only after
submitting, and retry hides the previous answer until resubmission. Mistake history
retains corrected questions. Read topics, bookmarks, PDF pages, notes and written
answers share the same local backup. Import validates IDs, choices and dates and
recomputes correctness against the checked-in answer key. Import explicitly asks
before replacing local progress. This tool does not use the existing Supabase
account or claim cross-device sync; users can export/import JSON backups.

Free-response written drills and written exam questions use self-assessment. Choice, True/False and supported SQL work use the grading described below.
Reference solutions are those provided in the uploaded PDF, not official keys.

## Lesson checkpoints

All 341 pages labelled Question are retained, including survey items. The 2026-12-08 audit additionally restored two L06 Practice groups and the L09 worked star-schema exercise that the original heading-based extraction missed.
L08/L09 worked review problems and four explicitly labelled L07 adaptations are
also included. The exact physical source-page inventory is asserted by
`tools/test-database-review.mjs`:

| Lesson | Checkpoint items | Physical question pages |
| --- | ---: | --- |
| L01 | 25 | 74–98 |
| L02 | 31 | 80–110 |
| L03 | 54 | 69–122 |
| L04 | 69 | 108–176 |
| L05 | 61 | 113–173 |
| L06 | 42 | Practice groups 5–15 / 16–19; questions 122–161 |
| L07 | 4 | Adaptations from examples 16, 26, 33, 43 |
| L08 | 49 | Worked questions 6/15; exercises 122–168 |
| L09 | 4 | Worked questions 5/13/22; star-schema example 74–77 |
| L10 | 14 | 45–58 |

The 353 source/adapted items contain 250 independently keyed choice questions, 100 written
questions and three ungraded classroom surveys. Another 24 independent English questions
bring the merged lesson checkpoint bank to 377. Restored Practice/Worked groups append
after the previous 374-item sequence and retain a separate source ledger. The independent keys and 88
written reference answers are in `tools/database-checkpoint-keys.json`; the other
nine written items retain their worked source slides. These are reference
solutions, not instructor-provided official keys. Every question has a source page
image; complete copies of all ten supplied handouts are retained.

Regenerate using `python tools/build-database-checkpoints.py --input-dir DIR` in
the PyMuPDF environment. Printed slide labels can differ from physical PDF pages;
all tool links consistently use physical pages.

## Exam mode and SQL grading

`exams.json` contains all 13 questions for each of 10 mock and two original papers.
The question navigator, answered count, timer, inputs, submitted state and self
scores persist. Reference solutions stay hidden until whole-paper submission.
True/False contributes 10 automatically scored points, and Q03/Q04/Q13 contribute
12 SQL points; the other eight questions require clearly labelled self assessment.

The SQL worker runs PostgreSQL locally with vendored PGlite 0.6.2 (Apache-2.0;
license included under `vendor/pglite`). It is loaded only on first SQL execution.
Each question compares against the PDF reference SQL on four reset databases:
base data, boundary/null/zero cases, varied records and empty tables. Comparison
uses multisets, positional columns, and normalized numeric values; aliases and
row order are ignored. Mock 5 Q04 explicitly accepts its optional department
column. Query text is wrapped as a SELECT subquery inside a read-only transaction;
multi-statement writes are rejected and results are bounded to 5,000 rows. A
30-second worker watchdog terminates runaway SQL without freezing the main UI.
The grader accepts equivalent queries but finite fixtures do not prove equivalence
for every possible database. Test scores are study feedback, not official grading.

The CI test runs all 36 reference queries against all four fixtures and requires a
nonempty positive witness for every task. It also rejects known incorrect COUNT(*),
split-object JSON matching, SUM(DISTINCT credits), and incomplete division queries.
Core, checkpoint and exam mistakes share the mistake view, including corrected
records. Export/import includes all three learning modes.

Source coverage refers to the supplied PDF handouts. The online dbcourse Practice bank, lesson-unit exercises and official checkpoint quizzes have not been completely imported, so these counts do not establish complete official-bank coverage.
