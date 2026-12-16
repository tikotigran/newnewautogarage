import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { getHeaderLanguageOption, HEADER_LANGUAGE_OPTIONS } from '../utils/headerUtils';
import { computeFloatingMenuCoords } from '../utils/overlayLockUtils';

export const HeaderLanguageDropdown: React.FC = () => {
  const { lang, setLang } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 56, left: 8 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const menuWidth = menuRef.current?.offsetWidth || 176;
    const menuHeight = menuRef.current?.offsetHeight || 172;
    const next = computeFloatingMenuCoords({
      triggerRect: rect,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      menuWidth,
      menuHeight,
      align: 'right',
      offset: 8,
      margin: 8,
    });
    setCoords({ top: next.top, left: next.left });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updateCoords();
  }, [isOpen, updateCoords]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', updateCoords, { capture: true, passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords, { capture: true });
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, updateCoords]);

  const current = getHeaderLanguageOption(lang);
  const ariaLabel = pickLocalized(lang, {
    fr: 'Langue de l’interface',
    ru: 'Язык интерфейса',
    hy: 'Միջերեսի լեզուն',
    ka: 'ინტერფეისის ენა',
  });

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        data-testid="header-language-btn"
        aria-label={ariaLabel}
        title={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex items-center justify-center md:justify-start gap-1.5 h-9 w-9 md:w-auto px-0 md:px-2.5 rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)]/70 hover:bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold text-[var(--foreground)] transition cursor-pointer whitespace-nowrap"
      >
        <Globe className="hidden md:block w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
        <span data-testid="header-language-code">{current.badge}</span>
        <ChevronDown
          className={`hidden md:block w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              data-testid="header-language-backdrop"
              aria-hidden="true"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsOpen(false);
              }}
              className="fixed inset-0 z-[9990] bg-transparent"
            />
            <div
              ref={menuRef}
              role="menu"
              aria-label={ariaLabel}
              data-testid="header-language-menu"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: coords.top,
                left: coords.left,
              }}
              className="w-44 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-2xl p-1.5 z-[9991]"
            >
              {HEADER_LANGUAGE_OPTIONS.map((option) => {
                const active = option.code === lang;
                return (
                  <button
                    key={option.code}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    data-testid={`header-lang-option-${option.badge.toLowerCase()}`}
                    onClick={() => {
                      setLang(option.code);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition cursor-pointer ${
                      active
                        ? 'bg-[var(--primary)]/15 text-[var(--primary)] font-bold'
                        : 'text-[var(--foreground)] hover:bg-[var(--surface-muted)] font-semibold'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center justify-center w-6 h-5 rounded-md bg-[var(--surface-muted)] text-[10px] font-extrabold tracking-wider shrink-0">
                        {option.badge}
                      </span>
                      <span className="truncate">{option.nativeLabel}</span>
                    </span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
