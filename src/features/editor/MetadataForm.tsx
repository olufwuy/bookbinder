import { useTranslation } from 'react-i18next';
import type { BookMetadata } from '../../lib/metadata';
import { useBookStore } from '../../store/useBookStore';

const fields = ['title', 'author', 'narrator', 'year', 'genre'] as const;

function MetadataForm() {
  const { t } = useTranslation();
  const metadata = useBookStore((s) => s.metadata);
  const setMetadata = useBookStore((s) => s.setMetadata);
  const bind = (k: keyof BookMetadata) => ({
    id: `meta-${k}`,
    value: metadata[k],
    onChange: (e: { target: { value: string } }) =>
      setMetadata({ [k]: e.target.value }),
  });
  return (
    <div className="flex flex-col gap-3">
      {fields.map((k) => (
        <div key={k} className="flex flex-col gap-1">
          <label htmlFor={`meta-${k}`} className="text-sm text-muted">
            {t(`editor.fields.${k}`)}
          </label>
          <input type="text" className="input" {...bind(k)} />
        </div>
      ))}
      <div className="flex flex-col gap-1">
        <label htmlFor="meta-description" className="text-sm text-muted">
          {t('editor.fields.description')}
        </label>
        <textarea
          rows={4}
          className="input resize-none"
          {...bind('description')}
        />
      </div>
    </div>
  );
}

export default MetadataForm;
