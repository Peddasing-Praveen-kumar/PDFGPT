# Third-Party Attributions & External Service Notices

Workshop AI 6.0 incorporates design methodologies, open scholarly APIs, and bundled open-source packages under their respective licenses.

---

## 1. UI Design Methodology Attribution

- **Unslop (`heydamir/unslop`)** — Author: **Damir Sokolovsky** (`@heydamir`), [https://github.com/heydamir/unslop](https://github.com/heydamir/unslop)
- **License:** Creative Commons Attribution 4.0 International (**CC BY 4.0**)
- **Usage in Workshop AI 6.0:** Informed the 9-pass visual simplification, spacing grid rhythm (`4px` system), surface hairline border discipline, removal of AI trope badges/sparkles/gradient glows, honest telemetry replacements (`Active Source Summary`, `Not Tested` pre-probe diagnostics), typographic weight moderation, and editorial Landing/Dashboard structure. Changes implemented independently across `frontend/src/`.

---

## 2. External Scholarly & Reference Public APIs

Integrated strictly through SSRF-hardened, explicit HTTPS allowlisted adapters in [`backend/app/research.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/research.py) with clean separation from user workshop citations (`source_kind: "external"`):

- **Crossref REST API** (`https://api.crossref.org`): Public scholarly metadata & DOI records queried with polite `User-Agent` identification.
- **OpenAlex API** (`https://api.openalex.org`): Open scholarly metadata and inverted-index abstract reconstruction licensed cleanly under **CC0**.
- **arXiv Export Atom API** (`https://export.arxiv.org`): Open-access preprint metadata retrieved with XXE-hardened Atom XML parsing and polite `>= 3.0s` minimum delay locking (`ARXIV_MIN_DELAY_SECONDS`). Attribution: thank you to arXiv for use of its open access interoperability.
- **Open Library Search API** (`https://openlibrary.org`): Textbook and edition bibliographic search (Internet Archive / Open Library).
- **Free Dictionary API** (`https://api.dictionaryapi.dev`): Fallback lexical definition lookup after checking active user workshop handouts first.

---

## 3. Core AI & Open-Source Libraries

- **Groq API** (`https://console.groq.com`): Cloud LLM inference (`openai/gpt-oss-20b`, optional `openai/gpt-oss-120b`) and Whisper audio transcription (`whisper-large-v3-turbo`, `whisper-large-v3`). API credentials are supplied by the deployment owner via backend environment variables (`GROQ_API_KEY`).
- **Hugging Face Sentence Transformers** (`sentence-transformers/all-MiniLM-L6-v2`) & **FAISS** (`faiss-cpu`) & **pypdf** & **FastAPI** (`backend/requirements.txt`).
- **React**, **Vite**, **Lucide React**, **Framer Motion**, **Three.js / React Three Fiber / Drei**, **Recharts**, **`@xyflow/react`**, and self-hosted **Fontsource** variable & static packages (`@fontsource-variable/space-grotesk`, `@fontsource-variable/geist`, `@fontsource/jetbrains-mono` — SIL Open Font License 1.1).
