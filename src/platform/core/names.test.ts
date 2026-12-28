import assert from 'node:assert/strict';
import test from 'node:test';
import { nameFrom } from './names.ts';

test('a name reads as a title, with small words small and apostrophes back', () => {
  assert.equal(nameFrom('creation-and-output'), 'Creation and Output');
  assert.equal(nameFrom('36-step-out-before-youre-ready'), '36 Step Out Before You’re Ready');
  assert.equal(
    nameFrom('22-design-an-environment-where-willpower-doesnt-matter'),
    '22 Design an Environment Where Willpower Doesn’t Matter',
  );
});

test('the first and last words keep their capital', () => {
  assert.equal(nameFrom('the-street'), 'The Street');
  assert.equal(nameFrom('04-the-street'), '04 The Street');
  assert.equal(nameFrom('what-to'), 'What To');
  assert.equal(nameFrom('missed_threats'), 'Missed Threats');
});
