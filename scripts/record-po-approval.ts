import fs from 'fs';
import path from 'path';

/**
 * Product Owner Formal Approval CLI (Track A — B15, B1, B6, B8, B9, B11, B12).
 *
 * Refuses to execute without explicit human-supplied flags:
 *   npx tsx scripts/record-po-approval.ts \
 *     --po-name "<Full Name>" \
 *     --authority "<Delegated Authority Scope>" \
 *     --decision APPROVED \
 *     --evidence-ref "<Ticket/Signature/Meeting Ref>" \
 *     --confirm
 *
 * Never fabricates or auto-fills Product Owner decisions.
 */

function getArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return null;
  const val = process.argv[idx + 1]?.trim();
  return val && !val.startsWith('--') ? val : null;
}

function main() {
  const poName = getArg('--po-name');
  const authority = getArg('--authority');
  const decision = getArg('--decision') as 'APPROVED' | 'APPROVED_WITH_CONDITIONS' | 'REJECTED' | null;
  const evidenceRef = getArg('--evidence-ref');
  const confirmed = process.argv.includes('--confirm');

  if (!confirmed || !poName || !authority || !decision || !evidenceRef) {
    console.error('REFUSED: Missing required Product Owner authorization parameters.');
    console.error('Required: --po-name "<Name>" --authority "<Scope>" --decision APPROVED|APPROVED_WITH_CONDITIONS|REJECTED --evidence-ref "<Ref>" --confirm');
    process.exitCode = 1;
    return;
  }

  if (!['APPROVED', 'APPROVED_WITH_CONDITIONS', 'REJECTED'].includes(decision)) {
    console.error('REFUSED: --decision must be APPROVED, APPROVED_WITH_CONDITIONS, or REJECTED.');
    process.exitCode = 1;
    return;
  }

  const nowIso = new Date().toISOString();
  const root = process.cwd();
  const stage02Path = path.join(root, 'packages', 'domain-contracts', 'src', 'stage02-requirements.ts');
  const stage03Path = path.join(root, 'packages', 'domain-contracts', 'src', 'stage03-governance.ts');

  let s2 = fs.readFileSync(stage02Path, 'utf8');
  let s3 = fs.readFileSync(stage03Path, 'utf8');

  // Update Stage 02 MVP approval (B1) & NFR commitments (B8)
  s2 = s2
    .replace("productOwner: 'PENDING_ASSIGNMENT'", `productOwner: '${poName.replace(/'/g, "\\'")}'`)
    .replace(/decision: 'PENDING' as 'PENDING'/g, `decision: '${decision}' as 'PENDING'`)
    .replace('approvedDate: null as string | null', `approvedDate: '${nowIso}' as string | null`)
    .replace('evidenceRef: null as string | null', `evidenceRef: '${evidenceRef.replace(/'/g, "\\'")}' as string | null`);

  if (decision === 'APPROVED' || decision === 'APPROVED_WITH_CONDITIONS') {
    s2 = s2.replace(/productOwnerApprovedCommitment: 'PENDING' as const/g, `productOwnerApprovedCommitment: '${decision}' as const`);
  }

  // Update Stage 03 B15, B9, B11, B12
  s3 = s3
    .replace("status: 'BLOCKED_NO_NAMED_PO' as const", `status: 'ASSIGNED' as const`)
    .replace('namedProductOwner: null as string | null', `namedProductOwner: '${poName.replace(/'/g, "\\'")}' as string | null`)
    .replace('delegatedDecisionAuthority: null as string | null', `delegatedDecisionAuthority: '${authority.replace(/'/g, "\\'")}' as string | null`)
    .replace('effectiveDate: null as string | null', `effectiveDate: '${nowIso}' as string | null`)
    .replace(/productOwnerApproval: 'PENDING' as 'PENDING'/g, `productOwnerApproval: '${decision}' as 'PENDING'`)
    .replace('approvedBy: null as string | null', `approvedBy: '${poName.replace(/'/g, "\\'")}' as string | null`)
    .replace('approvedDate: null as string | null', `approvedDate: '${nowIso}' as string | null`);

  if (decision === 'APPROVED' || decision === 'APPROVED_WITH_CONDITIONS') {
    s3 = s3.replace(/productOwnerApproval: 'PENDING'/g, `productOwnerApproval: '${decision}'`);
  }

  fs.writeFileSync(stage02Path, s2, 'utf8');
  fs.writeFileSync(stage03Path, s3, 'utf8');

  console.log(JSON.stringify({
    recorded: true,
    poName,
    authority,
    decision,
    evidenceRef,
    timestamp: nowIso,
    gatesUpdated: ['B15', 'B1', 'B6', 'B8', 'B9', 'B11', 'B12'],
  }, null, 2));
}

main();
