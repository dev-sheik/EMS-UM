import { ImportDialog } from '../../components/ImportDialog';
import { staffApi } from './api';

/** Upload a staff list (Excel). */
export function StaffImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ImportDialog
      open={open}
      onClose={onClose}
      title="Import staff from Excel"
      intro="Each row of the sheet is one staff member; only Name is required. The first row holds the column names. The file is checked first; nothing is saved until you choose Import."
      noun="staff"
      invalidateKey="staff"
      upload={staffApi.importFile}
      template={staffApi.importTemplate}
      templateName="staff-import-template.xlsx"
      codeLabel="Code / login"
    />
  );
}
