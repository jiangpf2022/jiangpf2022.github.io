# Chinese option analysis

Both review systems load a separate versioned Chinese explanation bank. All existing question IDs, answer values, grading, source material and stored progress remain keyed as before. The renderer requires explicit submission and is only called from submitted feedback; retry removes the analysis. Locked questions return before any form or analysis is rendered.

Coverage includes all 1,065 LLM objective records (including archived paper IDs and copied current-paper questions) and 656 Database objective records, including archived history. There are 7,074 option explanations, 246 True/False statements with both alternatives explained, and 27 numerical composite subparts with worked derivations. The active daily LLM bank remains 765 questions; these record totals include paper copies and archived records.

Authoring is stored in `tools/option-analysis-*.txt` in actual option order. `python3 tools/build-option-analysis.py` validates coverage and builds both JSON files; missing explanations fail generation. Short distractor explanations also include the independently authored correct rule for that exact subpart. No topic-level generic explanation is substituted. Tests compare every displayed option and answer against the source, independently recompute 40 numerical legacy cases, and check numerical source-paper reasoning, escaped content, immutable source corrections and pre-submission visibility.

Quiz 5 Q23 OCR placeholders are replaced in the display layer using the original tool-use figure, preserving the original A/B/E answer and question ID. HW3 MC10 now names the 200B/4T pair explicitly after answer shuffling. Four archived Database TF reference paragraphs were aligned with their actual statements; their answers did not change.

Local browser QA covered an LLM paper submission/retry/refresh, a Database core question, a source Checkpoint question, real Quiz 2 Q2 (four independent True/False controls, eight explanation rows), and Final Electronic Q5 (four independent choices, sixteen explanation rows). Strict prerequisite gates, fractional unlock percentage, score/progress persistence, no horizontal overflow and clean console logs were confirmed. Only localhost test progress was changed.

The 16 review check suites passed. Local production generation needs image recompression disabled because the existing mozjpeg binary has an incompatible Mac architecture; the temporary override is outside the repository. Linux Pages CI continues to use the unchanged production build configuration.

Database top progress now has separate paper (7 papers / 86 questions) and mock (10 papers / 130 questions) cards, counting submitted questions independently of reading unlocks and grades. Drafts and retired papers do not increase these totals; old submitted records remain recognized.
