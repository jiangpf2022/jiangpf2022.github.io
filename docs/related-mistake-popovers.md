# Related mistakes at each explanation sentence

Both review readers display the learner's actual historical mistakes when hovering a colored sentence or activating its error-count badge. The preview includes the question stem and choices, this sentence's related error count, corrected/pending status, and a direct entry into single-question mistake practice. Corrected historical mistakes remain visible. Questions and subparts unrelated to that precise sentence are excluded. No answer key or rationale is exposed in the preview.

A single delegated popover lives outside the reading paragraphs to avoid clipping. It supports pointer movement into the card, a pinned click/tap mode, Escape and explicit close, ArrowDown into its actions, viewport clamping, and cleanup when navigating or scrolling away. All question content is escaped; opening a preview does not change attempts or progress. Starting a retry uses the existing mistake-practice state and preserves submitted exam grades.

Source completeness was audited separately. Three missing Practice/Worked groups from the uploaded database PDFs were restored with nine independent response fields and source solution images. They append after existing questions so old positions and IDs remain stable. The checkpoint bank is now 377 items. This does not claim complete import of the online dbcourse bank.

Validation covers markup filtering, historical corrected questions, duplicate counts, exact wrong subparts, escaping, source exercises and independent FD closure calculations. Browser checks exercised both courses' real question previews, Escape, keyboard action focus, direct retry, hidden pre-submit answers and restored subpart fields. All interactive testing used localhost.
