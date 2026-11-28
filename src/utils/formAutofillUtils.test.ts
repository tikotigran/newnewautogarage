import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FORM_NO_AUTOFILL_PROPS,
  SELECT_NO_AUTOFILL_PROPS,
  getNoAutofillProps,
} from './formAutofillUtils';

test('FORM_NO_AUTOFILL_PROPS and SELECT_NO_AUTOFILL_PROPS disable browser autocomplete', () => {
  assert.equal(FORM_NO_AUTOFILL_PROPS.autoComplete, 'off');
  assert.equal(SELECT_NO_AUTOFILL_PROPS.autoComplete, 'off');
  assert.equal(SELECT_NO_AUTOFILL_PROPS['data-lpignore'], 'true');
});

test('getNoAutofillProps uses new-password and opaque non-semantic names for sensitive fields', () => {
  const propsA = getNoAutofillProps('buyer-postal-code', 'sensitive');
  const propsB = getNoAutofillProps('buyer-postal-code', 'sensitive');
  const propsOther = getNoAutofillProps('buyer-city', 'sensitive');

  assert.equal(propsA.autoComplete, 'new-password');
  assert.equal(propsA['data-lpignore'], 'true');
  assert.equal(propsA['data-1p-ignore'], 'true');
  assert.equal(propsA['data-bwignore'], 'true');
  assert.equal(propsA['data-form-type'], 'other');

  // Stable within session across re-renders
  assert.equal(propsA.name, propsB.name);
  assert.notEqual(propsA.name, propsOther.name);

  // Must not leak semantic autofill tokens into name
  assert.equal(/postal|city|address|date|birth|phone|name|email|card/i.test(propsA.name), false);
});

test('getNoAutofillProps uses autoComplete="off" for standard fields', () => {
  const props = getNoAutofillProps('inventory-search', 'standard');
  assert.equal(props.autoComplete, 'off');
  assert.equal(props['data-lpignore'], 'true');
});
