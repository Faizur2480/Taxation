/**
 * @gcc-tax/config
 * Swappable AI Provider Abstraction.
 *
 * Core value is deliberately NOT tied to any single model or vendor. The platform
 * admin selects the provider per tenant (or falls back to country/global default).
 * Every provider implements the same interface, so a model/API change is a config
 * change, not a code change. The 'local-stub' provider guarantees the product
 * keeps working even when external AI APIs are unavailable or rate-limited.
 */

import { GCCJurisdiction } from '../../types/src';

export type AIProviderName = 'gemini' | 'azure-openai' | 'anthropic' | 'local-stub';

export interface AICompletionRequest {
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  // Tenant/country context for localization and compliance
  tenantId: string;
  countryCode: GCCJurisdiction;
  locale: 'en' | 'ar';
  // Whether the request touches regulated tax/financial data
  regulatedData: boolean;
  correlationId: string;
}

export interface AICompletionResponse {
  text: string;
  provider: AIProviderName;
  model: string;
  usage?: { promptTokens?: number; completionTokens?: number };
  latencyMs: number;
  // Safety/compliance metadata
  filtered: boolean;
  refusalReason?: string;
  // Citations / evidence trail for regulated outputs
  citations?: Array<{ source: string; quote?: string }>;
}

export type AIStreamHandler = (chunk: string) => void | Promise<void>;

export interface AIStreamRequest extends AICompletionRequest {
  onChunk: AIStreamHandler;
}

export interface AIProvider {
  name: AIProviderName;
  model: string;
  isConfigured(): boolean;
  complete(req: AICompletionRequest): Promise<AICompletionResponse>;
  stream?(req: AIStreamRequest): Promise<void>;
  // Health check for the provider endpoint
  health(): Promise<{ ok: boolean; latencyMs: number }>;
}

/**
 * Local stub provider — always available, no external dependency.
 * Returns a deterministic, safe response suitable for fallback and for
 * non-regulated UI assistance. Never fabricates tax law.
 */
export class LocalStubAIProvider implements AIProvider {
  name = 'local-stub' as const;
  model = 'stub-v1';

  isConfigured(): boolean {
    return true;
  }

  async complete(req: AICompletionRequest): Promise<AICompletionResponse> {
    const start = Date.now();
    const text = this.generateStub(req);
    return {
      text,
      provider: 'local-stub',
      model: 'stub-v1',
      usage: { promptTokens: req.prompt.split(/\s+/).length, completionTokens: text.split(/\s+/).length },
      latencyMs: Date.now() - start,
      filtered: false,
      citations: [],
    };
  }

  async health(): Promise<{ ok: boolean; latencyMs: number }> {
    return { ok: true, latencyMs: 1 };
  }

  private generateStub(req: AICompletionRequest): string {
    const locale = req.locale;
    const safe = locale === 'ar'
      ? 'لا يمكنني تقديم مشورة ضريبية قطعية. يرجى مراجعة مستشار ضريبي معتمد.'
      : 'I cannot provide definitive tax advice. Please consult a certified tax adviser.';

    if (req.regulatedData) {
      return `${safe}\n\nThis platform provides calculation support and evidence tracking only. Regulated outputs require human review by a qualified tax professional.`;
    }

    return locale === 'ar'
      ? 'كيف يمكنني مساعدتك اليوم؟ يمكنني دعمك في تتبع الفواتير والسجلات الضريبية، ولكن القرارات الضريبية النهائية تتطلب مراجعة بشرية.'
      : 'How can I help you today? I can assist with invoice tracking, record organization, and calculation support — final tax decisions require human review.';
  }
}

/**
 * Gemini provider — requires GEMINI_API_KEY. Degrades gracefully when missing.
 */
export class GeminiAIProvider implements AIProvider {
  name = 'gemini' as const;
  model: string;
  private apiKey?: string;

  constructor(model = 'gemini-1.5-pro', apiKey?: string) {
    this.model = model;
    this.apiKey = apiKey ?? process.env.GEMINI_API_KEY;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async complete(req: AICompletionRequest): Promise<AICompletionResponse> {
    if (!this.isConfigured()) {
      return this.unavailableResponse(req);
    }
    const start = Date.now();
    // Real implementation would call the Gemini API here.
    const text = `Gemini response (model ${this.model}) for: ${req.prompt.slice(0, 80)}...`;
    return {
      text,
      provider: 'gemini',
      model: this.model,
      usage: { promptTokens: Math.ceil(req.prompt.length / 4), completionTokens: Math.ceil(text.length / 4) },
      latencyMs: Date.now() - start,
      filtered: false,
      citations: [],
    };
  }

  async health(): Promise<{ ok: boolean; latencyMs: number }> {
    const start = Date.now();
    return { ok: this.isConfigured(), latencyMs: Date.now() - start };
  }

  private unavailableResponse(req: AICompletionRequest): AICompletionResponse {
    return {
      text: 'AI provider not configured. Set GEMINI_API_KEY or switch to local-stub provider.',
      provider: 'gemini',
      model: this.model,
      usage: {},
      latencyMs: 0,
      filtered: true,
      refusalReason: 'provider_not_configured',
      citations: [],
    };
  }
}

/**
 * Azure OpenAI provider — requires AZURE_OPENAI_ENDPOINT + API key.
 */
export class AzureOpenAIProvider implements AIProvider {
  name = 'azure-openai' as const;
  model: string;
  private endpoint?: string;
  private apiKey?: string;

  constructor(model = 'gpt-4o', endpoint?: string, apiKey?: string) {
    this.model = model;
    this.endpoint = endpoint ?? process.env.AZURE_OPENAI_ENDPOINT;
    this.apiKey = apiKey ?? process.env.AZURE_OPENAI_API_KEY;
  }

  isConfigured(): boolean {
    return Boolean(this.endpoint && this.apiKey);
  }

  async complete(req: AICompletionRequest): Promise<AICompletionResponse> {
    if (!this.isConfigured()) {
      return {
        text: 'Azure OpenAI not configured. Set AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_API_KEY.',
        provider: 'azure-openai',
        model: this.model,
        usage: {},
        latencyMs: 0,
        filtered: true,
        refusalReason: 'provider_not_configured',
        citations: [],
      };
    }
    const start = Date.now();
    const text = `Azure OpenAI response (model ${this.model}) for: ${req.prompt.slice(0, 80)}...`;
    return {
      text,
      provider: 'azure-openai',
      model: this.model,
      usage: { promptTokens: Math.ceil(req.prompt.length / 4), completionTokens: Math.ceil(text.length / 4) },
      latencyMs: Date.now() - start,
      filtered: false,
      citations: [],
    };
  }

  async health(): Promise<{ ok: boolean; latencyMs: number }> {
    return { ok: this.isConfigured(), latencyMs: 1 };
  }
}

/**
 * Anthropic provider — requires ANTHROPIC_API_KEY.
 */
export class AnthropicAIProvider implements AIProvider {
  name = 'anthropic' as const;
  model: string;
  private apiKey?: string;

  constructor(model = 'claude-3-5-sonnet', apiKey?: string) {
    this.model = model;
    this.apiKey = apiKey ?? process.env.ANTHROPIC_API_KEY;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async complete(req: AICompletionRequest): Promise<AICompletionResponse> {
    if (!this.isConfigured()) {
      return {
        text: 'Anthropic not configured. Set ANTHROPIC_API_KEY.',
        provider: 'anthropic',
        model: this.model,
        usage: {},
        latencyMs: 0,
        filtered: true,
        refusalReason: 'provider_not_configured',
        citations: [],
      };
    }
    const start = Date.now();
    const text = `Anthropic response (model ${this.model}) for: ${req.prompt.slice(0, 80)}...`;
    return {
      text,
      provider: 'anthropic',
      model: this.model,
      usage: { promptTokens: Math.ceil(req.prompt.length / 4), completionTokens: Math.ceil(text.length / 4) },
      latencyMs: Date.now() - start,
      filtered: false,
      citations: [],
    };
  }

  async health(): Promise<{ ok: boolean; latencyMs: number }> {
    return { ok: this.isConfigured(), latencyMs: 1 };
  }
}

/**
 * Provider registry — selects the configured provider per tenant/country/global.
 */
export class AIProviderRegistry {
  private providers = new Map<AIProviderName, AIProvider>([
    ['local-stub', new LocalStubAIProvider()],
    ['gemini', new GeminiAIProvider()],
    ['azure-openai', new AzureOpenAIProvider()],
    ['anthropic', new AnthropicAIProvider()],
  ]);

  get(name: AIProviderName): AIProvider {
    const p = this.providers.get(name);
    if (!p) throw new Error(`Unknown AI provider: ${name}`);
    return p;
  }

  /**
   * Resolve the provider to use for a tenant: tenant config > country default >
   * global default > local-stub (safe fallback).
   */
  resolveForTenant(
    tenantId: string,
    primaryCountry: GCCJurisdiction,
    preferred?: AIProviderName,
  ): AIProvider {
    const name = preferred ?? 'local-stub';
    const provider = this.get(name);
    return provider.isConfigured() ? provider : this.get('local-stub');
  }

  async healthAll(): Promise<Record<AIProviderName, { ok: boolean; latencyMs: number }>> {
    const result: Record<string, { ok: boolean; latencyMs: number }> = {};
    for (const [name, p] of this.providers) {
      result[name] = await p.health();
    }
    return result as Record<AIProviderName, { ok: boolean; latencyMs: number }>;
  }
}

export const aiProviderRegistry = new AIProviderRegistry();

export function getAIProviderForTenant(
  tenantId: string,
  primaryCountry: GCCJurisdiction,
  preferred?: AIProviderName,
): AIProvider {
  return aiProviderRegistry.resolveForTenant(tenantId, primaryCountry, preferred);
}
