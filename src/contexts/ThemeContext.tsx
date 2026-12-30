import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { SystemThemeConfig } from '../types/garage';
import {
  applySystemThemeVariables,
  getAppliedThemeCssSignature,
  getSystemThemeSignature,
  resolveEffectiveSystemThemeForGarage,
  resolveSystemThemeConfig,
} from '../utils/adminUtils';
import {
  getSystemThemeConfig,
  subscribeSystemThemeConfig,
} from '../services/adminService';

export type ThemeMode = 'dark' | 'light';

export interface WorkspaceThemeScope {
  isAdminMode: boolean;
  garagePaletteId?: string;
}

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  systemConfig: SystemThemeConfig;
  setSystemConfig: (next: SystemThemeConfig) => void;
  previewConfig: SystemThemeConfig | null;
  setPreviewConfig: (next: SystemThemeConfig | null) => void;
  effectiveThemeConfig: SystemThemeConfig;
  workspaceScope: WorkspaceThemeScope;
  setWorkspaceScope: (
    next:
      | WorkspaceThemeScope
      | ((prev: WorkspaceThemeScope) => WorkspaceThemeScope)
  ) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialThemeMode(): ThemeMode {
  try {
    const saved = localStorage.getItem('autogarage_theme');
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function isSameSystemConfigContent(a: SystemThemeConfig, b: SystemThemeConfig): boolean {
  return (
    getSystemThemeSignature(a) === getSystemThemeSignature(b) &&
    JSON.stringify(a.cerfaAdjustments || {}) === JSON.stringify(b.cerfaAdjustments || {})
  );
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialThemeMode);
  const [systemConfig, setSystemConfigState] = useState<SystemThemeConfig>(() =>
    getSystemThemeConfig()
  );
  const [previewConfig, setPreviewConfigState] = useState<SystemThemeConfig | null>(null);
  const [workspaceScope, setWorkspaceScopeState] = useState<WorkspaceThemeScope>({
    isAdminMode: false,
    garagePaletteId: '',
  });
  const lastAppliedCssSigRef = useRef<string | null>(null);
  const lastSavedThemeRef = useRef<ThemeMode | null>(null);

  const setSystemConfig = useCallback((next: SystemThemeConfig) => {
    const resolved = resolveSystemThemeConfig(next);
    setSystemConfigState((prev) =>
      isSameSystemConfigContent(prev, resolved) ? prev : resolved
    );
  }, []);

  useEffect(() => {
    const unsub = subscribeSystemThemeConfig((cfg) => {
      setSystemConfig(cfg);
    });
    return unsub;
  }, [setSystemConfig]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState((prev) => (prev === next ? prev : next));
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setPreviewConfig = useCallback((next: SystemThemeConfig | null) => {
    if (!next) {
      setPreviewConfigState((prev) => (prev === null ? prev : null));
      return;
    }
    const resolved = resolveSystemThemeConfig(next);
    setPreviewConfigState((prev) => {
      if (prev && isSameSystemConfigContent(prev, resolved)) {
        return prev;
      }
      return resolved;
    });
  }, []);

  const setWorkspaceScope = useCallback(
    (
      next:
        | WorkspaceThemeScope
        | ((prev: WorkspaceThemeScope) => WorkspaceThemeScope)
    ) => {
      setWorkspaceScopeState((prev) => {
        const computed = typeof next === 'function' ? next(prev) : next;
        const normPrevGarage = (prev.garagePaletteId || '').trim();
        const normNextGarage = (computed.garagePaletteId || '').trim();
        if (
          prev.isAdminMode === computed.isAdminMode &&
          normPrevGarage === normNextGarage
        ) {
          return prev;
        }
        return {
          isAdminMode: computed.isAdminMode,
          garagePaletteId: normNextGarage,
        };
      });
    },
    []
  );

  const effectiveThemeConfig = useMemo(() => {
    if (workspaceScope.isAdminMode) {
      return previewConfig || systemConfig;
    }
    return resolveEffectiveSystemThemeForGarage(
      systemConfig,
      workspaceScope.garagePaletteId
    );
  }, [workspaceScope.isAdminMode, workspaceScope.garagePaletteId, previewConfig, systemConfig]);

  useLayoutEffect(() => {
    if (typeof document !== 'undefined') {
      const nextCssSig = getAppliedThemeCssSignature(effectiveThemeConfig, theme);
      if (lastAppliedCssSigRef.current !== nextCssSig) {
        lastAppliedCssSigRef.current = nextCssSig;
        document.documentElement.classList.toggle('theme-light', theme === 'light');
        applySystemThemeVariables(effectiveThemeConfig, theme);
      }
    }
    if (lastSavedThemeRef.current !== theme) {
      lastSavedThemeRef.current = theme;
      try {
        localStorage.setItem('autogarage_theme', theme);
      } catch {
        // ignore storage errors
      }
    }
  }, [theme, effectiveThemeConfig]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      systemConfig,
      setSystemConfig,
      previewConfig,
      setPreviewConfig,
      effectiveThemeConfig,
      workspaceScope,
      setWorkspaceScope,
    }),
    [
      theme,
      setTheme,
      toggleTheme,
      systemConfig,
      setSystemConfig,
      previewConfig,
      setPreviewConfig,
      effectiveThemeConfig,
      workspaceScope,
      setWorkspaceScope,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
