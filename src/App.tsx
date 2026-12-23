/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { DEMO_TENANT } from '../packages/database/src/seed/demoData';
import { CompanyEntityService } from '../packages/company-entity/src/services/CompanyEntityService';
import { LegalEntity } from '../packages/company-entity/src/types';
import { ThemeProvider } from '../packages/design-system/src/context/ThemeContext';
import { DesignSystemWorkspace } from '../packages/design-system/src/showcase/DesignSystemWorkspace';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';

// Web Application Shell Components
import { TopNav } from './components/shell/TopNav';
import { Sidebar } from './components/shell/Sidebar';
import { GlobalCommandPalette } from './components/shell/GlobalCommandPalette';
import { AccessDenied } from './components/shell/AccessDenied';
import { PersonaSwitcherModal } from './components/shell/PersonaSwitcherModal';
import { AuthGate } from './components/auth/AuthGate';

// Views
import { DashboardView } from './components/views/DashboardView';
import { TransactionsView } from './components/views/TransactionsView';
import { TaxModuleView } from './components/views/TaxModulesView';
import { GenericModuleView } from './components/views/GenericModuleView';
import { ClientPortalView } from './components/views/ClientPortalView';
import { ConsultancyRbacView } from './components/views/ConsultancyRbacView';
import { TaxPreCheckWorkflow } from './components/precheck/TaxPreCheckWorkflow';
import { MobileSimulatorView } from './components/views/MobileSimulatorView';
import { ComplianceCalendarView } from './components/views/ComplianceCalendarView';
import { AiTaxCopilotView } from './components/views/AiTaxCopilotView';
import { DocumentIntelligenceView } from './components/views/DocumentIntelligenceView';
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

function AppContent() {
  const {
    workspace,
    currentLang,
    toggleLang,
    currentPersona,
    switchPersona,
    switchJurisdiction,
    authMode,
    isAuthenticated,
    canSwitchPersonas,
    completeSignIn,
    enterRestrictedPreview,
    activeOrganization,
  } = useWorkspace();

  const isRTL = currentLang === 'ar';

  // Active Navigation Route & Shell State
  const [currentRoute, setCurrentRoute] = useState<AppRoute>('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isPersonaModalOpen, setIsPersonaModalOpen] = useState<boolean>(false);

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

  // Organization (Tenant) & Legal Entity State
  const [currentOrg, setCurrentOrg] = useState<OrganizationTenant>(DEMO_ORGANIZATIONS[0]);
  useEffect(() => {
    if (isAuthenticated && activeOrganization) {
      const countryInfo: Record<string, { name: string; flag: string }> = {
        AE: { name: 'United Arab Emirates', flag: '🇦🇪' },
        SA: { name: 'Saudi Arabia', flag: '🇸🇦' },
        QA: { name: 'Qatar', flag: '🇶🇦' },
        BH: { name: 'Bahrain', flag: '🇧🇭' },
        OM: { name: 'Oman', flag: '🇴🇲' },
        KW: { name: 'Kuwait', flag: '🇰🇼' },
      };
      const ci = countryInfo[activeOrganization.primaryCountry] || { name: activeOrganization.primaryCountry || 'GCC', flag: '🏢' };
      const tierMap: Record<string, OrganizationTenant['tier']> = {
        HOLDING_GROUP: 'Holding Group',
        ENTERPRISE: 'Enterprise',
        STARTER: 'Enterprise',
        GROWTH: 'Enterprise',
      };
      setCurrentOrg({
        id: activeOrganization.id,
        nameEn: activeOrganization.tenantName,
        nameAr: activeOrganization.tenantName,
        country: ci.name,
        flag: ci.flag,
        entityCount: activeOrganization.activeEntityCount || 0,
        currency: activeOrganization.defaultCurrency || 'AED',
        tier: tierMap[activeOrganization.subscriptionTier] || 'Enterprise',
        status: activeOrganization.status === 'ACTIVE' ? 'ACTIVE' : 'AUDIT_PENDING',
      });
    }
  }, [isAuthenticated, activeOrganization]);
  const [entities] = useState<LegalEntity[]>(() =>
    new CompanyEntityService().listEntities(DEMO_TENANT.id)
  );
  const [selectedEntity, setSelectedEntity] = useState<LegalEntity | null>(() => {
    const all = new CompanyEntityService().listEntities(DEMO_TENANT.id);
    return all.length > 0 ? all[0] : null;
  });

  // Calculate visible clients bounded by persona and country filter
  const visibleClients = useMemo(() => {
    return getVisibleClientsForPersona(currentPersona, selectedCountry);
  }, [currentPersona, selectedCountry]);

  // Handle Country Selection through authoritative Workspace context
  const handleSelectCountry = async (country: GCCCountry | 'ALL') => {
    await switchJurisdiction(country);
    if (country !== 'ALL') {
      const match = entities.find((e) => e.countryCode === country);
      if (match) {
        setSelectedEntity(match);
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

  // Enforce AuthGate before protected workspace access (D4-01)
  if (authMode === 'signed_out') {
    return (
      <ThemeProvider initialTheme="light" initialDensity="comfortable">
        <AuthGate
          currentLang={currentLang}
          onToggleLang={toggleLang}
          onAuthenticated={(session) => {
            completeSignIn(session);
            setCurrentRoute('dashboard');
          }}
          onEnterRestrictedPreview={() => {
            enterRestrictedPreview();
            setCurrentRoute('dashboard');
          }}
        />
      </ThemeProvider>
    );
  }

  // Strict RBAC Route Protection — zero implicit admin escalation
  const activeNavItem = NAV_ITEMS.find((item) => item.id === currentRoute);
  const isRouteRestricted =
    activeNavItem?.requiredPermission === 'admin:all' &&
    (!isAuthenticated || (workspace.role !== 'SUPER_ADMIN' && !workspace.isSuperAdmin));

  // Render Route Content
  const renderMainContent = () => {
    if (currentPersona.role === 'CLIENT_USER') {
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

    if (isRouteRestricted) {
      return (
        <AccessDenied
          requiredPermission={activeNavItem?.requiredPermission}
          currentRole={isAuthenticated ? workspace.role : 'RESTRICTED_PREVIEW'}
          currentLang={currentLang}
          onNavigateHome={() => setCurrentRoute('dashboard')}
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
            onNavigate={(route) => setCurrentRoute(route as AppRoute)}
            currentLang={currentLang}
          />
        );

      case 'tax-precheck':
        return (
          <TaxPreCheckWorkflow
            currentLang={currentLang}
            onNavigate={(route) => setCurrentRoute(route as AppRoute)}
          />
        );

      case 'transactions':
        return (
          <TransactionsView
            currentOrg={currentOrg}
            entities={entities}
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            currentLang={currentLang}
            onNavigate={(route) => setCurrentRoute(route)}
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
            onNavigateWeb={(route) => setCurrentRoute(route as AppRoute)}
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

      case 'scenarios':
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
            tenantId={DEMO_TENANT.id}
            initialTab="trial-balance"
          />
        );

      case 'journals':
        return (
          <AccountingView
            currentLang={currentLang}
            tenantId={DEMO_TENANT.id}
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
            onNavigate={(route) => setCurrentRoute(route)}
          />
        );

      case 'accounts-payable':
      case 'accounts-receivable':
      case 'banking':
        return (
          <BusinessFinanceView
            section={currentRoute}
            tenantId={DEMO_TENANT.id}
            currentLang={currentLang}
            onNavigate={(route) => setCurrentRoute(route)}
          />
        );

      case 'tax-workspace':
        return (
          <TaxWorkspaceHubView
            selectedCountry={selectedCountry}
            currentLang={currentLang}
            onNavigate={(route) => setCurrentRoute(route)}
          />
        );

      case 'ai-employees':
        return (
          <AiEmployeesView
            currentLang={currentLang}
            onNavigate={(route) => setCurrentRoute(route)}
          />
        );

      case 'workflows':
        return <WorkflowApprovalsView currentLang={currentLang} />;

      case 'risk-center':
        return (
          <RiskCenterView
            currentLang={currentLang}
            tenantId={DEMO_TENANT.id}
          />
        );

      case 'reports':
        return (
          <ExecutiveReportsView
            currentLang={currentLang}
            tenantId={DEMO_TENANT.id}
            clients={visibleClients}
          />
        );

      case 'design-system':
        return (
          <DesignSystemWorkspace
            currentLang={currentLang}
            onSelectTab={(tabId) => {
              if (tabId === 'dashboard') setCurrentRoute('dashboard');
            }}
          />
        );

      case 'integrations':
        return <PluginManagerView currentLang={currentLang} />;

      default:
        return (
          <GenericModuleView
            route={currentRoute}
            currentOrg={currentOrg}
            entities={entities}
            selectedEntity={selectedEntity}
            selectedCountry={selectedCountry}
            onSelectCountry={handleSelectCountry}
            currentPersona={currentPersona}
            onSelectPersona={switchPersona}
            visibleClients={visibleClients}
            currentLang={currentLang}
            onNavigate={(route) => setCurrentRoute(route)}
          />
        );
    }
  };

  return (
    <ThemeProvider initialTheme="light" initialDensity="comfortable">
      <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-text-primary)] flex flex-col antialiased selection:bg-[var(--color-accent-primary)] selection:text-white transition-colors duration-150">
        {/* Skip to Main Content link for WCAG Accessibility */}
        <a
          href="#main-content"
          className="skip-link"
        >
          {isRTL ? 'الانتقال إلى المحتوى الرئيسي' : 'Skip to main content'}
        </a>

        <div className="flex flex-1 min-h-screen">
          {/* Sidebar Navigation */}
          <Sidebar
            currentRoute={currentRoute}
            onNavigate={(route) => setCurrentRoute(route as AppRoute)}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            isMobileOpen={isMobileSidebarOpen}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
            currentLang={currentLang}
          />

          {/* Main App Canvas */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Top Navigation */}
            <TopNav
              currentOrg={currentOrg}
              onSelectOrg={(org) => setCurrentOrg(org)}
              entities={entities}
              selectedEntity={selectedEntity}
              onSelectEntity={(ent) => setSelectedEntity(ent)}
              selectedCountry={selectedCountry}
              onSelectCountry={handleSelectCountry}
              currentPersona={currentPersona}
              onOpenPersonaModal={() => setIsPersonaModalOpen(true)}
              currentRoute={currentRoute}
              onNavigate={(route) => setCurrentRoute(route)}
              currentLang={currentLang}
              onToggleLang={toggleLang}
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
          onNavigate={(route) => setCurrentRoute(route as AppRoute)}
          entities={entities}
          onSelectEntity={(ent) => setSelectedEntity(ent)}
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
