# COMS E6998 review

Published route: `/blog/review/llm/`. Static assets are copied verbatim by the existing `review/**` Hexo skip-render rule. Styles reuse the database review base, with a separate LLM app and storage key so database progress is independent.

## Source coverage

`review.pdf` is the complete supplied 309-page PDF, byte-for-byte. `source-manifest.json` records SHA-256 for the review and all ten lecture files. The extractor creates canonical question, note and solution crops, preserving math and raster charts. Physical PDF page numbers are used throughout; the book's printed folios are offset.

- 61 topics, 183 keyed core MCQs.
- 122 Quiz 1–5 original questions: 110 choice questions and 12 composite/numeric questions. Every question has one primary topic from the PDF appendix and appears once in the course checkpoints. Quiz and checkpoint modes use the same IDs.
- 49 individual written drills in 11 sets.
- 10 mock papers, each 10 MCQs (20 points) and 4 written questions with four subparts each (80 points).
- All 309 pages, including cheat sheets, source keys, verification appendices and the 12-page illustrated supplement, remain readable.

The supplied Lecture 7 has 161 physical pages, whereas the review references a 175-page version. Topic 41 (DistServe) has no matching section in this source and is explicitly marked. Topics 42 and 43 link to actual physical pages 102–143 and 144–161. Other 57 source ranges fit the supplied PDFs/PPTX. Lecture 3 is explicitly labeled Spring 2026. Topic 61 is a Quiz supplement, not an invented lecture.

## Behavior and grading

Study/quiz/drill answers appear only after submission. Retrying hides the previous solution and appends to history on the next submission. Wrong-answer history and written work flagged for review remain available after correction. Written exercises use explicit self-assessment, not purported automatic semantic grading.

Mock exams reveal all solutions only after submission. Timed sessions store an absolute deadline, including time away from the page, and submit when the app next detects expiration. Choice questions are scored all-or-nothing; written subparts accept 0–5, with incomplete self-scores clearly shown in the total. Restarting resets that paper's current draft and preserves prior attempts in the wrong-answer history.

Numeric source keys use absolute rounding tolerances of half the source's last decimal: two decimal places for Quiz 1 and three for Quiz 4. String answers normalize case, whitespace, underscores and common Unicode dashes. Source-specific memory assumptions and calculations remain available in pages 292–297; no answer is silently replaced by a different convention.

State is local to `coms-e6998-final-review-v1`. Exports identify `COMS-E6998`, and imports validate shape, known IDs and score bounds. There is no account synchronization. No server-side code runner or arbitrary code execution is introduced.

## Rebuild and checks

Run `tools/build-llm-review.py` with Python/PyMuPDF, (which also runs `tools/build-llm-readable-text.py`), then `tools/build-llm-sources.py` if the user-supplied originals are available at the paths declared in those scripts. Production builds need neither Python nor the source paths; generated data and assets are committed.

`npm run test:llm-review` validates coverage, source hashes, assets, selected independently checked keys, scoring, negative grading cases, history, backup restoration and malformed imports. The existing GitHub Pages workflow runs this check before publishing.

## Wrong-answer practice and topic summaries

Both course systems now offer pending-only or historical wrong-answer queues, with optional topic filtering. Queues contain only captured wrong-question IDs, preserve their order while the learner corrects them, and survive reload and progress backup. Solutions are hidden for each new retry. Historical counts do not reset after correction. Shared analytics rank topics by cumulative errors and generate factual, count-based review suggestions. Multi-topic questions contribute to each referenced topic, with an explicit counting notice.

LLM topic tags use the PDF's original-quiz index and 40-question mock Part B index where provided. The 100 mock MCQs and 49 drills use separately maintained study tags in `tools/llm-topic-tags.json`, clearly labeled as curated rather than official. Written work counts at most once per submitted attempt even if its self-assessment is changed repeatedly. Retrying an exam question in the wrong-answer queue does not change the submitted paper's score. Database composite exam questions are retained in the queue but explicitly excluded from precise topic totals when they have no source topic mapping.

`npm run test:mistake-practice` checks filtering, repeated-topic deduplication, totals, session validation, cumulative history and frozen exam scores. Browser QA covers complete wrong-only sessions including core, checkpoint, SQL, True/False, written self-assessment and LLM work.
