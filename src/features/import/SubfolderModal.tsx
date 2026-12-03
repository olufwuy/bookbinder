import { useTranslation } from 'react-i18next';
import Modal from '../../components/Modal';
import { useBookStore } from '../../store/useBookStore';

function SubfolderModal() {
  const { t } = useTranslation();
  const answer = useBookStore((s) => s.answerSubfolders);
  return (
    <Modal title={t('subfolders.question')} onClose={() => answer('cancel')}>
      <button
        type="button"
        className="btn-secondary"
        onClick={() => answer('cancel')}
      >
        {t('common.cancel')}
      </button>
      <button
        type="button"
        className="btn-secondary"
        onClick={() => answer('no')}
      >
        {t('common.no')}
      </button>
      {/* Enter activates the focused "Yes" button */}
      <button
        data-autofocus
        type="button"
        className="btn-primary"
        onClick={() => answer('yes')}
      >
        {t('common.yes')}
      </button>
    </Modal>
  );
}

export default SubfolderModal;
