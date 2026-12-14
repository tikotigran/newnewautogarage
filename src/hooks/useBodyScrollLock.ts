import { useEffect } from 'react';
import { documentScrollLock } from '../utils/overlayLockUtils';

export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return;
    const token = documentScrollLock.acquire();
    return () => {
      documentScrollLock.release(token);
    };
  }, [locked]);
}
