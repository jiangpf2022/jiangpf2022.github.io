# Reading impact preview

Each knowledge section in both courses starts with its actual contribution to exercise unlock progress. All 61 LLM and 103 required Database sections are covered. The 40 LLM and 27 Database active collections produce 944 section/collection links. Full Quizzes, per-lecture Checkpoints, homework choices, specialist exercises and current papers are included where applicable. Optional sections, retired papers and duplicate per-lecture views of the same Quiz are excluded.

The preview uses the same sentence-evidence prerequisites and floor-percent calculation as real gates. It shows the before/after percentage, difference in percentage points, knowledge count and number of questions for which this section is the last missing prerequisite. Already-read sections show their contribution against the counterfactual state without that section; opening a preview grants no progress. Marking read uses the existing read flags and never modifies answers, scores, mistakes or completion counts.

Four collection rows are initially visible; the rest expand in place. Each target opens its existing collection. There is a mark-read button only while unread. Existing footer controls still work, including cancellation, and refresh restores the read flag. The text distinguishes knowledge unlock progress from question completion.

Tests independently check every active section and target, actual collection gate equivalence, first/last prerequisite effects, complete question unlock counts, already-read accounting, no state mutation, safe labels and no answer exposure. Local browser QA confirmed Database L01 Checkpoint 0→12% and LLM Quiz 1 8→16%; neither changed submitted-answer totals. Target navigation, expand-more, reload and no console errors/overflow were verified.
