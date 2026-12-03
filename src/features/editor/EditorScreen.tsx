import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import ImportStatus from '../../components/ImportStatus';
import { errorMessage, isAppError } from '../../lib/errors';
import {
  canCreateBook,
  hasBrokenFiles,
  useBookStore,
} from '../../store/useBookStore';
import ChapterList from './ChapterList';
import CoverPanel from './CoverPanel';
import MetadataForm from './MetadataForm';
import OutputRow from './OutputRow';
import OverwriteModal from './OverwriteModal';
import UndoToast from './UndoToast';
import UnsupportedBanner from './UnsupportedBanner';

function EditorScreen({ coverDrop }: { coverDrop: boolean }) {
  const { t } = useTranslation();
  const reset = useBookStore((s) => s.reset);
  const loading = useBookStore((s) => s.loading);
  const unsupported = useBookStore((s) => s.unsupported);
  const broken = useBookStore((s) => hasBrokenFiles(s.chapters));
  const canCreate = useBookStore(canCreateBook);
  const createError = useBookStore((s) => s.createError);
  const overwrite = useBookStore((s) => s.overwritePrompt);
  const requestCreate = useBookStore((s) => s.requestCreate);
  const chooseFolder = useBookStore((s) => s.chooseOutputFolder);
  const err = createError ? errorMessage(createError, t) : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useBookStore.getState();
      if (
        e.key !== 'Enter' ||
        !(e.metaKey || e.ctrlKey) ||
        s.subfolderPrompt ||
        s.confirmPaths !== null ||
        s.overwritePrompt !== null
      )
        return;
      e.preventDefault();
      void s.requestCreate();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="flex h-screen flex-col px-6 py-4">
      <header className="mb-3 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-accent">{t('app.name')}</h1>
        <button
          type="button"
          className="btn-secondary"
          disabled={loading}
          onClick={reset}
        >
          {t('editor.newBook')}
        </button>
      </header>
      <div
        aria-live="polite"
        className="empty:hidden mb-3 space-y-1 rounded-lg bg-surface px-3 py-2 text-sm"
      >
        <ImportStatus />
      </div>
      <UnsupportedBanner files={unsupported} />
      <div className="flex min-h-0 flex-1 gap-6">
        <aside className="w-72 shrink-0 space-y-4 scroll-thin overflow-y-auto pr-5">
          <CoverPanel highlight={coverDrop} />
          <MetadataForm />
        </aside>
        <ChapterList />
      </div>
      <footer className="flex items-center gap-4 pt-3">
        <OutputRow />
        {broken && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {t('editor.removeBroken')}
          </p>
        )}
        {err && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {err.message}
          </p>
        )}
        {isAppError(createError) &&
          createError.code === 'output_not_writable' && (
            <button
              type="button"
              className="btn-secondary shrink-0"
              onClick={() => void chooseFolder()}
            >
              {t('editor.chooseOtherFolder')}
            </button>
          )}
        <button
          type="button"
          className="btn-primary shrink-0"
          disabled={!canCreate}
          onClick={() => void requestCreate()}
        >
          {t('editor.create')}
        </button>
      </footer>
      <UndoToast />
      {overwrite && <OverwriteModal alternative={overwrite.alternative} />}
    </div>
  );
}

export default EditorScreen;
