import { z } from 'zod';
import type { StudentNode } from './students.js';

export const MOVEMENT_TYPES = [
  { value: 'TRANSFER', label: 'Transfer' },
  { value: 'REJOIN', label: 'Rejoin' },
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number]['value'];

/** Recording a transfer or rejoin: where the student goes, and when. */
export const movementSchema = z.object({
  type: z.enum(['TRANSFER', 'REJOIN']),
  movedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Choose the date' }),
  toAcademicYear: z.number({ error: 'Choose the academic year they join' }).int().min(2000, { error: 'Enter a valid academic year' }).max(2100, { error: 'Enter a valid academic year' }),
  toBranchId: z.number({ error: 'Choose the branch they join' }).int().positive(),
  semesterNo: z
    .number({ error: 'Enter the semester as a number' })
    .int({ error: 'The semester must be a whole number' })
    .min(1, { error: 'The semester must be at least 1' })
    .max(20, { error: 'The semester cannot be more than 20' })
    .nullable(),
  regulation: z.string().trim().max(40, { error: 'The regulation can be up to 40 characters' }),
  reference: z.string().trim().max(80, { error: 'The reference can be up to 80 characters' }),
  remarks: z.string().trim().max(500, { error: 'The remarks can be up to 500 characters' }),
});
export type MovementInput = z.infer<typeof movementSchema>;

export interface MovementRecord extends MovementInput {
  id: number;
  studentId: number;
  fromAcademicYear: number;
  fromBranchId: number;
  fromBranch: string;
  toBranch: string;
  createdAt: string;
}

export interface MovementStudent extends StudentNode {
  academicYear: number;
  branchId: number;
  branch: string;
  movements: MovementRecord[];
}
