const REFRESH_MS = 30_000;
const STATUS_TEXT = {
  online: 'Live',
  stale: 'Signal delayed',
  offline: 'Offline, showing last known location',
  waiting: 'Waiting for GPS...',
};
const bus = new URLSearchParams(location.search).get('bus');
const byId = (id) => document.getElementById(id);
const setText = (id, text) => (byId(id).textContent = text);

function showPlace(text, isMuted) {
  setText('place-name', text);
  byId('place-name').className = isMuted ? 'place-name loading' : 'place-name';
}

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}

async function showLocation() {
  const data = await getJson(bus ? `/api/location?bus=${encodeURIComponent(bus)}` : '/api/location');
  byId('dot').className = data.status === 'online' ? 'dot' : 'dot offline';
  setText('status-text', STATUS_TEXT[data.status]);
  if (data.bus) setText('bus-name', data.bus.name);
  if (!data.timestamp) {
    showPlace('No location yet', true);
    setText('updated', 'GPS tracker not connected');
    return;
  }
  const minutes = Math.floor((Date.now() - new Date(data.timestamp)) / 60_000);
  setText('speed', data.status === 'online' ? Math.round(data.speed) : '--');
  setText('mins', minutes < 1 ? '<1' : minutes);
  setText('updated', `Updated at ${new Date(data.timestamp).toLocaleTimeString('en-BD', { timeZone: 'Asia/Dhaka' })}`);
  byId('maps-btn').hidden = false;
  byId('maps-btn').href = `https://maps.google.com/?q=${data.lat},${data.lng}`;
  const place = await getJson(`/api/buses/${encodeURIComponent(data.bus.id)}/place`).catch(() => ({}));
  showPlace(place.name || `${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}`);
}

async function refresh() {
  byId('spinner').hidden = false;
  try {
    await showLocation();
  } catch {
    byId('dot').className = 'dot offline';
    setText('status-text', 'Server offline');
    showPlace('Cannot connect to server', true);
  } finally {
    byId('spinner').hidden = true;
  }
}

setText('share-url', location.href);
byId('refresh').addEventListener('click', refresh);
refresh();
setInterval(refresh, REFRESH_MS);
