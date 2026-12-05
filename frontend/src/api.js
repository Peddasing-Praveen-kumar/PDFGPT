const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const WORKSPACE_STORAGE_KEY = 'workshop_ai_workspace_id';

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

function buildUrl(path) {
  return `${API_BASE}${path}`;
}

function baseHeaders(extra = {}) {
  return {
    'X-Workspace-Id': getWorkspaceId(),
    ...extra,
  };
}

async function parseErrorResponse(response) {
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const errorType = payload?.error_type || (response.status >= 500 ? 'server_error' : 'request_error');
  const message =
    payload?.message ||
    payload?.detail ||
    `Request failed with HTTP ${response.status}.`;

  const err = new Error(message);
  err.status = response.status;
  err.errorType = errorType;
  return err;
}

async function apiJson(path, options = {}) {
  let response;
  try {
    response = await fetch(buildUrl(path), {
      ...options,
      headers: baseHeaders(options.headers || {}),
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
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

export async function fetchHealth() {
  return apiJson('/api/health');
}

export async function fetchDocuments(includePassages = false) {
  return apiJson(`/api/documents?include_passages=${includePassages ? 'true' : 'false'}`);
}

export async function fetchDocumentById(docId) {
  return apiJson(`/api/documents/${encodeURIComponent(docId)}`);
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
    response = await fetch(buildUrl('/api/upload'), {
      method: 'POST',
      headers: baseHeaders(),
      body: formData,
    });
  } catch {
    const err = new Error('Could not reach the backend server while uploading notes.');
    err.errorType = 'backend_unreachable';
    throw err;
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
  if (conversationId) {
    payload.conversation_id = conversationId;
  }

  return apiJson('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
  conversationId,
  signal,
  onDelta,
}) {
  let response;
  try {
    response = await fetch(buildUrl('/api/chat/stream'), {
      method: 'POST',
      headers: baseHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        question,
        history,
        doc_id: docId || null,
        model: model || null,
        selected_doc_ids: selectedDocIds && selectedDocIds.length > 0 ? selectedDocIds : null,
        retrieval_mode: retrievalMode,
        language,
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
      conversationId,
      signal,
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let verifiedResult = null;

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
    if (eventType === 'delta' && onDelta) {
      onDelta(parsed.token || '');
    } else if (eventType === 'verified') {
      verifiedResult = parsed;
    } else if (eventType === 'error') {
      const err = new Error(parsed.message || 'Groq streaming error.');
      err.errorType = parsed.error_type || 'groq_unavailable';
      err.status = parsed.status_code || 503;
      throw err;
    }
  };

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

  if (!verifiedResult) {
    throw new Error('Stream completed before citation verification finished.');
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

export async function generateFlashcards(payload) {
  return apiJson('/api/flashcards/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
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

export async function fetchEvalDataset() {
  return apiJson('/api/eval/dataset');
}

export async function runEvalBenchmark() {
  return apiJson('/api/eval/run', { method: 'POST' });
}
