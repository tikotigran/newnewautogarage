import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessAdminLandingLink,
  isLandingUrl,
  validateLandingContactInput,
} from './landingUtils';

test('isLandingUrl detects /landing, /presentation, and ?view=landing without hijacking / or /admin', () => {
  assert.equal(isLandingUrl('/landing', ''), true);
  assert.equal(isLandingUrl('/landing/', ''), true);
  assert.equal(isLandingUrl('/presentation', ''), true);
  assert.equal(isLandingUrl('/', '?view=landing'), true);
  assert.equal(isLandingUrl('/', '?mode=landing'), true);

  assert.equal(isLandingUrl('/', ''), false);
  assert.equal(isLandingUrl('/', '?demo=1'), false);
  assert.equal(isLandingUrl('/', '?view=admin'), false);
  assert.equal(isLandingUrl('/vehicles/new', ''), false);
});

test('canAccessAdminLandingLink is strictly visible only to admin accounts', () => {
  assert.equal(
    canAccessAdminLandingLink({
      email: 'victoria.leroy456@gmail.com',
      emailVerified: true,
      profile: { role: 'user' },
    }),
    true
  );
  assert.equal(
    canAccessAdminLandingLink({
      email: 'regular.dealer@garage.fr',
      emailVerified: true,
      profile: { role: 'superadmin' },
    }),
    true
  );

  assert.equal(
    canAccessAdminLandingLink({
      email: 'regular.dealer@garage.fr',
      emailVerified: true,
      profile: { role: 'user' },
    }),
    false
  );
  assert.equal(
    canAccessAdminLandingLink({
      email: null,
      emailVerified: false,
      profile: null,
    }),
    false
  );
});

test('validateLandingContactInput rejects invalid inputs and normalizes valid inquiries', () => {
  const badName = validateLandingContactInput({
    fullName: 'A',
    email: 'contact@garage.fr',
    preferredEdition: 'local_pc',
    message: 'Demande de licence PC locale.',
  });
  assert.equal(badName.valid, false);

  const badEmail = validateLandingContactInput({
    fullName: 'Marc Garnier',
    email: 'invalid-email',
    preferredEdition: 'local_pc',
    message: 'Demande de licence PC locale.',
  });
  assert.equal(badEmail.valid, false);

  const badMessage = validateLandingContactInput({
    fullName: 'Marc Garnier',
    email: 'marc@garnier-auto.fr',
    preferredEdition: 'cloud',
    message: 'Salut',
  });
  assert.equal(badMessage.valid, false);

  const ok = validateLandingContactInput({
    fullName: '  Marc Garnier  ',
    email: ' MARC@GARNIER-AUTO.FR ',
    company: '  Automobiles Garnier SAS ',
    preferredEdition: 'local_pc',
    message: '  Nous souhaitons installer la version PC Locale sur 2 postes. ',
  });
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.normalized, {
    fullName: 'Marc Garnier',
    email: 'marc@garnier-auto.fr',
    company: 'Automobiles Garnier SAS',
    preferredEdition: 'local_pc',
    message: 'Nous souhaitons installer la version PC Locale sur 2 postes.',
  });
});
