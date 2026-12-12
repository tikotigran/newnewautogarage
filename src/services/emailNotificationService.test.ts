import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRepriseEmailTemplateParams,
  EMAILJS_SEND_ENDPOINT,
  RepriseEmailRequestData,
  sendRepriseEmailToGarage,
} from './emailNotificationService';

const SAMPLE_REQUEST: RepriseEmailRequestData = {
  garageId: 'garage_lyon',
  garageSlug: 'garage-prestige-lyon',
  ownerId: 'owner_1',
  licensePlate: 'FZ-308-LY',
  brand: 'Peugeot',
  model: '3008',
  year: 2021,
  bodyType: 'SUV / 4x4',
  fuelType: 'Hybride',
  transmission: 'Boîte de vitesses automatique',
  doors: '5 Portes',
  version: '1.6 Hybrid 225 GT Pack',
  mileage: 54200,
  condition: 'excellent',
  sellTimeline: 'Sous 1 mois',
  notes: 'Toit ouvrant panoramique, entretien complet.',
  clientName: 'Marc Leroy',
  clientPhone: '06 22 33 44 55',
  clientEmail: 'marc.leroy@example.fr',
  preferredContact: 'phone',
  status: 'new',
};

test('buildRepriseEmailTemplateParams formats all required French fields and fallbacks', () => {
  const params = buildRepriseEmailTemplateParams(
    'contact@garage-lyon.fr',
    'Garage Prestige Lyon',
    SAMPLE_REQUEST
  );

  assert.equal(params.to_email, 'contact@garage-lyon.fr');
  assert.equal(params.garage_name, 'Garage Prestige Lyon');
  assert.equal(params.reply_to, 'marc.leroy@example.fr');
  assert.equal(params.client_name, 'Marc Leroy');
  assert.equal(params.client_phone, '06 22 33 44 55');
  assert.equal(params.client_email, 'marc.leroy@example.fr');
  assert.equal(params.preferred_contact, 'phone');
  assert.equal(params.vehicle_title, 'Peugeot 3008 (2021)');
  assert.ok(params.vehicle_details.includes('Immatriculation : FZ-308-LY'));
  assert.ok(params.vehicle_details.includes('Carrosserie : SUV / 4x4'));
  assert.ok(params.vehicle_details.includes('Carburant : Hybride'));
  assert.ok(params.vehicle_details.includes('Boîte de vitesses : Boîte de vitesses automatique'));
  assert.ok(params.vehicle_details.includes('Portières : 5 Portes'));
  assert.ok(params.vehicle_details.includes('Version / Motorisation / Finition : 1.6 Hybrid 225 GT Pack'));
  assert.ok(params.vehicle_details.includes('État général : Excellent état'));
  assert.ok(params.vehicle_details.includes('Délai de vente souhaité : Sous 1 mois'));
  assert.ok(params.vehicle_details.includes('Toit ouvrant panoramique, entretien complet.'));

  const withoutClientEmail = buildRepriseEmailTemplateParams(
    'contact@garage-lyon.fr',
    'Garage Prestige Lyon',
    { ...SAMPLE_REQUEST, clientEmail: '', notes: '' }
  );
  assert.equal(withoutClientEmail.reply_to, 'contact@garage-lyon.fr');
  assert.equal(withoutClientEmail.client_email, 'Non renseigné');
  assert.ok(withoutClientEmail.vehicle_details.includes('Aucun commentaire'));
});

test('sendRepriseEmailToGarage returns { sent: false } safely without calling fetch when env or email is missing', async () => {
  let called = false;
  const mockFetch = (async () => {
    called = true;
    return new Response('OK', { status: 200 });
  }) as typeof fetch;

  assert.deepEqual(
    await sendRepriseEmailToGarage('', 'Garage Prestige Lyon', SAMPLE_REQUEST, {
      env: { serviceId: 'svc_1', templateId: 'tpl_1', publicKey: 'pk_1' },
      fetchImpl: mockFetch,
    }),
    { sent: false }
  );
  assert.deepEqual(
    await sendRepriseEmailToGarage('contact@garage-lyon.fr', 'Garage Prestige Lyon', SAMPLE_REQUEST, {
      env: { serviceId: '', templateId: 'tpl_1', publicKey: 'pk_1' },
      fetchImpl: mockFetch,
    }),
    { sent: false }
  );
  assert.equal(called, false);
});

test('sendRepriseEmailToGarage posts expected JSON payload to EmailJS REST API and handles failures gracefully', async () => {
  let capturedUrl = '';
  let capturedBody: Record<string, unknown> | null = null;
  const okFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedBody = JSON.parse(String(init?.body || '{}'));
    return new Response('OK', { status: 200 });
  }) as typeof fetch;

  const okRes = await sendRepriseEmailToGarage(
    'contact@garage-lyon.fr',
    'Garage Prestige Lyon',
    SAMPLE_REQUEST,
    {
      env: { serviceId: 'svc_test', templateId: 'tpl_test', publicKey: 'pk_test' },
      fetchImpl: okFetch,
    }
  );
  assert.deepEqual(okRes, { sent: true });
  assert.equal(capturedUrl, EMAILJS_SEND_ENDPOINT);
  assert.equal(capturedBody?.['service_id'], 'svc_test');
  assert.equal(capturedBody?.['template_id'], 'tpl_test');
  assert.equal(capturedBody?.['user_id'], 'pk_test');
  const params = capturedBody?.['template_params'] as Record<string, unknown>;
  assert.equal(params?.['to_email'], 'contact@garage-lyon.fr');
  assert.equal(params?.['reply_to'], 'marc.leroy@example.fr');
  assert.equal(params?.['vehicle_title'], 'Peugeot 3008 (2021)');

  const dedicatedRes = await sendRepriseEmailToGarage(
    'reprise@garage-lyon.fr',
    'Garage Prestige Lyon',
    { ...SAMPLE_REQUEST, clientEmail: '   ' },
    {
      env: { serviceId: 'svc_test', templateId: 'tpl_test', publicKey: 'pk_test' },
      fetchImpl: okFetch,
    }
  );
  assert.deepEqual(dedicatedRes, { sent: true });
  const dedicatedParams = capturedBody?.['template_params'] as Record<string, unknown>;
  assert.equal(dedicatedParams?.['to_email'], 'reprise@garage-lyon.fr');
  assert.equal(dedicatedParams?.['reply_to'], 'reprise@garage-lyon.fr');

  const failFetch = (async () => new Response('Invalid template', { status: 400 })) as typeof fetch;
  const failRes = await sendRepriseEmailToGarage(
    'contact@garage-lyon.fr',
    'Garage Prestige Lyon',
    SAMPLE_REQUEST,
    {
      env: { serviceId: 'svc_test', templateId: 'tpl_bad', publicKey: 'pk_test' },
      fetchImpl: failFetch,
    }
  );
  assert.deepEqual(failRes, { sent: false, error: 'Invalid template' });

  const throwFetch = (async () => {
    throw new Error('offline');
  }) as typeof fetch;
  const throwRes = await sendRepriseEmailToGarage(
    'contact@garage-lyon.fr',
    'Garage Prestige Lyon',
    SAMPLE_REQUEST,
    {
      env: { serviceId: 'svc_test', templateId: 'tpl_test', publicKey: 'pk_test' },
      fetchImpl: throwFetch,
    }
  );
  assert.deepEqual(throwRes, { sent: false, error: 'offline' });
});
