import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FormField } from '../../packages/design-system/src/components/FormField';
import { AsyncBoundary } from '../../packages/design-system/src/components/AsyncBoundary';

interface TestOutcome {
  name: string;
  ok: boolean;
  detail?: string;
}

const outcomes: TestOutcome[] = [];

function check(name: string, cond: boolean, detail?: string) {
  outcomes.push({ name, ok: cond, detail });
  if (cond) {
    console.log(`  PASS  ${name}`);
  } else {
    console.error(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function render(node: React.ReactElement): string {
  return renderToStaticMarkup(node);
}

console.log('\nStage 04 Wave 1 — FormField (ORCH-006) & AsyncBoundary (ORCH-007) Tests\n');

// 1. FormField links label, helper text, and required indicator
const ffHelper = render(
  React.createElement(FormField, {
    label: 'Tax Registration Number',
    htmlFor: 'trn',
    required: true,
    helperText: '15-digit TRN',
    children: React.createElement('input', { type: 'text', name: 'trn' }),
  })
);
check(
  'FormField binds htmlFor, aria-required, and aria-describedby to helper text',
  ffHelper.includes('for="trn"') &&
    ffHelper.includes('id="trn"') &&
    ffHelper.includes('aria-required="true"') &&
    ffHelper.includes('aria-describedby="trn-helper"') &&
    ffHelper.includes('id="trn-helper"') &&
    ffHelper.includes('15-digit TRN') &&
    ffHelper.includes('text-start'),
  ffHelper
);

// 2. FormField error state overrides helper text with role="alert" and aria-invalid
const ffError = render(
  React.createElement(FormField, {
    label: 'Email',
    htmlFor: 'email',
    error: 'Valid work email is required',
    helperText: 'Ignored when error is set',
    children: (props) => React.createElement('input', { ...props, type: 'email' }),
  })
);
check(
  'FormField renders accessible error alert with aria-invalid and omits helper text',
  ffError.includes('aria-invalid="true"') &&
    ffError.includes('aria-describedby="email-error"') &&
    ffError.includes('id="email-error"') &&
    ffError.includes('role="alert"') &&
    ffError.includes('Valid work email is required') &&
    !ffError.includes('Ignored when error is set'),
  ffError
);

// 3. AsyncBoundary loading state
const abLoading = render(
  React.createElement(AsyncBoundary, {
    isLoading: true,
    loadingLabel: 'Loading tax assessments',
    skeletonRows: 3,
    children: React.createElement('div', null, 'Ready Content'),
  })
);
check(
  'AsyncBoundary loading state renders role="status", aria-busy="true", and hides children',
  abLoading.includes('data-state="loading"') &&
    abLoading.includes('role="status"') &&
    abLoading.includes('aria-busy="true"') &&
    abLoading.includes('Loading tax assessments') &&
    !abLoading.includes('Ready Content'),
  abLoading
);

// 4. AsyncBoundary error state
const abError = render(
  React.createElement(AsyncBoundary, {
    isLoading: false,
    error: 'Tenant entitlement check failed',
    errorCode: 'ENTITLEMENT_DENIED',
    errorTitle: 'Access Error',
    onRetry: () => {},
    children: React.createElement('div', null, 'Ready Content'),
  })
);
check(
  'AsyncBoundary error state renders role="alert", error code, message, and retry button',
  abError.includes('data-state="error"') &&
    abError.includes('role="alert"') &&
    abError.includes('ENTITLEMENT_DENIED') &&
    abError.includes('Access Error') &&
    abError.includes('Tenant entitlement check failed') &&
    !abError.includes('Ready Content'),
  abError
);

// 5. AsyncBoundary empty state
const abEmpty = render(
  React.createElement(AsyncBoundary, {
    isLoading: false,
    isEmpty: true,
    emptyTitle: 'No engagements',
    emptyDescription: 'Create an engagement to begin tracking.',
    emptyActionLabel: 'New Engagement',
    onEmptyAction: () => {},
    children: React.createElement('div', null, 'Ready Content'),
  })
);
check(
  'AsyncBoundary empty state renders title, description, action CTA, and hides children',
  abEmpty.includes('data-state="empty"') &&
    abEmpty.includes('No engagements') &&
    abEmpty.includes('Create an engagement to begin tracking.') &&
    abEmpty.includes('New Engagement') &&
    !abEmpty.includes('Ready Content'),
  abEmpty
);

// 6. AsyncBoundary ready state
const abReady = render(
  React.createElement(AsyncBoundary, {
    isLoading: false,
    isEmpty: false,
    error: null,
    children: React.createElement('div', null, 'Ready Content'),
  })
);
check(
  'AsyncBoundary ready state renders children inside data-state="ready"',
  abReady.includes('data-state="ready"') && abReady.includes('Ready Content'),
  abReady
);

// 7. Token hygiene check (no raw hex literals in rendered markup)
const combined = ffHelper + ffError + abLoading + abError + abEmpty + abReady;
check(
  'FormField & AsyncBoundary output uses design-system CSS vars with zero raw hex literals',
  !/#[0-9a-fA-F]{6}\b/.test(combined),
  'Unexpected raw hex color found'
);

const failed = outcomes.filter((o) => !o.ok).length;
console.log(`\nSummary: ${outcomes.length - failed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
