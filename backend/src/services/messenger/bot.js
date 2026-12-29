import { trackingStatus } from '../presenter.js';
import { detectLanguage, interpretMessage } from './intent.js';
import { busReply, errorReply, helpReply, listReply } from './replies.js';

const SEND_TIMEOUT_MS = 10_000;
const RETRY_DELAY_MS = 1000;
const REMEMBERED_MESSAGES = 1000;
const BUS_PAYLOAD = /^BUS:(en|bn):([a-z0-9-]+)$/;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One more try when Meta is unreachable or failing; a refusal (4xx) would only be refused again. */
async function withOneRetry(request) {
  const first = await request().catch(() => null);
  if (first && first.status < 500) return first;
  await wait(RETRY_DELAY_MS);
  return request();
}

export function createMessengerBot({ config, buses, geocoder, trackingUrl, logger }) {
  const seenMessageIds = new Set();

  /** Meta redelivers a webhook when our answer is slow; reply only once. */
  function isRepeat(messageId) {
    if (!messageId) return false;
    if (seenMessageIds.has(messageId)) return true;
    seenMessageIds.add(messageId);
    if (seenMessageIds.size > REMEMBERED_MESSAGES) seenMessageIds.delete(seenMessageIds.values().next().value);
    return false;
  }

  async function send(recipientId, message) {
    if (!config.PAGE_ACCESS_TOKEN) {
      logger.warn('PAGE_ACCESS_TOKEN is not set, so the Messenger reply was not sent');
      return;
    }
    const query = new URLSearchParams({ access_token: config.PAGE_ACCESS_TOKEN });
    const response = await withOneRetry(() =>
      fetch(`${config.GRAPH_API_BASE}/${config.GRAPH_API_VERSION}/me/messages?${query}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient: { id: recipientId }, messaging_type: 'RESPONSE', message }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      }),
    );
    if (!response.ok) {
      const { error } = await response.json().catch(() => ({}));
      // An error about the token may quote it.
      const reason = error?.message?.replaceAll(config.PAGE_ACCESS_TOKEN, '[redacted]');
      logger.error({ status: response.status, code: error?.code, reason }, 'Messenger send failed');
    }
  }

  async function replyWithBus(bus, lang) {
    const status = trackingStatus(bus, config);
    const place =
      status === 'waiting' ? null : await geocoder.placeName({ lat: bus.last_lat, lng: bus.last_lng }, lang);
    return busReply({ bus, status, place, lang, trackingUrl: trackingUrl(bus.id), timeZone: config.TIMEZONE });
  }

  async function compose(text, payload, lang) {
    const available = await buses.list();
    const statusOf = (bus) => trackingStatus(bus, config);
    const chosenId = BUS_PAYLOAD.exec(payload ?? '')?.[2];
    if (chosenId) {
      const bus = available.find((item) => item.id === chosenId);
      return bus ? replyWithBus(bus, lang) : listReply(available, lang, statusOf);
    }
    const intent = interpretMessage(text ?? '', available);
    if (intent.type === 'bus') return replyWithBus(intent.bus, lang);
    if (intent.type === 'list') return listReply(intent.buses, lang, statusOf);
    return helpReply(lang);
  }

  return {
    async handleEvent(event) {
      const senderId = event?.sender?.id;
      const { message, postback } = event ?? {};
      if (!senderId || message?.is_echo) return;
      const text = message?.text;
      const payload = message?.quick_reply?.payload ?? postback?.payload;
      // Pictures, stickers and voice messages have no text; they get the instructions.
      const hasAttachment = Array.isArray(message?.attachments) && message.attachments.length > 0;
      if (typeof text !== 'string' && !payload && !hasAttachment) return;
      if (isRepeat(message?.mid ?? postback?.mid)) return;

      const lang = BUS_PAYLOAD.exec(payload ?? '')?.[1] ?? detectLanguage(text ?? '');
      let reply;
      try {
        reply = await compose(text, payload, lang);
      } catch (error) {
        logger.error({ err: error }, 'could not prepare a Messenger reply');
        reply = errorReply(lang);
      }
      await send(senderId, reply).catch((error) => logger.error({ err: error }, 'Messenger send failed'));
    },
  };
}
