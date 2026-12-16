import { ImportDialog } from '../../components/ImportDialog';
import { staffApi } from './api';

/** Upload a staff list (Excel). */
export function StaffImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ImportDialog
      open={open}
      onClose={onClose}
      title="Import staff from Excel"
      intro="Add many staff at once from an Excel file. Nothing is saved until you click Import."
      noun="staff"
      invalidateKey="staff"
      upload={staffApi.importFile}
      template={staffApi.importTemplate}
      templateName="staff-import-template.xlsx"
      codeLabel="Code / login"
    />
  );
}
