import type { ApplicationFees, ApplicationInstitution, ApplicationPicture } from '@ems/shared';
import type { PrismaService } from '../prisma/prisma.service.js';
import { applicableVersion, loadChain } from '../programmes/versions.js';
import type { SettingsService } from '../settings/settings.service.js';

const asNumber = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const asText = (v: unknown): string => (typeof v === 'string' ? v : '');

export const NO_FEES: ApplicationFees = {
  applicationFee: null,
  theoryFee: null,
  practicalRegularFee: null,
  theoryCumPracticalFee: null,
  projectVivaFee: null,
  internshipFee: null,
  arrearPerPaperFee: null,
  improvementFee: null,
  semesterMarksheetFee: null,
  consolidatedMarksheetFee: null,
  universityCertificatesFee: null,
  collegeCertificatesFee: null,
  lateFee: null,
  otherFee: null,
};

/**
 * The fee structure a batch follows (its branch, else category, else level, in the batch's academic year), with the
 * level's and the branch's names. Used by the examination application forms and the nominal roll.
 */
export async function loadProgrammeFees(
  prisma: PrismaService,
  branchId: number,
  batchYear: number | null,
): Promise<{ fees: ApplicationFees; level: string; branch: string; semesters: number | null }> {
  const chain = await loadChain(prisma, branchId);
  const year = batchYear ?? new Date().getFullYear();
  const withFees = chain.map((n) => applicableVersion(n.versions, year)).find((v) => v?.fees);
  const stored = (withFees?.fees ?? {}) as Record<string, unknown>;
  const fees: ApplicationFees = { ...NO_FEES };
  for (const key of Object.keys(NO_FEES) as (keyof ApplicationFees)[]) fees[key] = asNumber(stored[key]);
  const level = chain.find((n) => n.kind === 'LEVEL');
  // The number of semesters of the programme level for the batch, to tell the final semester.
  const semesters = (level && applicableVersion(level.versions, year)?.semesters) ?? null;
  return { fees, level: level?.name ?? '', branch: chain[0]?.name ?? '', semesters };
}

/** The institution's name, approvals, address, logos and signatures from Setup → Institution Settings. */
export async function loadInstitution(settings: SettingsService): Promise<ApplicationInstitution> {
  const get = async (key: string) => asText(await settings.get(key));
  const picture = async (key: string): Promise<ApplicationPicture | null> => {
    const src = await get(`institution.${key}`);
    if (src === '') return null;
    const width = asNumber(await settings.get(`institution.${key}Width`)) ?? 80;
    const height = asNumber(await settings.get(`institution.${key}Height`)) ?? 80;
    return { src, width, height };
  };
  const place = [await get('institution.location'), await get('institution.state')].filter(Boolean).join(', ');
  const pin = await get('institution.pincode');
  const address = [await get('institution.address'), [place, pin].filter(Boolean).join(' - ')].filter(Boolean).join(', ');
  return {
    name: await get('institution.name'),
    affiliation: await get('institution.affiliation'),
    approval: await get('institution.approval'),
    accreditation: await get('institution.accreditation'),
    address,
    street: await get('institution.address'),
    logoLeft: await picture('logoLeft'),
    logoRight: await picture('logoRight'),
    principalSignature: (await get('institution.principalSignature')) || null,
    coeSignature: (await get('institution.coeSignature')) || null,
  };
}
