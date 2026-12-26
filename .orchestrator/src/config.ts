import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseYamlStrict } from './yaml';
import type { AgentsConfig, ProgrammeConfig, PoliciesConfig, StageId } from './types';

// Resolve from the module location, not the process cwd, so the orchestrator works
// when invoked from any directory (including CI and scheduled runners).
const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
const ORCH_ROOT = path.resolve(SRC_DIR, '..');
const REPO_ROOT = path.resolve(ORCH_ROOT, '..');

function configPath(relative: string): string {
  return path.join(ORCH_ROOT, relative);
}

function readYaml(relative: string): string {
  const absolute = configPath(relative);
  if (!fs.existsSync(absolute)) {
    throw new Error(`Configuration file not found: ${relative}`);
  }
  return fs.readFileSync(absolute, 'utf8');
}

export const paths = {
  repoRoot: REPO_ROOT,
  orchestratorRoot: ORCH_ROOT,
  stateFile: path.join(ORCH_ROOT, 'state', 'tasks.json'),
  evidenceDirectory: path.join(ORCH_ROOT, 'evidence'),
  logsDirectory: path.join(ORCH_ROOT, 'logs'),
  reportsDirectory: path.join(ORCH_ROOT, 'reports'),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${label} must be a mapping`);
  return value;
}

function requireArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be a sequence`);
  return value;
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new Error(`${label} must be a string`);
  return value;
}

function requireBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${label} must be true/false`);
  return value;
}

function requireNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${label} must be a number`);
  return value;
}

function parseStages(value: unknown): StageId[] {
  const list = requireArray(value, 'stages');
  const valid: StageId[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const stage = requireString(item, 'stage id');
    if (!/^S[0-7]$/.test(stage)) throw new Error(`Invalid stage id: ${stage}`);
    if (seen.has(stage)) throw new Error(`Duplicate stage id: ${stage}`);
    seen.add(stage);
    valid.push(stage as StageId);
  }
  return valid;
}

function parseStage(value: unknown, index: number): ProgrammeConfig['stages'][number] {
  const record = requireRecord(value, `stages[${index}]`);
  const id = requireString(record.id, `stages[${index}].id`) as StageId;
  if (!/^S[0-7]$/.test(id)) throw new Error(`Invalid stage id: ${id}`);
  if (!seenStageIds.has(id)) seenStageIds.add(id); else throw new Error(`Duplicate stage id: ${id}`);
  const name = requireString(record.name, `stages[${index}].name`);
  const dependsOn = requireArray(record.depends_on, `stages[${index}].depends_on`).map((d) => requireString(d, `stages[${index}].depends_on[]`));
  for (const dep of dependsOn) {
    if (!/^S[0-7]$/.test(dep)) throw new Error(`Invalid dependency stage ${dep} in ${id}`);
  }
  const exitCriteria = requireArray(record.exit_criteria, `stages[${index}].exit_criteria`).map((c) => requireString(c, `stages[${index}].exit_criteria[]`));
  if (exitCriteria.length === 0) throw new Error(`Stage ${id} has no exit criteria`);
  const countries = record.countries === undefined ? undefined : requireArray(record.countries, `stages[${index}].countries`).map((c) => requireString(c, `stages[${index}].countries[]`));
  return { id, name, depends_on: dependsOn as StageId[], exit_criteria: exitCriteria, countries };
}

const seenStageIds = new Set<string>();

function parseProgramme(): ProgrammeConfig {
  const parsed = parseYamlStrict(readYaml('config/programme.yaml'), (v) => v, 'programme.yaml');
  const root = requireRecord(parsed, 'programme.yaml root');
  const programme = requireRecord(root.programme, 'programme');
  const orchestration = requireRecord(programme.orchestration, 'programme.orchestration');
  const safety = requireRecord(programme.safety, 'programme.safety');

  const stagesRaw = requireArray(programme.stages, 'programme.stages');
  const stages = stagesRaw.map((s, i) => parseStage(s, i));

  const stageIds = new Set(stages.map((s) => s.id));
  for (const stage of stages) {
    for (const dep of stage.depends_on) {
      if (!stageIds.has(dep)) throw new Error(`Stage ${stage.id} depends on unknown stage ${dep}`);
    }
    if (depCycle(stages)) throw new Error(`Stage graph contains a cycle`);
  }

  const finalRelease = requireRecord(programme.final_release, 'programme.final_release');

  const workPackagesRaw = requireArray(root.work_packages, 'work_packages');
  const workPackages = workPackagesRaw.map((wp, i) => {
    const record = requireRecord(wp, `work_packages[${i}]`);
    return {
      id: requireString(record.id, `work_packages[${i}].id`),
      work: requireString(record.work, `work_packages[${i}].work`),
      lead: requireString(record.lead, `work_packages[${i}].lead`),
      independent_reviewer: requireString(record.independent_reviewer, `work_packages[${i}].independent_reviewer`),
      priority: requireString(record.priority, `work_packages[${i}].priority`) as 'P0' | 'P1' | 'P2' | 'P3' | 'P4' | 'P5',
    };
  });

  const dependencyNotesRaw = root.dependency_notes === undefined ? [] : requireArray(root.dependency_notes, 'dependency_notes');
  const dependencyNotes = dependencyNotesRaw.map((d, i) => {
    const record = requireRecord(d, `dependency_notes[${i}]`);
    return {
      id: requireString(record.id, `dependency_notes[${i}].id`),
      scope: requireArray(record.scope, `dependency_notes[${i}].scope`) as StageId[],
      rule: requireString(record.rule, `dependency_notes[${i}].rule`),
      detail: requireString(record.detail, `dependency_notes[${i}].detail`),
      enforced_by: requireString(record.enforced_by, `dependency_notes[${i}].enforced_by`),
    };
  });

  return {
    programme: {
      name: requireString(programme.name, 'programme.name'),
      mode: requireString(programme.mode, 'programme.mode'),
      repository: requireString(programme.repository, 'programme.repository'),
      orchestration: {
        strategy: requireString(orchestration.strategy, 'orchestration.strategy'),
        max_parallel_agents: requireNumber(orchestration.max_parallel_agents, 'orchestration.max_parallel_agents'),
        integration_authority: requireString(orchestration.integration_authority, 'orchestration.integration_authority'),
        independent_auditor: requireString(orchestration.independent_auditor, 'orchestration.independent_auditor'),
        persistent_state: requireString(orchestration.persistent_state, 'orchestration.persistent_state'),
        evidence_directory: requireString(orchestration.evidence_directory, 'orchestration.evidence_directory'),
        require_task_assignment: requireBoolean(orchestration.require_task_assignment, 'orchestration.require_task_assignment'),
        require_test_evidence: requireBoolean(orchestration.require_test_evidence, 'orchestration.require_test_evidence'),
        require_independent_review: requireBoolean(orchestration.require_independent_review, 'orchestration.require_independent_review'),
      },
      safety: Object.fromEntries(Object.entries(safety).map(([k, v]) => [k, requireBoolean(v, `safety.${k}`)])),
      statuses: requireArray(programme.statuses, 'programme.statuses').map((s) => requireString(s, 'programme.statuses[]')),
      pass_requirements: Object.fromEntries(Object.entries(requireRecord(programme.pass_requirements, 'programme.pass_requirements')).map(([k, v]) => [k, requireBoolean(v, `pass_requirements.${k}`)])),
      stages,
      final_release: {
        require_all_applicable_stage_gates: requireBoolean(finalRelease.require_all_applicable_stage_gates, 'final_release.require_all_applicable_stage_gates'),
        require_external_evidence: requireBoolean(finalRelease.require_external_evidence, 'final_release.require_external_evidence'),
        allow_conditional_commercial_signoff: requireBoolean(finalRelease.allow_conditional_commercial_signoff, 'final_release.allow_conditional_commercial_signoff'),
        require_auditor_approval: requireBoolean(finalRelease.require_auditor_approval, 'final_release.require_auditor_approval'),
      },
    },
    dependency_notes: dependencyNotes,
    work_packages: workPackages,
  };
}

/** Tarjan-based cycle detection; throws if any cycle exists. */
function depCycle(stages: ProgrammeConfig['stages']): boolean {
  const index = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  let counter = 0;
  let found = false;

  function strongConnect(node: string): void {
    index.set(node, counter);
    lowlink.set(node, counter);
    counter++;
    stack.push(node);
    onStack.add(node);
    const stage = stages.find((s) => s.id === node);
    if (!stage) return;
    for (const dep of stage.depends_on) {
      if (!index.has(dep)) {
        strongConnect(dep);
        lowlink.set(node, Math.min(lowlink.get(node)!, lowlink.get(dep)!));
      } else if (onStack.has(dep)) {
        lowlink.set(node, Math.min(lowlink.get(node)!, index.get(dep)!));
      }
    }
    if (lowlink.get(node) === index.get(node)) {
      const component: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        component.push(w);
      } while (w !== node);
      if (component.length > 1) found = true;
    }
  }

  for (const stage of stages) if (!index.has(stage.id)) strongConnect(stage.id);
  return found;
}

let cached: { programme: ProgrammeConfig; agents: AgentsConfig; policies: PoliciesConfig } | null = null;

export function loadConfig(): { programme: ProgrammeConfig; agents: AgentsConfig; policies: PoliciesConfig } {
  if (cached) return cached;

  const programme = parseProgramme();

  const agentsParsed = parseYamlStrict(readYaml('config/agents.yaml'), (v) => v, 'agents.yaml');
  const agentsRoot = requireRecord(agentsParsed, 'agents.yaml root');
  const agentsRecord = requireRecord(agentsRoot.agents, 'agents');
  const agents: Record<string, AgentsConfig['agents'][string]> = {};
  for (const [id, value] of Object.entries(agentsRecord)) {
    const record = requireRecord(value, `agents.${id}`);
    agents[id] = {
      id,
      name: requireString(record.name, `agents.${id}.name`),
      type: requireString(record.type, `agents.${id}.type`),
      stages: record.stages === undefined ? undefined : requireArray(record.stages, `agents.${id}.stages`) as string[],
      owns: record.owns === undefined ? undefined : requireArray(record.owns, `agents.${id}.owns`) as string[],
      can_assign_tasks: record.can_assign_tasks === undefined ? undefined : requireBoolean(record.can_assign_tasks, `agents.${id}.can_assign_tasks`),
      can_merge: record.can_merge === undefined ? undefined : requireBoolean(record.can_merge, `agents.${id}.can_merge`),
      can_implement: record.can_implement === undefined ? undefined : requireBoolean(record.can_implement, `agents.${id}.can_implement`),
      can_change_acceptance_criteria: record.can_change_acceptance_criteria === undefined ? undefined : requireBoolean(record.can_change_acceptance_criteria, `agents.${id}.can_change_acceptance_criteria`),
      can_approve_own_work: record.can_approve_own_work === undefined ? undefined : requireBoolean(record.can_approve_own_work, `agents.${id}.can_approve_own_work`),
      can_reject_evidence: record.can_reject_evidence === undefined ? undefined : requireBoolean(record.can_reject_evidence, `agents.${id}.can_reject_evidence`),
    };
  }
  const prohibited = requireArray(agentsRoot.prohibited_implementer_roles ?? [], 'prohibited_implementer_roles') as string[];

  const policiesParsed = parseYamlStrict(readYaml('config/policies.yaml'), (v) => v, 'policies.yaml');
  const policiesRoot = requireRecord(policiesParsed, 'policies.yaml root');
  const policiesRecord = requireRecord(policiesRoot.policies, 'policies');
  const policies: PoliciesConfig['policies'] = {};
  for (const [id, value] of Object.entries(policiesRecord)) {
    const record = requireRecord(value, `policies.${id}`);
    policies[id] = {
      description: requireString(record.description, `policies.${id}.description`),
      enforcement: requireString(record.enforcement, `policies.${id}.enforcement`),
    };
  }

  const integratedConfig = {
    programme,
    agents: { agents, prohibited_implementer_roles: prohibited },
    policies: {
      policies,
      required_evidence_types: requireArray(policiesRoot.required_evidence_types, 'required_evidence_types') as string[],
      closed_statuses: requireArray(policiesRoot.closed_statuses, 'closed_statuses') as string[],
    },
  };

  // Cross-configuration integrity: referenced agents must exist and be authorised.
  const allAgents = new Set(Object.keys(agents));
  for (const wp of programme.work_packages) {
    if (!allAgents.has(wp.lead)) throw new Error(`Work package ${wp.id} lead ${wp.lead} is not a defined agent`);
    if (!allAgents.has(wp.independent_reviewer)) throw new Error(`Work package ${wp.id} reviewer ${wp.independent_reviewer} is not a defined agent`);
    if (wp.lead === wp.independent_reviewer) throw new Error(`Work package ${wp.id} has the same lead and reviewer (self-review)`);
  }
  for (const agent of Object.values(agents)) {
    if (agent.can_approve_own_work === true) throw new Error(`Agent ${agent.id} is configured to approve its own work, which is prohibited`);
    if (agent.type === 'auditor' && agent.can_implement !== false) throw new Error(`Auditor ${agent.id} must not be able to implement`);
  }
  const auditor = programme.programme.orchestration.independent_auditor;
  if (!allAgents.has(auditor)) throw new Error(`Independent auditor ${auditor} is not a defined agent`);
  const authority = programme.programme.orchestration.integration_authority;
  if (!allAgents.has(authority)) throw new Error(`Integration authority ${authority} is not a defined agent`);

  cached = integratedConfig;
  return cached;
}

export function resetConfigCache(): void {
  cached = null;
  seenStageIds.clear();
}

export function getStage(id: StageId): ProgrammeConfig['stages'][number] {
  const { programme } = loadConfig();
  const stage = programme.stages.find((s) => s.id === id);
  if (!stage) throw new Error(`Unknown stage: ${id}`);
  return stage;
}