import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { interpretMessage } from '../src/services/messenger/intent.js';
import { listReply } from '../src/services/messenger/replies.js';
import { APP_SECRET, startTestServer, VERIFY_TOKEN, waitFor } from './helpers.js';

const bus = (id, name, extra = {}) => ({ id, name, plate: null, aliases: [], ...extra });
const describeIntent = (text, buses) => {
  const intent = interpretMessage(text, buses);
  return intent.type === 'bus' ? intent.bus.id : intent.type === 'list' ? intent.buses.map((item) => item.id) : 'help';
};

describe('message understanding', () => {
  const single = [bus('only', 'Bus Narsingdi')];
  const fleet = [
    bus('ce-1', 'Narsingdi Express 1', { plate: 'নরসিংদী-ব ১১-০১২৩', route_destination: 'Dhaka' }),
    bus('ce-2', 'Narsingdi Express 2', { aliases: ['নরসিংদী এক্সপ্রেস', '12'] }),
    bus('padma', 'Padma', { aliases: ['পদ্মা'], route_destination: 'Bhairab' }),
  ];
  const everyone = ['ce-1', 'ce-2', 'padma'];

  it('keeps every original keyword', () => {
    for (const word of ['location', 'where', 'bus', 'কোথায়', 'লোকেশন', 'বাস', 'LOCATION', ' Where is the bus? ']) {
      assert.equal(describeIntent(word, single), 'only', word);
    }
  });

  it('understands both encodings of য় and Bengali suffixes', () => {
    for (const word of ['কোথা\u09DF', 'কোথা\u09AF\u09BC', 'বাসের অবস্থান', 'বাসটা কই?', 'bus ta kothay']) {
      assert.equal(describeIntent(word, single), 'only', word);
    }
  });

  it('does not mistake other words for keywords', () => {
    for (const word of ['business hours', 'আমি বাসায়', 'thanks', '👍', '']) {
      assert.equal(describeIntent(word, single), 'help', word);
    }
  });

  it('finds a bus by name, id, plate, alias, number and destination', () => {
    const cases = {
      'where is narsingdi express 2': 'ce-2', 'ce-1': 'ce-1', 'নরসিংদী-ব ১১-০১২৩': 'ce-1', 'পদ্মার লোকেশন': 'padma',
      'bus 12': 'ce-2', 'বাস ১২': 'ce-2', 'bus to bhairab': 'padma',
    };
    for (const [text, id] of Object.entries(cases)) assert.equal(describeIntent(text, fleet), id, text);
  });

  it('asks which bus when several fit', () => {
    assert.deepEqual(describeIntent('narsingdi express', fleet), ['ce-1', 'ce-2']);
    assert.deepEqual(describeIntent('where is the bus', fleet), everyone);
    assert.deepEqual(describeIntent('সব বাস', fleet), everyone);
  });
});

describe('a list of buses', () => {
  const buses = (count) => Array.from({ length: count }, (_, index) => bus(`b${index}`, `Bus ${index}`));
  const reply = (count, lang) => listReply(buses(count), lang, () => 'online');

  it('says how many buses do not fit, in both languages', () => {
    assert.match(reply(15, 'en').text, /2 more not shown\. Type a bus name/);
    assert.match(reply(15, 'bn').text, /আরও ২টি বাস আছে/);
    assert.equal(reply(15, 'en').quick_replies.length, 13);
  });

  it('says nothing extra when every bus fits', () => {
    assert.doesNotMatch(reply(13, 'en').text, /more/);
    assert.equal(reply(13, 'en').quick_replies.length, 13);
  });

  it("stays within Meta's 2000 characters with the longest names", () => {
    const long = buses(200).map((item) => ({ ...item, name: 'x'.repeat(80) }));
    for (const lang of ['en', 'bn']) assert.ok(listReply(long, lang, () => 'stale').text.length <= 2000);
  });
});

describe('Messenger webhook', () => {
  let server, key;
  before(async () => {
    server = await startTestServer();
    const token = await server.signIn();
    key = await server.addBus(token, { id: 'one', name: 'Bus Narsingdi' });
    await server.addBus(token, { id: 'two', name: 'Padma' });
  });
  after(() => server.close());

  const post = (body, signature) => {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    const valid = `sha256=${createHmac('sha256', APP_SECRET).update(text).digest('hex')}`;
    return server.request('/webhook', { method: 'POST', body: text, headers: { 'X-Hub-Signature-256': signature ?? valid } });
  };
  let nextId = 0;
  const messageEvent = (text, extra = {}) => ({ sender: { id: 'user-1' }, message: { mid: `m${(nextId += 1)}`, text, ...extra } });
  const page = (...events) => ({ object: 'page', entry: [{ messaging: events }] });
  const replies = () => server.stub.calls.graph.map((call) => call.body.message);
  async function ask(event) {
    const count = replies().length;
    assert.equal((await post(page(event))).text, 'EVENT_RECEIVED');
    await waitFor(() => replies().length > count, 'a reply');
    return replies().at(-1);
  }

  it('verifies the webhook exactly as before', async () => {
    const verify = (token) => server.request(`/webhook?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=1158201444`);
    const accepted = await verify(VERIFY_TOKEN);
    assert.equal(accepted.status, 200);
    assert.equal(accepted.text, '1158201444');
    assert.match(accepted.headers.get('content-type'), /text\/plain/);
    assert.equal((await verify('wrong')).status, 403);
    assert.equal((await verify('my_bus_bot_verify_token')).status, 403, 'the old public default no longer works');
  });

  it('rejects unsigned and forged requests', async () => {
    assert.equal((await post(page(messageEvent('location')), 'sha256=00')).status, 403);
    assert.equal((await post({ object: 'user' })).status, 404);
    assert.equal(replies().length, 0);
  });

  it('says so when a bus has no location yet', async () => {
    assert.match((await ask(messageEvent('Bus Narsingdi'))).text, /No location data yet for Bus Narsingdi/);
  });

  it('answers with place, speed, time and a tracking link', async () => {
    await server.request(`/gps?lat=23.46&lng=91.18&speed=10&key=${key}`);
    const { text } = await ask(messageEvent('where is bus narsingdi'));
    assert.match(text, /🚌 Bus Narsingdi is here:\n📍 Shekherchar, Madhabdi, Narsingdi\n\n🚀 Speed: 36 km\/h\n🕐 Updated: /);
    assert.match(text, /https:\/\/bus\.example\.com\/bus\/one/);
    const { path, token } = server.stub.calls.graph.at(-1);
    assert.equal(path, '/v25.0/me/messages');
    assert.equal(token, 'test-page-token');
  });

  it('answers Bengali in Bengali', async () => {
    const { text } = await ask(messageEvent('Bus Narsingdi কোথায়?'));
    assert.match(text, /এখন এখানে:\n📍 শেখেরচর/);
    assert.match(text, /৩৬ কিমি/);
  });

  it('offers a choice and follows the tapped button', async () => {
    const choice = await ask(messageEvent('বাস কোথায়'));
    assert.deepEqual(choice.quick_replies.map((item) => item.payload), ['BUS:bn:one', 'BUS:bn:two']);
    const picked = await ask(messageEvent('Bus Narsingdi', { quick_reply: { payload: 'BUS:bn:one' } }));
    assert.match(picked.text, /এখন এখানে/, 'a tapped button keeps the language of the question');
  });

  it('labels an old location as old', async () => {
    await server.ageLastFix('one', 25 * 60);
    const { text } = await ask(messageEvent('Bus Narsingdi'));
    assert.match(text, /was last seen here/);
    assert.match(text, /25 minutes old/);
    assert.doesNotMatch(text, /Speed/);
  });

  it('answers every event in a batch, ignoring echoes, repeats and junk', async () => {
    const before = replies().length;
    const repeated = messageEvent('help');
    const body = {
      object: 'page',
      entry: [
        { messaging: [repeated, repeated, messageEvent('x', { is_echo: true }), null, { sender: { id: '1' }, read: {} }] },
        { changes: [] },
        { messaging: [{ sender: { id: 'user-2' }, postback: { mid: 'p1', payload: 'GET_STARTED' } }] },
      ],
    };
    assert.equal((await post(body)).status, 200);
    assert.equal((await post({ object: 'page' })).status, 200);
    await waitFor(() => replies().length >= before + 2, 'two replies');
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(replies().length, before + 2);
  });

  it('answers a picture, sticker or voice message with the instructions', async () => {
    for (const type of ['image', 'audio']) {
      const { text } = await ask({ sender: { id: 'user-1' }, message: { mid: `file-${type}`, attachments: [{ type, payload: { url: 'https://example.com/file' } }] } });
      assert.match(text, /Type "location"/);
      assert.match(text, /লোকেশন/, 'the language is unknown, so both are there');
    }
    const sticker = { mid: 'sticker', sticker_id: 369239263222822, attachments: [{ type: 'image', payload: { sticker_id: 369239263222822 } }] };
    assert.match((await ask({ sender: { id: 'user-1' }, message: sticker })).text, /Type "location"/);

    const count = replies().length;
    const echo = { sender: { id: 'page' }, message: { mid: 'echo', is_echo: true, attachments: [{ type: 'image' }] } };
    await post(page(echo, { sender: { id: 'user-1' }, message: { mid: 'empty', attachments: [] } }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(replies().length, count);
  });

  it('tries once more when Meta fails or drops the connection', async () => {
    for (const failure of [500, 'disconnect']) {
      const count = replies().length;
      server.stub.behaviour.graphFailures = [failure];
      await post(page(messageEvent('help')));
      await waitFor(() => replies().length === count + 2, 'a second try');
      assert.deepEqual(replies().at(-1), replies().at(-2));
    }
  });

  it('gives up after the second failure, and does not repeat a refused message', async () => {
    for (const [failures, tries] of [[[503, 503], 2], [[400], 1]]) {
      const count = replies().length;
      server.stub.behaviour.graphFailures = failures;
      await post(page(messageEvent('help')));
      await new Promise((resolve) => setTimeout(resolve, 2500));
      assert.equal(replies().length, count + tries);
    }
  });

  it('apologises usefully when the database fails', async () => {
    await server.db.query('ALTER TABLE buses RENAME TO buses_gone');
    const { text } = await ask(messageEvent('location'));
    await server.db.query('ALTER TABLE buses_gone RENAME TO buses');
    assert.match(text, /could not get the bus location/);
  });
});
