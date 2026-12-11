const updateListeners = new Set();
let updateStream;

export async function api(path, options = {}) {
  const headers = { 'X-Requested-With': 'XMLHttpRequest', ...(options.headers || {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'same-origin',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`);
  return result;
}

export function subscribeToUpdates(listener) {
  updateListeners.add(listener);
  if (!updateStream) {
    updateStream = new EventSource('/api/events');
    updateStream.addEventListener('update', (event) => {
      let update;
      try {
        update = JSON.parse(event.data);
      } catch (error) {
        console.error('Could not read a live update event.', error);
        return;
      }
      updateListeners.forEach((current) => current(update));
    });
  }
  return () => {
    updateListeners.delete(listener);
    if (!updateListeners.size) {
      updateStream.close();
      updateStream = undefined;
    }
  };
}
