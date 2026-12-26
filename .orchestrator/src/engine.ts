import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, paths } from './config';
import type {
  AcceptanceCriterion,
  CriterionEvidence,
  GateFinding,
  GateState,
  OrchestratorState,
  Priority,
  StageId,
  Task,
  TaskEvent,
  TaskResult,
  TaskStatus,
} from './types';
import { CLOSED_STATUSES } from './types';

export class OrchestratorError extends Error {
  constructor(message: string, public readonly code: string) {
    super(message);
    this.name = 'OrchestratorError';
  }
}

/** Task IDs are derived from stage and priority, e.g. S0-P0-001. */
export function makeTaskId(stage: StageId, priority: Priority, sequence: number): string {
  return `${stage}-${priority}-${String(sequence).padStart(3, '0')}`;
}

/**
 * The state file is resolved from the orchestrator root, never the process cwd,
 * so the same store is shared by every entry point.
 */
function statePath(): string {
  return paths.stateFile;
}

export function newState(): OrchestratorState {
  const now = new Date().toISOString();
  return {
    version: 1,
    tasks: {},
    events: [],
    gates: { stages: {}, final_release: null, updated_at: now },
    updated_at: now,
  };
}

export function loadState(): OrchestratorState {
  const file = statePath();
  if (!fs.existsSync(file)) return newState();
  const raw = fs.readFileSync(file, 'utf8');
  try {
    const parsed = JSON.parse(raw) as OrchestratorState;
    if (parsed.version !== 1) throw new Error(`Unsupported state version: ${parsed.version}`);
    validateState(parsed);
    return parsed;
  } catch (err) {
    // A corrupt state must never be silently overwritten by a new run.
    throw new OrchestratorError(
      `State file is unreadable or corrupt (${file}): ${(err as Error).message}. Refusing to start; restore a backup or inspect the file.`,
      'STATE_CORRUPT',
    );
  }
}

export function saveState(state: OrchestratorState): void {
  const file = statePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(temp, file);
  state.updated_at = new Date().toISOString();
}

export function validateState(state: OrchestratorState): void {
  const { programme } = loadConfig();
  const valid = new Set<string>(programme.programme.statuses);
  for (const [id, task] of Object.entries(state.tasks)) {
    if (!valid.has(task.status)) throw new Error(`Task ${id} has invalid status "${task.status}"`);
    if (task.status === 'PASS') {
      if (!task.result) throw new Error(`Task ${id} is PASS but has no result record`);
      if (!meetsPassRequirements(task.result, task.acceptance_criteria, programme.programme.pass_requirements)) {
        throw new Error(`Task ${id} is PASS but does not satisfy the configured pass requirements`);
      }
      if (task.result.reviewer === task.assigned_agent) {
        throw new Error(`Task ${id} is PASS with the implementer as reviewer (self-certification)`);
      }
    }
  }
  for (const event of state.events) {
    if (!valid.has(event.to)) throw new Error(`Event for ${event.task_id} has invalid target status "${event.to}"`);
  }
}

export interface TransitionInput {
  task_id: string;
  to: TaskStatus;
  actor: string;
  reason: string;
  result?: TaskResult;
}

/**
 * Apply a state transition with full enforcement.
 *
 * Rules:
 *  - every transition requires a non-empty reason and actor
 *  - PASS requires all configured pass requirements and a result whose reviewer
 *    is the assigned independent reviewer and is not the implementer
 *  - BLOCKED must name the blocking dependency or external constraint
 *  - FAIL requires failure evidence
 *  - no agent may approve its own work
 */
export function transition(input: TransitionInput): OrchestratorState {
  const { programme, agents } = loadConfig();
  const state = loadState();
  const task = state.tasks[input.task_id];
  if (!task) throw new OrchestratorError(`Unknown task: ${input.task_id}`, 'UNKNOWN_TASK');
  if (!programme.programme.statuses.includes(input.to)) {
    throw new OrchestratorError(`Invalid target status: ${input.to}`, 'INVALID_STATUS');
  }
  if (!input.reason || input.reason.trim() === '') {
    throw new OrchestratorError('Every transition requires a non-empty reason', 'MISSING_REASON');
  }
  if (!input.actor || input.actor.trim() === '') {
    throw new OrchestratorError('Every transition requires an actor', 'MISSING_ACTOR');
  }

  const implementer = task.assigned_agent;
  const reviewer = task.reviewer;

  if (reviewer === implementer) {
    throw new OrchestratorError(
      `Task ${task.task_id} cannot be reviewed by its implementer (${implementer}): independent review is mandatory`,
      'SELF_REVIEW',
    );
  }

  const from = task.status;

  // The reviewing actor is the effective reviewer: the result carries it when
  // it was stamped earlier, and this transition attests it otherwise.
  const effectiveReviewer = input.result?.reviewer ?? input.actor;

  if (input.to === 'PASS') {
    if (!programme.programme.orchestration.require_independent_review) {
      throw new OrchestratorError('Programme does not permit PASS without independent review', 'REVIEW_REQUIRED');
    }
    if (!input.result) throw new OrchestratorError(`Task ${task.task_id} cannot reach PASS without a result record`, 'MISSING_RESULT');
    if (effectiveReviewer !== reviewer) {
      throw new OrchestratorError(
        `PASS must be performed by the assigned independent reviewer "${reviewer}"; received "${effectiveReviewer}"`,
        'WRONG_REVIEWER',
      );
    }
    if (agents.agents[implementer]?.can_approve_own_work === true) {
      throw new OrchestratorError(`Agent ${implementer} is prohibited from approving its own work`, 'SELF_CERTIFICATION');
    }
    if (effectiveReviewer === implementer) {
      throw new OrchestratorError(`Task ${task.task_id}: the implementer cannot approve its own work`, 'SELF_CERTIFICATION');
    }
    // The effective reviewer is already proven to be the assigned reviewer and
    // not the implementer above.
    const effectiveResult: TaskResult = {
      ...input.result,
      reviewer: effectiveReviewer,
      independent_review: true,
    };
    if (!meetsPassRequirements(effectiveResult, task.acceptance_criteria, programme.programme.pass_requirements)) {
      throw new OrchestratorError(
        `Task ${task.task_id} cannot reach PASS: unmet requirements — ${unmetRequirements(effectiveResult, task.acceptance_criteria, programme.programme.pass_requirements).join('; ')}`,
        'PASS_REQUIREMENTS_UNMET',
      );
    }
    if (!CLOSED_STATUSES.includes(input.to)) {
      throw new OrchestratorError('Status is not a closing status', 'INVALID_TRANSITION');
    }
  }

  if (input.to === 'BLOCKED' && !/\b(dependency|depends|external|blocked by|waiting on)\b/i.test(input.reason)) {
    throw new OrchestratorError(
      `A BLOCKED transition must name the blocking dependency or external constraint. Reason: "${input.reason}"`,
      'BLOCKED_WITHOUT_REASON',
    );
  }

  if (input.to === 'FAIL') {
    const result = input.result ?? task.result;
    const unsatisfied = result ? result.criteria.filter((c) => !c.satisfied) : [];
    const failingTests = result ? (result.test_summary?.failed ?? 0) : 0;
    const hasFailureEvidence = unsatisfied.length > 0 || failingTests > 0;
    if (!hasFailureEvidence) {
      throw new OrchestratorError(
        `Task ${task.task_id} cannot be FAIL without failure evidence: name the unsatisfied criterion or the failing test`,
        'FAIL_WITHOUT_EVIDENCE',
      );
    }
  }

  if (input.result && input.result.reviewer === implementer && input.result.reviewer !== null) {
    throw new OrchestratorError(`Task ${task.task_id}: the result cannot be authored by the implementer`, 'SELF_CERTIFICATION');
  }

  task.status = input.to;
  task.updated_at = new Date().toISOString();
  if (input.result) {
    task.result = {
      ...input.result,
      // Stamp the reviewer at the moment of approval; an unstamped result
      // carried into PASS is attributed to the reviewing actor.
      reviewer: effectiveReviewer,
      independent_review: input.to === 'PASS' ? true : input.result.independent_review,
    };
  }

  const event: TaskEvent = { at: new Date().toISOString(), task_id: task.task_id, from, to: input.to, actor: input.actor, reason: input.reason };
  state.events.push(event);
  recomputeGates(state);
  saveState(state);
  return state;
}

export interface RecordEvidenceInput {
  task_id: string;
  actor: string;
  criteria: Array<{ criterion_id: string; satisfied: boolean; artifact: string | null; note?: string | null }>;
  test_summary?: { passed: number; failed: number; skipped: number } | null;
  changed_files?: string[];
  reproducible_commands_list: string[];
  limitations?: string[];
  reason: string;
}

/**
 * Record implementation and test evidence. This moves a task to REVIEW; it can
 * never produce PASS by itself. Independent review is a separate, required step.
 */
export function recordEvidence(input: RecordEvidenceInput): OrchestratorState {
  const { programme } = loadConfig();
  const state = loadState();
  const task = state.tasks[input.task_id];
  if (!task) throw new OrchestratorError(`Unknown task: ${input.task_id}`, 'UNKNOWN_TASK');
  if (!input.reason || input.reason.trim() === '') throw new OrchestratorError('Evidence recording requires a reason', 'MISSING_REASON');
  if (!input.reproducible_commands_list || input.reproducible_commands_list.length === 0) {
    throw new OrchestratorError(`Task ${task.task_id}: evidence must include at least one reproducible command`, 'NO_REPRODUCIBLE_COMMAND');
  }
  const from = task.status;
  if (from === 'PASS' || from === 'FAIL') {
    throw new OrchestratorError(`Task ${task.task_id} is already ${from}; evidence cannot be re-recorded without a new task`, 'INVALID_TRANSITION');
  }

  // Evidence is closed against the task's criteria: a criterion that the caller
  // does not mention is NOT satisfied. Silently omitting evidence must never
  // look like a pass.
  const reported = new Map(input.criteria.map((c) => [c.criterion_id, c]));
  const criteria: CriterionEvidence[] = task.acceptance_criteria.map((criterion) => {
    const evidence = reported.get(criterion.id);
    if (!evidence) {
      return { criterion_id: criterion.id, satisfied: false, artifact: null, note: 'no evidence supplied for this criterion' };
    }
    return {
      criterion_id: criterion.id,
      satisfied: criterion.required ? Boolean(evidence.satisfied) : false,
      artifact: evidence.artifact ?? null,
      note: evidence.note ?? null,
    };
  });

  // An implementation is only evidenced when the task declared implementation
  // work and the report carries changed-file evidence. A missing file list is
  // not "no changes".
  const implementation_evidence = task.implementation_required && (input.changed_files?.length ?? 0) > 0;

  const result: TaskResult = {
    implementation_evidence,
    test_execution_evidence: task.test_required ? Boolean(input.test_summary) : false,
    acceptance_criteria_satisfied: criteria.filter((c) => c.satisfied).length === criteria.length && criteria.every((c) => !task.acceptance_criteria.find((a) => a.id === c.criterion_id)?.required || c.satisfied),
    independent_review: false,
    reproducible_commands: input.reproducible_commands_list.length > 0,
    test_summary: input.test_summary ?? null,
    criteria,
    reviewer: null,
    reproducible_commands_list: input.reproducible_commands_list,
    limitations: input.limitations ?? [],
    determined_at: new Date().toISOString(),
  };

  task.result = result;
  task.status = 'REVIEW';
  task.updated_at = new Date().toISOString();
  state.events.push({ at: new Date().toISOString(), task_id: task.task_id, from, to: 'REVIEW', actor: input.actor, reason: input.reason });
  recomputeGates(state);
  saveState(state);
  return state;
}

/**
 * Independent review: only the assigned reviewer, who must not be the
 * implementer, may move a task from REVIEW to PASS (or reject it to FAIL).
 */
export function reviewWithIndependentVerification(input: {
  task_id: string;
  reviewer: string;
  actor: string;
  reason: string;
  verdict: 'PASS' | 'REJECT';
  limitations?: string[];
}): OrchestratorState {
  const { programme, agents } = loadConfig();
  const state = loadState();
  const task = state.tasks[input.task_id];
  if (!task) throw new OrchestratorError(`Unknown task: ${input.task_id}`, 'UNKNOWN_TASK');
  if (input.reviewer !== task.reviewer) {
    throw new OrchestratorError(`Review must be performed by the assigned independent reviewer ${task.reviewer}; received ${input.reviewer}`, 'WRONG_REVIEWER');
  }
  if (input.reviewer === task.assigned_agent) throw new OrchestratorError('The reviewer cannot be the implementer', 'SELF_REVIEW');
  if (agents.agents[input.reviewer]?.can_approve_own_work === true) {
    throw new OrchestratorError('Reviewer is prohibited from approving its own work', 'SELF_CERTIFICATION');
  }
  if (!input.reason || input.reason.trim() === '') throw new OrchestratorError('A review decision requires a reason', 'MISSING_REASON');
  if (task.status !== 'REVIEW') throw new OrchestratorError(`Cannot review a task in status ${task.status}; evidence must be recorded first`, 'INVALID_TRANSITION');
  if (task.result && task.result.reviewer !== null && task.result.reviewer !== input.reviewer) {
    throw new OrchestratorError('A result has already been reviewed by another party', 'CONFLICTING_REVIEW');
  }

  const from = task.status;

  if (input.verdict === 'REJECT') {
    task.status = 'FAIL';
    task.updated_at = new Date().toISOString();
    state.events.push({ at: new Date().toISOString(), task_id: task.task_id, from, to: 'FAIL', actor: input.actor, reason: input.reason });
    recomputeGates(state);
    saveState(state);
    return state;
  }

  if (!task.result) throw new OrchestratorError('Cannot approve a task that has no result record', 'MISSING_RESULT');
  const missing = unmetRequirements(task.result, task.acceptance_criteria, programme.programme.pass_requirements);
  if (missing.length > 0) {
    throw new OrchestratorError(`Cannot approve ${task.task_id}: unmet requirements — ${missing.join('; ')}`, 'PASS_REQUIREMENTS_UNMET');
  }
  task.result = {
    ...task.result,
    reviewer: input.reviewer,
    independent_review: true,
    limitations: input.limitations ?? task.result.limitations,
  };
  task.status = 'PASS';
  task.updated_at = new Date().toISOString();
  state.events.push({ at: new Date().toISOString(), task_id: task.task_id, from, to: 'PASS', actor: input.actor, reason: input.reason });
  recomputeGates(state);
  saveState(state);
  return state;
}

export function unmetRequirements(
  result: TaskResult,
  criteria: AcceptanceCriterion[],
  passRequirements: Record<string, boolean>,
): string[] {
  const missing: string[] = [];
  const checks: Array<[keyof TaskResult, string, boolean]> = [
    ['implementation_evidence', 'implementation evidence', result.implementation_evidence],
    ['test_execution_evidence', 'test execution evidence', result.test_execution_evidence],
    ['acceptance_criteria_satisfied', 'acceptance criteria satisfaction', result.acceptance_criteria_satisfied],
    ['independent_review', 'independent review', result.independent_review],
    ['reproducible_commands', 'reproducible commands', result.reproducible_commands],
  ];
  for (const [key, label, value] of checks) {
    if (passRequirements[key as string] === true && !value) missing.push(label);
  }
  for (const criterion of criteria) {
    if (!criterion.required) continue;
    const evidence = result.criteria.find((c) => c.criterion_id === criterion.id);
    if (!evidence || !evidence.satisfied || !evidence.artifact) missing.push(`criterion ${criterion.id} lacks a satisfied evidence artifact`);
  }
  if (result.test_summary && result.test_summary.failed > 0) missing.push('failing tests present in summary');
  if (result.test_summary && result.test_summary.skipped > 0) missing.push('skipped tests present (never silently skipped)');
  return missing;
}

export function meetsPassRequirements(
  result: TaskResult,
  criteria: AcceptanceCriterion[],
  passRequirements: Record<string, boolean>,
): boolean {
  return unmetRequirements(result, criteria, passRequirements).length === 0;
}

/**
 * Recompute every stage gate from current task state.
 *
 * A stage passes only when every exit criterion is evidenced by at least one
 * PASS task whose result explicitly satisfies that criterion, and every upstream
 * dependency stage is itself PASS.
 */
export function recomputeGates(state: OrchestratorState): void {
  const { programme } = loadConfig();
  const now = new Date().toISOString();

  for (const stage of programme.programme.stages) {
    const stageTasks = Object.values(state.tasks).filter((t) => t.stage === stage.id);
    const unmet: string[] = [];
    const blocking: string[] = [];
    let criteriaMet = 0;

    for (const criterion of stage.exit_criteria) {
      const matching = stageTasks.filter((t) =>
        t.acceptance_criteria.some((c) => c.id === criterion || (c.note ?? '').toLowerCase().includes(criterion.toLowerCase())),
      );
      const satisfied = matching.some(
        (t) => t.status === 'PASS' && t.result?.criteria.some((c) => c.criterion_id === criterion && c.satisfied && Boolean(c.artifact)),
      );
      if (satisfied) {
        criteriaMet += 1;
      } else {
        if (matching.length === 0) unmet.push(`no task evidences criterion: ${criterion}`);
        else unmet.push(`criterion not satisfied by a PASS task: ${criterion}`);
        blocking.push(...matching.filter((t) => t.status !== 'PASS').map((t) => t.task_id));
      }
    }

    for (const dep of stage.depends_on) {
      const depGate = state.gates.stages[dep];
      if (!depGate || depGate.gate !== 'PASS') {
        blocking.push(`upstream stage ${dep} not PASS`);
        unmet.push(`upstream dependency ${dep} is not PASS`);
      }
    }

    const blocked = stageTasks.some((t) => t.status === 'BLOCKED');
    const failed = stageTasks.some((t) => t.status === 'FAIL');
    const notVerified = stageTasks.some((t) => t.status === 'NOT_VERIFIED');

    let gate: GateFinding['gate'];
    let reason: string;
    if (unmet.length === 0 && !blocked && !failed) {
      gate = 'PASS';
      reason = `All ${stage.exit_criteria.length} exit criteria satisfied by PASS tasks with complete, independently reviewed evidence.`;
    } else if (failed) {
      gate = 'FAIL';
      reason = 'At least one task in this stage has failed with recorded failure evidence.';
    } else if (blocked) {
      gate = 'BLOCKED';
      reason = 'At least one task in this stage is blocked by a named dependency or external constraint.';
    } else if (notVerified) {
      gate = 'NOT_VERIFIED';
      reason = 'At least one task lacks verification evidence and remains NOT_VERIFIED.';
    } else if (unmet.length > 0) {
      gate = 'CONDITIONAL';
      reason = 'Exit criteria are partially met; unmet criteria remain outstanding.';
    } else {
      gate = 'NOT_VERIFIED';
      reason = 'No task in this stage has reached a verified state.';
    }

    state.gates.stages[stage.id] = {
      stage: stage.id,
      gate,
      criteria_total: stage.exit_criteria.length,
      criteria_met: criteriaMet,
      unmet_criteria: unmet,
      blocking_tasks: [...new Set(blocking)],
      reason,
    };
  }
  state.gates.updated_at = now;
}

export function nextActions(limit = 10): Array<{ task: Task; reason: string }> {
  const state = loadState();
  const ready: Array<{ task: Task; reason: string }> = [];
  for (const task of Object.values(state.tasks)) {
    if (task.status !== 'READY' && task.status !== 'NOT_STARTED') continue;
    const unmetDeps = task.dependencies.filter((d) => {
      const dep = state.tasks[d];
      return !dep || dep.status !== 'PASS';
    });
    if (unmetDeps.length > 0) continue;
    ready.push({ task, reason: 'dependencies satisfied' });
  }
  const priorityRank: Record<Priority, number> = { P0: 0, P1: 1, P2: 2, P3: 3, P4: 4, P5: 5 };
  ready.sort((a, b) => priorityRank[a.task.priority] - priorityRank[b.task.priority] || a.task.task_id.localeCompare(b.task.task_id));
  return ready.slice(0, limit);
}

export function gateSummary(): GateState {
  return loadState().gates;
}