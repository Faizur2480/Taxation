/**
 * @gcc-tax/global-search
 * Segment 25: OpenSearch & Natural Language Query Search Engine
 */

import { AppRole, GCCJurisdiction } from '../../../types/src';

export type SearchableEntityType =
  | 'COMPANY'
  | 'ENTITY'
  | 'TRANSACTION'
  | 'INVOICE'
  | 'CONTRACT'
  | 'DOCUMENT'
  | 'TAX_RULE'
  | 'RISK'
  | 'TASK';

export interface SearchFilterContext {
  tenantId: string;
  userId: string;
  userRole: AppRole;
  effectiveJurisdiction: GCCJurisdiction | 'ALL';
  assignedEntityIds?: string[];
  assignedClientIds?: string[];
}

export interface SearchIndexItem {
  id: string;
  type: SearchableEntityType;
  tenantId: string;
  entityId?: string;
  jurisdiction: GCCJurisdiction;
  title: string;
  titleAr?: string;
  snippet: string;
  amount?: number;
  currency?: string;
  tags: string[];
  metadata: Record<string, any>;
  createdAt: string;
}

export interface NaturalLanguageQueryResult {
  parsedIntent: 'FILTER_PAYMENTS' | 'FILTER_RELATED_PARTY' | 'EXPIRING_CONTRACTS' | 'PENDING_TAX_REVIEWS' | 'GENERAL';
  extractedFilters: {
    minAmount?: number;
    currency?: string;
    isRelatedParty?: boolean;
    daysToExpire?: number;
    status?: string;
    jurisdiction?: GCCJurisdiction;
  };
  totalHits: number;
  items: SearchIndexItem[];
  executionTimeMs: number;
}
