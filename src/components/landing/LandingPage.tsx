import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Cloud,
  FileCheck2,
  HardDrive,
  Lock,
  Menu,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { LandingLegalModalKind } from '../../utils/landingUtils';
import {
  LANDING_CAPABILITIES,
  LANDING_FORMAT_OPTIONS,
  LANDING_MEDIA,
  LANDING_PRICING_TIERS,
} from './landingData';
import { LandingModalSheet } from './LandingModalSheet';

interface LandingPageProps {
  onTryCloud: () => void;
  isAdminPreview?: boolean;
  onBackToApp?: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onTryCloud,
  isAdminPreview = false,
  onBackToApp,
}) => {
  const [activeModal, setActiveModal] = useState<LandingLegalModalKind | null>(null);
  const [contactEdition, setContactEdition] = useState<'cloud' | 'local_pc' | 'both'>('local_pc');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openContactModal = (edition: 'cloud' | 'local_pc' | 'both' = 'local_pc') => {
    setMobileMenuOpen(false);
    setContactEdition(edition);
    setActiveModal('contact');
  };

  return (
    <div
      data-testid="landing-page-root"
      className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased selection:bg-[#B45309]/15 selection:text-[#0F172A]"
      style={{ fontFamily: "'DM Sans', system-ui, sans-serif" }}
    >
      {/* Non-sticky Admin Draft Preview Bar (only visible to admin, never overlaps content) */}
      {isAdminPreview && onBackToApp && (
        <div
          data-testid="landing-admin-preview-bar"
          className="bg-[#0F172A] text-[#F8FAFC] border-b border-neutral-800 px-4 sm:px-6 lg:px-8 py-2"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-medium text-neutral-300">
              Aperçu administrateur (Brouillon non publié · route <code className="font-mono text-amber-300">/landing</code>)
            </span>
            <button
              type="button"
              data-testid="landing-admin-back-btn"
              onClick={onBackToApp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFFFFF] text-[#0F172A] font-semibold hover:bg-neutral-200 transition cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Retour à l’application</span>
            </button>
          </div>
        </div>
      )}

      {/* Top Bar Contract: [Brand wordmark] — [4 nav links] — [1 primary CTA] */}
      <header className="sticky top-0 z-40 bg-[#FFFFFF]/95 backdrop-blur-md border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-lg font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
            style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
          >
            AutoGarage Manager
          </a>

          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600"
          >
            <a
              href="#formats"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('formats');
              }}
              className="hover:text-[#0F172A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Formats
            </a>
            <a
              href="#fonctionnalites"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('fonctionnalites');
              }}
              className="hover:text-[#0F172A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Fonctionnalités
            </a>
            <a
              href="#tarifs"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('tarifs');
              }}
              className="hover:text-[#0F172A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Tarifs
            </a>
            <button
              type="button"
              onClick={() => openContactModal('both')}
              className="hover:text-[#0F172A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Contact
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              data-testid="landing-header-cloud-cta"
              onClick={onTryCloud}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg text-xs font-semibold bg-[#0F172A] text-[#FFFFFF] hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Essayer la version Cloud
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-neutral-200 text-[#0F172A] hover:bg-neutral-100 transition cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-neutral-200 bg-[#FFFFFF] px-4 py-4 space-y-2">
            <button
              type="button"
              onClick={() => scrollToSection('formats')}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-neutral-100"
            >
              Formats Cloud & PC Locale
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('fonctionnalites')}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-neutral-100"
            >
              Fonctionnalités clés
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('tarifs')}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-neutral-100"
            >
              Tarifs
            </button>
            <button
              type="button"
              onClick={() => openContactModal('both')}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-neutral-100"
            >
              Contact
            </button>
            <div className="pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={onTryCloud}
                className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold bg-[#0F172A] text-[#FFFFFF]"
              >
                Essayer la version Cloud
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top">
        {/* 1. Hero Section */}
        <section className="bg-[#FFFFFF] border-b border-neutral-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                <p className="text-xs font-semibold tracking-wide text-[#B45309]">
                  Logiciel B2B pour garages automobiles, négociants et marchands VO en France
                </p>

                <h1
                  data-testid="landing-hero-title"
                  className="font-extrabold tracking-tight text-[#0F172A] leading-[1.1]"
                  style={{
                    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                    fontSize: 'clamp(2.25rem, 3.8vw, 3.35rem)',
                    textWrap: 'balance',
                  }}
                >
                  Gérez votre garage et vos achats-reventes véhicules en toute simplicité
                </h1>

                <p className="text-base sm:text-lg text-neutral-600 leading-relaxed max-w-xl">
                  Calculez votre marge nette réelle après TVA sur marge ou régime Micro-entreprise,
                  suivez chaque dépense de remise en état et éditez vos documents officiels Cerfa en
                  quelques secondes.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="button"
                    data-testid="landing-hero-cloud-btn"
                    onClick={onTryCloud}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold bg-[#0F172A] text-[#FFFFFF] hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Essayer la version Cloud</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  <button
                    type="button"
                    data-testid="landing-hero-local-btn"
                    onClick={() => scrollToSection('formats')}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold bg-[#FFFFFF] text-[#0F172A] border border-neutral-300 hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <HardDrive className="w-4 h-4 text-[#B45309] shrink-0" />
                    <span>Découvrir la version PC Locale</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500 pt-1">
                  <span>Conforme fiscalité française</span>
                  <span aria-hidden="true">·</span>
                  <span>Cerfa 15776*02 automatisé</span>
                  <span aria-hidden="true">·</span>
                  <span>Disponible en Cloud ou 100 % Hors-ligne</span>
                </div>
              </div>

              <div className="lg:col-span-6 flex">
                <div className="w-full rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-100 min-h-[280px] lg:min-h-[420px]">
                  <img
                    src={LANDING_MEDIA.heroGarageImage}
                    alt="Showroom automobile indépendant équipé d'AutoGarage Manager"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* Concrete 4-column B2B summary strip below Hero split */}
            <div className="mt-12 pt-8 border-t border-neutral-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <div
                  className="text-2xl font-bold text-[#0F172A] tabular-nums"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  2 formats
                </div>
                <p className="text-xs text-neutral-600 mt-1">
                  Cloud multi-écrans ou Coffre-fort PC 100 % hors-ligne
                </p>
              </div>
              <div>
                <div
                  className="text-2xl font-bold text-[#0F172A] tabular-nums"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  3 régimes FR
                </div>
                <p className="text-xs text-neutral-600 mt-1">
                  TVA sur marge, Micro-entreprise (BIC) et Société (IS)
                </p>
              </div>
              <div>
                <div
                  className="text-2xl font-bold text-[#0F172A] tabular-nums"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  Cerfa 15776*02
                </div>
                <p className="text-xs text-neutral-600 mt-1">
                  Pré-remplissage et impression PDF sans ressaisie
                </p>
              </div>
              <div>
                <div
                  className="text-2xl font-bold text-[#0F172A] tabular-nums"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  100 % local
                </div>
                <p className="text-xs text-neutral-600 mt-1">
                  Zéro donnée envoyée sur Internet avec l’édition PC Locale
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Format Selection Block (2 side-by-side cards: Cloud vs PC Locale) */}
        <section id="formats" className="scroll-mt-20 py-16 lg:py-24 border-b border-neutral-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl space-y-3 mb-12">
              <p className="text-xs font-semibold tracking-wide text-[#B45309]">
                Architecture au choix selon vos exigences de confidentialité
              </p>
              <h2
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]"
                style={{
                  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                  textWrap: 'balance',
                }}
              >
                Deux façons de travailler : en ligne partout ou strictement sur votre disque dur
              </h2>
              <p className="text-base text-neutral-600">
                Choisissez la mobilité du Cloud pour vos équipes ou la tranquillité absolue d’un
                coffre-fort installé directement sur votre ordinateur.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
              {LANDING_FORMAT_OPTIONS.map((option) => {
                const isLocal = option.id === 'local';
                return (
                  <article
                    key={option.id}
                    id={option.anchorId}
                    data-testid={`landing-format-card-${option.id}`}
                    className={`rounded-2xl border flex flex-col overflow-hidden ${
                      isLocal
                        ? 'bg-[#0F172A] text-[#F8FAFC] border-[#0F172A]'
                        : 'bg-[#FFFFFF] text-[#0F172A] border-neutral-200'
                    }`}
                  >
                    <div className="aspect-[16/9] w-full overflow-hidden bg-neutral-200 relative">
                      <img
                        src={option.image}
                        alt={option.imageAlt}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`text-xs font-medium ${
                              isLocal ? 'text-amber-300' : 'text-neutral-500'
                            }`}
                          >
                            {option.kicker}
                          </span>
                          {option.badge && (
                            <span
                              data-testid="landing-local-confidentiality-badge"
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-[#B45309] text-[#FFFFFF] whitespace-nowrap shrink-0"
                            >
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span>{option.badge}</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-start gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                              isLocal
                                ? 'bg-neutral-800 border-neutral-700 text-amber-400'
                                : 'bg-neutral-100 border-neutral-200 text-[#0F172A]'
                            }`}
                          >
                            {isLocal ? (
                              <ShieldCheck className="w-5 h-5" />
                            ) : (
                              <Cloud className="w-5 h-5" />
                            )}
                          </div>
                          <div>
                            <h3
                              className={`text-xl font-bold tracking-tight ${
                                isLocal ? 'text-[#FFFFFF]' : 'text-[#0F172A]'
                              }`}
                              style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
                            >
                              {option.title}
                            </h3>
                            <p
                              className={`text-sm mt-1.5 leading-relaxed ${
                                isLocal ? 'text-neutral-300' : 'text-neutral-600'
                              }`}
                            >
                              {option.subtitle}
                            </p>
                          </div>
                        </div>

                        <ul
                          className={`space-y-2.5 pt-4 border-t text-sm ${
                            isLocal
                              ? 'border-neutral-800 text-neutral-200'
                              : 'border-neutral-200 text-neutral-700'
                          }`}
                        >
                          {option.highlights.map((item) => (
                            <li key={item} className="flex items-start gap-2.5">
                              <Check
                                className={`w-4 h-4 shrink-0 mt-0.5 ${
                                  isLocal ? 'text-amber-400' : 'text-[#B45309]'
                                }`}
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>

                        {isLocal && (
                          <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center gap-3 text-xs text-neutral-300">
                            <RefreshCw className="w-4 h-4 text-amber-400 shrink-0" />
                            <span>
                              Inclut le module de mise à jour en 1 clic sans jamais déplacer votre
                              base locale hors de votre ordinateur.
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={
                            isLocal ? () => openContactModal('local_pc') : onTryCloud
                          }
                          className={`w-full py-3 px-5 rounded-xl text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                            isLocal
                              ? 'bg-[#FFFFFF] text-[#0F172A] hover:bg-neutral-200'
                              : 'bg-[#0F172A] text-[#FFFFFF] hover:bg-neutral-800'
                          }`}
                        >
                          <span>{option.ctaLabel}</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. Key Features Block (Fonctionnalités clés) */}
        <section
          id="fonctionnalites"
          className="scroll-mt-20 py-16 lg:py-24 bg-[#FFFFFF] border-b border-neutral-200"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl space-y-3 mb-12">
              <p className="text-xs font-semibold tracking-wide text-[#B45309]">
                Fonctionnalités clés
              </p>
              <h2
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]"
                style={{
                  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                  textWrap: 'balance',
                }}
              >
                Tout le cycle d’un véhicule d’occasion, de l’achat au dossier Cerfa signé
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 divide-y divide-neutral-200 border-t border-b border-neutral-200">
                {LANDING_CAPABILITIES.map((cap) => (
                  <div key={cap.number} className="py-7 space-y-3">
                    <div className="flex items-baseline gap-3">
                      <span
                        className="text-sm font-bold text-[#B45309] tabular-nums"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        {cap.number}
                      </span>
                      <h3
                        className="text-xl font-bold text-[#0F172A]"
                        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
                      >
                        {cap.title}
                      </h3>
                    </div>
                    <p className="text-sm text-neutral-600 leading-relaxed">{cap.summary}</p>
                    <ul className="space-y-1.5 text-sm text-neutral-700 pt-1">
                      {cap.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2">
                          <span className="text-[#B45309] font-bold" aria-hidden="true">
                            ·
                          </span>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs font-medium text-neutral-500 pt-1">{cap.proofLabel}</p>
                  </div>
                ))}
              </div>

              {/* Adjacent Proof / Example French Margin & Cerfa Summary */}
              <div className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-[#F8FAFC] p-6 sm:p-7 space-y-6">
                <div className="flex items-center justify-between gap-3 border-b border-neutral-200 pb-4">
                  <div>
                    <p className="text-xs font-semibold text-[#B45309]">
                      Exemple de calcul transparent
                    </p>
                    <h3
                      className="text-base font-bold text-[#0F172A] mt-0.5"
                      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
                    >
                      Dossier VO · Régime TVA sur marge
                    </h3>
                  </div>
                  <FileCheck2 className="w-5 h-5 text-[#0F172A] shrink-0" />
                </div>

                <div
                  className="space-y-3 text-sm tabular-nums"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  <div className="flex items-center justify-between py-1.5 border-b border-neutral-200/80">
                    <span className="text-neutral-600 font-sans">Prix d’achat véhicule</span>
                    <span className="font-semibold text-[#0F172A]">8 400,00 €</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-neutral-200/80">
                    <span className="text-neutral-600 font-sans">Pièces, atelier & CT</span>
                    <span className="font-semibold text-[#0F172A]">785,00 €</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-neutral-200/80">
                    <span className="text-neutral-600 font-sans">Prix de vente TTC</span>
                    <span className="font-semibold text-[#0F172A]">11 900,00 €</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-neutral-200/80">
                    <span className="text-neutral-600 font-sans">TVA sur marge (20 %)</span>
                    <span className="font-semibold text-neutral-700">452,50 €</span>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[#0F172A] font-sans font-bold">
                      Marge nette réelle après TVA
                    </span>
                    <span className="text-base font-bold text-emerald-700">2 262,50 €</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-neutral-200 space-y-2 text-xs text-neutral-600">
                  <p className="font-semibold text-[#0F172A]">
                    Documents générés automatiquement depuis cette fiche :
                  </p>
                  <p>
                    Cerfa 15776*02 (Cession) · Déclaration d’achat · Facture de vente avec mention
                    TVA sur marge
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Pricing Block (Tarifs — configurable placeholders) */}
        <section id="tarifs" className="scroll-mt-20 py-16 lg:py-24 border-b border-neutral-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl space-y-3 mb-12">
              <p className="text-xs font-semibold tracking-wide text-[#B45309]">
                Tarifs & licences
              </p>
              <h2
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]"
                style={{
                  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                  textWrap: 'balance',
                }}
              >
                Une formule adaptée à votre volume et à votre mode de déploiement
              </h2>
              <p className="text-base text-neutral-600">
                Structure tarifaire prête pour votre configuration commerciale définitive (Cloud
                mensuel ou Licence PC Locale).
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {LANDING_PRICING_TIERS.map((tier) => (
                <div
                  key={tier.id}
                  data-testid={`landing-pricing-card-${tier.id}`}
                  className={`rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 border ${
                    tier.featured
                      ? 'bg-[#FFFFFF] border-[#0F172A] shadow-sm'
                      : 'bg-[#FFFFFF] border-neutral-200'
                  }`}
                >
                  <div className="space-y-4">
                    <div>
                      <h3
                        className="text-lg font-bold text-[#0F172A]"
                        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
                      >
                        {tier.name}
                      </h3>
                      <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                        {tier.subtitle}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-neutral-200">
                      <div
                        className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tabular-nums"
                        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
                      >
                        {tier.priceDisplay}
                      </div>
                      <p className="text-xs text-neutral-500 mt-1">{tier.billingNote}</p>
                    </div>

                    <ul className="space-y-2.5 pt-2 text-sm text-neutral-700">
                      {tier.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={
                      tier.actionType === 'cloud_demo'
                        ? onTryCloud
                        : () => openContactModal('local_pc')
                    }
                    className={`w-full py-3 px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      tier.featured
                        ? 'bg-[#0F172A] text-[#FFFFFF] hover:bg-neutral-800'
                        : 'bg-neutral-100 text-[#0F172A] hover:bg-neutral-200 border border-neutral-200'
                    }`}
                  >
                    {tier.ctaLabel}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* 5. Quiet French Legal Footer */}
      <footer className="bg-[#FFFFFF] text-neutral-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div
              className="text-base font-extrabold text-[#0F172A]"
              style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
            >
              AutoGarage Manager
            </div>
            <p className="text-xs text-neutral-500">
              © {new Date().getFullYear()} AutoGarage Manager · Solution de gestion automobile en
              France (Cloud & PC Local).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-neutral-600">
            <button
              type="button"
              data-testid="landing-footer-mentions"
              onClick={() => setActiveModal('mentions')}
              className="hover:text-[#0F172A] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              Mentions légales
            </button>
            <button
              type="button"
              data-testid="landing-footer-cgu"
              onClick={() => setActiveModal('cgu')}
              className="hover:text-[#0F172A] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              CGU / CGV
            </button>
            <button
              type="button"
              data-testid="landing-footer-rgpd"
              onClick={() => setActiveModal('rgpd')}
              className="hover:text-[#0F172A] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              Politique de confidentialité (RGPD)
            </button>
            <button
              type="button"
              data-testid="landing-footer-contact"
              onClick={() => openContactModal('both')}
              className="hover:text-[#0F172A] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              Contact
            </button>
          </div>
        </div>
      </footer>

      <LandingModalSheet
        modalKind={activeModal}
        defaultEdition={contactEdition}
        onClose={() => setActiveModal(null)}
      />
    </div>
  );
};
