import { useEffect, useMemo, useState } from 'react';
import { getGarageSettings } from '../services/garageService';
import { useI18n } from '../i18n/I18nContext';
import { VoDeskStatusItem } from '../types/garage';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { getVisibleVoDeskStatuses, normalizeVoDeskStatuses } from '../utils/voStatusUtils';

export function useVoDeskStatuses(garageId?: string | null): {
  voStatuses: VoDeskStatusItem[];
  visibleVoStatuses: VoDeskStatusItem[];
} {
  const { lang } = useI18n();
  const targetGarageId = garageId || DEFAULT_GARAGE_ID;
  const [rawStatuses, setRawStatuses] = useState<VoDeskStatusItem[] | undefined>(
    () => getGarageSettings(targetGarageId).voDeskStatuses
  );

  useEffect(() => {
    const sync = () => {
      setRawStatuses(getGarageSettings(targetGarageId).voDeskStatuses);
    };
    sync();
    window.addEventListener('autogarage_settings_updated', sync);
    return () => window.removeEventListener('autogarage_settings_updated', sync);
  }, [targetGarageId]);

  const voStatuses = useMemo(
    () => normalizeVoDeskStatuses(rawStatuses, lang),
    [rawStatuses, lang]
  );

  const visibleVoStatuses = useMemo(
    () => getVisibleVoDeskStatuses(voStatuses, lang),
    [voStatuses, lang]
  );

  return { voStatuses, visibleVoStatuses };
}
