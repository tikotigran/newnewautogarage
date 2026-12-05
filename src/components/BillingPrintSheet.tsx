import React from 'react';
import { BillingDocument, GarageSettings } from '../types/garage';
import { DEFAULT_GARAGE_SETTINGS } from '../services/garageService';
import { formatEuro } from '../utils/finance';
import { computeUnitTtcFromHt } from '../utils/billing';

interface BillingPrintSheetProps {
  billingDoc: BillingDocument;
  garageSettings?: GarageSettings;
  variant?: 'preview' | 'print';
}

function formatFrDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!m) return dateStr;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function formatFrNumber(num: number): string {
  return Number(num || 0).toFixed(2).replace('.', ',');
}

function getLineTypeDisplay(type: BillingDocument['lines'][number]['type']): {
  label: string;
  colorClass: string;
} {
  switch (type) {
    case 'labor':
      return { label: 'MO', colorClass: 'text-blue-600' };
    case 'forfait':
      return { label: 'FORFAIT', colorClass: 'text-violet-600' };
    case 'tax_siv':
      return { label: 'TAXE CG', colorClass: 'text-amber-600' };
    case 'piece':
    default:
      return { label: 'PIECE', colorClass: 'text-emerald-600' };
  }
}

export const BillingPrintSheet: React.FC<BillingPrintSheetProps> = ({
  billingDoc,
  garageSettings = DEFAULT_GARAGE_SETTINGS,
  variant = 'preview',
}) => {
  const pro = garageSettings.businessProfiles?.[0] || garageSettings.proProfile;
  const sellerName = (pro?.name || garageSettings.name || 'AutoGarage Manager').trim();
  const sellerStreet = [
    pro?.streetNumber ?? garageSettings.streetNumber,
    pro?.streetExtension ?? garageSettings.streetExtension,
    pro?.streetType ?? garageSettings.streetType,
    pro?.streetName ?? garageSettings.streetName,
  ]
    .filter(Boolean)
    .join(' ');
  const sellerCityLine = `${pro?.postalCode ?? garageSettings.postalCode ?? ''} ${pro?.city ?? garageSettings.city ?? ''}`.trim();
  const sellerSiret = (pro?.siret || garageSettings.siret || '').trim();
  const sellerVat = (pro?.vatNumber || garageSettings.vatNumber || '').trim();
  const sellerPhone = (pro?.phone || garageSettings.phone || '').trim();
  const sellerEmail = (pro?.email || garageSettings.email || '').trim();

  const docHeading =
    billingDoc.type === 'facture'
      ? 'FACTURE'
      : billingDoc.type === 'odr'
      ? 'ORDRE DE RÉPARATION'
      : 'DEVIS';

  const displayNum = billingDoc.docNumber?.trim() || '—';
  const vehicleTitle =
    billingDoc.vehicleLabel ||
    [billingDoc.vehicleMake, billingDoc.vehicleModel].filter(Boolean).join(' ') ||
    '—';

  const clientCityLine = [billingDoc.clientPostalCode, billingDoc.clientCity]
    .filter(Boolean)
    .join(' ');

  const lines = billingDoc.lines || [];

  // Compute effective VAT label (e.g. 20,0% if single standard rate)
  const nonSivHt = Math.max(0, billingDoc.totalHt - billingDoc.sivTotal);
  const effectiveVatPct =
    nonSivHt > 0 && billingDoc.totalTva > 0
      ? ((billingDoc.totalTva / nonSivHt) * 100).toFixed(1).replace('.', ',')
      : null;

  return (
    <div
      id={variant === 'preview' ? 'billing-print-sheet' : 'billing-print-portal-sheet'}
      data-testid={variant === 'preview' ? 'billing-print-sheet' : 'billing-print-portal-sheet'}
      className="ag-billing-print-sheet bg-white text-slate-900 w-full max-w-[820px] mx-auto rounded-lg shadow-lg border border-slate-200 p-6 sm:p-10 font-sans text-[12px] leading-relaxed"
    >
      {/* Top Header: Garage Logo & Info Left | Document Type, Number & Date Right */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pb-6 border-b border-slate-200">
        <div className="space-y-2.5 max-w-md">
          {garageSettings.logoDataUrl ? (
            <img
              src={garageSettings.logoDataUrl}
              alt={sellerName}
              className="h-11 w-auto max-w-[180px] object-contain"
            />
          ) : (
            <div className="inline-flex items-center justify-center px-3 py-1.5 rounded bg-slate-900 text-white font-black tracking-tight text-sm uppercase">
              {sellerName.slice(0, 2).toUpperCase()}
            </div>
          )}

          <div className="pt-1 space-y-0.5">
            <div className="text-base font-extrabold uppercase tracking-tight text-slate-900">
              {sellerName}
            </div>
            {sellerStreet && <div className="text-[11px] text-slate-500">{sellerStreet}</div>}
            {sellerCityLine && <div className="text-[11px] text-slate-500">{sellerCityLine}</div>}
            {sellerPhone && <div className="text-[11px] text-slate-500">Tel : {sellerPhone}</div>}
            {sellerEmail && <div className="text-[11px] text-slate-500">{sellerEmail}</div>}
            {sellerSiret && (
              <div className="text-[11px] text-slate-500">
                SIRET : {sellerSiret}
                {sellerVat ? ` · TVA : ${sellerVat}` : ''}
              </div>
            )}
          </div>
        </div>

        <div className="sm:text-right space-y-1 shrink-0">
          <div className="text-xl font-extrabold uppercase tracking-tight text-blue-600">
            {docHeading}
          </div>
          <div className="text-sm font-bold text-slate-900">
            N° <span className="font-mono">{displayNum}</span>
          </div>
          <div className="text-xs font-medium text-slate-600">
            {formatFrDate(billingDoc.issueDate)}
          </div>
        </div>
      </div>

      {/* CLIENT & VEHICULE two side-by-side blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6">
        <div className="space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            CLIENT
          </div>
          <div className="text-sm font-extrabold uppercase text-slate-900">
            {billingDoc.clientName || 'Client'}
          </div>
          {billingDoc.clientAddress && (
            <div className="text-[11px] text-slate-500">{billingDoc.clientAddress}</div>
          )}
          {clientCityLine && (
            <div className="text-[11px] text-slate-500">{clientCityLine}</div>
          )}
          {billingDoc.clientSiret && (
            <div className="text-[11px] text-slate-500">SIRET : {billingDoc.clientSiret}</div>
          )}
          {(billingDoc.clientPhone || billingDoc.clientEmail) && (
            <div className="text-[11px] text-slate-500">
              {[billingDoc.clientPhone, billingDoc.clientEmail].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>

        <div className="space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            VEHICULE
          </div>
          <div className="text-sm font-extrabold uppercase text-slate-900">
            {vehicleTitle}
          </div>
          <div className="text-[11px] text-slate-500 space-y-0.5">
            {billingDoc.vehiclePlate && (
              <div>
                Immat : <strong className="font-semibold text-slate-700">{billingDoc.vehiclePlate}</strong>
              </div>
            )}
            {billingDoc.vehicleMileage ? (
              <div>
                Kms :{' '}
                <strong className="font-semibold text-slate-700">
                  {billingDoc.vehicleMileage.toLocaleString('fr-FR')}
                </strong>
              </div>
            ) : null}
            {billingDoc.vehicleVin && (
              <div>
                VIN : <span className="font-mono text-slate-700">{billingDoc.vehicleVin}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Itemized Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
              <th className="py-2.5 px-2">TYPE</th>
              <th className="py-2.5 px-2">RÉF</th>
              <th className="py-2.5 px-2">DÉSIGNATION</th>
              <th className="py-2.5 px-2 text-right">QTÉ</th>
              <th className="py-2.5 px-2 text-right">PU HT</th>
              <th className="py-2.5 px-2 text-right">PU TTC</th>
              <th className="py-2.5 px-2 text-right">REM%</th>
              <th className="py-2.5 px-2 text-right">TOTAL HT</th>
              <th className="py-2.5 px-2 text-right">TOTAL TTC</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-[11px]">
            {lines.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-5 text-center text-slate-400 italic">
                  Aucune ligne enregistrée
                </td>
              </tr>
            ) : (
              lines.map((line) => {
                const badge = getLineTypeDisplay(line.type);
                const unitTtc = computeUnitTtcFromHt(line.unitPriceHt, line.vatRate);
                return (
                  <tr key={line.id}>
                    <td className={`py-2.5 px-2 font-bold uppercase text-[10px] whitespace-nowrap ${badge.colorClass}`}>
                      {badge.label}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-slate-500 whitespace-nowrap">
                      {line.ref || ''}
                    </td>
                    <td className="py-2.5 px-2 text-slate-800 font-medium min-w-[150px]">
                      {line.designation || 'Prestation'}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-700 whitespace-nowrap">
                      {formatFrNumber(line.qty)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 whitespace-nowrap">
                      {formatFrNumber(line.unitPriceHt)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 whitespace-nowrap">
                      {formatFrNumber(unitTtc)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-500 whitespace-nowrap">
                      {line.discountPercent > 0 ? `${line.discountPercent}%` : '0%'}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-800 font-medium whitespace-nowrap">
                      {formatEuro(line.totalHt)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-blue-600 font-bold whitespace-nowrap">
                      {formatEuro(line.totalTtc)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Right Totals */}
      <div className="flex justify-end pt-6">
        <div className="w-full max-w-xs space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-500">
            <span>Total pieces HT</span>
            <span className="tabular-nums font-medium text-slate-800">
              {formatEuro(billingDoc.partsHt)}
            </span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>
              Total MO HT
              {billingDoc.laborHt > 0 && billingDoc.appliedLaborRateHt
                ? ` (${billingDoc.appliedLaborRateHt}€/h)`
                : ''}
            </span>
            <span className="tabular-nums font-medium text-slate-800">
              {formatEuro(billingDoc.laborHt)}
            </span>
          </div>
          {billingDoc.forfaitsHt > 0 && (
            <div className="flex justify-between text-slate-500">
              <span>Total forfaits HT</span>
              <span className="tabular-nums font-medium text-slate-800">
                {formatEuro(billingDoc.forfaitsHt)}
              </span>
            </div>
          )}
          {billingDoc.sivTotal > 0 && (
            <div className="flex justify-between text-slate-500">
              <span>Taxe carte grise (0% TVA)</span>
              <span className="tabular-nums font-medium text-slate-800">
                {formatEuro(billingDoc.sivTotal)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-slate-500">
            <span>Total HT</span>
            <span className="tabular-nums font-medium text-slate-800">
              {formatEuro(billingDoc.totalHt)}
            </span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>TVA {effectiveVatPct ? `${effectiveVatPct}%` : '0,0%'}</span>
            <span className="tabular-nums font-medium text-slate-800">
              {formatEuro(billingDoc.totalTva)}
            </span>
          </div>
          <div className="flex justify-between items-baseline pt-2.5 mt-1 border-t border-slate-900">
            <span className="text-sm font-extrabold text-slate-900">Total TTC</span>
            <span className="text-base font-extrabold tabular-nums text-blue-600">
              {formatEuro(billingDoc.totalTtc)}
            </span>
          </div>
        </div>
      </div>

      {/* Notes & Signature */}
      {(billingDoc.notes || garageSettings.signatureDataUrl) && (
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div className="text-[11px] text-slate-600">
            {billingDoc.notes && (
              <>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  NOTES
                </div>
                <p className="whitespace-pre-wrap">{billingDoc.notes}</p>
              </>
            )}
          </div>
          {garageSettings.signatureDataUrl && (
            <div className="sm:text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                CACHET / SIGNATURE
              </div>
              <img
                src={garageSettings.signatureDataUrl}
                alt="Signature"
                className="h-14 w-auto sm:ml-auto object-contain"
              />
            </div>
          )}
        </div>
      )}

      {/* Footer Legal Mention */}
      <div className="mt-10 pt-4 border-t border-slate-200 text-center text-[10px] text-slate-400">
        {[
          sellerName,
          sellerSiret ? `SIRET ${sellerSiret}` : '',
          sellerVat
            ? `TVA ${sellerVat}`
            : billingDoc.totalTva === 0 && garageSettings.tvaMention
            ? garageSettings.tvaMention
            : '',
          'Document généré par AutoGarage Manager',
        ]
          .filter(Boolean)
          .join(' — ')}
      </div>
    </div>
  );
};
