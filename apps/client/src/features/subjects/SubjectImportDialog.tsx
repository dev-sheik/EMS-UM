import { ImportDialog } from '../../components/ImportDialog';
import { subjectsApi } from './api';

/** Upload a course list (Excel) for subjects. */
export function SubjectImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ImportDialog
      open={open}
      onClose={onClose}
      title="Import subjects from Excel"
      intro="Add many subjects at once from an Excel file. Nothing is saved until you click Import."
      noun="subjects"
      invalidateKey="subjects"
      upload={subjectsApi.importFile}
      template={subjectsApi.importTemplate}
      templateName="subject-import-template.xlsx"
    />
  );
}
