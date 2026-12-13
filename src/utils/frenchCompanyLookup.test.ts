import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFrenchDateTyping,
  formatSiretDisplay,
  frenchDateToIso,
  isoToFrenchDate,
  mapFrenchApiCompanyResult,
  resolveCompanyVatNumber,
} from './frenchCompanyLookup';

test('formatSiretDisplay formats 14-digit SIRET cleanly', () => {
  assert.equal(formatSiretDisplay('41289012300041'), '412 890 123 00041');
  assert.equal(formatSiretDisplay('412 890 123 00041'), '412 890 123 00041');
  assert.equal(formatSiretDisplay('ABC-123'), 'ABC-123');
});

test('mapFrenchApiCompanyResult parses API Gouv company payload including siege, vatNumber, and dirigeant', () => {
  const parsed = mapFrenchApiCompanyResult({
    siren: '412890123',
    nom_complet: 'BCA AUTO ENCHERES',
    siege: {
      siret: '41289012300041',
      numero_voie: '12',
      type_voie: 'RUE',
      libelle_voie: 'DE LA REPUBLIQUE',
      code_postal: '77290',
      libelle_commune: 'MITRY MORY',
    },
    dirigeants: [
      {
        nom: 'MOREAU',
        prenoms: 'CLAIRE',
        qualite: 'Présidente',
        type_dirigeant: 'personne physique',
      },
    ],
  });

  assert.ok(parsed);
  assert.equal(parsed.name, 'BCA AUTO ENCHERES');
  assert.equal(parsed.siret, '412 890 123 00041');
  assert.equal(parsed.address, '12 RUE DE LA REPUBLIQUE');
  assert.equal(parsed.postalCode, '77290');
  assert.equal(parsed.city, 'MITRY MORY');
  assert.equal(parsed.vatNumber, 'FR72412890123');
  assert.equal(parsed.repLastName, 'MOREAU');
  assert.equal(parsed.repFirstName, 'CLAIRE');
  assert.equal(parsed.repRole, 'Présidente');
});

test('resolveCompanyVatNumber computes VAT from SIREN/SIRET and preserves existing VAT when lookup has none', () => {
  assert.equal(
    resolveCompanyVatNumber({ siret: '443 061 841 00047', siren: '443061841' }),
    'FR64443061841'
  );
  assert.equal(
    resolveCompanyVatNumber({ siret: '', siren: '443061841' }),
    'FR64443061841'
  );
  assert.equal(
    resolveCompanyVatNumber({ siret: '', siren: '', vatNumber: 'FR11222333444' }),
    'FR11222333444'
  );
  assert.equal(
    resolveCompanyVatNumber({ siret: '', siren: '' }, 'FR99123456789'),
    'FR99123456789'
  );
  assert.equal(
    resolveCompanyVatNumber({ siret: '', siren: '' }),
    ''
  );
});

test('French DD.MM.YYYY date helpers convert, mask, and validate calendar dates accurately', () => {
  assert.equal(isoToFrenchDate('2022-04-15'), '15.04.2022');
  assert.equal(isoToFrenchDate(''), '');

  assert.equal(frenchDateToIso('15.04.2022'), '2022-04-15');
  assert.equal(frenchDateToIso('15/04/2022'), '2022-04-15');
  assert.equal(frenchDateToIso('2022-04-15'), '2022-04-15');
  assert.equal(frenchDateToIso('29.02.2024'), '2024-02-29'); // leap year valid
  assert.equal(frenchDateToIso('29.02.2023'), null); // non-leap year invalid
  assert.equal(frenchDateToIso('31.04.2022'), null); // April has 30 days
  assert.equal(frenchDateToIso('15.04'), null); // partial invalid
  assert.equal(frenchDateToIso(''), '');

  assert.equal(formatFrenchDateTyping('15042022'), '15.04.2022');
  assert.equal(formatFrenchDateTyping('1504'), '15.04');
});
