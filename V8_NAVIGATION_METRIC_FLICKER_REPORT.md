# Workshop AI 8.0 — Navigation Metric Flicker Root Cause & Resolution

**Defect Reference:** `V8-DEF-03` (`media_1796624541498_39e36cf3.mp4`, `00:03`–`00:11`)

---

## 1. Exact Root Cause

1. **Ephemeral Component State on Navigation:** In `App.jsx`, `<OverviewDashboard>` only stayed mounted while `activeView === 'overview'`. Navigating `Overview -> Documents -> Overview` unmounted and remounted `<OverviewDashboard>`, resetting `[analytics, setAnalytics] = useState(null)`.
2. **Stale Fallback Display During Revalidation:** While `analytics === null` before `fetchAnalytics()` resolved, `OverviewDashboard.jsx` evaluated `analytics?.documents_count ?? documents.length` and `quizAvg = '—'` / `recoveryPct = '0%'`, causing brief visual flashes (`01` vs `03` docs, `—` -> `54%`).
3. **Unordered Async Commits:** `OverviewDashboard`'s `useEffect([documents.length, activeDoc?.doc_id])` had no monotonic request ID check against workspace switches or overlapping revalidations.

---

## 2. Implemented Architectural Fix

- **Workspace-Scoped Cache in [`App.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/App.jsx):** Lifted `analyticsCache` (`{ data, workspaceKey, loading }`) and monotonic `analyticsReqIdRef` + `activeWorkspaceKeyRef` into `AppWorkspace`.
- **Non-Destructive Background Refresh:** Switching between `Overview`, `Documents`, `AI Chat`, and Studio views triggers background `refreshAnalytics()` **without clearing** verified `analyticsCache.data`. Out-of-order or stale-workspace responses are discarded via `seq === analyticsReqIdRef.current && targetKey === activeWorkspaceKeyRef.current`.
- **Clean Auth/Workspace Invalidation:** `handleAuthSuccess` and `handleSignOut` increment `analyticsReqIdRef.current` and clear `analyticsCache.data` synchronously before hydrating the new account's workspace.
- **Honest Initial Loading State:** In [`OverviewDashboard.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/OverviewDashboard.jsx), initial unloaded state renders steady `—` rather than guessing `0%` while preserving standalone prop compatibility (`analyticsData === undefined` fallback path also guarded by `reqSeqRef`).

---

## 3. Verification Proof

- **Frontend Vitest ([`WorkshopAI_v80_Spatial.test.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/__tests__/WorkshopAI_v80_Spatial.test.jsx)):** Verifies with a held-open `Promise` on the second `/api/analytics` request that switching `Overview -> Documents -> Overview` retains `'54%'` and `'03'` immediately without a single `'—'` flicker frame.
- **Live Chrome Playwright ([`verify_v80_spatial.mjs`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/e2e/verify_v80_spatial.mjs)):** Snapshots `stats-2x2-grid` text before Documents navigation, immediately (`0ms`) on return to Overview, and after `400ms` settling — asserts byte-identical values (`flickerFree: true`).
