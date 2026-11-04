import { ALL_MODULES, type AccessLevel } from '@ems/shared';

export interface DutySeed {
  dutyKey: string;
  label: string;
  unit: 'DAY' | 'PER_SCRIPT' | 'PER_BATCH' | 'PER_SCHEME' | 'PER_PAPER' | 'FIXED';
}

/** Exam duty types that have a claim and allowance. Amounts are left empty for the college to fill in. */
export const DUTIES: DutySeed[] = [
  { dutyKey: 'board-chairman', label: 'Board Chairman', unit: 'DAY' },
  { dutyKey: 'camp-officer', label: 'Camp Officer', unit: 'DAY' },
  { dutyKey: 'chief-examiner-theory', label: 'Chief Examiner (theory valuation)', unit: 'DAY' },
  { dutyKey: 'dummy-numbering', label: 'Dummy Numbering', unit: 'PER_SCRIPT' },
  { dutyKey: 'examiner-assistant', label: 'Examiner Assistant', unit: 'DAY' },
  { dutyKey: 'hall-superintendent', label: 'Exam Hall Superintendent', unit: 'DAY' },
  { dutyKey: 'practical-chief-superintendent', label: 'Practical Chief Superintendent', unit: 'DAY' },
  { dutyKey: 'project-viva-voce', label: 'Project Viva Voce', unit: 'PER_BATCH' },
  { dutyKey: 'reserve-hall-superintendent', label: 'Reserve Hall Superintendent', unit: 'DAY' },
  { dutyKey: 'scheme-preparation', label: 'Scheme Preparation', unit: 'PER_SCHEME' },
  { dutyKey: 'scrutiny', label: 'Scrutiny', unit: 'PER_PAPER' },
  { dutyKey: 'squad', label: 'Squad', unit: 'DAY' },
  { dutyKey: 'theory-chief-superintendent', label: 'Theory Chief Superintendent', unit: 'DAY' },
  { dutyKey: 'university-representative', label: 'University Representative', unit: 'DAY' },
  { dutyKey: 'local-station-da', label: 'Local station staff D.A. rate', unit: 'FIXED' },
  { dutyKey: 'outstation-da', label: 'Out-of-local station staff D.A. rate', unit: 'FIXED' },
  { dutyKey: 'travel-allowance', label: 'Travel allowance', unit: 'FIXED' },
];

export interface RoleSeed {
  name: string;
  description: string;
  isSystem: boolean;
  grantsAll: boolean;
  /** Module key to level. Modules not listed are DENY. Toggle modules are only ever FULL. */
  grants: Record<string, Exclude<AccessLevel, 'DENY'>>;
}

const byPrefix = (prefix: string) => ALL_MODULES.filter((m) => m.code.startsWith(prefix));

function build(rules: (m: (typeof ALL_MODULES)[number]) => Exclude<AccessLevel, 'DENY'> | null) {
  const grants: RoleSeed['grants'] = {};
  for (const m of ALL_MODULES) {
    const level = rules(m);
    if (!level) continue;
    if (m.type === 'TOGGLE' && level === 'READ') continue;
    grants[m.key] = level;
  }
  return grants;
}

/** Starting roles. They are created once; later edits made in the app are never overwritten. */
export const ROLES: RoleSeed[] = [
  {
    name: 'Super Administrator',
    description: 'Full access to everything, including modules added later.',
    isSystem: true,
    grantsAll: true,
    grants: {},
  },
  {
    name: 'Controller of Examinations',
    description: 'Full access except user privileges; read-only on the faculty workspace.',
    isSystem: false,
    grantsAll: false,
    grants: build((m) =>
      m.key === 'user-privileges' ? null : m.key === 'faculty-workspace' ? 'READ' : 'FULL',
    ),
  },
  {
    name: 'Exam Office Staff',
    description: 'Prepares exams; views master data and results.',
    isSystem: false,
    grantsAll: false,
    grants: build((m) => {
      if (m.code.startsWith('SU-')) return m.code <= 'SU-11' ? 'READ' : null;
      if (m.code.startsWith('EP-')) {
        return m.key === 'dummy-numbering' ? null : m.key === 'qp-setting-receipts' ? 'READ' : 'FULL';
      }
      return byPrefix('RS-').includes(m) || byPrefix('RP-').includes(m) ? 'READ' : null;
    }),
  },
  {
    name: 'Faculty',
    description: 'Internal staff portal: attendance and internal marks.',
    isSystem: false,
    grantsAll: false,
    grants: build((m) =>
      m.key === 'faculty-workspace' ? 'FULL' : m.key === 'subjects' || m.key === 'students' ? 'READ' : null,
    ),
  },
];
