const HEARTBEAT_MS = 25_000;
const MAX_CLIENTS = 1000;
/** A client this far behind has stopped reading; it reconnects and gets a new snapshot. */
const MAX_UNREAD_BYTES = 1_000_000;

/** Server-Sent Events fan-out. One instance per process. */
export function createLiveFeed() {
  const clients = new Set();

  const sendToAll = (message) =>
    clients.forEach((res) => {
      if (res.writableLength <= MAX_UNREAD_BYTES) return res.write(message);
      clients.delete(res);
      return res.destroy();
    });

  const heartbeat = setInterval(() => sendToAll(': ping\n\n'), HEARTBEAT_MS);
  heartbeat.unref();

  const format = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

  return {
    get size() {
      return clients.size;
    },
    get isFull() {
      return clients.size >= MAX_CLIENTS;
    },
    subscribe(res, snapshot) {
      // Gone while the snapshot was read: 'close' has already fired and would never free the place.
      if (res.destroyed) return;
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
        Connection: 'keep-alive',
      });
      res.write(`retry: 5000\n${format('snapshot', snapshot)}`);
      clients.add(res);
      res.on('close', () => clients.delete(res));
    },
    publish(event, data) {
      sendToAll(format(event, data));
    },
    close() {
      clearInterval(heartbeat);
      clients.forEach((res) => res.end());
      clients.clear();
    },
  };
}
