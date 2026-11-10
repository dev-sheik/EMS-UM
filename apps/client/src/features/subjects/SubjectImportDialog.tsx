import { ImportDialog } from '../../components/ImportDialog';
import { subjectsApi } from './api';

/** Upload a course list (Excel) for subjects. */
export function SubjectImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ImportDialog
      open={open}
      onClose={onClose}
      title="Import subjects from Excel"
      intro="Each row of the sheet is one subject. The first row holds the column names. Marks columns can use your own names (CIAMaximum, CAMax, ESEMinimum ...). The file is checked first; nothing is saved until you choose Import."
      noun="subjects"
      invalidateKey="subjects"
      upload={subjectsApi.importFile}
      template={subjectsApi.importTemplate}
      templateName="subject-import-template.xlsx"
    />
  );
}
