import {
  IPluginSandboxContract,
  PluginCapabilityPermission,
  PluginSandboxExecutionContext,
} from '../../../domain-contracts/src';

const DEFAULT_SANDBOX_TIMEOUT_MS = 15_000;

/**
 * Sandboxed plugin execution wrapper enforcing AR-3:
 * - Zero direct database access (directDatabaseAccess must be false)
 * - Capability allowlist check before invoking plugin handler
 * - Tenant & correlation context required on every invocation
 * - Execution timeout and error containment so faulty handlers never crash the host
 */
export class PluginSandboxExecutor implements IPluginSandboxContract {
  constructor(
    public readonly pluginId: string,
    public readonly manifestVersion: string,
    private readonly handler: (
      capability: PluginCapabilityPermission,
      payload: unknown
    ) => Promise<unknown>,
    private readonly timeoutMs: number = DEFAULT_SANDBOX_TIMEOUT_MS
  ) {}

  public async executeInSandbox<TInput, TOutput>(
    ctx: PluginSandboxExecutionContext,
    capability: PluginCapabilityPermission,
    payload: TInput
  ): Promise<{ ok: boolean; data?: TOutput; error?: string }> {
    if (!ctx.tenantId || !ctx.correlationId) {
      return { ok: false, error: 'TENANT_AND_CORRELATION_CONTEXT_REQUIRED' };
    }
    if ((ctx as { directDatabaseAccess: boolean }).directDatabaseAccess !== false) {
      return { ok: false, error: 'AR3_DIRECT_DB_ACCESS_FORBIDDEN' };
    }
    if (!ctx.grantedCapabilities.includes(capability)) {
      return { ok: false, error: `CAPABILITY_NOT_GRANTED: ${capability}` };
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const data = (await Promise.race([
        this.handler(capability, payload),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`PLUGIN_SANDBOX_TIMEOUT: exceeded ${this.timeoutMs}ms`)),
            this.timeoutMs
          );
        }),
      ])) as TOutput;
      return { ok: true, data };
    } catch (err: any) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err?.message || 'PLUGIN_SANDBOX_EXECUTION_ERROR'),
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
