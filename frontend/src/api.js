const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const WORKSPACE_STORAGE_KEY = 'workshop_ai_workspace_id';

let inMemoryCsrfToken = '';

export function setCsrfToken(token) {
  inMemoryCsrfToken = String(token || '').trim();
}

export function getCsrfToken() {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  if (typeof document === 'undefined') return '';
  try {
    const match = document.cookie.match(/(?:^|;\s*)workshop_csrf=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
  } catch {
    return '';
  }
}

export function getWorkspaceId() {
  if (typeof window === 'undefined') return 'default';
  try {
    let id = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!id) {
      id = `ws_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return 'default';
  }
}

export function setWorkspaceId(newId) {
  if (typeof window === 'undefined') return;
  try {
    const clean = (newId || '').trim().replace(/[^A-Za-z0-9_-]/g, '') || 'default';
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, clean);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function resetWorkspaceId() {
  if (typeof window === 'undefined') return;
  try {
    const fresh = `ws_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, fresh);
  } catch {
    // Ignore storage errors
  }
}

function buildUrl(path) {
  return `${API_BASE}${path}`;
}

function baseHeaders(extra = {}) {
  const headers = {
    'X-Workspace-Id': getWorkspaceId(),
    ...extra,
  };
  const csrf = getCsrfToken();
  if (csrf && !headers['X-CSRF-Token']) {
    headers['X-CSRF-Token'] = csrf;
  }
  return headers;
}

const DEFAULT_API_TIMEOUT_MS = 65000;
const UPLOAD_TIMEOUT_MS = 95000;

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_API_TIMEOUT_MS, timeoutMessage) {
  const controller = new AbortController();
  const externalSignal = options.signal;
  if (externalSignal?.aborted) {
    controller.abort();
  }
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener?.('abort', onExternalAbort);

  let timedOut = false;
  const timer =
    typeof timeoutMs === 'number' && timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error(
        timeoutMessage ||
          'The backend server took too long to respond (it may still be waking up on Render). Please retry in a few seconds.'
      );
      timeoutErr.errorType = 'request_timeout';
      throw timeoutErr;
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    externalSignal?.removeEventListener?.('abort', onExternalAbort);
  }
}

async function parseErrorResponse(response) {
  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const errorType = payload?.error_type || (response.status >= 500 ? 'server_error' : 'request_error');
  let fallbackMessage = `Request failed with HTTP ${response.status}.`;
  if (response.status === 413 && !payload?.message && !payload?.detail) {
    fallbackMessage =
      'This file is larger than the hosting request limit (about 4.5 MB via Vercel proxy). Try a smaller text PDF or split it into parts.';
  } else if (response.status === 502 || response.status === 503 || response.status === 504) {
    fallbackMessage =
      'The backend server returned HTTP ' +
      response.status +
      ' (it may be starting up, restarting, or out of memory on a small instance). Please wait a few seconds and retry.';
  }
  const message =
    payload?.message ||
    payload?.detail ||
    fallbackMessage;

  const err = new Error(message);
  err.status = response.status;
  err.errorType = errorType;
  return err;
}

async function apiJson(path, options = {}) {
  const { timeoutMs = DEFAULT_API_TIMEOUT_MS, ...fetchOpts } = options;
  let response;
  try {
    response = await fetchWithTimeout(
      buildUrl(path),
      {
        credentials: 'include',
        ...fetchOpts,
        headers: baseHeaders(fetchOpts.headers || {}),
      },
      timeoutMs
    );
  } catch (err) {
    if (err?.errorType === 'request_timeout' || err?.name === 'AbortError') {
      throw err;
    }
    const netErr = new Error('Cannot connect to the Python backend server. Make sure FastAPI is running and retry.');
    netErr.errorType = 'backend_unreachable';
    throw netErr;
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return response.json();
}

function nextRequestId(prefix = 'req') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export async function fetchHealth() {
  return apiJson('/api/health', { timeoutMs: 22000 });
}

export async function fetchModels(refresh = false) {
  return apiJson(`/api/models?refresh=${refresh ? 'true' : 'false'}`);
}

export async function fetchDiagnostics() {
  return apiJson('/api/diagnostics');
}

export async function probeDiagnostics({ includeCompletion = false, model = '' } = {}) {
  return apiJson('/api/diagnostics/probe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      include_completion: Boolean(includeCompletion),
      model: model || undefined,
    }),
  });
}

export async function fetchDocuments(includePassages = false) {
  return apiJson(`/api/documents?include_passages=${includePassages ? 'true' : 'false'}`);
}

export async function fetchDocumentById(docId) {
  return apiJson(`/api/documents/${encodeURIComponent(docId)}`);
}

export async function fetchDocumentSuggestions(docId) {
  return apiJson(`/api/documents/${encodeURIComponent(docId)}/suggestions`);
}

export async function activateDocument(docId) {
  return apiJson(`/api/documents/${encodeURIComponent(docId)}/activate`, { method: 'POST' });
}

export async function renameDocument(docId, filename) {
  return apiJson(`/api/documents/${encodeURIComponent(docId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename }),
  });
}

export async function deleteDocument(docId) {
  return apiJson(`/api/documents/${encodeURIComponent(docId)}`, { method: 'DELETE' });
}

export async function uploadHandoutFile(file) {
  const formData = new FormData();
  formData.append('file', file);

  let response;
  try {
    response = await fetchWithTimeout(
      buildUrl('/api/upload'),
      {
        method: 'POST',
        credentials: 'include',
        headers: baseHeaders(),
        body: formData,
      },
      UPLOAD_TIMEOUT_MS,
      'Upload timed out while waiting for the backend server to index your file. If the backend just woke up, wait 10 seconds and try again.'
    );
  } catch (err) {
    if (err?.errorType === 'request_timeout') {
      throw err;
    }
    const netErr = new Error('Could not reach the backend server while uploading notes.');
    netErr.errorType = 'backend_unreachable';
    throw netErr;
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return response.json();
}

export async function uploadPastedNotes({ filename, text }) {
  return apiJson('/api/upload-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, text }),
    timeoutMs: UPLOAD_TIMEOUT_MS,
  });
}

export async function sendChatQuestion({
  question,
  history,
  docId,
  model,
  selectedDocIds,
  retrievalMode = 'hybrid_rerank',
  language = 'en',
  responseLength = 'balanced',
  answerMode = 'default',
  includeVisual = false,
  conversationId,
  signal,
}) {
  const payload = {
    question,
    history,
    doc_id: docId || null,
    model: model || null,
  };
  if (selectedDocIds && selectedDocIds.length > 0) {
    payload.selected_doc_ids = selectedDocIds;
  }
  if (retrievalMode && retrievalMode !== 'hybrid_rerank') {
    payload.retrieval_mode = retrievalMode;
  }
  if (language && language !== 'en') {
    payload.language = language;
  }
  if (responseLength && responseLength !== 'balanced') {
    payload.response_length = responseLength;
  }
  if (answerMode && answerMode !== 'default') {
    payload.answer_mode = answerMode;
  }
  if (includeVisual) {
    payload.include_visual = true;
  }
  if (conversationId) {
    payload.conversation_id = conversationId;
  }

  return apiJson('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Request-Id': nextRequestId('chat'),
    },
    body: JSON.stringify(payload),
    signal,
  });
}

export async function streamChatQuestion({
  question,
  history,
  docId,
  model,
  selectedDocIds,
  retrievalMode = 'hybrid_rerank',
  language = 'en',
  responseLength = 'balanced',
  answerMode = 'default',
  includeVisual = false,
  conversationId,
  signal,
  onDelta,
}) {
  let response;
  try {
    response = await fetch(buildUrl('/api/chat/stream'), {
      method: 'POST',
      credentials: 'include',
      headers: baseHeaders({
        'Content-Type': 'application/json',
        'X-Request-Id': nextRequestId('stream'),
      }),
      body: JSON.stringify({
        question,
        history,
        doc_id: docId || null,
        model: model || null,
        selected_doc_ids: selectedDocIds && selectedDocIds.length > 0 ? selectedDocIds : null,
        retrieval_mode: retrievalMode,
        language,
        response_length: responseLength || 'balanced',
        answer_mode: answerMode || 'default',
        include_visual: Boolean(includeVisual),
        conversation_id: conversationId || null,
      }),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    const netErr = new Error('Cannot connect to the Python backend server.');
    netErr.errorType = 'backend_unreachable';
    throw netErr;
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (!response.body || typeof response.body.getReader !== 'function') {
    return sendChatQuestion({
      question,
      history,
      docId,
      model,
      selectedDocIds,
      retrievalMode,
      language,
      responseLength,
      answerMode,
      includeVisual,
      conversationId,
      signal,
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let verifiedResult = null;
  let partialDraft = '';

  const dispatchSseFrame = (rawEvt) => {
    const lines = rawEvt.split(/\r?\n/);
    let eventType = 'message';
    const dataLines = [];
    for (const ln of lines) {
      if (ln.startsWith('event:')) eventType = ln.slice(6).trim();
      if (ln.startsWith('data:')) dataLines.push(ln.slice(5).trim());
    }
    const dataStr = dataLines.join('\n').trim();
    if (!dataStr) return;

    const parsed = JSON.parse(dataStr);
    if (eventType === 'delta') {
      const tok = parsed.token || '';
      if (tok) {
        partialDraft += tok;
        if (onDelta) onDelta(tok);
      }
    } else if (eventType === 'verified') {
      verifiedResult = parsed;
    } else if (eventType === 'error') {
      const err = new Error(parsed.message || 'Groq streaming error.');
      err.errorType = parsed.error_type || 'groq_unavailable';
      err.status = parsed.status_code || 503;
      if (partialDraft.trim() || parsed.partial_received) {
        err.partialDraft = partialDraft;
        err.partialReceived = true;
      }
      throw err;
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (value) {
        buffer += decoder.decode(value, { stream: !done });
      } else if (done) {
        buffer += decoder.decode();
      }

      const events = buffer.split(/\r?\n\r?\n/);
      buffer = done ? '' : (events.pop() || '');
      for (const rawEvt of events) {
        if (rawEvt.trim()) {
          dispatchSseFrame(rawEvt);
        }
      }
      if (done) break;
    }

    if (buffer.trim()) {
      dispatchSseFrame(buffer);
    }
  } catch (err) {
    if (partialDraft.trim() && !err.partialDraft) {
      err.partialDraft = partialDraft;
      err.partialReceived = true;
    }
    throw err;
  }

  if (!verifiedResult) {
    const incompleteErr = new Error('Stream completed before citation verification finished.');
    incompleteErr.errorType = 'groq_incomplete_stream';
    if (partialDraft.trim()) {
      incompleteErr.partialDraft = partialDraft;
      incompleteErr.partialReceived = true;
    }
    throw incompleteErr;
  }
  return verifiedResult;
}

export async function fetchConversations() {
  return apiJson('/api/conversations');
}

export async function fetchConversationMessages(convId) {
  return apiJson(`/api/conversations/${encodeURIComponent(convId)}`);
}

export async function sendMessageFeedback(msgId, feedback) {
  return apiJson(`/api/messages/${encodeURIComponent(msgId)}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ feedback }),
  });
}

export async function createRecoveryPlan(payload) {
  return apiJson('/api/recovery', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function fetchRecoverySessions() {
  return apiJson('/api/recovery');
}

export async function updateRecoveryProgress(sessionId, completedSteps) {
  return apiJson(`/api/recovery/${encodeURIComponent(sessionId)}/progress`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ completed_steps: completedSteps }),
  });
}

export async function generateQuiz(payload) {
  return apiJson('/api/quiz/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function submitQuiz(payload) {
  return apiJson('/api/quiz/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function fetchQuizAttempts() {
  return apiJson('/api/quiz/attempts');
}

export async function askTutor(payload) {
  return apiJson('/api/tutor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function generateFlashcards(payload, onMeta = null) {
  if (typeof onMeta !== 'function') {
    return apiJson('/api/flashcards/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }
  const response = await fetch(buildUrl('/api/flashcards/generate'), {
    method: 'POST',
    credentials: 'include',
    headers: baseHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  const warning = response.headers?.get?.('X-Partial-Warning') || null;
  const status = response.headers?.get?.('X-Generation-Status') || 'completed';
  onMeta({ warning, status });
  return response.json();
}

export async function fetchFlashcards() {
  return apiJson('/api/flashcards');
}

export async function reviewFlashcard(cardId, rating) {
  return apiJson(`/api/flashcards/${encodeURIComponent(cardId)}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rating }),
  });
}

export async function generateMindMap(payload) {
  return apiJson('/api/mindmap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function generateStudyNotes(payload) {
  return apiJson('/api/study-notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function fetchAnalytics() {
  return apiJson('/api/analytics');
}

export async function fetchEvalDataset(suite = 'full') {
  const suffix = suite === 'core' ? '?suite=core' : '';
  return apiJson(`/api/eval/dataset${suffix}`);
}

export async function runEvalBenchmark(suite = 'full') {
  const suffix = suite === 'core' ? '?suite=core' : '';
  return apiJson(`/api/eval/run${suffix}`, { method: 'POST' });
}

export async function transcribeAudioBlob({
  blob,
  filename = 'voice_question.webm',
  model = 'whisper-large-v3-turbo',
  language = 'en',
  mode = 'transcribe',
  signal,
}) {
  const formData = new FormData();
  formData.append('file', blob, filename);
  formData.append('model', model);
  if (language) formData.append('language', language);
  formData.append('mode', mode);

  let response;
  try {
    response = await fetch(buildUrl('/api/audio/transcribe'), {
      method: 'POST',
      credentials: 'include',
      headers: baseHeaders({ 'X-Request-Id': nextRequestId('whisper') }),
      body: formData,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    const netErr = new Error('Cannot reach backend server to transcribe audio.');
    netErr.errorType = 'backend_unreachable';
    throw netErr;
  }
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return response.json();
}

export async function searchPublicResearch({ query, providers = ['crossref', 'openalex'], limit = 5 }) {
  const params = new URLSearchParams({
    q: query,
    providers: providers.join(','),
    limit: String(limit),
  });
  return apiJson(`/api/research/search?${params.toString()}`);
}

export async function defineGlossaryTerm({ term, docId } = {}) {
  const params = new URLSearchParams({ term });
  if (docId) params.set('doc_id', docId);
  return apiJson(`/api/glossary/define?${params.toString()}`);
}

export async function fetchAuthMe() {
  const res = await apiJson('/api/auth/me');
  if (res?.csrf_token) setCsrfToken(res.csrf_token);
  if (res?.user?.default_workspace_id) {
    setWorkspaceId(res.user.default_workspace_id);
  }
  return res;
}

export async function loginStudent({ email, password }) {
  const res = await apiJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (res?.csrf_token) setCsrfToken(res.csrf_token);
  if (res?.user?.default_workspace_id) {
    setWorkspaceId(res.user.default_workspace_id);
  }
  return res;
}

export async function registerStudent({ email, password, displayName = '' }) {
  const res = await apiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, display_name: displayName }),
  });
  if (res?.csrf_token) setCsrfToken(res.csrf_token);
  if (res?.user?.default_workspace_id) {
    setWorkspaceId(res.user.default_workspace_id);
  }
  return res;
}

export async function loginDemoStudent({ email }) {
  const res = await apiJson('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (res?.csrf_token) setCsrfToken(res.csrf_token);
  if (res?.user?.default_workspace_id) {
    setWorkspaceId(res.user.default_workspace_id);
  }
  return res;
}

export async function logoutStudent() {
  try {
    return await apiJson('/api/auth/logout', { method: 'POST' });
  } finally {
    setCsrfToken('');
    resetWorkspaceId();
  }
}

export async function claimLocalWorkspace(workspaceId) {
  const res = await apiJson('/api/auth/claim-workspace', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspace_id: workspaceId }),
  });
  if (res?.workspace_id) {
    setWorkspaceId(res.workspace_id);
  }
  return res;
}

export async function requestPasswordReset({ email }) {
  return apiJson('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
}

export async function validatePasswordResetToken(token) {
  return apiJson('/api/auth/reset-password/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
}

export async function completePasswordReset({ token, newPassword }) {
  return apiJson('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: newPassword }),
  });
}

export async function startGenerationJob({ target, flashcards = null, quiz = null }) {
  return apiJson('/api/generation/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target, flashcards, quiz }),
  });
}

export async function getGenerationJob(jobId) {
  return apiJson(`/api/generation/jobs/${encodeURIComponent(jobId)}`);
}

export async function cancelGenerationJob(jobId) {
  return apiJson(`/api/generation/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
  });
}

export async function runProgressiveGenerationJob({
  target,
  flashcards = null,
  quiz = null,
  onProgress,
  onJobCreated,
  pollIntervalMs = 280,
}) {
  const initial = await startGenerationJob({ target, flashcards, quiz });
  onJobCreated?.(initial);
  onProgress?.(initial);

  let latest = initial;
  while (latest && latest.status === 'running') {
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    latest = await getGenerationJob(latest.job_id);
    onProgress?.(latest);
  }
  if (latest?.status === 'failed') {
    const err = new Error(latest.warning_message || 'Generation job failed.');
    err.errorType = 'generation_failed';
    throw err;
  }
  return latest;
}

// ---------- OMEGA V6.0 APIs ----------

export async function generateStructuredLesson(payload) {
  return apiJson('/api/lessons/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function generateVisualExplanation(payload) {
  return apiJson('/api/visual/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function runExamCoach(payload) {
  return apiJson('/api/exam-coach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function generatePodcastScript(payload) {
  return apiJson('/api/podcast/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function recordTutorSessionEvent(payload) {
  return apiJson('/api/tutor/session-event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}
