import { ImportDialog } from '../../components/ImportDialog';
import { studentsApi } from './api';

/** Upload a student list (Excel). */
export function StudentImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ImportDialog
      open={open}
      onClose={onClose}
      title="Import students from Excel"
      intro="Add many students at once from an Excel file. Nothing is saved until you click Import."
      noun="students"
      invalidateKey="students"
      upload={studentsApi.importFile}
      template={studentsApi.importTemplate}
      templateName="student-import-template.xlsx"
      codeLabel="Admission no"
    />
  );
}
