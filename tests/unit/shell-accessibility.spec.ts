import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT = process.cwd();

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

export async function runShellAccessibilityTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  const check = (name: string, fn: () => void) => {
    try {
      fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${name}:`, err instanceof Error ? err.message : err);
      failed++;
    }
  };

  const sidebar = readSrc('src/components/shell/Sidebar.tsx');
  const topNav = readSrc('src/components/shell/TopNav.tsx');
  const app = readSrc('src/App.tsx');

  check('Independent expanded mobile drawer ignores desktop collapsed state', () => {
    assert.ok(sidebar.includes('renderNavContent(isCollapsed)'), 'Desktop must pass isCollapsed');
    assert.ok(sidebar.includes('renderNavContent(false)'), 'Mobile drawer must always render expanded (false)');
  });

  check('Mobile drawer has focus trap, Escape close, scroll lock, and background inertness', () => {
    assert.ok(sidebar.includes('id="mobile-sidebar-drawer"'), 'Mobile drawer must have id="mobile-sidebar-drawer"');
    assert.ok(sidebar.includes('aria-modal="true"'), 'Mobile drawer must have aria-modal="true"');
    assert.ok(sidebar.includes("e.key === 'Tab'"), 'Mobile drawer must trap Tab focus');
    assert.ok(sidebar.includes("e.key === 'Escape'"), 'Mobile drawer must close on Escape');
    assert.ok(sidebar.includes("document.body.style.overflow = 'hidden'"), 'Mobile drawer must lock body scroll');
    assert.ok(app.includes("el.setAttribute('inert', '')"), 'App must set inert on background when drawer is open');
  });

  check('ARIA attributes: aria-expanded, aria-controls, aria-current, and semantic landmarks', () => {
    assert.ok(topNav.includes('aria-controls="mobile-sidebar-drawer"'), 'TopNav toggle must control mobile-sidebar-drawer');
    assert.ok(topNav.includes('aria-expanded={isMobileSidebarOpen}'), 'TopNav toggle must expose aria-expanded');
    assert.ok(sidebar.includes('aria-expanded={hasChildren && !collapsed ? taxExpanded : undefined}'), 'Tax parent must expose aria-expanded');
    assert.ok(sidebar.includes('aria-controls={hasChildren && !collapsed ? \'sidebar-tax-children\' : undefined}'), 'Tax parent must expose aria-controls');
    assert.ok(sidebar.includes('aria-expanded={moreExpanded}'), 'Modules by Domain must expose aria-expanded');
    assert.ok(sidebar.includes('aria-controls="sidebar-secondary-modules"'), 'Modules by Domain must expose aria-controls');
    assert.ok(sidebar.includes("aria-current={isActive ? 'page' : undefined}"), 'Nav items must expose aria-current="page"');
  });

  check('Practice Analytics route wired in Sidebar and App with RBAC filtering', () => {
    assert.ok(sidebar.includes("id: 'practice-analytics'"), 'Sidebar must include practice-analytics');
    assert.ok(sidebar.includes('canAccessRoute(mod.id)'), 'Secondary modules must be RBAC-filtered via canAccessRoute');
    assert.ok(app.includes("case 'practice-analytics':"), 'App must route practice-analytics');
  });

  check('Route-synchronised expanded groups, collapsed secondary nav, and periodic health check', () => {
    assert.ok(sidebar.includes('TAX_ROUTE_IDS.includes(currentRoute)'), 'Tax group must sync with currentRoute');
    assert.ok(sidebar.includes('window.setInterval'), 'Health check must poll periodically');
    assert.ok(sidebar.includes('bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)]'), 'Active nav must use solid accessible token contrast');
    assert.ok(!sidebar.includes('bg-gradient-to-r'), 'Sidebar must not use decorative gradients');
    assert.ok(sidebar.includes('min-h-[44px]'), 'Mobile nav targets must meet 44px touch target');
  });

  return { passed, failed };
}
