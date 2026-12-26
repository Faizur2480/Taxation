/**
 * Core domain types for the orchestration system.
 *
 * The status vocabulary is fixed by programme.yaml. Anything not in that list
 * is rejected at configuration load time, so no caller can invent a status.
 */

export type StageId = 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6' | 'S7';

export type Priority = 'P0' | 'P1' | 'P2' | 'P3' | 'P4' | 'P5';

export type TaskStatus =
  | 'NOT_STARTED'
  | 'READY'
  | 'IN_PROGRESS'
  | 'REVIEW'
  | 'PASS'
  | 'FAIL'
  | 'BLOCKED'
  | 'CONDITIONAL'
  | 'NOT_VERIFIED';

export type GateStatus = 'PASS' | 'FAIL' | 'BLOCKED' | 'CONDITIONAL' | 'NOT_VERIFIED';

/** The only statuses that may be recorded as a completed task. */
export const CLOSED_STATUSES: readonly TaskStatus[] = ['PASS'];

export const ALL_STATUSES: readonly TaskStatus[] = [
  'NOT_STARTED',
  'READY',
  'IN_PROGRESS',
  'REVIEW',
  'PASS',
  'FAIL',
  'BLOCKED',
  'CONDITIONAL',
  'NOT_VERIFIED',
];

export interface Stage {
  id: StageId;
  name: string;
  depends_on: StageId[];
  exit_criteria: string[];
  countries?: string[];
}

export interface WorkPackage {
  id: string;
  work: string;
  lead: string;
  independent_reviewer: string;
  priority: Priority;
}

export interface Agent {
  id: string;
  name: string;
  type: string;
  stages?: StageId[];
  owns?: string[];
  can_assign_tasks?: boolean;
  can_merge?: boolean;
  can_implement?: boolean;
  can_change_acceptance_criteria?: boolean;
  can_approve_own_work?: boolean;
  can_reject_evidence?: boolean;
}

export interface ProgrammeConfig {
  programme: {
    name: string;
    mode: string;
    repository: string;
    orchestration: {
      strategy: string;
      max_parallel_agents: number;
      integration_authority: string;
      independent_auditor: string;
      persistent_state: string;
      evidence_directory: string;
      require_task_assignment: boolean;
      require_test_evidence: boolean;
      require_independent_review: boolean;
    };
    safety: Record<string, boolean>;
    statuses: string[];
    pass_requirements: Record<string, boolean>;
    stages: Stage[];
    final_release: {
      require_all_applicable_stage_gates: boolean;
      require_external_evidence: boolean;
      allow_conditional_commercial_signoff: boolean;
      require_auditor_approval: boolean;
    };
  };
  dependency_notes: Array<{
    id: string;
    scope: StageId[];
    rule: string;
    detail: string;
    enforced_by: string;
  }>;
  work_packages: WorkPackage[];
}

export interface PoliciesConfig {
  policies: Record<string, { description: string; enforcement: string }>;
  required_evidence_types: string[];
  closed_statuses: string[];
}

export interface AgentsConfig {
  agents: Record<string, Agent>;
  prohibited_implementer_roles: string[];
}

export interface AcceptanceCriterion {
  id: string;
  description: string;
  required: boolean;
}

export interface Task {
  task_id: string;
  stage: StageId;
  work_package: string;
  title: string;
  assigned_agent: string;
  reviewer: string;
  priority: Priority;
  status: TaskStatus;
  dependencies: string[];
  acceptance_criteria: AcceptanceCriterion[];
  file_scope: string[];
  implementation_required: boolean;
  test_required: boolean;
  independent_review_required: boolean;
  evidence_required: string[];
  evidence_directory: string;
  result: TaskResult | null;
  created_at: string;
  updated_at: string;
}

export interface CriterionEvidence {
  criterion_id: string;
  satisfied: boolean;
  artifact: string | null;
  note: string | null;
}

export interface TaskResult {
  implementation_evidence: boolean;
  test_execution_evidence: boolean;
  acceptance_criteria_satisfied: boolean;
  independent_review: boolean;
  reproducible_commands: boolean;
  test_summary: { passed: number; failed: number; skipped: number } | null;
  criteria: CriterionEvidence[];
  reviewer: string | null;
  reproducible_commands_list: string[];
  limitations: string[];
  determined_at: string;
}

export interface GateFinding {
  stage: StageId;
  gate: GateStatus;
  criteria_total: number;
  criteria_met: number;
  unmet_criteria: string[];
  blocking_tasks: string[];
  reason: string;
}

export interface GateState {
  stages: Record<StageId, GateFinding>;
  final_release: GateFinding | null;
  updated_at: string;
}

export interface TaskEvent {
  at: string;
  task_id: string;
  from: TaskStatus | null;
  to: TaskStatus;
  actor: string;
  reason: string;
}

export interface OrchestratorState {
  version: number;
  tasks: Record<string, Task>;
  events: TaskEvent[];
  gates: GateState;
  updated_at: string;
}