import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { suggestOutputPath } from '../../lib/api';
import { applySuggestion } from '../../lib/convert';
import { useBookStore } from '../../store/useBookStore';

const DEBOUNCE_MS = 300;

/** "Save to" line: the future file path and a button to pick another folder. */
function OutputRow() {
  const { t } = useTranslation();
  const outputPath = useBookStore((s) => s.outputPath);
  const sourceFolder = useBookStore((s) => s.sourceFolder);
  const author = useBookStore((s) => s.metadata.author);
  const title = useBookStore((s) => s.metadata.title);
  const choose = useBookStore((s) => s.chooseOutputFolder);
  const busy = useBookStore((s) => s.checking);

  useEffect(() => {
    if (!sourceFolder) return;
    let cancelled = false;
    const id = setTimeout(() => {
      void (async () => {
        try {
          const suggested = await suggestOutputPath(
            sourceFolder,
            author,
            title,
          );
          const { outputPath: cur, outputFolderManual } =
            useBookStore.getState();
          const next = await applySuggestion(
            suggested,
            cur,
            outputFolderManual,
          );
          if (!cancelled) useBookStore.getState().setOutputPath(next);
        } catch {
          // No suggestion: the create button stays disabled.
        }
      })();
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [sourceFolder, author, title]);

  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 text-sm">
      <span className="shrink-0 text-muted">{t('editor.saveTo')}</span>
      <span
        className="min-w-0 flex-1 truncate"
        title={outputPath ?? undefined}
        dir="rtl"
      >
        <bdi>{outputPath ?? '…'}</bdi>
      </span>
      <button
        type="button"
        className="btn-secondary shrink-0 py-1"
        disabled={!outputPath || busy}
        onClick={() => void choose()}
      >
        {t('editor.change')}
      </button>
    </div>
  );
}

export default OutputRow;
