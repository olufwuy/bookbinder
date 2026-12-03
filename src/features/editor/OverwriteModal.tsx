import { basename } from '@tauri-apps/api/path';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../../components/Modal';
import { useBookStore } from '../../store/useBookStore';

function OverwriteModal({ alternative }: { alternative: string }) {
  const { t } = useTranslation();
  const cancel = useBookStore((s) => s.cancelOverwrite);
  const start = useBookStore((s) => s.startConvert);
  const [name, setName] = useState('');
  useEffect(() => {
    let cancelled = false;
    basename(alternative)
      .then((n) => !cancelled && setName(n))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [alternative]);
  return (
    <Modal title={t('editor.exists.title')} onClose={cancel}>
      <button type="button" className="btn-secondary" onClick={cancel}>
        {t('common.cancel')}
      </button>
      <button
        type="button"
        data-autofocus
        className="btn-primary max-w-48 truncate"
        title={name}
        disabled={!name}
        onClick={() => void start(alternative)}
      >
        {t('editor.exists.saveAs', { name })}
      </button>
      <button
        type="button"
        className="btn-secondary"
        onClick={() => void start(undefined, true)}
      >
        {t('editor.exists.overwrite')}
      </button>
    </Modal>
  );
}

export default OverwriteModal;
