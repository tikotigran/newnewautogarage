export interface ScrollLockTarget {
  getInlineStyles: () => {
    htmlOverflow: string;
    bodyOverflow: string;
    htmlOverscrollBehavior: string;
    bodyOverscrollBehavior: string;
    bodyPaddingRight: string;
  };
  applyInlineStyles: (styles: {
    htmlOverflow: string;
    bodyOverflow: string;
    htmlOverscrollBehavior: string;
    bodyOverscrollBehavior: string;
    bodyPaddingRight: string;
  }) => void;
  getScrollbarWidth: () => number;
}

export interface ScrollLockManager {
  acquire: (token?: symbol | string) => symbol | string;
  release: (token: symbol | string) => void;
  isLocked: () => boolean;
  activeCount: () => number;
  reset: () => void;
}

export function createScrollLockManager(
  targetProvider: () => ScrollLockTarget | null
): ScrollLockManager {
  const activeTokens = new Set<symbol | string>();
  let savedStyles: ReturnType<ScrollLockTarget['getInlineStyles']> | null = null;

  const acquire = (providedToken?: symbol | string): symbol | string => {
    const token = providedToken ?? Symbol('scroll-lock');
    if (activeTokens.has(token)) {
      return token;
    }

    const wasEmpty = activeTokens.size === 0;
    activeTokens.add(token);

    if (wasEmpty) {
      const target = targetProvider();
      if (target) {
        savedStyles = target.getInlineStyles();
        const scrollbarWidth = Math.max(0, target.getScrollbarWidth());
        const nextPaddingRight =
          scrollbarWidth > 0 && !savedStyles.bodyPaddingRight
            ? `${scrollbarWidth}px`
            : savedStyles.bodyPaddingRight;

        target.applyInlineStyles({
          htmlOverflow: 'hidden',
          bodyOverflow: 'hidden',
          htmlOverscrollBehavior: 'none',
          bodyOverscrollBehavior: 'none',
          bodyPaddingRight: nextPaddingRight,
        });
      }
    }

    return token;
  };

  const release = (token: symbol | string): void => {
    if (!activeTokens.has(token)) return;
    activeTokens.delete(token);

    if (activeTokens.size === 0 && savedStyles) {
      const target = targetProvider();
      if (target) {
        target.applyInlineStyles(savedStyles);
      }
      savedStyles = null;
    }
  };

  const reset = (): void => {
    if (activeTokens.size > 0 && savedStyles) {
      const target = targetProvider();
      if (target) {
        target.applyInlineStyles(savedStyles);
      }
    }
    activeTokens.clear();
    savedStyles = null;
  };

  return {
    acquire,
    release,
    isLocked: () => activeTokens.size > 0,
    activeCount: () => activeTokens.size,
    reset,
  };
}

function getDocumentScrollLockTarget(): ScrollLockTarget | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return null;
  }
  const html = document.documentElement;
  const body = document.body;
  if (!html || !body) return null;

  return {
    getInlineStyles: () => ({
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      htmlOverscrollBehavior: html.style.overscrollBehavior,
      bodyOverscrollBehavior: body.style.overscrollBehavior,
      bodyPaddingRight: body.style.paddingRight,
    }),
    applyInlineStyles: (styles) => {
      html.style.overflow = styles.htmlOverflow;
      body.style.overflow = styles.bodyOverflow;
      html.style.overscrollBehavior = styles.htmlOverscrollBehavior;
      body.style.overscrollBehavior = styles.bodyOverscrollBehavior;
      body.style.paddingRight = styles.bodyPaddingRight;
    },
    getScrollbarWidth: () => window.innerWidth - html.clientWidth,
  };
}

export const documentScrollLock = createScrollLockManager(getDocumentScrollLockTarget);

export interface AnchorBox {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface ComputedFloatingCoords {
  top: number;
  left: number;
  openUpward: boolean;
}

export function computeFloatingMenuCoords(params: {
  triggerRect: AnchorBox;
  viewportWidth: number;
  viewportHeight: number;
  menuWidth: number;
  menuHeight: number;
  align?: 'left' | 'right';
  offset?: number;
  margin?: number;
}): ComputedFloatingCoords {
  const {
    triggerRect,
    viewportWidth,
    viewportHeight,
    menuWidth,
    menuHeight,
    align = 'right',
    offset = 8,
    margin = 8,
  } = params;

  const spaceBelow = viewportHeight - triggerRect.bottom;
  const openUpward =
    spaceBelow < menuHeight + offset && triggerRect.top > menuHeight + offset;

  const rawTop = openUpward
    ? triggerRect.top - menuHeight - offset
    : triggerRect.bottom + offset;
  const maxTop = Math.max(margin, viewportHeight - menuHeight - margin);
  const top = Math.min(Math.max(margin, rawTop), maxTop);

  const rawLeft =
    align === 'right' ? triggerRect.right - menuWidth : triggerRect.left;
  const maxLeft = Math.max(margin, viewportWidth - menuWidth - margin);
  const left = Math.min(Math.max(margin, rawLeft), maxLeft);

  return { top, left, openUpward };
}
