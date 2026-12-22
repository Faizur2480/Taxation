import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import {
  WorkspaceContext as IWorkspaceContext,
  AppRole,
  PermissionCode,
  WorkspaceCurrencyInfo,
} from '../../packages/types/src';
import { AuthorizationService } from '../../packages/auth/src/rbac/AuthorizationService';
import { formatMoney as formatMoneyUtil } from '../../packages/transaction-engine/src/services/FinancialFormatter';
import { ConsultancyUserPersona } from '../types/rbac';
import { WorkspaceMode } from '../types/navigation';
import { CONSULTANCY_PERSONAS } from '../data/consultancyData';

export interface WorkspaceContextValue {
  workspace: IWorkspaceContext;
  jurisdictions: IWorkspaceContext['allAuthorizedJurisdictions'];
  activeJurisdictionCode: string;
  switchJurisdiction: (code: string) => Promise<boolean>;
  can: (permission: PermissionCode) => boolean;
  formatMoney: (amount: number | string, customCurrency?: string) => string;
  isSuperAdmin: boolean;
  currentRole: AppRole;
  currentCurrency: WorkspaceCurrencyInfo;
  currentLang: 'en' | 'ar';
  toggleLang: () => void;
  currentPersona: ConsultancyUserPersona;
  switchPersona: (persona: ConsultancyUserPersona) => void;
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  financialPeriod: string;
  setFinancialPeriod: (period: string) => void;
}

const authService = AuthorizationService.getInstance();
const defaultTenantId = 'a0000000-0000-0000-0000-000000000001';

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // 1. Language State
  const [currentLang, setCurrentLang] = useState<'en' | 'ar'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('gcc_tax_lang');
      return saved === 'ar' || saved === 'en' ? saved : 'en';
    }
    return 'en';
  });

  // 2. Dual Workspace Mode ('practice' | 'business')
  const [workspaceMode, setWorkspaceModeState] = useState<WorkspaceMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('gcc_tax_workspace_mode');
      return saved === 'business' || saved === 'practice' ? saved : 'practice';
    }
    return 'practice';
  });

  // 3. Financial Period Selector
  const [financialPeriod, setFinancialPeriodState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('gcc_tax_period') || '2026-Q4';
    }
    return '2026-Q4';
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('gcc_tax_lang', currentLang);
      document.documentElement.lang = currentLang;
      document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    }
  }, [currentLang]);

  const setWorkspaceMode = useCallback((mode: WorkspaceMode) => {
    setWorkspaceModeState(mode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('gcc_tax_workspace_mode', mode);
      } catch {}
    }
  }, []);

  const setFinancialPeriod = useCallback((period: string) => {
    setFinancialPeriodState(period);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('gcc_tax_period', period);
      } catch {}
    }
  }, []);

  const toggleLang = useCallback(() => {
    setCurrentLang((prev) => (prev === 'en' ? 'ar' : 'en'));
  }, []);

  // 4. Active Persona State
  const [currentPersona, setCurrentPersona] = useState<ConsultancyUserPersona>(CONSULTANCY_PERSONAS[0]);

  // 5. Active Workspace Context State
  const [workspace, setWorkspace] = useState<IWorkspaceContext>(() => {
    try {
      const initialCode = currentPersona.role === 'SUPER_ADMIN' ? 'ALL' : currentPersona.assignedCountry;
      return authService.resolveWorkspaceContext(currentPersona.id, defaultTenantId, initialCode);
    } catch {
      return authService.resolveWorkspaceContext('usr-global-01', defaultTenantId, 'ALL');
    }
  });

  const switchPersona = useCallback((persona: ConsultancyUserPersona) => {
    setCurrentPersona(persona);
    try {
      const requestedJur = persona.role === 'SUPER_ADMIN' ? 'ALL' : persona.assignedCountry;
      const newWorkspace = authService.resolveWorkspaceContext(persona.id, defaultTenantId, requestedJur);
      setWorkspace(newWorkspace);
    } catch {
      const fallback = authService.resolveWorkspaceContext(persona.id, defaultTenantId);
      setWorkspace(fallback);
    }
  }, []);

  const switchJurisdiction = useCallback(
    async (targetCode: string): Promise<boolean> => {
      try {
        const updated = authService.switchWorkspace(
          currentPersona.id,
          workspace.tenantId,
          targetCode,
          workspace.jurisdictionCode
        );
        setWorkspace(updated);
        return true;
      } catch (err: any) {
        console.error('Jurisdiction switch rejected:', err?.message || err);
        return false;
      }
    },
    [currentPersona.id, workspace.tenantId, workspace.jurisdictionCode]
  );

  const can = useCallback(
    (permission: PermissionCode): boolean => {
      if (workspace.isSuperAdmin) return true;
      return workspace.permissions.includes(permission);
    },
    [workspace.isSuperAdmin, workspace.permissions]
  );

  const formatMoney = useCallback(
    (amount: number | string, customCurrency?: string): string => {
      const cur = customCurrency || workspace.defaultCurrency.isoCode || 'USD';
      return formatMoneyUtil({
        amount,
        currency: cur,
        locale: currentLang,
        showSymbol: false,
      });
    },
    [workspace.defaultCurrency.isoCode, currentLang]
  );

  const value = useMemo<WorkspaceContextValue>(() => {
    return {
      workspace,
      jurisdictions: workspace.allAuthorizedJurisdictions,
      activeJurisdictionCode: workspace.jurisdictionCode,
      switchJurisdiction,
      can,
      formatMoney,
      isSuperAdmin: workspace.isSuperAdmin,
      currentRole: workspace.role,
      currentCurrency: workspace.defaultCurrency,
      currentLang,
      toggleLang,
      currentPersona,
      switchPersona,
      workspaceMode,
      setWorkspaceMode,
      financialPeriod,
      setFinancialPeriod,
    };
  }, [
    workspace,
    switchJurisdiction,
    can,
    formatMoney,
    currentLang,
    toggleLang,
    currentPersona,
    switchPersona,
    workspaceMode,
    setWorkspaceMode,
    financialPeriod,
    setFinancialPeriod,
  ]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export const useWorkspace = (): WorkspaceContextValue => {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
};
