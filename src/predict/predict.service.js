function getMlConfig() {
  return {
    baseUrl: (process.env.ML_API_URL || 'http://127.0.0.1:5000').replace(/\/+$/, ''),
    timeoutMs: Number(process.env.ML_TIMEOUT_MS) || 5000,
  };
}

function createError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

export async function checkMlHealth() {
  const { baseUrl } = getMlConfig();

  try {
    const response = await fetch(`${baseUrl}/`, {
      signal: AbortSignal.timeout(2000),
    });

    if (!response.ok) return false;
    const data = await response.json();
    return data?.success === true;
  } catch {
    return false;
  }
}

export async function predictPrice(features) {
  const { baseUrl, timeoutMs } = getMlConfig();

  let response;
  try {
    response = await fetch(`${baseUrl}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(features),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      throw createError(504, 'ML service timed out');
    }
    throw createError(502, 'Could not connect to Python ML service');
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw createError(502, 'Invalid response from Python ML service');
  }

  if (!response.ok) {
    const status = response.status >= 500 ? 502 : response.status;
    throw createError(status, data?.error || 'ML service rejected the request');
  }

  if (typeof data?.predicted_price !== 'number') {
    throw createError(502, 'Unexpected response format from ML service');
  }

  return {
    predicted_price: data.predicted_price,
    currency: data.currency || 'USD',
  };
}
