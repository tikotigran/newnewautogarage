import React from 'react';
import { Check } from 'lucide-react';

interface StorefrontCheckboxProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel?: string;
}

export const StorefrontCheckbox: React.FC<StorefrontCheckboxProps> = ({
  checked,
  onChange,
  ariaLabel,
}) => {
  return (
    <span className="relative inline-flex items-center justify-center w-4 h-4 shrink-0">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={ariaLabel}
        className="peer appearance-none w-4 h-4 rounded border border-slate-300 bg-white checked:bg-slate-900 checked:border-slate-900 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900/20"
      />
      <Check
        aria-hidden="true"
        className="w-3 h-3 text-white stroke-[3] pointer-events-none opacity-0 peer-checked:opacity-100 absolute transition-opacity"
      />
    </span>
  );
};
