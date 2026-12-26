import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, paths } from './config';
import { loadState, newState, validateState } from './engine';
import type { OrchestratorState, Task } from './types';

/**
 * Build the deterministic task graph derived from programme.yaml.
 *
 * Work packages are executed per stage: the programme's work package list is
 * the delivery scope, and each task inherits its stage's exit criteria so that
 * evidence can be checked against the gate definition. Tasks start NOT_STARTED.
 */
export function buildSeedState(): OrchestratorState {
  const { programme } = loadConfig();
  const state = newState();
  const now = new Date().toISOString();

  let sequence = 1;
  for (const wp of programme.work_packages) {
    // Each work package produces one task per stage it feeds. S0-S5 are the UAE
    // sequence; S6/S7 are country tracks whose production release is governed by
    // their own country gate (DN-001) rather than by S5.
    const stagesForWorkPackage = wp.priority === 'P3' || wp.priority === 'P4' ? ['S3', 'S4', 'S5'] : ['S0', 'S1', 'S2', 'S3'];
    for (const stageId of stagesForWorkPackage) {
      const taskId = `${stageId}-${wp.priority}-${String(sequence).padStart(3, '0')}`;
      sequence += 1;
      if (state.tasks[taskId]) throw new Error(`Duplicate task id ${taskId} while seeding`);
      const stage = programme.programme.stages.find((s) => s.id === stageId);
      if (!stage) throw new Error(`Unknown stage ${stageId} while seeding`);
      const task: Task = {
        task_id: taskId,
        stage: stageId,
        work_package: wp.id,
        title: `${stage.name} — ${wp.work}`,
        assigned_agent: wp.lead,
        reviewer: wp.independent_reviewer,
        priority: wp.priority,
        status: 'NOT_STARTED',
        dependencies: stage.depends_on,
        acceptance_criteria: stage.exit_criteria.map((text, index) => ({
          id: `${taskId}-C${index + 1}`,
          description: text,
          required: true,
        })),
        file_scope: [],
        implementation_required: true,
        test_required: true,
        independent_review_required: true,
        evidence_required: ['changed_files', 'test_output', 'acceptance_criteria_satisfaction', 'independent_review_report'],
        evidence_directory: path.join(paths.evidenceDirectory, taskId),
        result: null,
        created_at: now,
        updated_at: now,
      };
      state.tasks[taskId] = task;
    }
  }

  validateState(state);
  return state;
}

/** Create the state file if absent; never overwrite a corrupt one. */
export function ensureState(): OrchestratorState {
  if (fs.existsSync(paths.stateFile)) return loadState();
  const state = buildSeedState();
  fs.mkdirSync(path.dirname(paths.stateFile), { recursive: true });
  const temp = `${paths.stateFile}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(temp, paths.stateFile);
  return loadState();
}