import {
  IPluginSandboxContract,
  PluginCapabilityPermission,
  PluginSandboxExecutionContext,
} from '../../../domain-contracts/src';

/**
 * Sandboxed plugin execution wrapper enforcing AR-3:
 * - Zero direct database access (directDatabaseAccess must be false)
 * - Capability allowlist check before invoking plugin handler
 * - Tenant & correlation context required on every invocation
 */
export class PluginSandboxExecutor implements IPluginSandboxContract {
  constructor(
    public readonly pluginId: string,
    public readonly manifestVersion: string,
    private readonly handler: (
      capability: PluginCapabilityPermission,
      payload: unknown
    ) => Promise<unknown>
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

    const data = (await this.handler(capability, payload)) as TOutput;
    return { ok: true, data };
  }
}
