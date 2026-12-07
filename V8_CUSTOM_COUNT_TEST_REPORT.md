# Workshop AI 8.0 — Custom Count Generation & Boundary Test Report

**Test Suites Executed:**
- Backend Pytest: `backend/tests/test_phase8_custom_generation.py` (`6/6` passed inside full `49/49` suite)
- Frontend Vitest: `frontend/src/__tests__/WorkshopAI_v80_Spatial.test.jsx` (`4/4` passed inside full `37/37` suite)

---

## 1. Tested Boundary Matrix

| Target Feature | Valid Inputs Verified | Invalid / Edge Cases Rejected or Handled Safely | Verification Status |
|---|---|---|---|
| **Flashcards Quantity** | `1`, `5`, `10`, `17`, `30`, `50`, `100` (multi-batch auto-chunked at `10`/batch + deduplicated) | `0`, `-1`, `101`, float `3.5`, boolean `True`, string `"ten"` rejected cleanly with HTTP `422` (`models.py`) and blocked inline in UI (`GenerationConfig.jsx`) | **PASSED** |
| **Flashcards Dedup & SM-2 History** | Duplicate `Concept Question #1?` injected into batch 2 filtered automatically; `append_to_deck=true` preserves existing card `interval_days` and `repetitions` | 2 consecutive empty unique batches stop cleanly without hallucinating duplicate cards | **PASSED** |
| **Partial Failure / `429` Exhaustion** | Batch 2 receives HTTP `429 rate_limit_exceeded` (`x-should-retry: false`) after Batch 1 succeeded -> returns Batch 1 verified cards (`status="partial"`) + `X-Partial-Warning` | Zero fabricated filler items; SM-2 deck intact | **PASSED** |
| **Progressive Job Cancellation** | `POST /api/generation/jobs` (30 cards) -> `GET /api/generation/jobs/{id}` -> `POST /api/generation/jobs/{id}/cancel` | Cancels before remaining batches run while saving partial verified cards generated in Batch 1 (`10 <= saved < 30`) | **PASSED** (Backend & Vitest) |
| **Quiz Lab Quantity & Formats** | `5`, `50` (`Exam Mode`, `"mixed"` across `mcq`, `multi_select`, `true_false`, `fill_blank`, `code`) + time limit (`45` min) | `0`, `-3`, `51`, float `4.5`, string `"five"`, boolean `False` rejected with HTTP `422` | **PASSED** |
| **Quiz Exam Answer Holdback & Scoring** | `correct_answer`, `correct_answers`, `explanation` absent from `POST /api/quiz/generate` raw response; unordered `["R2", "RMSE"]` `multi_select` & `"DROPNA"` `fill_blank` graded deterministically | `short_answer` / `scenario` / `code` labeled `"AI-assisted / rubric evaluation"` cleanly | **PASSED** |
| **Studio Extensions & Chat Length** | Recovery (`90` min, `target_steps=6`, `depth="deep_mastery"`), Tutor (`analogy`, examples/practice), Mind Map (`concept_count=15`), Study Notes (`cornell`), Chat (`response_length="concise"`) | Legacy calls omitting all new optional fields behave identically (`43/43` pre-existing pytest pass cleanly) | **PASSED** |
