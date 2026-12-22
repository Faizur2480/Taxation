/**
 * @gcc-tax/security-observability
 * Segments 31 & 32: Security Hardening, AI Firewall & OpenTelemetry Observability
 */

export interface PromptSecurityAnalysis {
  isSafe: boolean;
  threatLevel: 'NONE' | 'LOW' | 'HIGH' | 'CRITICAL';
  detectedPatterns: string[];
  sanitizedPrompt: string;
}

export interface TraceSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  serviceName: string;
  correlationId: string;
  tenantId: string;
  startTime: number;
  endTime?: number;
  durationMs?: number;
  attributes: Record<string, any>;
  status: 'OK' | 'ERROR';
  errorMessage?: string;
}

export interface ObservabilityMetricsSummary {
  p95ApiLatencyMs: number;
  p99TaxCalculationLatencyMs: number;
  errorRatePercentage: number;
  activeBullMqQueueDepth: number;
  totalAuditEntriesLedger: number;
  aiHallucinationBlockRate: number;
}
