import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  formatFrenchDateTyping,
  frenchDateToIso,
  isoToFrenchDate,
} from '../utils/frenchCompanyLookup';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { computeFloatingMenuCoords } from '../utils/overlayLockUtils';

interface FrenchDateInputProps {
  value: string; // Stored ISO YYYY-MM-DD or ''
  onChange: (isoDate: string) => void;
  onRawInputChange?: (rawDisplay: string) => void;
  fieldKey: string;
  testId?: string;
  placeholder?: string;
  className?: string;
}

const MONTHS_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const MONTHS_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export const FrenchDateInput: React.FC<FrenchDateInputProps> = ({
  value,
  onChange,
  onRawInputChange,
  fieldKey,
  testId,
  placeholder,
  className,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [displayValue, setDisplayValue] = useState(() => isoToFrenchDate(value));
  const [isOpen, setIsOpen] = useState(false);

  const initialDate = useMemo(() => {
    const iso = frenchDateToIso(value);
    if (iso) {
      const [y, m] = iso.split('-').map(Number);
      return { year: y, month: m - 1 };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [value]);

  const [viewYear, setViewYear] = useState(initialDate.year);
  const [viewMonth, setViewMonth] = useState(initialDate.month);

  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);

  useBodyScrollLock(isOpen);

  const updatePosition = useCallback(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const menuWidth = popupRef.current?.offsetWidth || 256;
    const menuHeight = popupRef.current?.offsetHeight || 288;
    const next = computeFloatingMenuCoords({
      triggerRect: rect,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      menuWidth,
      menuHeight,
      align: window.innerWidth < 640 ? 'right' : 'left',
      offset: 6,
      margin: 8,
    });
    setCoords({ top: next.top, left: next.left });
  }, []);

  useEffect(() => {
    setDisplayValue(isoToFrenchDate(value));
    const iso = frenchDateToIso(value);
    if (iso) {
      const [y, m] = iso.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m - 1);
    }
  }, [value]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, viewYear, viewMonth, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, updatePosition]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatFrenchDateTyping(e.target.value);
    setDisplayValue(formatted);
    onRawInputChange?.(formatted);
    if (!formatted) {
      onChange('');
      return;
    }
    if (formatted.length === 10) {
      const iso = frenchDateToIso(formatted);
      if (iso) {
        onChange(iso);
      }
    }
  };

  const handleBlur = () => {
    if (!displayValue.trim()) {
      onChange('');
      onRawInputChange?.('');
      return;
    }
    const iso = frenchDateToIso(displayValue);
    if (iso) {
      setDisplayValue(isoToFrenchDate(iso));
      onChange(iso);
      onRawInputChange?.(isoToFrenchDate(iso));
    }
  };

  const selectCalendarDay = (day: number) => {
    const iso = `${String(viewYear).padStart(4, '0')}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const formatted = isoToFrenchDate(iso);
    setDisplayValue(formatted);
    onChange(iso);
    onRawInputChange?.(formatted);
    setIsOpen(false);
  };

  const handleClear = () => {
    setDisplayValue('');
    onChange('');
    onRawInputChange?.('');
    setIsOpen(false);
  };

  const currentYear = new Date().getFullYear();
  const years = useMemo(() => {
    const arr: number[] = [];
    for (let y = currentYear + 1; y >= 1940; y--) arr.push(y);
    return arr;
  }, [currentYear]);

  const monthNames = lang === 'ru' ? MONTHS_RU : MONTHS_FR;
  const weekdayHeaders =
    lang === 'ru'
      ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
      : ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const leadingBlanks = (firstDayOfMonth + 6) % 7; // Monday = 0
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const selectedIso = frenchDateToIso(value) || frenchDateToIso(displayValue) || '';

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          data-testid={testId}
          {...getNoAutofillProps(fieldKey, 'sensitive')}
          value={displayValue}
          onChange={handleTextChange}
          onBlur={handleBlur}
          placeholder={placeholder || L('jj.mm.aaaa', 'дд.мм.гггг', 'օր.ամ.տարի', 'დღ.თვ.წელი')}
          className={
            className ||
            'w-full pl-3 pr-9 py-2 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]'
          }
        />
        <button
          type="button"
          data-testid={testId ? `${testId}-calendar-btn` : undefined}
          aria-label={L('Ouvrir le calendrier', 'Открыть календарь', 'Բացել օրացույցը', 'კალენდრის გახსნა')}
          onClick={() => setIsOpen((prev) => !prev)}
          className="absolute right-2 p-1 rounded-md text-[var(--muted-foreground)] hover:text-[var(--primary)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
        >
          <Calendar className="w-3.5 h-3.5" />
        </button>
      </div>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              data-testid={testId ? `${testId}-backdrop` : 'french-date-picker-backdrop'}
              aria-hidden="true"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsOpen(false);
              }}
              className="fixed inset-0 z-[9998] bg-transparent"
            />
            <div
              ref={popupRef}
              data-testid={testId ? `${testId}-popover` : undefined}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: coords.top,
                left: coords.left,
                zIndex: 9999,
              }}
              className="w-64 max-w-[calc(100vw-16px)] p-3 rounded-xl bg-[var(--ag-modal-bg)] border border-[var(--border)] shadow-2xl space-y-2.5"
            >
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (viewMonth === 0) {
                  setViewMonth(11);
                  setViewYear((y) => Math.max(1940, y - 1));
                } else {
                  setViewMonth((m) => m - 1);
                }
              }}
              aria-label={L('Mois précédent', 'Предыдущий месяц', 'Նախորդ ամիս', 'წინა თვე')}
              className="p-1 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1 flex-1 justify-center">
              <select
                aria-label={L('Mois', 'Месяц', 'Ամիս', 'თვე')}
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="bg-[var(--background)] border border-[var(--border)] rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[var(--foreground)] cursor-pointer"
              >
                {monthNames.map((mName, idx) => (
                  <option key={mName} value={idx}>
                    {mName}
                  </option>
                ))}
              </select>
              <select
                aria-label={L('Année', 'Год', 'Տարի', 'წელი')}
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="bg-[var(--background)] border border-[var(--border)] rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[var(--foreground)] tabular-nums cursor-pointer"
              >
                {years.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                if (viewMonth === 11) {
                  setViewMonth(0);
                  setViewYear((y) => Math.min(currentYear + 1, y + 1));
                } else {
                  setViewMonth((m) => m + 1);
                }
              }}
              aria-label={L('Mois suivant', 'Следующий месяц', 'Հաջորդ ամիս', 'შემდეგი თვე')}
              className="p-1 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[var(--muted-foreground)]">
            {weekdayHeaders.map((wd) => (
              <div key={wd}>{wd}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] tabular-nums">
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${String(viewYear).padStart(4, '0')}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isSelected = selectedIso === iso;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => selectCalendarDay(day)}
                  className={`h-7 rounded-lg font-semibold transition cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-bold'
                      : 'text-[var(--foreground)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-1.5 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>{L('Effacer', 'Очистить', 'Մաքրել', 'გასუფთავება')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const iso = now.toISOString().split('T')[0];
                const formatted = isoToFrenchDate(iso);
                setDisplayValue(formatted);
                onChange(iso);
                onRawInputChange?.(formatted);
                setIsOpen(false);
              }}
              className="text-[11px] font-bold text-[var(--primary)] hover:underline cursor-pointer"
            >
              {L("Aujourd'hui", 'Сегодня', 'Այսօր', 'დღეს')}
            </button>
          </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
