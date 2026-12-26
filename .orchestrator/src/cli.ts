#!/usr/bin/env node
/**
 * Command line entry point.
 *
 *   node .orchestrator/src/cli.ts status
 *   node .orchestrator/src/cli.ts show <task-id>
 *   node .orchestrator/src/cli.ts ready
 *   node .orchestrator/src/cli.ts start
 *   node .orchestrator/src/cli.ts review <task-id> --by <reviewer> --verdict PASS --reason "..."
 *   node .orchestrator/src/cli.ts evidence <task-id> --by <actor> --reason "..."
 *   node .orchestrator/src/cli.ts report
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, paths } from './config';
import { loadState, transition, type TransitionInput } from './engine';
import { ensureState } from './seed';
import { NoopAdapter, startProgramme } from './agent-runner';

interface CliResult {
  code: number;
  stdout: string;
}

function fail(message: string, code = 2): CliResult {
  return { code, stdout: `${message}\n` };
}

function ok(text: string): CliResult {
  return { code: 0, stdout: `${text}\n` };
}

function arg(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function flags(args: string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('--')) map.set(args[i], args[i + 1] ?? '');
  }
  return map;
}

function parseStatuses(raw: string): TransitionInput['to'][] {
  const allowed = ['NOT_STARTED', 'READY', 'IN_PROGRESS', 'REVIEW', 'PASS', 'FAIL', 'BLOCKED', 'CONDITIONAL', 'NOT_VERIFIED'];
  return raw.split(',').map((s) => {
    const value = s.trim().toUpperCase();
    if (!allowed.includes(value)) throw new Error(`Unknown status: ${s}`);
    return value as TransitionInput['to'];
  });
}

function commandStatus(): CliResult {
  const state = loadState();
  const lines: string[] = [];
  lines.push(`Programme: ${loadConfig().programme.programme.name}`);
  lines.push(`Mode: ${loadConfig().programme.programme.mode}`);
  lines.push(`Tasks: ${Object.keys(state.tasks).length}`);
  const counts: Record<string, number> = {};
  for (const task of Object.values(state.tasks)) counts[task.status] = (counts[task.status] ?? 0) + 1;
  lines.push(`Statuses: ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(' ')}`);
  lines.push('');
  lines.push('Stage gates:');
  for (const stage of loadConfig().programme.programme.stages) {
    const gate = state.gates.stages[stage.id];
    lines.push(`  ${stage.id} ${stage.name}: ${gate?.gate ?? 'NOT_VERIFIED'} (${gate?.criteria_met ?? 0}/${gate?.criteria_total ?? 0} criteria)`);
  }
  lines.push('');
  lines.push('Final release:');
  lines.push(`  ${state.gates.final_release?.gate ?? 'NOT_VERIFIED'} — ${state.gates.final_release?.reason ?? 'not evaluated'}`);
  return ok(lines.join('\n'));
}

function commandShow(taskId: string): CliResult {
  const state = loadState();
  const task = state.tasks[taskId];
  if (!task) return fail(`Unknown task: ${taskId}`);
  const lines = [
    `Task: ${task.task_id}`,
    `Title: ${task.title}`,
    `Stage: ${task.stage}   Work package: ${task.work_package}`,
    `Assignee: ${task.assigned_agent}   Reviewer: ${task.reviewer}`,
    `Priority: ${task.priority}   Status: ${task.status}`,
    `Dependencies: ${task.dependencies.length ? task.dependencies.join(', ') : '(none)'}`,
    `Evidence directory: ${task.evidence_directory}`,
  ];
  if (task.result) {
    lines.push('');
    lines.push('Result:');
    lines.push(`  implementation_evidence: ${task.result.implementation_evidence}`);
    lines.push(`  test_execution_evidence: ${task.result.test_execution_evidence}`);
    lines.push(`  acceptance_criteria_satisfied: ${task.result.acceptance_criteria_satisfied}`);
    lines.push(`  independent_review: ${task.result.independent_review}`);
    lines.push(`  reproducible_commands: ${task.result.reproducible_commands}`);
    lines.push(`  reviewer: ${task.result.reviewer ?? '(none)'}`);
    lines.push(`  test_summary: ${JSON.stringify(task.result.test_summary)}`);
    lines.push('  criteria:');
    for (const criterion of task.result.criteria) {
      lines.push(`    ${criterion.criterion_id}: ${criterion.satisfied ? 'SATISFIED' : 'NOT SATISFIED'} (${criterion.artifact ?? 'no artifact'})`);
    }
  }
  return ok(lines.join('\n'));
}

function commandReady(): CliResult {
  const state = loadState();
  const ready = Object.values(state.tasks)
    .filter((t) => t.status === 'READY' || t.status === 'NOT_STARTED')
    .filter((t) => t.dependencies.every((d) => state.tasks[d]?.status === 'PASS'))
    .sort((a, b) => a.priority.localeCompare(b.priority) || a.task_id.localeCompare(b.task_id));
  if (ready.length === 0) return ok('No ready tasks. Everything is either complete, blocked, or waiting on an unmet dependency.');
  const lines = ready.map((t) => `${t.task_id}  ${t.priority}  ${t.assigned_agent}  ${t.title}`);
  return ok(`${ready.length} ready task(s):\n${lines.join('\n')}`);
}

async function commandStart(): Promise<CliResult> {
  ensureState();
  const report = await startProgramme({ adapter: new NoopAdapter() });
  return ok(JSON.stringify(report, null, 2));
}

function commandEvidence(taskId: string, args: string[]): CliResult {
  const actor = arg(args, '--by') ?? 'unknown';
  const reason = arg(args, '--reason') ?? '';
  const result: TransitionInput = {
    task_id: taskId,
    to: 'REVIEW',
    actor,
    reason,
  };
  transition(result);
  return ok(`Evidence recorded for ${taskId} (status now REVIEW). A separate independent review is required.`);
}

function commandReview(taskId: string, args: string[]): CliResult {
  const reviewer = arg(args, '--by') ?? '';
  const verdict = (arg(args, '--verdict') ?? '').toUpperCase();
  const reason = arg(args, '--reason') ?? '';
  if (verdict !== 'PASS' && verdict !== 'REJECT') return fail('--verdict must be PASS or REJECT');
  transition({
    task_id: taskId,
    to: verdict === 'PASS' ? 'PASS' : 'FAIL',
    actor: reviewer,
    reason,
  });
  return ok(`${taskId} is now ${verdict === 'PASS' ? 'PASS' : 'FAIL'} by ${reviewer}.`);
}

function commandReport(): CliResult {
  const state = loadState();
  const lines: string[] = [];
  lines.push('Stage readiness dashboard');
  lines.push('=========================');
  for (const stage of loadConfig().programme.programme.stages) {
    const gate = state.gates.stages[stage.id];
    lines.push(`${stage.id} ${stage.name.padEnd(34)} ${gate?.gate ?? 'NOT_VERIFIED'}`);
  }
  lines.push('');
  lines.push('Tasks by status:');
  const counts: Record<string, number> = {};
  for (const task of Object.values(state.tasks)) counts[task.status] = (counts[task.status] ?? 0) + 1;
  lines.push(`  ${Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join('  ')}`);
  lines.push('');
  lines.push('Dependency corrections (DN-001): S6/S7 production releases require their own country gate; S5 passing does not release them.');
  return ok(lines.join('\n'));
}

async function main(): Promise<CliResult> {
  const args = process.argv.slice(2);
  const command = args[0] ?? 'status';
  const rest = args.slice(1);
  ensureState();

  switch (command) {
    case 'status':
      return commandStatus();
    case 'show':
      return rest[0] ? commandShow(rest[0]) : fail('Usage: cli.ts show <task-id>');
    case 'ready':
      return commandReady();
    case 'start':
      return commandStart();
    case 'evidence':
      return rest[0] ? commandEvidence(rest[0], rest.slice(1)) : fail('Usage: cli.ts evidence <task-id> --by <actor> --reason "<text>"');
    case 'review':
      return rest[0] ? commandReview(rest[0], rest.slice(1)) : fail('Usage: cli.ts review <task-id> --by <reviewer> --verdict PASS|REJECT --reason "<text>"');
    case 'report':
      return commandReport();
    case 'help':
      return ok([
        'Usage: cli.ts <command>',
        '',
        '  status                 Show programme and gate status',
        '  show <task-id>         Show a task and its recorded result',
        '  ready                  List tasks whose dependencies are satisfied',
        '  start                  Run the ready queue with the configured adapter',
        '  evidence <task-id> ... Record implementation/test evidence (moves to REVIEW)',
        '  review <task-id> ...    Independent review decision (PASS or REJECT)',
        '  report                 Print the Stage 0-7 readiness dashboard',
        '',
        'Every transition requires --reason. PASS requires an independent reviewer',
        'that is not the implementer, and complete evidence.',
      ].join('\n'));
    default:
      return fail(`Unknown command: ${command}. Run "cli.ts help".`);
  }
}

const result = await main();
if (result.stdout.length > 0) process.stdout.write(result.stdout);
process.exit(result.code);