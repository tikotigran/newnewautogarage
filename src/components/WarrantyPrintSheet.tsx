import React from 'react';
import { GarageSettings } from '../types/garage';
import { DEFAULT_GARAGE_SETTINGS } from '../services/garageService';
import {
  formatWarrantyFrDate,
  getWarrantyComponentDocLabel,
  resolveWarrantySellerDetails,
  sanitizeWarrantyDocNumber,
  WarrantySellerDetails,
} from '../utils/warranty';

export interface WarrantyPrintSheetData {
  docNumber: string;
  vehiclePlate?: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleMileage?: number | string;
  vehicleVin?: string;
  buyerName: string;
  buyerPhone?: string;
  buyerAddress?: string;
  buyerEmail?: string;
  startDate: string;
  durationMonths: number;
  endDate: string;
  mileageLimitKm: number | string;
  coveredComponents: string[];
  conditionsText?: string;
}

interface WarrantyPrintSheetProps {
  warranty: WarrantyPrintSheetData;
  garageSettings?: GarageSettings;
  sellerDetails?: WarrantySellerDetails;
  variant?: 'preview' | 'print';
}

export const WarrantyPrintSheet: React.FC<WarrantyPrintSheetProps> = ({
  warranty,
  garageSettings = DEFAULT_GARAGE_SETTINGS,
  sellerDetails,
  variant = 'preview',
}) => {
  const seller = sellerDetails || resolveWarrantySellerDetails(garageSettings);
  const displayNum = sanitizeWarrantyDocNumber(warranty.docNumber) || warranty.docNumber || '—';

  const parsedMileage =
    warranty.vehicleMileage !== undefined &&
    warranty.vehicleMileage !== null &&
    String(warranty.vehicleMileage).trim() !== '' &&
    Number.isFinite(Number(warranty.vehicleMileage))
      ? `${Number(warranty.vehicleMileage).toLocaleString('fr-FR')} km`
      : '—';

  const parsedLimitNum = Number(warranty.mileageLimitKm);
  const mileageLimitLabel =
    Number.isFinite(parsedLimitNum) && parsedLimitNum > 0
      ? `${parsedLimitNum.toLocaleString('fr-FR')} km`
      : 'Kilométrage illimité';

  const isPreview = variant === 'preview';

  return (
    <div
      id={isPreview ? 'warranty-print-sheet' : 'warranty-print-portal-sheet'}
      data-testid={isPreview ? 'warranty-print-sheet' : 'warranty-print-portal-sheet'}
      className={`ag-warranty-print-sheet bg-white text-slate-900 rounded-lg shadow-lg border border-slate-200 font-sans text-[12px] leading-relaxed ${
        isPreview
          ? 'w-[794px] min-h-[1123px] p-9 flex flex-col'
          : 'w-full max-w-[820px] mx-auto p-6 sm:p-9'
      }`}
    >
      {/* Top Header: Seller Details + Logo Left | Title & Document Number Right */}
      <div
        className={`flex justify-between items-start gap-6 pb-5 border-b-2 border-slate-900 ${
          isPreview ? 'flex-row' : 'flex-col sm:flex-row'
        }`}
      >
        <div className="space-y-2 min-w-0 flex-1 pr-2">
          {seller.logoDataUrl ? (
            <img
              src={seller.logoDataUrl}
              alt={seller.name}
              className="h-16 w-auto max-w-[260px] object-contain"
            />
          ) : seller.name ? (
            <div className="inline-flex items-center justify-center px-3 py-1.5 rounded bg-slate-900 text-white font-black tracking-tight text-sm uppercase">
              {seller.name.slice(0, 2).toUpperCase()}
            </div>
          ) : null}

          <div className="pt-0.5 space-y-0.5">
            <div className="text-base font-extrabold uppercase tracking-tight text-slate-900 break-words">
              {seller.name}
            </div>
            {seller.street && <div className="text-[11px] text-slate-600">{seller.street}</div>}
            {seller.cityLine && <div className="text-[11px] text-slate-600">{seller.cityLine}</div>}
            {seller.phone && <div className="text-[11px] text-slate-600">Tél : {seller.phone}</div>}
            {seller.email && <div className="text-[11px] text-slate-600 break-all">{seller.email}</div>}
            {seller.siret && (
              <div className="text-[11px] text-slate-600">
                SIRET : {seller.siret}
                {seller.vat ? ` · TVA : ${seller.vat}` : ''}
              </div>
            )}
          </div>
        </div>

        <div className={`space-y-1 shrink-0 ${isPreview ? 'text-right' : 'sm:text-right'}`}>
          <div className="text-[20px] leading-tight font-black uppercase tracking-tight text-blue-700 whitespace-nowrap">
            CERTIFICAT DE GARANTIE
          </div>
          <div className="text-sm font-extrabold text-slate-900 whitespace-nowrap">
            N° <span className="font-mono tabular-nums">{displayNum}</span>
          </div>
          <div className="text-xs font-medium text-slate-600 whitespace-nowrap tabular-nums">
            Établi le {formatWarrantyFrDate(warranty.startDate)}
          </div>
        </div>
      </div>

      {/* Buyer & Vehicle two side-by-side cards (Vehicle specs STRICTLY one per line) */}
      <div
        className={`grid gap-4 py-5 border-b border-slate-200 ${
          isPreview ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-1 min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            ACHETEUR / BÉNÉFICIAIRE
          </div>
          <div className="text-sm font-extrabold uppercase text-slate-900 pt-0.5 break-words">
            {warranty.buyerName?.trim() || '—'}
          </div>
          {warranty.buyerAddress && (
            <div className="text-[11px] text-slate-700 break-words">{warranty.buyerAddress}</div>
          )}
          {warranty.buyerPhone && (
            <div className="text-[11px] text-slate-700 tabular-nums">Tél : {warranty.buyerPhone}</div>
          )}
          {warranty.buyerEmail && (
            <div className="text-[11px] text-slate-700 break-all">Email : {warranty.buyerEmail}</div>
          )}
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
            VÉHICULE COUVERT
          </div>
          <div className="space-y-1 text-[11px]">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-0.5">
              <span className="text-slate-500 shrink-0">Immatriculation :</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {warranty.vehiclePlate?.trim() || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-0.5">
              <span className="text-slate-500 shrink-0">Marque :</span>
              <span className="font-bold text-slate-900 text-right break-words">
                {warranty.vehicleMake?.trim() || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-0.5">
              <span className="text-slate-500 shrink-0">Modèle :</span>
              <span className="font-bold text-slate-900 text-right break-words">
                {warranty.vehicleModel?.trim() || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-0.5">
              <span className="text-slate-500 shrink-0">Kilométrage :</span>
              <span className="font-bold text-slate-900 tabular-nums">{parsedMileage}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 shrink-0">VIN :</span>
              <span className="font-mono font-bold text-slate-900 break-all text-right tabular-nums">
                {warranty.vehicleVin?.trim() || '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Warranty Period & Mileage Limit */}
      <div
        className={`grid gap-2.5 py-4 border-b border-slate-200 ${
          isPreview ? 'grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        <div className="rounded border border-slate-200 px-3 py-2.5 min-w-0 flex flex-col justify-between">
          <div className="text-[9px] leading-tight font-extrabold uppercase tracking-wide text-slate-500">
            DATE DE DÉBUT
          </div>
          <div className="text-xs font-bold text-slate-900 mt-1 tabular-nums">
            {formatWarrantyFrDate(warranty.startDate)}
          </div>
        </div>
        <div className="rounded border border-slate-200 px-3 py-2.5 min-w-0 flex flex-col justify-between">
          <div className="text-[9px] leading-tight font-extrabold uppercase tracking-wide text-slate-500">
            DURÉE
          </div>
          <div className="text-xs font-bold text-slate-900 mt-1 tabular-nums">
            {warranty.durationMonths || 0} mois
          </div>
        </div>
        <div className="rounded border border-slate-200 px-3 py-2.5 min-w-0 flex flex-col justify-between">
          <div className="text-[9px] leading-tight font-extrabold uppercase tracking-wide text-slate-500">
            DATE DE FIN
          </div>
          <div className="text-xs font-bold text-slate-900 mt-1 tabular-nums">
            {formatWarrantyFrDate(warranty.endDate)}
          </div>
        </div>
        <div className="rounded border border-slate-200 px-3 py-2.5 min-w-0 flex flex-col justify-between">
          <div className="text-[9px] leading-tight font-extrabold uppercase tracking-wide text-slate-500 whitespace-nowrap">
            PLAFOND KILOMÉTRIQUE
          </div>
          <div className="text-xs font-bold text-slate-900 mt-1 tabular-nums">
            {mileageLimitLabel}
          </div>
        </div>
      </div>

      {/* Covered Components */}
      <div className="py-4 border-b border-slate-200">
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
          ORGANES COUVERTS PAR LA GARANTIE
        </div>
        {warranty.coveredComponents && warranty.coveredComponents.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {warranty.coveredComponents.map((comp) => (
              <span
                key={comp}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-slate-50 text-slate-900 text-[11px] font-bold"
              >
                <span className="text-emerald-700">✓</span>
                {getWarrantyComponentDocLabel(comp)}
              </span>
            ))}
          </div>
        ) : (
          <div className="text-[11px] italic text-slate-400">Aucun organe sélectionné</div>
        )}
      </div>

      {/* Conditions & Exclusions */}
      <div className="py-4 border-b border-slate-200">
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
          CONDITIONS ET EXCLUSIONS
        </div>
        <p className="text-[10.5px] text-slate-700 whitespace-pre-wrap leading-relaxed">
          {warranty.conditionsText?.trim() || '—'}
        </p>
      </div>

      {/* Seller & Buyer Signature Blocks */}
      <div
        className={`grid gap-5 pt-5 ${
          isPreview ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        <div className="rounded-md border border-slate-300 p-3.5 min-h-[112px] flex flex-col justify-between">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
              CACHET ET SIGNATURE DU VENDEUR
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">{seller.name}</div>
          </div>
          {seller.signatureDataUrl ? (
            <img
              src={seller.signatureDataUrl}
              alt="Signature vendeur"
              className="h-14 w-auto max-w-[180px] object-contain mt-2"
            />
          ) : (
            <div className="h-12" />
          )}
        </div>

        <div className="rounded-md border border-slate-300 p-3.5 min-h-[112px] flex flex-col justify-between">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
              SIGNATURE DE L&apos;ACHETEUR
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Précédée de la mention « Lu et approuvé »
            </div>
          </div>
          <div className="h-12" />
        </div>
      </div>

      {isPreview && <div className="flex-1" />}

      {/* Footer */}
      <div className="mt-6 pt-3 border-t border-slate-200 text-center text-[10px] text-slate-400">
        {[
          seller.name,
          seller.siret ? `SIRET ${seller.siret}` : '',
          seller.vat ? `TVA ${seller.vat}` : '',
          `Certificat de garantie N° ${displayNum}`,
        ]
          .filter(Boolean)
          .join(' — ')}
      </div>
    </div>
  );
};
