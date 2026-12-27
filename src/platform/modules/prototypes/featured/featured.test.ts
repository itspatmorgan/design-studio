// Featured links: the addresses a peek may hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isFeaturedLink } from './featured.ts';

test('a peek links to a Studio address or an https URL, never with a query', () => {
  assert.ok(isFeaturedLink('/prototypes/pppppppppppppppp/artifacts/aaaaaaaaaaaaaaaa'));
  assert.ok(!isFeaturedLink('/prototypes/pppppppppppppppp/artifacts/aaaaaaaaaaaaaaaa?mode=source'));
  assert.ok(isFeaturedLink('/systems/ssssssssssssssss/components/logo'));
  assert.ok(isFeaturedLink('https://example.com/writing'));
  assert.ok(!isFeaturedLink('/systems/ssssssssssssssss/components/logo?mode=source'));
  assert.ok(!isFeaturedLink('/prototypes/pppppppppppppppp/artifacts/aaaaaaaaaaaaaaaa?mode=source&x'));
  assert.ok(isFeaturedLink('/prototypes/pppppppppppppppp'));
  assert.ok(!isFeaturedLink('/prototypes/launch-page'));
});
