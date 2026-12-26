import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, paths } from './config';
import { loadState, transition, type TransitionInput } from './engine';
import type { Task } from './types';

/**
 * Runtime adapter interface.
 *
 * The orchestration contract (YAML configs + engine) is framework-independent.
 * An adapter is the only place that knows how to talk to a concrete agent
 * runtime: it receives a task, executes it, and reports evidence back through
 * the engine. Swapping the implementation changes no orchestration rule.
 */
export interface AgentAdapter {
  readonly name: string;
  /** Execute one task and return its evidence. */
  run(task: Task, env: AdapterEnv): Promise<AdapterResult>;
}

export interface AdapterEnv {
  orchestratorRoot: string;
  evidenceDirectory: string;
  repositoryRoot: string;
  /** Safety envelope from programme.yaml; adapters must refuse actions this forbids. */
  safety: Record<string, boolean>;
}

export interface AdapterResult {
  status: 'PASS' | 'FAIL' | 'BLOCKED' | 'CONDITIONAL' | 'NOT_VERIFIED';
  reason: string;
  changed_files?: string[];
  test_output?: string;
  evidence?: Array<{ criterion_id: string; satisfied: boolean; artifact: string | null; note?: string | null }>;
  reproducible_commands_list?: string[];
  test_summary?: { passed: number; failed: number; skipped: number } | null;
  limitations?: string[];
}

export class AdapterRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdapterRefusal';
  }
}

/**
 * The default adapter refuses every task.
 *
 * This is deliberate: the engine must never accept evidence that did not come
 * from an actual execution, and a mock that reported PASS by default would let
 * the programme close on fiction. A real adapter is supplied through
 * ORCHESTRATOR_ADAPTER or by passing startProgramme({ adapter }).
 */
export class NoopAdapter implements AgentAdapter {
  readonly name = 'noop';
  async run(_task: Task, _env: AdapterEnv): Promise<AdapterResult> {
    throw new AdapterRefusal('No agent adapter is configured. Supply one via ORCHESTRATOR_ADAPTER or startProgramme({ adapter }).');
  }
}

export interface StartOptions {
  adapter: AgentAdapter;
  maxParallel?: number;
}

export interface StartReport {
  adapter: string;
  max_parallel_agents: number;
  safety: Record<string, boolean>;
  counts: Record<string, number>;
}

const TERMINAL = new Set(['PASS', 'FAIL', 'BLOCKED']);

/**
 * Execute ready tasks with bounded concurrency, respecting dependencies and
 * the integration authority for shared writes. Every state change goes through
 * the engine, so PASS still requires a distinct reviewer and complete evidence.
 */
export async function startProgramme(options: StartOptions, maxRounds = 1000): Promise<StartReport> {
  const { programme } = loadConfig();
  const safety = programme.programme.safety ?? {};
  const maxParallel = Math.min(options.maxParallel ?? programme.programme.orchestration.max_parallel_agents, programme.programme.orchestration.max_parallel_agents);
  const adapter = options.adapter;

  const snapshot = () => loadState();

  for (let round = 0; round < maxRounds; round += 1) {
    const state = snapshot();
    const ready = Object.values(state.tasks)
      .filter((t) => t.status === 'READY' || t.status === 'NOT_STARTED')
      .filter((t) => t.dependencies.every((d) => state.tasks[d]?.status === 'PASS'))
      .sort((a, b) => a.priority.localeCompare(b.priority) || a.task_id.localeCompare(b.task_id));

    if (ready.length === 0) break;

    const batch = ready.slice(0, maxParallel);

    const outcomes = await Promise.all(batch.map(async (task) => {
      const env: AdapterEnv = {
        orchestratorRoot: paths.orchestratorRoot,
        evidenceDirectory: task.evidence_directory,
        repositoryRoot: paths.repoRoot,
        safety,
      };

      let result: AdapterResult;
      try {
        result = await adapter.run(task, env);
      } catch (err) {
        transition({ task_id: task.task_id, to: 'BLOCKED', actor: 'engine', reason: `Adapter execution refused: ${(err as Error).message}` });
        return 'blocked' as const;
      }

      // Safety envelope: never ask for an action the programme forbids.
      const forbidden: Array<[keyof typeof safety, string]> = [
        ['allow_production_deployment', 'production deployment'],
        ['allow_destructive_migrations', 'destructive migration'],
        ['allow_real_customer_data', 'real customer data'],
      ];
      for (const [key, label] of forbidden) {
        if (safety[key] === false && result.reason.toLowerCase().includes(label)) {
          transition({ task_id: task.task_id, to: 'BLOCKED', actor: 'engine', reason: `Blocked by safety envelope: ${label} is forbidden` });
          return 'blocked' as const;
        }
      }

      if (result.status !== 'PASS') {
        transition({ task_id: task.task_id, to: result.status, actor: 'adapter', reason: result.reason });
        return 'non-pass' as const;
      }

      // PASS is never granted by the adapter directly. Evidence is recorded,
      // then the independent reviewer decides.
      transition({ task_id: task.task_id, to: 'IN_PROGRESS', actor: 'adapter', reason: result.reason });
      transition({
        task_id: task.task_id,
        to: 'REVIEW',
        actor: 'adapter',
        reason: 'Implementation and test evidence recorded',
        result: {
          implementation_evidence: Boolean(result.changed_files?.length),
          test_execution_evidence: Boolean(result.test_summary),
          acceptance_criteria_satisfied: result.evidence?.every((e) => e.satisfied) ?? false,
          independent_review: false,
          reproducible_commands: Boolean(result.reproducible_commands_list?.length),
          test_summary: result.test_summary ?? null,
          criteria: result.evidence ?? [],
          reviewer: null,
          reproducible_commands_list: result.reproducible_commands_list ?? [],
          limitations: result.limitations ?? [],
          determined_at: new Date().toISOString(),
        },
      });
      return 'reviewed' as const;
    }));

    if (outcomes.every((o) => o === 'reviewed' || o === 'blocked')) {
      // Everything either needs review or is blocked; do not spin.
      break;
    }
  }

  const final = snapshot();
  const counts: Record<string, number> = {};
  for (const task of Object.values(final.tasks)) counts[task.status] = (counts[task.status] ?? 0) + 1;

  return { adapter: adapter.name, max_parallel_agents: maxParallel, safety, counts };
}

export function writeEvidenceDirectory(taskId: string, files: Record<string, string>): string {
  const dir = path.join(paths.evidenceDirectory, taskId);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content, 'utf8');
  }
  return dir;
}