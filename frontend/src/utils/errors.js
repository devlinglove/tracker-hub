/** Turns an RTK Query error into a sentence for the UI. */
export function errorMessage(error, fallback = 'Something went wrong.') {
  if (!error) return '';
  if (error.status === 'FETCH_ERROR') {
    return "Can't reach the API. Check that the backend is running and VITE_API_URL is correct.";
  }
  if (error.status === 'PARSING_ERROR') return `The API returned an unexpected response (${error.originalStatus}).`;
  const msg = error.data?.message;
  if (Array.isArray(msg)) return msg.join('. ');
  if (typeof msg === 'string') return msg;
  if (typeof error.status === 'number') return `Request failed with HTTP ${error.status}.`;
  return error.error || fallback;
}
