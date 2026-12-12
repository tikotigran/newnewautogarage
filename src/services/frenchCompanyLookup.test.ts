import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanSiretInput,
  computeFrenchVatNumberFromSiret,
  formatFrenchCityName,
  formatFrenchStreetName,
  formatSiretDisplay,
  mapInseeStreetType,
  normalizeInseeStreetSuffix,
  parseFrenchAddressLine,
  parseFrenchCompanyApiResponse,
} from './frenchCompanyLookup';

test('computeFrenchVatNumberFromSiret calculates official FR intra-EU VAT numbers from 9-digit SIREN or 14-digit SIRET', () => {
  // Google France SIREN: 443 061 841 -> (12 + 3 * (443061841 % 97)) % 97 = 64 -> FR64443061841
  assert.equal(computeFrenchVatNumberFromSiret('443 061 841 00047'), 'FR64443061841');
  assert.equal(computeFrenchVatNumberFromSiret('443061841'), 'FR64443061841');

  // 380129866 % 97 = 58 -> (12 + 3 * 58) % 97 = 89 -> FR89380129866
  assert.equal(computeFrenchVatNumberFromSiret('38012986600015'), 'FR89380129866');
  // Zero-padded 2-digit key when key < 10: 380129869 % 97 = 61 -> (12 + 183) % 97 = 1 -> FR01380129869
  assert.equal(computeFrenchVatNumberFromSiret('38012986900015'), 'FR01380129869');

  // Invalid inputs return empty string
  assert.equal(computeFrenchVatNumberFromSiret('12345'), '');
  assert.equal(computeFrenchVatNumberFromSiret('ABCDEFGHIJKLMN'), '');
  assert.equal(computeFrenchVatNumberFromSiret(''), '');
});

test('mapInseeStreetType maps INSEE street abbreviations and full names to form dropdown values', () => {
  const cases: Array<[string, string]> = [
    ['RUE', 'Rue'],
    ['r', 'Rue'],
    ['AV', 'Avenue'],
    ['AVENUE', 'Avenue'],
    ['BD', 'Boulevard'],
    ['BLD', 'Boulevard'],
    ['BOULEVARD', 'Boulevard'],
    ['PL', 'Place'],
    ['PLACE', 'Place'],
    ['RTE', 'Route'],
    ['ROUTE', 'Route'],
    ['ALL', 'Allée'],
    ['ALLEE', 'Allée'],
    ['ALLÉE', 'Allée'],
    ['IMP', 'Impasse'],
    ['IMPASSE', 'Impasse'],
    ['CHE', 'Chemin'],
    ['CHEM', 'Chemin'],
    ['CHEMIN', 'Chemin'],
    ['CRS', 'Cours'],
    ['COURS', 'Cours'],
    ['SQ', 'Square'],
    ['SQUARE', 'Square'],
  ];

  for (const [raw, expected] of cases) {
    const res = mapInseeStreetType(raw);
    assert.equal(res.streetType, expected, `Expected ${raw} -> ${expected}`);
    assert.equal(res.unmappedPrefix, '');
  }

  // Unmapped type_voie (e.g. QUAI) preserves prefix for streetName instead of losing it
  const unmapped = mapInseeStreetType('QUAI');
  assert.equal(unmapped.streetType, '');
  assert.equal(unmapped.unmappedPrefix, 'Quai');
  assert.equal(
    formatFrenchStreetName('DES BELGES', unmapped.unmappedPrefix),
    'Quai des Belges'
  );
});

test('normalizeInseeStreetSuffix and INSEE street/city formatting produce clean French typography', () => {
  assert.equal(normalizeInseeStreetSuffix('B'), 'bis');
  assert.equal(normalizeInseeStreetSuffix('BIS'), 'bis');
  assert.equal(normalizeInseeStreetSuffix('T'), 'ter');
  assert.equal(normalizeInseeStreetSuffix('Q'), 'quater');
  assert.equal(normalizeInseeStreetSuffix(null), '');

  assert.equal(formatFrenchStreetName('DE LA REPUBLIQUE'), 'de la Republique');
  assert.equal(formatFrenchStreetName('JEAN JAURES'), 'Jean Jaures');
  assert.equal(formatFrenchStreetName("D'ARC"), "d'Arc");
  assert.equal(formatFrenchCityName('LYON'), 'Lyon');
  assert.equal(formatFrenchCityName('AIX-EN-PROVENCE'), 'Aix-en-Provence');
  assert.equal(formatFrenchCityName('LE MANS'), 'Le Mans');
  assert.equal(formatFrenchCityName("VILLENEUVE D'ASCQ"), "Villeneuve d'Ascq");

  assert.equal(cleanSiretInput('443 061 841 00047'), '44306184100047');
  assert.equal(formatSiretDisplay('44306184100047'), '443 061 841 00047');
});

test('parseFrenchCompanyApiResponse extracts matching establishment, calculates VAT, and handles siege fallback & closed warning', () => {
  // 1. Exact establishment match in matching_etablissements with enseigne and B suffix
  const exactResponse = {
    results: [
      {
        siren: '443061841',
        nom_complet: 'AUTO PRESTIGE SAS',
        nom_raison_sociale: 'AUTO PRESTIGE SAS',
        etat_administratif: 'A',
        siege: {
          siret: '44306184100013',
          numero_voie: '1',
          type_voie: 'RUE',
          libelle_voie: 'DU SIEGE',
          code_postal: '75001',
          libelle_commune: 'PARIS',
        },
        matching_etablissements: [
          {
            siret: '44306184100047',
            etat_administratif: 'A',
            numero_voie: '24',
            indice_repetition: 'B',
            type_voie: 'AV',
            libelle_voie: 'DE LA REPUBLIQUE',
            code_postal: '69007',
            libelle_commune: 'LYON',
            liste_enseignes: ['GARAGE DU RHONE'],
          },
        ],
      },
    ],
  };

  const parsedExact = parseFrenchCompanyApiResponse(exactResponse, '443 061 841 00047');
  assert.equal(parsedExact.ok, true);
  if (parsedExact.ok) {
    assert.equal(parsedExact.warning, undefined);
    assert.equal(parsedExact.data.companyName, 'AUTO PRESTIGE SAS (GARAGE DU RHONE)');
    assert.equal(parsedExact.data.siret, '443 061 841 00047');
    assert.equal(parsedExact.data.streetNumber, '24');
    assert.equal(parsedExact.data.streetSuffix, 'bis');
    assert.equal(parsedExact.data.streetType, 'Avenue');
    assert.equal(parsedExact.data.streetName, 'de la Republique');
    assert.equal(parsedExact.data.postalCode, '69007');
    assert.equal(parsedExact.data.city, 'Lyon');
    assert.equal(parsedExact.data.country, 'France');
    assert.equal(parsedExact.data.vatNumber, 'FR64443061841');
    assert.equal(parsedExact.data.isClosed, false);
  }

  // 2. Fallback to siege & closed administrative state warning ('C')
  const closedSiegeResponse = {
    results: [
      {
        siren: '380129866',
        nom_complet: 'GARAGE FERME (GARAGE FERME)',
        etat_administratif: 'C',
        siege: {
          siret: '38012986600015',
          etat_administratif: 'F',
          numero_voie: '10',
          indice_repetition: 'T',
          type_voie: 'BD',
          libelle_voie: 'VICTOR HUGO',
          code_postal: '06000',
          libelle_commune: 'NICE',
          liste_enseignes: ['GARAGE FERME'],
        },
        matching_etablissements: [],
      },
    ],
  };

  const parsedClosed = parseFrenchCompanyApiResponse(closedSiegeResponse, '38012986600015');
  assert.equal(parsedClosed.ok, true);
  if (parsedClosed.ok) {
    assert.equal(parsedClosed.warning, 'company_closed');
    assert.equal(parsedClosed.data.isClosed, true);
    assert.equal(parsedClosed.data.companyName, 'GARAGE FERME (GARAGE FERME)');
    assert.equal(parsedClosed.data.streetType, 'Boulevard');
    assert.equal(parsedClosed.data.streetSuffix, 'ter');
    assert.equal(parsedClosed.data.streetName, 'Victor Hugo');
    assert.equal(parsedClosed.data.city, 'Nice');
    assert.equal(parsedClosed.data.vatNumber, 'FR89380129866');
  }

  // 3. Not found & invalid SIRET
  const notFound = parseFrenchCompanyApiResponse({ results: [] }, '12345678901234');
  assert.equal(notFound.ok, false);
  if (!notFound.ok) assert.equal(notFound.reason, 'not_found');

  const invalid = parseFrenchCompanyApiResponse({ results: [] }, '12345');
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.equal(invalid.reason, 'invalid_siret');
});

test('parseFrenchCompanyApiResponse parses siege.adresse when matching_etablissements omits numero_voie and libelle_voie (SIRET 95292976800010 pattern)', () => {
  const apiGouvResponseWithoutStructuredFields = {
    results: [
      {
        siren: '952929768',
        nom_complet: 'AM GARAGE',
        nom_raison_sociale: 'AM GARAGE',
        etat_administratif: 'A',
        siege: {
          siret: '95292976800010',
          code_postal: '35131',
          libelle_commune: 'CHARTRES-DE-BRETAGNE',
          adresse: '15 RUE DE LA MAIRIE 35131 CHARTRES-DE-BRETAGNE',
          geo_adresse: '15 Rue de la Mairie 35131 Chartres-de-Bretagne',
        },
        matching_etablissements: [
          {
            siret: '95292976800010',
            etat_administratif: 'A',
            code_postal: '35131',
            libelle_commune: 'CHARTRES-DE-BRETAGNE',
          },
        ],
      },
    ],
  };

  const parsed = parseFrenchCompanyApiResponse(
    apiGouvResponseWithoutStructuredFields,
    '95292976800010'
  );
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.companyName, 'AM GARAGE');
    assert.equal(parsed.data.siret, '952 929 768 00010');
    assert.equal(parsed.data.streetNumber, '15');
    assert.equal(parsed.data.streetSuffix, '');
    assert.equal(parsed.data.streetType, 'Rue');
    assert.equal(parsed.data.streetName, 'de la Mairie');
    assert.equal(parsed.data.postalCode, '35131');
    assert.equal(parsed.data.city, 'Chartres-de-Bretagne');
    assert.equal(parsed.data.country, 'France');
    assert.equal(parsed.data.vatNumber, 'FR78952929768');
  }

  // Test parseFrenchAddressLine directly for suffix + abbreviation + unrecognized street type fallback
  const withSuffixAndAbbrev = parseFrenchAddressLine(
    '12B AV DU GENERAL LECLERC 35131 CHARTRES-DE-BRETAGNE'
  );
  assert.deepEqual(withSuffixAndAbbrev, {
    streetNumber: '12',
    streetSuffix: 'bis',
    streetType: 'Avenue',
    streetName: 'du General Leclerc',
    postalCode: '35131',
    city: 'Chartres-de-Bretagne',
  });

  const withUnrecognizedType = parseFrenchAddressLine(
    '8 ZA DE LA CROIX ROUGE 35131 CHARTRES-DE-BRETAGNE'
  );
  assert.deepEqual(withUnrecognizedType, {
    streetNumber: '8',
    streetSuffix: '',
    streetType: '',
    streetName: 'ZA de la Croix Rouge',
    postalCode: '35131',
    city: 'Chartres-de-Bretagne',
  });
});
