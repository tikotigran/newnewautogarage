import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFloatingMenuCoords,
  createScrollLockManager,
  ScrollLockTarget,
} from './overlayLockUtils.ts';

function createMockTarget(initial?: Partial<ReturnType<ScrollLockTarget['getInlineStyles']>>, scrollbarWidth = 0) {
  let state = {
    htmlOverflow: '',
    bodyOverflow: '',
    htmlOverscrollBehavior: '',
    bodyOverscrollBehavior: '',
    bodyPaddingRight: '',
    ...initial,
  };
  const target: ScrollLockTarget = {
    getInlineStyles: () => ({ ...state }),
    applyInlineStyles: (next) => {
      state = { ...next };
    },
    getScrollbarWidth: () => scrollbarWidth,
  };
  return {
    target,
    read: () => ({ ...state }),
  };
}

test('createScrollLockManager handles nested locks and restores exact original inline styles', () => {
  const mock = createMockTarget(
    { htmlOverflow: 'auto', bodyPaddingRight: '' },
    15
  );
  const mgr = createScrollLockManager(() => mock.target);

  assert.equal(mgr.isLocked(), false);
  const t1 = mgr.acquire();
  assert.equal(mgr.isLocked(), true);
  assert.equal(mgr.activeCount(), 1);
  assert.deepEqual(mock.read(), {
    htmlOverflow: 'hidden',
    bodyOverflow: 'hidden',
    htmlOverscrollBehavior: 'none',
    bodyOverscrollBehavior: 'none',
    bodyPaddingRight: '15px',
  });

  // Second nested overlay acquires lock
  const t2 = mgr.acquire();
  assert.equal(mgr.activeCount(), 2);

  // Releasing first does NOT unlock while second is active
  mgr.release(t1);
  assert.equal(mgr.isLocked(), true);
  assert.equal(mgr.activeCount(), 1);
  assert.equal(mock.read().bodyOverflow, 'hidden');

  // Duplicate release is ignored safely
  mgr.release(t1);
  assert.equal(mgr.activeCount(), 1);

  // Releasing final token restores original styles
  mgr.release(t2);
  assert.equal(mgr.isLocked(), false);
  assert.equal(mgr.activeCount(), 0);
  assert.deepEqual(mock.read(), {
    htmlOverflow: 'auto',
    bodyOverflow: '',
    htmlOverscrollBehavior: '',
    bodyOverscrollBehavior: '',
    bodyPaddingRight: '',
  });
});

test('computeFloatingMenuCoords clamps cleanly within narrow and tall viewports', () => {
  const desktop = computeFloatingMenuCoords({
    triggerRect: { top: 12, bottom: 48, left: 1200, right: 1320 },
    viewportWidth: 1440,
    viewportHeight: 900,
    menuWidth: 224,
    menuHeight: 260,
    align: 'right',
  });
  assert.equal(desktop.openUpward, false);
  assert.equal(desktop.top, 56);
  assert.equal(desktop.left, 1096);

  const mobileClamped = computeFloatingMenuCoords({
    triggerRect: { top: 12, bottom: 48, left: 10, right: 50 },
    viewportWidth: 360,
    viewportHeight: 780,
    menuWidth: 224,
    menuHeight: 260,
    align: 'right',
  });
  assert.equal(mobileClamped.left, 8);
  assert.equal(mobileClamped.top, 56);
});
