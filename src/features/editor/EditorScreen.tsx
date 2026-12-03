import { useTranslation } from 'react-i18next';
import ImportStatus from '../../components/ImportStatus';
import { hasBrokenFiles, useBookStore } from '../../store/useBookStore';
import ChapterList from './ChapterList';
import CoverPanel from './CoverPanel';
import MetadataForm from './MetadataForm';
import UnsupportedBanner from './UnsupportedBanner';

function EditorScreen() {
  const { t } = useTranslation();
  const reset = useBookStore((s) => s.reset);
  const loading = useBookStore((s) => s.loading);
  const unsupported = useBookStore((s) => s.unsupported);
  const broken = useBookStore((s) => hasBrokenFiles(s.chapters));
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
        <aside className="w-72 shrink-0 space-y-4 overflow-y-auto pr-3 [scrollbar-gutter:stable]">
          <CoverPanel />
          <MetadataForm />
        </aside>
        <ChapterList />
      </div>
      <footer className="flex items-center justify-end gap-4 pt-3">
        {broken && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {t('editor.removeBroken')}
          </p>
        )}
        <button
          type="button"
          className="btn-primary"
          disabled={broken}
          onClick={() => {
            // phase 6
          }}
        >
          {t('editor.create')}
        </button>
      </footer>
    </div>
  );
}

export default EditorScreen;
