# COMS E6998 review

Published route: `/blog/review/llm/`. Static assets are copied verbatim by the existing `review/**` Hexo skip-render rule. Styles reuse the database review base, with a separate LLM app and storage key so database progress is independent.

## Source coverage

`review.pdf` is the complete supplied 309-page PDF, byte-for-byte. `source-manifest.json` records SHA-256 for the review and all ten lecture files. The extractor creates canonical question, note and solution crops, preserving math and raster charts. Physical PDF page numbers are used throughout; the book's printed folios are offset.

- 61 topics, 183 keyed core MCQs.
- 122 Quiz 1–5 original questions: 110 choice questions and 12 composite/numeric questions. Every original question retains its ID, original key, topic mapping and history in the Quiz 1–5 mode.
- 300 independently authored lecture checkpoints in `checkpoints.json`: exactly 30 for each Lecture 1–10, including 67 multi-select questions and 74 independently recomputed calculation cases. They have separate stable IDs, detailed explanations and links to actual lecture ranges. They are explicitly labeled as independent practice, not official or extracted Quiz questions. The supplement is retained in original Quiz mode; unavailable DistServe source material is not silently presented as a supplied-lecture checkpoint.
- 149 individual drills: all 49 original written drills in their original 11 sets, plus 100 independent advanced drills in 10 new lecture sets. Each Lecture 1–10 has four single-choice, two multi-select and four three-part written questions. The 40 new written questions provide 120 separate answer fields and step-by-step English reference solutions. The 100 scenarios cover all 59 topics with matching supplied lecture ranges; the unavailable DistServe source and Quiz-only container supplement are not presented as newly sourced drills.
- 10 mock papers, each 10 MCQs (20 points) and 4 written questions with four subparts each (80 points).
- All 309 pages, including cheat sheets, source keys, verification appendices and the 12-page illustrated supplement, remain readable.

The supplied Lecture 7 has 161 physical pages, whereas the review references a 175-page version. Topic 41 (DistServe) has no matching section in this source and is explicitly marked. Topics 42 and 43 link to actual physical pages 102–143 and 144–161. Other 57 source ranges fit the supplied PDFs/PPTX. Lecture 3 is explicitly labeled Spring 2026. Topic 61 is a Quiz supplement, not an invented lecture.

## Behavior and grading

Study/quiz/drill answers appear only after submission. Retrying hides the previous solution and appends to history on the next submission. Wrong-answer history and written work flagged for review remain available after correction. Written exercises use explicit self-assessment, not purported automatic semantic grading.

All 89 original written LLM questions retain native, complete question text; the 40 added written drills have 120 independently saved subparts and native English reference solutions. Each of the 40 mock Part B questions has four independently saved answer boxes, labeled with the actual (a)–(d) subquestion and points. The shared `written-parts.mjs` also renders three subquestions for all 96 database exam written questions, and separates explicit or curated compound checkpoint tasks. Database written drills use the same renderer for explicit subparts. Original figures and reference-solution images remain available.

Old single-box answers remain visible in a separate read-only “更新前的整题答案” panel. Migration never assigns the whole old answer arbitrarily to part (a), discards it, or resets completion and submitted grades. A partially entered new multi-part answer is not counted complete until every part is filled. Existing storage keys, wrong histories and source IDs are retained. The 300 new questions use a distinct checkpoint navigation-position key and are included in progress, search, wrong-only queues, topic totals and backup validation.

Mock exams reveal all solutions only after submission. Timed sessions store an absolute deadline, including time away from the page, and submit when the app next detects expiration. Choice questions are scored all-or-nothing; written subparts accept 0–5, with incomplete self-scores clearly shown in the total. Restarting resets that paper's current draft and preserves prior attempts in the wrong-answer history.

Numeric source keys use absolute rounding tolerances of half the source's last decimal: two decimal places for Quiz 1 and three for Quiz 4. String answers normalize case, whitespace, underscores and common Unicode dashes. Source-specific memory assumptions and calculations remain available in pages 292–297; no answer is silently replaced by a different convention.

State is local to `coms-e6998-final-review-v1`. Exports identify `COMS-E6998`, and imports validate shape, known IDs and score bounds. There is no account synchronization. No server-side code runner or arbitrary code execution is introduced.

## Rebuild and checks

Run `tools/build-llm-review.py` with Python/PyMuPDF, (which also runs `tools/build-llm-readable-text.py`), then `tools/build-llm-sources.py` if the user-supplied originals are available at the paths declared in those scripts. After rebuilding either course's source data, run `tools/build-written-parts.py` to add written question structure. Run `tools/build-llm-drill-additions.py` to compile the separate 100-question advanced drill bank, then `tools/build-sentence-evidence.py` to append its explicit per-question/per-part minimal principles into the existing English reading body. Original questions and sentence anchors remain intact. Run `tools/build-llm-checkpoints.py` to compile `tools/llm-checkpoint-authoring.txt` into the separate 300-question bank. Option permutations are deterministic and single-answer positions are balanced and shuffled within each lecture. Production builds need neither Python nor the source paths; generated data and assets are committed.

`npm run test:llm-review` validates coverage, source hashes, assets, selected independently checked keys, scoring, negative grading cases, history, backup restoration and malformed imports. The existing GitHub Pages workflow runs this check before publishing.

`npm run test:review-checkpoints` verifies 10×30 coverage, references, original/blog-bank stem uniqueness, every one of the 16 possible answer sets per new question, answer-position balance, 74 independent numerical calculations, complete subquestion extraction, literal-text escaping, legacy-answer migration, and actual database/LLM backup validators. Browser acceptance checks cover hidden/revealed solutions, wrong-question capture, independent answer persistence after reload, preserved old whole answers and scores, and 390px layouts without horizontal overflow in both courses.

## Wrong-answer practice and topic summaries

Both course systems now offer pending-only or historical wrong-answer queues, with optional topic filtering. Queues contain only captured wrong-question IDs, preserve their order while the learner corrects them, and survive reload and progress backup. Solutions are hidden for each new retry. Historical counts do not reset after correction. Shared analytics rank topics by cumulative errors and generate factual, count-based review suggestions. Multi-topic questions contribute to each referenced topic, with an explicit counting notice.

LLM topic tags use the PDF's original-quiz index and 40-question mock Part B index where provided. The 100 mock MCQs and 49 drills use separately maintained study tags in `tools/llm-topic-tags.json`, clearly labeled as curated rather than official. Written work counts at most once per submitted attempt even if its self-assessment is changed repeatedly. Retrying an exam question in the wrong-answer queue does not change the submitted paper's score. Database composite exam questions are retained in the queue but explicitly excluded from precise topic totals when they have no source topic mapping.

`npm run test:mistake-practice` checks filtering, repeated-topic deduplication, totals, session validation, cumulative history and frozen exam scores. Browser QA covers complete wrong-only sessions including core, checkpoint, SQL, True/False, written self-assessment and LLM work.

## Advanced drill expansion (2026-12-08)

The advanced sets are shown before the 11 original sets without changing original group IDs, question order, stored positions or source data. Their IDs use the `advanced-drill-lNN-NN` namespace and groups 101–110. The separate bank is merged before restoring local progress. Search, the overall drill progress card, mistake queues, related-question hover cards, and explanation-sentence colors include the new questions. Reference solutions appear only after submission; written answers use explicit self-assessment, not automatic semantic grading.

`npm run test:llm-advanced-drills` checks 10×10 composition, all 16 answer subsets for each of the 60 choices, 120 written fields, English text, source ranges, 59-topic coverage, unique stems across the original/checkpoint banks, independently recomputed numeric results, legacy/new answer coexistence and preserved wrong-only queues. Single-answer positions are balanced 10 per letter across the 40 new single-choice questions.

The supplied lecture files remain the primary source for principles. Independent spot checks also consulted [LoRA](https://arxiv.org/abs/2106.09685), [FlashAttention](https://arxiv.org/abs/2205.14135) and [DeepSeekMath](https://arxiv.org/abs/2402.03300); the authored scenarios are not official exam questions.
