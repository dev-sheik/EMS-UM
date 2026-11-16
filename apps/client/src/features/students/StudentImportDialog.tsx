import { ImportDialog } from '../../components/ImportDialog';
import { studentsApi } from './api';

/** Upload a student list (Excel). */
export function StudentImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ImportDialog
      open={open}
      onClose={onClose}
      title="Import students from Excel"
      intro="Each row of the sheet is one student. The first row holds the column names. The branch comes from the Major column (the branch code). The file is checked first; nothing is saved until you choose Import."
      noun="students"
      invalidateKey="students"
      upload={studentsApi.importFile}
      template={studentsApi.importTemplate}
      templateName="student-import-template.xlsx"
      codeLabel="Admission no"
    />
  );
}
