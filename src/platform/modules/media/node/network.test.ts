// Media's requests get through while a build keeps Node busy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { send } from './media.ts';

test('a gateway that answers is reached while a build holds the thread and IPv6 goes nowhere', async t => {
  const server = http.createServer((_, res) => res.end('here'));
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  // As on GitHub's runners, the second address can't be reached, so giving up on the first leaves none.
  const addresses = [
    { address: '127.0.0.1', family: 4 },
    { address: '2001:db8::1', family: 6 },
  ];
  t.mock.method(dns, 'lookup', (_host: string, _options: object, found: (e: null, all: typeof addresses) => void) =>
    // From setImmediate, Node looks at its timers next and at its connections after, so the outcome isn't a race.
    setImmediate(() => {
      found(null, addresses);
      // The connection has begun. Longer than the 250 ms Node allows it by default.
      for (const until = Date.now() + 400; Date.now() < until; );
    }),
  );
  const res = await send(`http://localhost:${(server.address() as AddressInfo).port}/`, {});
  assert.equal(await res.text(), 'here');
});
