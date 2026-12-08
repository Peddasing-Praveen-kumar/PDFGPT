# LOAD TEST REPORT — PDFGPT

**Test Harness:** Isolated Uvicorn + FastAPI ASGI server against a disposable copy of `workshop_ai.db` (`2,465,792` bytes, `verify_v3_run` multi-document/multi-event workspace) with real `all-MiniLM-L6-v2` embeddings and simulated `25 ms` Groq `httpx.MockTransport` (preventing upstream quota exhaustion while testing real Python/SQLite/FAISS/FastAPI concurrency cleanly). A separate 3-request live Groq concurrency test was also executed against `api.groq.com`.

---

## 1. Track A — API & SQLite Read Saturation Ladder (`GET /documents`, `/analytics`, `/health`)

| Concurrency (VUs) | Before RPS | After RPS | RPS Change | Before p50 (ms) | After p50 (ms) | Before p95 (ms) | After p95 (ms) | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1 VU** | `192.20` | `183.50` | `-4.5%` (noise floor) | `4.98` | `5.30` | `6.26` | `6.20` | `0.0%` |
| **5 VUs** | `143.47` | `154.60` | `+7.8%` | `23.31` | `22.60` | `38.79` | `40.70` | `0.0%` |
| **10 VUs** | `146.74` | `147.60` | `+0.6%` | `38.40` | `36.50` | `153.40` | `157.90` | `0.0%` |
| **25 VUs** | `107.30` | `113.20` | `+5.5%` | `137.70` | `130.70` | `610.10` | `554.80` | `0.0%` |
| **50 VUs** | `92.20` | `101.00` | `+9.5%` | `346.80` | `281.50` | `1224.30` | `1111.80` | `0.0%` |
| **100 VUs** | `55.53` | **`90.30`** | **`+62.6%`** | `997.11` | **`526.90`** | `4114.18` | **`2837.20`** | `0.0%` |
| **200 VUs** | `52.11` | **`90.00`** | **`+72.7%`** | `1582.21` | **`865.90`** | `7810.06` | **`4339.80`** | `0.0%` |

## 2. Track B — Full RAG Pipeline (`POST /api/chat`, `groq_max_concurrency=6`, `25 ms` upstream)

| Concurrency (VUs) | Before RPS | After RPS | Before p95 (ms) | After p95 (ms) | `200 OK` / `503 Busy` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1 VU** | `19.4` | **`23.9`** | `57.9` | **`46.6`** | `8 / 0` |
| **5 VUs** | `43.5` | **`56.7`** | `160.1` | **`121.0`** | `25 / 0` |
| **10 VUs** | `35.7` | **`45.7`** | `710.6` | **`339.7`** | `40 / 0` |
| **25 VUs** | `31.5` | **`41.2`** | `1784.3` | **`1301.2`** | `75 / 0` |
| **50 VUs** | `30.9` | **`39.3`** | `2807.9` | **`2010.3`** | `100 / 0` |
| **100 VUs** | `29.4` | **`37.0`** | `5908.9` | **`4452.9`** | `200 / 0` |

## 3. Stress, Spike, Soak & Fault Injection Summary (Post-Optimization)

- **20-Worker Concurrent Write Stress:** `20` parallel workers executing `POST /api/upload-text`, `POST /api/quiz/generate`, and `GET /api/analytics` across `4` workspaces completed **`60/60` HTTP `200 OK` in `1.155 s`** (`0` exceptions, `0` SQLite lock errors, `PRAGMA integrity_check = ok`).
- **Spike Test (`100 VUs` instant burst -> `5 VUs` recovery):** Burst sustained **`88.17 RPS`** (`300/300` `200 OK`, `p50=546.1ms`, `p95=2216.7ms`) vs `56.01 RPS` baseline; recovery returned to **`164.45 RPS` (`p50=24.54ms`, `p95=56.32ms`)**.
- **20s Sustained Stability Soak (`25 VUs`):** Served **`2,060` requests (`103.0 RPS`, up +60.8% from `1,281` baseline)** with **`0` errors**, RSS **`796.15 MB -> 793.13 MB` (`-3.02 MB` delta)**, active Python threads returning **`12 -> 7`**.
- **Fault Injection:** Upstream HTTP `500` series cleanly triggered circuit breaker -> `503` responses with zero API key leakage (`error_has_no_secret: true`); bounded SSE TTFT **`p50=43.04 ms`, `p95=44.51 ms`**.
- **Bounded Live Groq Check (`3` concurrent requests):** Executed cleanly against `api.groq.com` in **`704.4 ms`**, **`3/3` HTTP `200 OK`**, `grounded: true`, `1` verified citation each.
