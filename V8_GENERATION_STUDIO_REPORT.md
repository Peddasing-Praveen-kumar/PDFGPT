# Workshop AI 8.0 — Custom Generation Studio Report

**New Modules:** [`backend/app/generation_studio.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/generation_studio.py), [`frontend/src/components/studio/GenerationConfig.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/studio/GenerationConfig.jsx)

---

## 1. Studio Control Matrix

| Learning Module | Supported Quantities / Bounds | Formats, Styles & Options | Persistence & Progress UX |
|---|---|---|---|
| **Flashcards** ([`FlashcardsView.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/FlashcardsView.jsx)) | `1–100` cards (Presets `5, 10, 20, 30, 50, 100` + numeric input + slider) | Styles (`definitions`, `concept`, `qa`, `code`, `formula`, `application`, `exam`, `mixed`), Difficulty (`easy|medium|hard|mixed`), Hints, Examples, Explanations, Citations, `append_to_deck` SM-2 history preservation, Focus Sections | Auto-saved in `localStorage` (`workshop_studio_prefs_v8_flashcards`); chunked `10`/batch progressive job UI when `>12` with `Cancel` button & partial keep |
| **Smart Quiz Lab** ([`QuizLabView.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/QuizLabView.jsx)) | `1–50` questions (Presets `5, 10, 15, 20, 25, 30, 50` + numeric input + slider) | Modes (`Practice Mode` vs `Exam Mode`), Optional Timer (`10–60m`), Formats (`mcq`, `multi_select`, `true_false`, `fill_blank`, `short_answer`, `scenario`, `code`, `mixed`), Explanations, Citations, Focus Sections | Saved prefs; question navigator strip; Flag-for-review markers; Exam key withheld server-side in SQLite `quiz_store` until submit |
| **Workshop Recovery** ([`RecoveryView.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/RecoveryView.jsx)) | `5–180` minutes (Presets `5, 15, 30, 60, 90, 120` + custom input/slider) | Roadmap Depth (`quick_review`, `balanced`, `deep_mastery`), Practice Exercises (`1–10`), Challenge (`easy|intermediate|hard|mixed`) | Preserves baseline route & step completion checklist (`PATCH /api/recovery/{id}/progress`) |
| **AI Tutor & Study Notes** ([`TutorNotesView.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/TutorNotesView.jsx)) | Tutor Examples (`0–3`), Practice Checks (`0–5`); Study Notes multi-depth | Tutor styles (`beginner`, `simple`, `step_by_step`, `analogy`, `intermediate`, `advanced`, `technical`, `socratic`, `exam`, `code`); Notes (`quick_sheet|standard|comprehensive`, `structured|cornell|exam_cram|cheatsheet`) | Export `.txt` & Print/PDF preserved cleanly |
| **Mind Maps** ([`MindMapView.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/MindMapView.jsx)) | `5–30` concepts (Presets `5, 10, 20, 30` + slider/input) | `overview` vs `detailed` depth, `2D Graph` vs lazy `3D Orbit` projection toggle | Preserves `@xyflow/react` documented/inferred distinction & `<details>` outline |

---

## 2. Batch Reliability, Deduplication & Honesty Rules

- **Strict Integer Validation:** `models.py` (`_ensure_strict_int`) and `GenerationConfig.jsx` (`validateStrictQuantity`) reject `0`, negative numbers, floats (`3.5`), booleans, and out-of-range totals (`>100` flashcards / `>50` quiz questions).
- **Duplicate Suppression & Citation Grounding:** Batched generation maintains a normalized prompt/question stem set across batches and existing workspace flashcards (`_normalize_stem`), strips unverified/fabricated passage IDs via `_verify_citations`, stops honestly after 2 consecutive zero-yield batches (`status="partial"`), and never invents filler cards.
- **Deterministic vs AI-Assisted Transparency:** `mcq`, `true_false`, unordered `multi_select`, and normalized `fill_blank` return `scoring_method: "deterministic"`; open `short_answer`, `scenario`, and `code` submissions display `[AI-assisted / rubric evaluation]`.
