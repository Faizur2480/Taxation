/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ThemeProvider } from '../packages/design-system/src/context/ThemeContext';
import { DesignSystemWorkspace } from '../packages/design-system/src/showcase/DesignSystemWorkspace';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { ErrorBoundary } from './components/shell/ErrorBoundary';

// Web Application Shell Components
import { TopNav } from './components/shell/TopNav';
import { Sidebar } from './components/shell/Sidebar';
import { GlobalCommandPalette } from './components/shell/GlobalCommandPalette';
import { AccessDenied } from './components/shell/AccessDenied';
import { PersonaSwitcherModal } from './components/shell/PersonaSwitcherModal';
import { DemoPersonaControlPanel } from './components/demo/DemoPersonaControlPanel';
import { AuthGate } from './components/auth/AuthGate';

// Views
import { DashboardView } from './components/views/DashboardView';
import { TransactionsView } from './components/views/TransactionsView';
import { TaxModuleView } from './components/views/TaxModulesView';
import { GenericModuleView } from './components/views/GenericModuleView';
import { ClientPortalView } from './components/views/ClientPortalView';
import { ConsultancyRbacView } from './components/views/ConsultancyRbacView';
import { RbacManagementView } from './components/views/RbacManagementView';
import { TaxPreCheckWorkflow } from './components/precheck/TaxPreCheckWorkflow';
import { MobileSimulatorView } from './components/views/MobileSimulatorView';
import { ComplianceCalendarView } from './components/views/ComplianceCalendarView';
import { AiTaxCopilotView } from './components/views/AiTaxCopilotView';
import { DocumentIntelligenceView } from './components/views/DocumentIntelligenceView';
import { CertificateManagerPanel } from './components/certificates/CertificateManagerPanel';
import { ScenarioModelerView } from './components/views/ScenarioModelerView';
import { RegulatoryEngineView } from './components/views/RegulatoryEngineView';
import { NotificationQueueView } from './components/views/NotificationQueueView';
import { AccountingView } from './components/views/AccountingView';
import { ClientsCompaniesView } from './components/views/ClientsCompaniesView';
import { OrganizationManagementView } from './components/views/OrganizationManagementView';
import { WorkflowApprovalsView } from './components/views/WorkflowApprovalsView';
import { RiskCenterView } from './components/views/RiskCenterView';
import { ExecutiveReportsView } from './components/views/ExecutiveReportsView';
import { LiveWorkflowView } from './components/views/LiveWorkflowView';
import { PracticeOperationsView } from './components/views/PracticeOperationsView';
import { BusinessFinanceView } from './components/views/BusinessFinanceView';
import { TaxWorkspaceHubView } from './components/views/TaxWorkspaceHubView';
import { AiEmployeesView } from './components/views/AiEmployeesView';
import { PluginManagerView } from './components/views/PluginManagerView';

// Navigation & Domain Types
import { AppRoute, OrganizationTenant, DEMO_ORGANIZATIONS, NAV_ITEMS } from './types/navigation';
import { GCCCountry } from './types/architecture';
import {
  CONSULTANCY_CLIENTS,
  getVisibleClientsForPersona,
} from './data/consultancyData';

const VALID_ROUTES = new Set<AppRoute>([
  'live-workflow',
  'dashboard',
  'tax-precheck',
  'clients',
  'engagements',
  'tasks-timesheets',
  'billing',
  'ai-employees',
  'practice-analytics',
  'companies',
  'entities',
  'accounting',
  'journals',
  'accounts-payable',
  'accounts-receivable',
  'banking',
  'tax-workspace',
  'transactions',
  'workflows',
  'tax-cit',
  'tax-vat',
  'tax-wht',
  'tax-tp',
  'tax-pe',
  'tax-treaties',
  'compliance',
  'risk-center',
  'contracts',
  'invoices',
  'documents',
  'certificates',
  'scenarios',
  'regulatory',
  'ai-copilot',
  'mobile-app',
  'notifications-center',
  'reports',
  'integrations',
  'settings',
  'design-system',
  'api-gateway',
  'test-runner',
  'adrs',
]);

function readRouteFromHash(): AppRoute {
  if (typeof window === 'undefined') return 'dashboard';
  const raw = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase() as AppRoute;
  return VALID_ROUTES.has(raw) ? raw : 'dashboard';
}

function AppContent() {
  const {
    workspace,
    currentLang,
    toggleLang,
    currentPersona,
    switchPersona,
    switchJurisdiction,
    authMode,
    isRestoringSession,
    isAuthenticated,
    isRestrictedPreview,
    isDemoSession,
    authToken,
    authUser,
    canSwitchPersonas,
    completeSignIn,
    enterRestrictedPreview,
    activeOrganization,
    sessionNotice,
    entities,
    selectedEntity,
    selectEntity,
    effectiveAccess,
    canAccessRoute,
  } = useWorkspace();

  const isRTL = currentLang === 'ar';

  // Active Navigation Route synchronized with URL hash allowlist
  const [currentRoute, setCurrentRouteState] = useState<AppRoute>(() => readRouteFromHash());
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isPersonaModalOpen, setIsPersonaModalOpen] = useState<boolean>(false);
  const [isDemo96ModalOpen, setIsDemo96ModalOpen] = useState<boolean>(false);
  const [scenarioModelerEnabled, setScenarioModelerEnabled] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/e2e/features')
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!active) return;
        setScenarioModelerEnabled(Boolean(body?.data?.scenarioModelerEnabled === true));
      })
      .catch(() => {
        if (active) setScenarioModelerEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const navigate = useCallback((route: AppRoute) => {
    const safeRoute = VALID_ROUTES.has(route) ? route : 'dashboard';
    setCurrentRouteState(safeRoute);
    if (typeof window !== 'undefined') {
      const nextHash = `#/${safeRoute}`;
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setCurrentRouteState(readRouteFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Selected Country from Workspace Context
  const selectedCountry = (
    workspace.jurisdictionCode === 'ALL'
      ? 'ALL'
      : workspace.jurisdictionCode === 'UAE'
        ? 'AE'
        : workspace.jurisdictionCode === 'SAU'
          ? 'SA'
          : workspace.jurisdictionCode === 'QAT'
            ? 'QA'
            : workspace.jurisdictionCode === 'BHR'
              ? 'BH'
              : workspace.jurisdictionCode === 'OMN'
                ? 'OM'
                : workspace.jurisdictionCode === 'KWT'
                  ? 'KW'
                  : workspace.jurisdictionCode
  ) as GCCCountry | 'ALL';

  // Preview-only org selection (never used in authenticated live mode)
  const [previewOrg, setPreviewOrg] = useState<OrganizationTenant>(DEMO_ORGANIZATIONS[0]);

  // Authoritative Organization derived strictly from WorkspaceContext when authenticated
  const currentOrg = useMemo<OrganizationTenant | null>(() => {
    if (isAuthenticated) {
      if (!activeOrganization) {
        return {
          id: workspace.tenantId,
          nameEn: 'Active Organization',
          nameAr: 'المؤسسة الحالية',
          country: 'GCC',
          flag: '🏢',
          entityCount: entities.length,
          currency: workspace.defaultCurrency.isoCode || 'AED',
          tier: 'Enterprise',
          status: 'ACTIVE',
        };
      }
      const countryInfo: Record<string, { name: string; flag: string }> = {
        AE: { name: 'United Arab Emirates', flag: '🇦🇪' },
        SA: { name: 'Saudi Arabia', flag: '🇸🇦' },
        QA: { name: 'Qatar', flag: '🇶🇦' },
        BH: { name: 'Bahrain', flag: '🇧🇭' },
        OM: { name: 'Oman', flag: '🇴🇲' },
        KW: { name: 'Kuwait', flag: '🇰🇼' },
      };
      const ci = countryInfo[activeOrganization.primaryCountry] || {
        name: activeOrganization.primaryCountry || 'GCC',
        flag: '🏢',
      };
      const tierMap: Record<string, OrganizationTenant['tier']> = {
        HOLDING_GROUP: 'Holding Group',
        ENTERPRISE: 'Enterprise',
        STARTER: 'Enterprise',
        GROWTH: 'Enterprise',
      };
      return {
        id: activeOrganization.id,
        nameEn: activeOrganization.tenantName,
        nameAr: activeOrganization.tenantName,
        country: ci.name,
        flag: ci.flag,
        entityCount: activeOrganization.activeEntityCount || entities.length,
        currency: activeOrganization.defaultCurrency || 'AED',
        tier: tierMap[activeOrganization.subscriptionTier] || 'Enterprise',
        status: activeOrganization.status === 'ACTIVE' ? 'ACTIVE' : 'AUDIT_PENDING',
      };
    }
    return isRestrictedPreview ? previewOrg : null;
  }, [isAuthenticated, isRestrictedPreview, activeOrganization, workspace.tenantId, workspace.defaultCurrency.isoCode, entities.length, previewOrg]);

  // Calculate visible clients strictly in restricted preview (never leak demo clients into live authenticated mode)
  const visibleClients = useMemo(() => {
    if (!isRestrictedPreview) return [];
    return getVisibleClientsForPersona(currentPersona, selectedCountry);
  }, [isRestrictedPreview, currentPersona, selectedCountry]);

  // Handle Country Selection through authoritative Workspace context
  const handleSelectCountry = async (country: GCCCountry | 'ALL') => {
    await switchJurisdiction(country);
    if (country !== 'ALL') {
      const match = entities.find((e) => e.countryCode === country);
      if (match) {
        selectEntity(match);
      }
    }
  };

  // Keyboard shortcut listener for Command Palette (Cmd+K / Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const mainCanvasRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mainCanvasRef.current;
    if (!el) return;
    if (isMobileSidebarOpen) {
      el.setAttribute('inert', '');
    } else {
      el.removeAttribute('inert');
    }
  }, [isMobileSidebarOpen]);

  // Wait for silent HttpOnly cookie session restoration before rendering AuthGate
  if (isRestoringSession) {
    return (
      <ThemeProvider initialTheme="light" initialDensity="comfortable">
        <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-text-primary)] flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="w-8 h-8 rounded-full border-2 border-[var(--color-accent-primary)] border-t-transparent animate-spin" />
            <p className="text-sm text-[var(--color-text-secondary)]">
              {isRTL ? 'جارٍ استعادة الجلسة الآمنة...' : 'Restoring secure workspace session...'}
            </p>
          </div>
        </div>
      </ThemeProvider>
    );
  }

  // Enforce AuthGate before ANY protected route (including direct hash navigation)
  if (authMode === 'signed_out') {
    return (
      <ThemeProvider initialTheme="light" initialDensity="comfortable">
        <AuthGate
          currentLang={currentLang}
          onToggleLang={toggleLang}
          noticeMessage={sessionNotice}
          onAuthenticated={(session) => {
            completeSignIn(session);
            const target = readRouteFromHash();
            navigate(target || 'dashboard');
          }}
          onEnterRestrictedPreview={() => {
            enterRestrictedPreview();
            navigate('dashboard');
          }}
        />
      </ThemeProvider>
    );
  }

  // Strict RBAC Route Protection combining NAV_ITEMS rules & dynamic backend effectiveAccess
  const activeNavItem = NAV_ITEMS.find((item) => item.id === currentRoute);
  const reqPerm = activeNavItem?.requiredPermission;
  const isSettingsAdminAllowed = Boolean(
    isAuthenticated &&
      (workspace.isSuperAdmin ||
        workspace.role === 'SUPER_ADMIN' ||
        effectiveAccess?.isPlatformSuperAdmin ||
        (effectiveAccess?.isFirmAdminCountries?.length ?? 0) > 0 ||
        effectiveAccess?.permissions.includes('roles.read') ||
        effectiveAccess?.permissions.includes('users.read'))
  );
  const isRouteRestricted = Boolean(
    (reqPerm &&
      (reqPerm === 'admin:all'
        ? currentRoute === 'settings'
          ? !isSettingsAdminAllowed
          : !isAuthenticated || (workspace.role !== 'SUPER_ADMIN' && !workspace.isSuperAdmin)
        : !isAuthenticated ||
          (!workspace.isSuperAdmin && !workspace.permissions.includes(reqPerm as any)))) ||
      (isAuthenticated && effectiveAccess && !canAccessRoute(currentRoute))
  );

  // Fallback object strictly for legacy view props that require non-null OrganizationTenant
  const safeOrgForLegacyView: OrganizationTenant = currentOrg || DEMO_ORGANIZATIONS[0];

  // Render Route Content
  const renderMainContent = () => {
    return (
      <ErrorBoundary
        resetKey={currentRoute}
        isRTL={isRTL}
        onNavigateHome={() => navigate('dashboard')}
      >
        {renderMainContentInner()}
      </ErrorBoundary>
    );
  };

  const renderMainContentInner = () => {
    if (isRouteRestricted) {
      return (
        <AccessDenied
          requiredPermission={reqPerm}
          currentRole={isAuthenticated ? workspace.role : 'RESTRICTED_PREVIEW'}
          currentLang={currentLang}
          onNavigateHome={() => navigate('dashboard')}
        />
      );
    }

    if (currentPersona.role === 'CLIENT_USER' && isRestrictedPreview) {
      const clientRecord =
        CONSULTANCY_CLIENTS.find((c) => c.id === currentPersona.assignedClientIds[0]) ||
        CONSULTANCY_CLIENTS[3];

      return (
        <ClientPortalView
          client={clientRecord}
          persona={currentPersona}
          currentLang={currentLang}
        />
      );
    }

    switch (currentRoute) {
      case 'live-workflow':
        return <LiveWorkflowView currentLang={currentLang} />;

      case 'dashboard':
        return (
          <DashboardView
            currentOrg={currentOrg}
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            onNavigate={(route) => navigate(route as AppRoute)}
            currentLang={currentLang}
          />
        );

      case 'tax-precheck':
        return (
          <TaxPreCheckWorkflow
            currentLang={currentLang}
            onNavigate={(route) => navigate(route as AppRoute)}
          />
        );

      case 'transactions':
        return (
          <TransactionsView
            currentOrg={safeOrgForLegacyView}
            entities={entities}
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            currentLang={currentLang}
            onNavigate={(route) => navigate(route)}
          />
        );

      case 'tax-cit':
        return (
          <TaxModuleView
            moduleType="cit"
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            currentLang={currentLang}
          />
        );

      case 'tax-vat':
        return (
          <TaxModuleView
            moduleType="vat"
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            currentLang={currentLang}
          />
        );

      case 'tax-wht':
        return (
          <TaxModuleView
            moduleType="wht"
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            currentLang={currentLang}
          />
        );

      case 'tax-tp':
        return (
          <TaxModuleView
            moduleType="tp"
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            currentLang={currentLang}
          />
        );

      case 'tax-pe':
        return (
          <TaxModuleView
            moduleType="pe"
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            currentLang={currentLang}
          />
        );

      case 'tax-treaties':
        return (
          <TaxModuleView
            moduleType="treaties"
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            currentLang={currentLang}
          />
        );

      case 'mobile-app':
        return (
          <MobileSimulatorView
            currentLang={currentLang}
            onNavigateWeb={(route) => navigate(route as AppRoute)}
          />
        );

      case 'compliance':
        return (
          <ComplianceCalendarView
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            currentLang={currentLang}
          />
        );

      case 'ai-copilot':
        return (
          <AiTaxCopilotView
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            currentLang={currentLang}
          />
        );

      case 'documents':
        return (
          <DocumentIntelligenceView
            selectedCountry={selectedCountry}
            currentLang={currentLang}
          />
        );
      case 'certificates':
        return (
          <CertificateManagerPanel
            selectedCountry={selectedCountry}
            currentLang={currentLang}
          />
        );

      case 'scenarios':
        if (!scenarioModelerEnabled) {
          return (
            <div className="p-8 text-center space-y-3 border border-[var(--color-border)] rounded-lg bg-[var(--color-surface)]">
              <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
                {isRTL ? 'محاكي السيناريوهات غير مفعّل' : 'Scenario Modeler Unavailable'}
              </h2>
              <p className="text-sm text-[var(--color-text-secondary)] max-w-md mx-auto">
                {isRTL
                  ? 'تم تعطيل هذه الوحدة افتراضياً في هذه البيئة لحين اعتمادها وتفعيلها صراحةً من قِبل الإدارة.'
                  : 'This module is disabled by default in this environment until explicitly approved and enabled via server configuration.'}
              </p>
            </div>
          );
        }
        if (!isAuthenticated) {
          return (
            <div className="p-8 text-center space-y-3">
              <h2 className="text-lg font-bold text-[var(--color-text-primary)]">Authentication Required</h2>
              <p className="text-sm text-[var(--color-text-secondary)]">Scenario Modeler is restricted to authenticated enterprise sessions.</p>
            </div>
          );
        }
        return (
          <ScenarioModelerView
            selectedCountry={selectedCountry}
            currentLang={currentLang}
          />
        );

      case 'regulatory':
        return (
          <RegulatoryEngineView
            selectedCountry={selectedCountry}
            currentLang={currentLang}
          />
        );

      case 'notifications-center':
        return (
          <NotificationQueueView
            selectedCountry={selectedCountry}
            currentLang={currentLang}
          />
        );

      case 'settings':
        if (isAuthenticated) {
          return <RbacManagementView currentLang={currentLang} />;
        }
        return (
          <ConsultancyRbacView
            currentPersona={currentPersona}
            onSelectPersona={switchPersona}
            currentLang={currentLang}
          />
        );

      case 'clients':
        return (
          <ClientsCompaniesView
            mode="clients"
            clients={visibleClients}
            entities={entities}
            selectedCountry={selectedCountry}
            currentPersona={currentPersona}
            currentLang={currentLang}
          />
        );

      case 'companies':
        return (
          <OrganizationManagementView
            currentLang={currentLang}
            initialTab="overview"
          />
        );

      case 'entities':
        return (
          <ClientsCompaniesView
            mode="entities"
            clients={visibleClients}
            entities={entities}
            selectedCountry={selectedCountry}
            currentPersona={currentPersona}
            currentLang={currentLang}
          />
        );

      case 'accounting':
        return (
          <AccountingView
            currentLang={currentLang}
            tenantId={workspace.tenantId}
            initialTab="trial-balance"
          />
        );

      case 'journals':
        return (
          <AccountingView
            currentLang={currentLang}
            tenantId={workspace.tenantId}
            initialTab="journals"
          />
        );

      case 'engagements':
      case 'tasks-timesheets':
      case 'billing':
      case 'practice-analytics':
        return (
          <PracticeOperationsView
            section={currentRoute}
            clients={visibleClients}
            currentLang={currentLang}
            selectedCountry={selectedCountry}
            onNavigate={(route) => navigate(route)}
          />
        );

      case 'accounts-payable':
      case 'accounts-receivable':
      case 'banking':
        return (
          <BusinessFinanceView
            section={currentRoute}
            tenantId={workspace.tenantId}
            currentLang={currentLang}
            onNavigate={(route) => navigate(route)}
          />
        );

      case 'tax-workspace':
        return (
          <TaxWorkspaceHubView
            selectedCountry={selectedCountry}
            currentLang={currentLang}
            onNavigate={(route) => navigate(route)}
          />
        );

      case 'ai-employees':
        return (
          <AiEmployeesView
            currentLang={currentLang}
            onNavigate={(route) => navigate(route)}
          />
        );

      case 'workflows':
        return <WorkflowApprovalsView currentLang={currentLang} />;

      case 'risk-center':
        return (
          <RiskCenterView
            currentLang={currentLang}
            tenantId={workspace.tenantId}
          />
        );

      case 'reports':
        return (
          <ExecutiveReportsView
            currentLang={currentLang}
            tenantId={workspace.tenantId}
            clients={visibleClients}
          />
        );

      case 'design-system':
        return (
          <DesignSystemWorkspace
            currentLang={currentLang}
            onSelectTab={(tabId) => {
              if (tabId === 'dashboard') navigate('dashboard');
            }}
          />
        );

      case 'integrations':
        return <PluginManagerView currentLang={currentLang} />;

      default:
        return (
          <GenericModuleView
            route={currentRoute}
            currentOrg={safeOrgForLegacyView}
            entities={entities}
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            currentPersona={currentPersona}
            onSelectPersona={switchPersona}
            visibleClients={visibleClients}
            currentLang={currentLang}
            onNavigate={(route) => navigate(route)}
          />
        );
    }
  };

  return (
    <ThemeProvider initialTheme="light" initialDensity="comfortable">
      <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-text-primary)] flex flex-col antialiased selection:bg-[var(--color-accent-primary)] selection:text-white transition-colors duration-150">
        {/* Skip to Main Content link for WCAG Accessibility */}
        <a href="#main-content" className="skip-link">
          {isRTL ? 'الانتقال إلى المحتوى الرئيسي' : 'Skip to main content'}
        </a>

        <div className="flex flex-1 min-h-screen">
          {/* Sidebar Navigation */}
          <Sidebar
            currentRoute={currentRoute}
            onNavigate={(route) => navigate(route as AppRoute)}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            isMobileOpen={isMobileSidebarOpen}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
            currentLang={currentLang}
            scenarioModelerEnabled={scenarioModelerEnabled}
          />

          {/* Main App Canvas */}
          <div
            ref={mainCanvasRef}
            aria-hidden={isMobileSidebarOpen || undefined}
            className="flex-1 flex flex-col min-w-0"
          >
            {/* Top Navigation */}
            <TopNav
              currentOrg={currentOrg}
              onSelectOrg={(org) => {
                if (isRestrictedPreview) setPreviewOrg(org);
              }}
              entities={entities}
              selectedEntity={selectedEntity}
              onSelectEntity={(ent) => selectEntity(ent)}
              selectedCountry={selectedCountry}
              onSelectCountry={handleSelectCountry}
              currentPersona={currentPersona}
              onOpenPersonaModal={() => setIsPersonaModalOpen(true)}
              onOpenDemo96Modal={() => setIsDemo96ModalOpen(true)}
              currentRoute={currentRoute}
              onNavigate={(route) => navigate(route)}
              currentLang={currentLang}
              onToggleLang={toggleLang}
              isMobileSidebarOpen={isMobileSidebarOpen}
              onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
              onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
            />

            {/* Page Content Container */}
            <main
              id="main-content"
              tabIndex={-1}
              className="flex-1 p-4 sm:p-6 lg:px-7 lg:py-5 max-w-[1600px] w-full mx-auto outline-none"
            >
              {renderMainContent()}
            </main>
          </div>
        </div>

        {/* Global Command Palette (⌘K / Ctrl+K) */}
        <GlobalCommandPalette
          isOpen={isCommandPaletteOpen}
          onClose={() => setIsCommandPaletteOpen(false)}
          onNavigate={(route) => navigate(route as AppRoute)}
          entities={entities}
          onSelectEntity={(ent) => selectEntity(ent)}
          currentLang={currentLang}
          onToggleLang={toggleLang}
        />

        {/* Persona Switcher & RBAC Simulator Modal — strictly gated for authenticated SUPER_ADMIN */}
        {canSwitchPersonas && (
          <PersonaSwitcherModal
            isOpen={isPersonaModalOpen}
            onClose={() => setIsPersonaModalOpen(false)}
            currentPersona={currentPersona}
            onSelectPersona={switchPersona}
            currentLang={currentLang}
          />
        )}

        {/* Temporary 96-Persona GCC Demo Control Panel Modal — gated to dev/demo mode only */}
        {(import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true') &&
          isDemoSession &&
          isAuthenticated &&
          isDemo96ModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={currentLang === 'ar' ? 'لوحة التحكم في شخصيات العرض' : '96-Persona Demo Control Panel'}
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsDemo96ModalOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50"
          >
            <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl">
              <DemoPersonaControlPanel
                currentLang={currentLang}
                isAuthenticated={isAuthenticated}
                authToken={authToken}
                activeUserId={authUser?.id || null}
                activeCountryCode={workspace.jurisdictionCode}
                onActivated={completeSignIn}
                onClose={() => setIsDemo96ModalOpen(false)}
              />
            </div>
          </div>
        )}
      </div>
    </ThemeProvider>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <AppContent />
    </WorkspaceProvider>
  );
}
