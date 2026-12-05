import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { suggestOutputPath } from '../../lib/api';
import { applySuggestion } from '../../lib/convert';
import { useBookStore } from '../../store/useBookStore';
import { useSettingsStore } from '../../store/useSettingsStore';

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
  const outputFolder = useSettingsStore((s) => s.outputFolder);
  const template = useSettingsStore((s) => s.fileNameTemplate);

  const [fellBack, setFellBack] = useState(false);

  useEffect(() => {
    if (!sourceFolder) return;
    let cancelled = false;
    const id = setTimeout(() => {
      void (async () => {
        try {
          const suggest = (folder: string | null) =>
            suggestOutputPath(sourceFolder, folder, template, author, title);
          let suggested;
          let fallback = false;
          try {
            suggested = await suggest(outputFolder);
          } catch (e) {
            if (outputFolder === null) throw e;
            // The folder from settings is unusable: save next to the source folder.
            suggested = await suggest(null);
            fallback = true;
          }
          const { outputPath: cur, outputFolderManual } =
            useBookStore.getState();
          const next = await applySuggestion(
            suggested,
            cur,
            outputFolderManual,
          );
          if (!cancelled) {
            setFellBack(fallback);
            useBookStore.getState().setOutputPath(next);
          }
        } catch {
          // No suggestion: the create button stays disabled.
        }
      })();
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [sourceFolder, outputFolder, template, author, title]);

  return (
    <div className="min-w-0 flex-1 text-sm">
      <div className="flex items-center gap-3">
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
      {fellBack && (
        <p className="mt-1 text-amber-800 dark:text-amber-300">
          {t('editor.outputFolderFallback')}
        </p>
      )}
    </div>
  );
}

export default OutputRow;
