import { getCurrentWindow } from '@tauri-apps/api/window';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../../components/Modal';
import { useBookStore } from '../../store/useBookStore';

/** Asks before closing the window while a conversion is running. */
function CloseGuard() {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const converting = useBookStore((s) => s.screen === 'convert');

  // Reset when the conversion ended, so the modal cannot reappear later.
  if (!converting && asking) setAsking(false);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    try {
      getCurrentWindow()
        .onCloseRequested((event) => {
          if (useBookStore.getState().screen === 'convert') {
            event.preventDefault();
            setAsking(true);
          }
        })
        .then((fn) => {
          if (cancelled) fn();
          else unlisten = fn;
        })
        .catch(() => undefined);
    } catch {
      // Not running inside Tauri.
    }
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  if (!asking || !converting) return null;
  const stop = async () => {
    await useBookStore.getState().cancelConversion();
    await getCurrentWindow().destroy();
  };
  return (
    <Modal title={t('convert.stopQuestion')} onClose={() => setAsking(false)}>
      <button
        data-autofocus
        type="button"
        className="btn-secondary"
        onClick={() => setAsking(false)}
      >
        {t('convert.keepGoing')}
      </button>
      <button type="button" className="btn-primary" onClick={() => void stop()}>
        {t('convert.stopAndClose')}
      </button>
    </Modal>
  );
}

export default CloseGuard;
