const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function buildUrl(path) {
  return `${API_BASE}${path}`;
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

export async function fetchHealth() {
  const response = await fetch(buildUrl('/api/health'));
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return response.json();
}

export async function uploadHandoutFile(file) {
  const formData = new FormData();
  formData.append('file', file);

  let response;
  try {
    response = await fetch(buildUrl('/api/upload'), {
      method: 'POST',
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
  let response;
  try {
    response = await fetch(buildUrl('/api/upload-text'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, text }),
    });
  } catch {
    const err = new Error('Could not reach the backend server while saving pasted notes.');
    err.errorType = 'backend_unreachable';
    throw err;
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return response.json();
}

export async function sendChatQuestion({ question, history, docId, model }) {
  let response;
  try {
    response = await fetch(buildUrl('/api/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        history,
        doc_id: docId || null,
        model: model || null,
      }),
    });
  } catch {
    const err = new Error(
      'Cannot connect to the Python backend server. Make sure FastAPI is running and retry.'
    );
    err.errorType = 'backend_unreachable';
    throw err;
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return response.json();
}
