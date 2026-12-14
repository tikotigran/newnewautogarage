import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, ShieldCheck, X } from 'lucide-react';
import {
  LandingLegalModalKind,
  validateLandingContactInput,
} from '../../utils/landingUtils';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface LandingModalSheetProps {
  modalKind: LandingLegalModalKind | null;
  defaultEdition?: 'cloud' | 'local_pc' | 'both';
  onClose: () => void;
}

export const LandingModalSheet: React.FC<LandingModalSheetProps> = ({
  modalKind,
  defaultEdition = 'local_pc',
  onClose,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [preferredEdition, setPreferredEdition] = useState<'cloud' | 'local_pc' | 'both'>(
    defaultEdition
  );
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  useBodyScrollLock(Boolean(modalKind));

  useEffect(() => {
    if (!modalKind) return;
    setPreferredEdition(defaultEdition);
    setErrorMsg(null);
    setSubmittedEmail(null);
  }, [modalKind, defaultEdition]);

  useEffect(() => {
    if (!modalKind) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [modalKind, onClose]);

  if (!modalKind) return null;

  const titles: Record<LandingLegalModalKind, string> = {
    mentions: 'Mentions légales',
    cgu: 'Conditions Générales d’Utilisation et de Vente (CGU / CGV)',
    rgpd: 'Politique de confidentialité (RGPD)',
    contact: 'Demande de contact ou de licence PC Locale',
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateLandingContactInput({
      fullName,
      email,
      company,
      preferredEdition,
      message,
    });
    if (!res.valid || !res.normalized) {
      setErrorMsg(res.error || 'Veuillez vérifier les informations saisies.');
      return;
    }
    setErrorMsg(null);
    setSubmittedEmail(res.normalized.email);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950/65 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) e.stopPropagation();
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="landing-modal-title"
        data-testid={`landing-modal-${modalKind}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#FFFFFF] text-[#0F172A] border border-neutral-200 rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
        style={{ fontFamily: "'DM Sans', system-ui, sans-serif" }}
      >
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between gap-4 bg-neutral-50">
          <h2
            id="landing-modal-title"
            className="text-lg font-bold tracking-tight text-[#0F172A]"
            style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
          >
            {titles[modalKind]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            data-testid="landing-modal-close-btn"
            aria-label="Fermer la fenêtre"
            className="p-2 rounded-lg text-neutral-500 hover:text-[#0F172A] hover:bg-neutral-200/60 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto text-sm leading-relaxed text-neutral-700 space-y-4">
          {modalKind === 'mentions' && (
            <>
              <p className="text-xs font-medium text-neutral-500">
                Document modèle B2B France — informations éditeur à compléter avant mise en production.
              </p>
              <div className="space-y-3 border-t border-neutral-200 pt-4">
                <div>
                  <h3 className="font-semibold text-[#0F172A]">1. Éditeur du logiciel</h3>
                  <p>
                    AutoGarage Manager — Solution de gestion pour professionnels de l’automobile
                    (raison sociale, forme juridique, capital social, numéro SIRET / SIREN et adresse
                    du siège social en France à renseigner lors de la publication officielle).
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold text-[#0F172A]">2. Hébergement (Version Cloud)</h3>
                  <p>
                    Infrastructure cloud européenne conforme aux standards de sécurité et de
                    confidentialité applicables aux données professionnelles. La Version PC Locale
                    fonctionne sans aucun hébergement externe.
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold text-[#0F172A]">3. Propriété intellectuelle</h3>
                  <p>
                    L’ensemble des interfaces, algorithmes de calcul fiscal, modèles de documents et
                    marques associés à AutoGarage Manager sont protégés par le droit de la propriété
                    intellectuelle.
                  </p>
                </div>
              </div>
            </>
          )}

          {modalKind === 'cgu' && (
            <>
              <p className="text-xs font-medium text-neutral-500">
                Cadre contractuel B2B destiné aux garages, négociants et marchands de véhicules d’occasion.
              </p>
              <div className="space-y-3 border-t border-neutral-200 pt-4">
                <div>
                  <h3 className="font-semibold text-[#0F172A]">1. Objet</h3>
                  <p>
                    Les présentes CGU / CGV définissent les modalités d’accès à la Version Cloud par
                    abonnement mensuel ainsi que les conditions d’acquisition et d’installation de la
                    Licence PC Locale sur poste informatique dédié.
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold text-[#0F172A]">2. Calculs fiscaux et documents Cerfa</h3>
                  <p>
                    AutoGarage Manager assiste le professionnel dans le suivi de sa TVA sur marge, de
                    son régime Micro-entreprise ou Société et dans l’édition des formulaires Cerfa.
                    L’utilisateur reste seul responsable de la vérification finale et de ses
                    déclarations auprès de l’administration fiscale ou de l’ANTS.
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold text-[#0F172A]">3. Conditions tarifaires et résiliation</h3>
                  <p>
                    L’offre Pro Cloud est proposée sous forme d’abonnement mensuel sans engagement. La
                    Licence PC Locale fait l’objet d’une facturation dédiée incluant les mises à jour
                    en 1 clic selon le contrat souscrit.
                  </p>
                </div>
              </div>
            </>
          )}

          {modalKind === 'rgpd' && (
            <>
              <div className="flex items-start gap-3 p-4 rounded-xl bg-neutral-50 border border-neutral-200">
                <ShieldCheck className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-[#0F172A]">
                    Engagement strict selon le format choisi
                  </h3>
                  <p className="text-xs text-neutral-600 mt-1">
                    En Version PC Locale (Coffre-fort), 100 % de vos fichiers financiers, prix d’achat,
                    marges et fiches clients restent exclusivement sur votre disque dur. Aucune
                    télémétrie commerciale ni transfert cloud n’est effectué.
                  </p>
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <h3 className="font-semibold text-[#0F172A]">1. Finalité des données (Version Cloud)</h3>
                  <p>
                    Les données saisies dans l’espace Cloud sont traitées uniquement pour permettre la
                    gestion de votre stock automobile, l’édition de vos factures et formulaires Cerfa
                    et la sauvegarde sécurisée de votre compte.
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold text-[#0F172A]">2. Droits des personnes</h3>
                  <p>
                    Conformément au Règlement Général sur la Protection des Données (RGPD) et à la loi
                    Informatique et Libertés, vous disposez d’un droit d’accès, de rectification, de
                    portabilité et de suppression de vos données à tout moment.
                  </p>
                </div>
              </div>
            </>
          )}

          {modalKind === 'contact' && (
            <>
              {submittedEmail ? (
                <div
                  data-testid="landing-contact-success"
                  className="py-6 text-center space-y-3"
                >
                  <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    Demande enregistrée pour {submittedEmail}
                  </h3>
                  <p className="text-sm text-neutral-600 max-w-md mx-auto">
                    Merci pour votre message. Dans la version publiée du site vitrine, cette demande
                    sera transmise directement à votre équipe commerciale.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-2 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#0F172A] text-[#FFFFFF] text-xs font-semibold hover:bg-neutral-800 transition cursor-pointer"
                  >
                    Fermer
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <p className="text-xs text-neutral-600">
                    Posez vos questions sur l’abonnement Pro Cloud ou demandez l’installation de la
                    Version PC Locale (100 % hors-ligne sur disque dur).
                  </p>

                  {errorMsg && (
                    <div
                      role="alert"
                      data-testid="landing-contact-error"
                      className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                    >
                      {errorMsg}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="landing-contact-name"
                        className="block text-xs font-semibold text-[#0F172A] mb-1"
                      >
                        Nom complet *
                      </label>
                      <input
                        id="landing-contact-name"
                        data-testid="landing-contact-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ex. Marc Garnier"
                        className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-[#FFFFFF] text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#B45309]/30 focus:border-[#B45309]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="landing-contact-email"
                        className="block text-xs font-semibold text-[#0F172A] mb-1"
                      >
                        E-mail professionnel *
                      </label>
                      <input
                        id="landing-contact-email"
                        data-testid="landing-contact-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="contact@mon-garage.fr"
                        className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-[#FFFFFF] text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#B45309]/30 focus:border-[#B45309]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="landing-contact-company"
                        className="block text-xs font-semibold text-[#0F172A] mb-1"
                      >
                        Garage / Société
                      </label>
                      <input
                        id="landing-contact-company"
                        type="text"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        placeholder="Ex. Automobiles Garnier SAS"
                        className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-[#FFFFFF] text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#B45309]/30 focus:border-[#B45309]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="landing-contact-edition"
                        className="block text-xs font-semibold text-[#0F172A] mb-1"
                      >
                        Format souhaité
                      </label>
                      <select
                        id="landing-contact-edition"
                        value={preferredEdition}
                        onChange={(e) =>
                          setPreferredEdition(e.target.value as 'cloud' | 'local_pc' | 'both')
                        }
                        className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-[#FFFFFF] text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#B45309]/30 focus:border-[#B45309]"
                        style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      >
                        <option value="local_pc">Version PC Locale (Hors-ligne)</option>
                        <option value="cloud">Version Cloud (En ligne)</option>
                        <option value="both">Les deux formats</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="landing-contact-message"
                      className="block text-xs font-semibold text-[#0F172A] mb-1"
                    >
                      Votre message *
                    </label>
                    <textarea
                      id="landing-contact-message"
                      data-testid="landing-contact-message"
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Nombre de postes, volume mensuel de véhicules, questions fiscales ou Cerfa..."
                      className="w-full p-3 rounded-lg border border-neutral-300 bg-[#FFFFFF] text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#B45309]/30 focus:border-[#B45309]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 transition cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      data-testid="landing-contact-submit-btn"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F172A] text-[#FFFFFF] text-xs font-semibold hover:bg-neutral-800 transition cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Envoyer la demande</span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
