import { useCallback } from 'react';
import { PLANS_ENFORCED } from '../constants/plans';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import { useFlag } from '../design/featureFlags';
import { EventBucket, limitReached, showLimitAlert } from '../utils/planLimits';

/**
 * Preguntar antes de sumar un evento a un estado: si no hay lugar muestra el aviso y devuelve false.
 * Se aplica con los planes activados, o para el desarrollador con la flag "planLimits".
 */
export const usePlanLimit = () => {
  const { events } = useData();
  const { language } = useLanguage();
  const testing = useFlag('planLimits');
  const enforced = PLANS_ENFORCED || testing;

  return useCallback((bucket: EventBucket): boolean => {
    if (!enforced || !limitReached(events, bucket)) return true;
    showLimitAlert(bucket, language);
    return false;
  }, [enforced, events, language]);
};
