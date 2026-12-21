export class ApiError extends Error {
  constructor(status, code, message, fields = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function apiRequest(path, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  const opts = { method, headers, credentials: 'include' };

  if (WRITE_METHODS.has(method.toUpperCase())) {
    headers['X-Requested-With'] = 'club-gear';
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body !== undefined ? body : {});
  }

  let res;
  try {
    res = await fetch(path, opts);
  } catch {
    throw new ApiError(0, 'network', 'Cannot reach the server. Check your connection and try again.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // Non-JSON response
  }

  if (!res.ok) {
    throw new ApiError(
      res.status,
      (data && data.code) || 'error',
      (data && data.error) || `Request failed (${res.status}).`,
      (data && data.fields) || {}
    );
  }

  return data;
}
