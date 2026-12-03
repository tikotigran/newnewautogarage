import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';

interface SensitiveAmountProps {
  children: React.ReactNode;
  hidden?: boolean;
  className?: string;
  iconClassName?: string;
  testId?: string;
}

export const SensitiveAmount: React.FC<SensitiveAmountProps> = ({
  children,
  hidden = false,
  className = '',
  iconClassName = '',
  testId,
}) => {
  const { lang } = useI18n();
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setRevealed(false);
  }, [hidden]);

  if (!hidden) {
    return (
      <span data-testid={testId} className={className}>
        {children}
      </span>
    );
  }

  const revealHint = pickLocalized(lang, {
    fr: 'Montant masqué — cliquez pour afficher',
    ru: 'Скрытая сумма — нажмите, чтобы показать',
    hy: 'Թաքցված գումար — սեղմեք ցուցադրելու համար',
    ka: 'დამალული თანხა — დააწკაპუნეთ საჩვენებლად',
  });

  const hideHint = pickLocalized(lang, {
    fr: 'Cliquez pour masquer à nouveau',
    ru: 'Нажмите, чтобы снова скрыть сумму',
    hy: 'Սեղմեք՝ գումարը կրկին թաքցնելու համար',
    ka: 'დააწკაპუნეთ თანხის ხელახლა დასამალად',
  });

  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={revealed}
      aria-label={revealed ? hideHint : revealHint}
      title={revealed ? hideHint : revealHint}
      onClick={(e) => {
        e.stopPropagation();
        setRevealed((prev) => !prev);
      }}
      className={`inline-flex items-center gap-1 rounded px-0.5 -mx-0.5 transition cursor-pointer group/sensitive focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)] ${className}`}
    >
      <span
        className={
          revealed
            ? 'transition-all duration-150'
            : 'blur-[6px] select-none pointer-events-none transition-all duration-150 opacity-85'
        }
      >
        {children}
      </span>
      {revealed ? (
        <EyeOff
          className={`w-3 h-3 text-[var(--primary)]/80 shrink-0 transition-opacity ${iconClassName}`}
          aria-hidden="true"
        />
      ) : (
        <Eye
          className={`w-3.5 h-3.5 text-[var(--muted-foreground)] group-hover/sensitive:text-[var(--primary)] shrink-0 transition-colors ${iconClassName}`}
          aria-hidden="true"
        />
      )}
    </button>
  );
};
