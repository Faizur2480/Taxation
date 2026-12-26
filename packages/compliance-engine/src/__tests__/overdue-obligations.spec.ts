/**
 * Automated test coverage for M6 — ComplianceCalendarService overdue obligation rules.
 * NOTE: Technical test pass does NOT constitute Tax Director approval.
 */
import { ComplianceCalendarService } from '../services/ComplianceCalendarService';

export async function runOverdueObligationTests() {
  const results: Array<{ name: string; status: 'PASSED' | 'FAILED'; details?: string }> = [];
  const check = (name: string, ok: boolean, details?: string) => {
    results.push({ name, status: ok ? 'PASSED' : 'FAILED', details });
  };

  const svc = new ComplianceCalendarService();
  const baseSummary = svc.getCalendarSummary({ jurisdiction: 'AE' });
  const aeTask = baseSummary.obligations[0];
  check('Seeded UAE obligation exists', Boolean(aeTask));

  if (aeTask) {
    const deadlineMs = Date.parse(`${aeTask.statutoryDeadline}T00:00:00Z`);
    const fmt = (offsetDays: number) =>
      new Date(deadlineMs + offsetDays * 86_400_000).toISOString().slice(0, 10);

    // 1. Past deadline -> OVERDUE
    const past = svc.getCalendarSummary({ jurisdiction: 'AE', referenceDateUtc: fmt(2) });
    check(
      'Obligation 2 days past deadline is OVERDUE',
      past.obligations[0].status === 'OVERDUE' &&
        past.obligations[0].daysRemaining === -2 &&
        past.overdueCount === 1 &&
        past.dueWithin7DaysCount === 0,
      `got status=${past.obligations[0].status} days=${past.obligations[0].daysRemaining} overdueCount=${past.overdueCount}`,
    );

    // 2. Mobile view includes OVERDUE bucket (regression fix)
    const mobilePast = svc.getMobileCalendarView('AE', fmt(2));
    check(
      'Mobile calendar view surfaces OVERDUE obligations instead of dropping them',
      mobilePast.overdue.length === 1 && mobilePast.overdue[0].taskId === aeTask.taskId,
      `got overdue.length=${mobilePast.overdue.length}`,
    );

    // 3. Due today -> DUE_SOON (daysRemaining === 0)
    const dueToday = svc.getCalendarSummary({ jurisdiction: 'AE', referenceDateUtc: fmt(0) });
    check(
      'Obligation due today is DUE_SOON and counted in dueWithin7DaysCount',
      dueToday.obligations[0].status === 'DUE_SOON' &&
        dueToday.obligations[0].daysRemaining === 0 &&
        dueToday.overdueCount === 0 &&
        dueToday.dueWithin7DaysCount === 1,
    );

    // 4. 10 days remaining -> ACTION_REQUIRED
    const actionReq = svc.getCalendarSummary({ jurisdiction: 'AE', referenceDateUtc: fmt(-10) });
    check(
      'Obligation 10 days before deadline is ACTION_REQUIRED',
      actionReq.obligations[0].status === 'ACTION_REQUIRED' &&
        actionReq.overdueCount === 0 &&
        actionReq.dueWithin7DaysCount === 0,
    );

    // 5. 20 days remaining -> UPCOMING
    const upcoming = svc.getCalendarSummary({ jurisdiction: 'AE', referenceDateUtc: fmt(-20) });
    check(
      'Obligation 20 days before deadline is UPCOMING',
      upcoming.obligations[0].status === 'UPCOMING' && upcoming.overdueCount === 0,
    );

    // 6. FILED obligation remains FILED even when past deadline
    svc.completeObligation(aeTask.taskId, 'FTA-REF-TEST-001');
    const filedPast = svc.getCalendarSummary({ jurisdiction: 'AE', referenceDateUtc: fmt(5) });
    check(
      'FILED obligation stays FILED and is excluded from overdueCount when past due',
      filedPast.obligations[0].status === 'FILED' && filedPast.overdueCount === 0,
      `got status=${filedPast.obligations[0].status} overdueCount=${filedPast.overdueCount}`,
    );
    const mobileFiled = svc.getMobileCalendarView('AE', fmt(0));
    check(
      'FILED obligation is excluded from mobile today bucket',
      mobileFiled.today.length === 0 && mobileFiled.overdue.length === 0,
    );
  }

  // 7. Multi-currency summary never merges distinct currencies
  const all = svc.getCalendarSummary({ jurisdiction: 'ALL' });
  check(
    'Multi-currency calendar summary separates totalsByCurrency without fake single currency',
    Object.keys(all.totalsByCurrency).length > 1 &&
      all.currency === null &&
      all.totalEstimatedLiability === null,
  );

  const passed = results.filter((r) => r.status === 'PASSED').length;
  const failed = results.filter((r) => r.status === 'FAILED').length;
  return { passed, failed, results };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  runOverdueObligationTests().then((res) => {
    for (const r of res.results) {
      console.log(`  ${r.status === 'PASSED' ? 'PASS' : 'FAIL'}  ${r.name}${r.details ? ` — ${r.details}` : ''}`);
    }
    console.log(`\nOverdue Obligations Summary: ${res.passed} PASSED, ${res.failed} FAILED`);
    if (res.failed > 0) process.exit(1);
  });
}
