import { RepriseRequest } from '../types/garage';
import { getRepriseConditionLabel } from '../utils/publicShowroomUtils';

export const EMAILJS_SEND_ENDPOINT = 'https://api.emailjs.com/api/v1.0/email/send';

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type RepriseEmailRequestData = Omit<RepriseRequest, 'id' | 'createdAt'>;

export interface EmailJsEnvConfig {
  serviceId?: string;
  templateId?: string;
  publicKey?: string;
}

export interface RepriseEmailTemplateParams {
  to_email: string;
  garage_name: string;
  reply_to: string;
  client_name: string;
  client_phone: string;
  client_email: string;
  preferred_contact: RepriseRequest['preferredContact'];
  vehicle_title: string;
  vehicle_details: string;
}

export interface SendRepriseEmailResult {
  sent: boolean;
  error?: string;
}

interface SendRepriseEmailOptions {
  env?: EmailJsEnvConfig;
  fetchImpl?: typeof fetch;
}

function readViteEmailJsEnv(): EmailJsEnvConfig {
  const hasImportMetaEnv = typeof import.meta !== 'undefined' && Boolean(import.meta.env);
  const serviceId = hasImportMetaEnv ? import.meta.env.VITE_EMAILJS_SERVICE_ID : undefined;
  const templateId = hasImportMetaEnv ? import.meta.env.VITE_EMAILJS_TEMPLATE_ID : undefined;
  const publicKey = hasImportMetaEnv ? import.meta.env.VITE_EMAILJS_PUBLIC_KEY : undefined;
  return {
    serviceId: typeof serviceId === 'string' ? serviceId.trim() : '',
    templateId: typeof templateId === 'string' ? templateId.trim() : '',
    publicKey: typeof publicKey === 'string' ? publicKey.trim() : '',
  };
}

export function buildRepriseVehicleDetailsSummary(request: RepriseEmailRequestData): string {
  const formattedMileage = Number.isFinite(request.mileage)
    ? `${Math.round(request.mileage).toLocaleString('fr-FR')} km`
    : 'Non renseigné';

  const lines = [
    `Véhicule : ${request.brand} ${request.model} (${request.year})`,
    `Carrosserie : ${(request.bodyType || '').trim() || 'Non renseignée'}`,
    `Carburant : ${(request.fuelType || '').trim() || 'Non renseigné'}`,
    `Boîte de vitesses : ${(request.transmission || '').trim() || 'Non renseignée'}`,
    `Portières : ${(request.doors || '').trim() || 'Non renseignées'}`,
    `Version / Motorisation / Finition : ${(request.version || '').trim() || 'Non renseignée'}`,
    ...(request.licensePlate ? [`Immatriculation : ${request.licensePlate}`] : []),
    `Kilométrage : ${formattedMileage}`,
    `État général : ${getRepriseConditionLabel(request.condition)}`,
    `Délai de vente souhaité : ${(request.sellTimeline || '').trim() || 'Non renseigné'}`,
    `Informations complémentaires : ${(request.notes || '').trim() || 'Aucun commentaire'}`,
  ];

  return lines.join('\n');
}

export function buildRepriseEmailTemplateParams(
  garageEmail: string,
  garageName: string,
  request: RepriseEmailRequestData
): RepriseEmailTemplateParams {
  const cleanGarageEmail = garageEmail.trim();
  const cleanGarageName = garageName.trim();
  const cleanClientEmail = (request.clientEmail || '').trim();

  return {
    to_email: cleanGarageEmail,
    garage_name: cleanGarageName,
    reply_to: cleanClientEmail || cleanGarageEmail,
    client_name: (request.clientName || '').trim(),
    client_phone: (request.clientPhone || '').trim(),
    client_email: cleanClientEmail || 'Non renseigné',
    preferred_contact: request.preferredContact,
    vehicle_title: `${request.brand} ${request.model} (${request.year})`,
    vehicle_details: buildRepriseVehicleDetailsSummary(request),
  };
}

/**
 * Automatically sends a Reprise trade-in summary email directly to the garage
 * using the official EmailJS REST API. Safely resolves to `{ sent: false }`
 * without throwing when credentials or garageEmail are missing or on error.
 */
export async function sendRepriseEmailToGarage(
  garageEmail: string,
  garageName: string,
  request: RepriseEmailRequestData,
  options?: SendRepriseEmailOptions
): Promise<SendRepriseEmailResult> {
  const cleanGarageEmail = (garageEmail || '').trim();
  if (!cleanGarageEmail || !SIMPLE_EMAIL_REGEX.test(cleanGarageEmail)) {
    return { sent: false };
  }

  const rawEnv = options?.env ?? readViteEmailJsEnv();
  const serviceId = (rawEnv.serviceId || '').trim();
  const templateId = (rawEnv.templateId || '').trim();
  const publicKey = (rawEnv.publicKey || '').trim();

  if (!serviceId || !templateId || !publicKey) {
    return { sent: false };
  }

  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    return { sent: false, error: 'fetch_unavailable' };
  }

  const templateParams = buildRepriseEmailTemplateParams(cleanGarageEmail, garageName, request);

  try {
    const response = await fetchFn(EMAILJS_SEND_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        service_id: serviceId,
        template_id: templateId,
        user_id: publicKey,
        template_params: templateParams,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      return {
        sent: false,
        error: errorText.trim() || `HTTP ${response.status}`,
      };
    }

    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'network_error',
    };
  }
}
