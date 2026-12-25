import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CountryFlag,
  CountryFlagIcon,
  CountryDisplay,
  GCC_ACTIVE_COUNTRIES,
  normalizeCountryCode,
  normalizeIsoAlpha2,
} from '../../src/components/country';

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

console.log('\nCountryFlag Component & GCC Integration Tests\n');

// 1. All 6 GCC jurisdictions render authentic SVG artwork from country-flag-icons
for (const meta of GCC_ACTIVE_COUNTRIES) {
  const html = render(React.createElement(CountryFlag, { countryCode: meta.code, countryName: meta.nameEn }));
  check(
    `GCC flag ${meta.code} (${meta.nameEn}) renders via country-flag-icons with 3:2 viewBox`,
    html.includes(`data-country-code="${meta.code}"`) &&
      html.includes('data-flag-source="country-flag-icons"') &&
      html.includes('viewBox="0 0 513 342"') &&
      !html.includes('data-flag-fallback="true"') &&
      !/\bid="/.test(html),
    html.slice(0, 220)
  );
}

// 2. Saudi Arabia & Oman authentic artwork checks (not old crude stick-line SVGs)
const saHtml = render(React.createElement(CountryFlag, { countryCode: 'SA' }));
check(
  'SA renders authentic calligraphic Shahada vector path (>1,500 bytes, not stub lines)',
  saHtml.length > 1500 && saHtml.includes('#00512e'),
  `len=${saHtml.length}`
);

const omHtml = render(React.createElement(CountryFlag, { countryCode: 'OM' }));
check(
  'OM renders authentic red/white/green Oman SVG with khanjar strokes',
  omHtml.includes('#D80027') && omHtml.includes('#4A7C3A') && omHtml.includes('stroke-width="10"'),
  omHtml.slice(0, 220)
);

// 3. Lowercase and whitespace-padded codes
const lowerAe = render(React.createElement(CountryFlag, { countryCode: '  ae  ' }));
check(
  'Lowercase & padded country code normalizes to uppercase AE',
  lowerAe.includes('data-country-code="AE"') &&
    lowerAe.includes('data-flag-source="country-flag-icons"') &&
    lowerAe.includes('aria-label="United Arab Emirates flag"'),
  lowerAe.slice(0, 200)
);

// 4. GCC aliases and alpha-3 codes
for (const [alias, expected] of [
  ['qr', 'QA'],
  ['UAE', 'AE'],
  ['ksa', 'SA'],
  ['ARE', 'AE'],
  ['QAT', 'QA'],
  ['SAU', 'SA'],
  ['BHR', 'BH'],
  ['OMN', 'OM'],
  ['KWT', 'KW'],
] as const) {
  const html = render(React.createElement(CountryFlag, { countryCode: alias }));
  check(
    `Alias '${alias}' maps cleanly to canonical '${expected}'`,
    html.includes(`data-country-code="${expected}"`) && html.includes('data-flag-source="country-flag-icons"'),
    html.slice(0, 180)
  );
}

// 5. Non-GCC ISO 3166-1 alpha-2 coverage
for (const iso of ['US', 'GB', 'IN', 'EG', 'JO', 'SG', 'DE', 'FR']) {
  const html = render(React.createElement(CountryFlag, { countryCode: iso.toLowerCase(), countryName: `Country ${iso}` }));
  check(
    `Non-GCC ISO code '${iso}' renders real flag via country-flag-icons`,
    html.includes(`data-country-code="${iso}"`) &&
      html.includes('data-flag-source="country-flag-icons"') &&
      html.includes(`aria-label="Country ${iso} flag"`),
    html.slice(0, 180)
  );
}

// 6. Regional GCC scope ('ALL' / 'GCC')
const allHtml = render(React.createElement(CountryFlag, { countryCode: 'ALL' }));
check(
  'Regional ALL renders deliberate GCC emblem (never fake country flag)',
  allHtml.includes('data-country-code="ALL"') &&
    allHtml.includes('data-flag-source="regional-emblem"') &&
    allHtml.includes('viewBox="0 0 513 342"')
);

// 7. Invalid and unsupported country codes trigger deliberate fallback (never wrong flag)
for (const bad of ['', '   ', 'XX', 'ZZ', '123', 'INVALID', '__proto__', 'constructor']) {
  const html = render(React.createElement(CountryFlag, { countryCode: bad }));
  check(
    `Invalid/unsupported code '${bad}' renders deliberate fallback`,
    html.includes('data-flag-fallback="true"') && !html.includes('data-flag-source="country-flag-icons"'),
    html.slice(0, 200)
  );
}

// 8. Missing optional countryName uses registry name for GCC or ISO code for non-GCC
const missingNameGcc = render(React.createElement(CountryFlag, { countryCode: 'QA' }));
check(
  'Missing countryName defaults to registry name for GCC (Qatar flag)',
  missingNameGcc.includes('aria-label="Qatar flag"') && missingNameGcc.includes('title="Qatar"')
);

const missingNameNonGcc = render(React.createElement(CountryFlag, { countryCode: 'JP' }));
check(
  'Missing countryName defaults to ISO code for non-GCC (JP flag)',
  missingNameNonGcc.includes('aria-label="JP flag"') && missingNameNonGcc.includes('title="JP"')
);

// 9. Custom width prop enforces exact 3:2 ratio
const customWidth = render(React.createElement(CountryFlag, { countryCode: 'AE', width: 30 }));
check(
  'Custom width=30 computes exact 3:2 height=20',
  customWidth.includes('width:30px') && customWidth.includes('height:20px'),
  customWidth.slice(0, 220)
);

// 10. Standard size tokens maintain exact 3:2 classes
for (const [size, expectedCls] of [
  ['xs', 'w-[18px] h-[12px]'],
  ['sm', 'w-[21px] h-[14px]'],
  ['md', 'w-6 h-4'],
  ['lg', 'w-[33px] h-[22px]'],
  ['xl', 'w-[42px] h-[28px]'],
] as const) {
  const html = render(React.createElement(CountryFlag, { countryCode: 'BH', size }));
  check(`Size token '${size}' applies exact 3:2 class '${expectedCls}'`, html.includes(expectedCls));
}

// 11. Accessibility attributes: informative vs decorative + title override
const decorativeHtml = render(React.createElement(CountryFlag, { countryCode: 'KW', decorative: true }));
check(
  'Decorative mode sets aria-hidden="true" and omits role/aria-label/title',
  decorativeHtml.includes('aria-hidden="true"') &&
    !decorativeHtml.includes('role="img"') &&
    !decorativeHtml.includes('aria-label=') &&
    !decorativeHtml.includes('title='),
  decorativeHtml.slice(0, 220)
);

const customTitleHtml = render(React.createElement(CountryFlag, { countryCode: 'SA', title: 'ZATCA Jurisdiction' }));
check(
  'Informative mode applies custom title to both aria-label and title',
  customTitleHtml.includes('role="img"') &&
    customTitleHtml.includes('aria-label="ZATCA Jurisdiction"') &&
    customTitleHtml.includes('title="ZATCA Jurisdiction"')
);

// 12. Backward-compatible CountryFlagIcon wrapper & CountryDisplay integration
const wrapperHtml = render(React.createElement(CountryFlagIcon, { code: 'OM', size: 'md', label: 'Oman Tax Authority' }));
check(
  'CountryFlagIcon wrapper delegates to CountryFlag',
  wrapperHtml.includes('data-country-code="OM"') &&
    wrapperHtml.includes('data-flag-source="country-flag-icons"') &&
    wrapperHtml.includes('aria-label="Oman Tax Authority"')
);

const displayHtml = render(React.createElement(CountryDisplay, { code: 'AE', variant: 'code-name', size: 'xs', currentLang: 'ar' }));
check(
  'CountryDisplay renders Arabic label alongside decorative CountryFlag',
  displayHtml.includes('data-country-code="AE"') &&
    displayHtml.includes('aria-hidden="true"') &&
    displayHtml.includes('الإمارات العربية المتحدة')
);

// 13. Zero duplicate DOM IDs when rendering all 6 GCC flags together
const batchHtml = render(
  React.createElement(
    'div',
    null,
    GCC_ACTIVE_COUNTRIES.map((c) => React.createElement(CountryFlag, { key: c.code, countryCode: c.code }))
  )
);
const domIds = [...batchHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
check('Zero DOM id attributes across rendered GCC flag batch', domIds.length === 0, `ids=${JSON.stringify(domIds)}`);

// 14. Normalization helpers
check('normalizeCountryCode preserves GCC-only contract (returns null for US)', normalizeCountryCode('US') === null);
check('normalizeIsoAlpha2 accepts valid non-GCC ISO-2 (us -> US)', normalizeIsoAlpha2('us') === 'US');
check('normalizeIsoAlpha2 rejects malformed strings', normalizeIsoAlpha2('12') === null && normalizeIsoAlpha2('USA') === null);

const passed = outcomes.filter((o) => o.ok).length;
const failed = outcomes.filter((o) => !o.ok).length;
console.log(`\nSUMMARY: ${passed} PASSED, ${failed} FAILED\n`);
if (failed > 0) process.exit(1);
