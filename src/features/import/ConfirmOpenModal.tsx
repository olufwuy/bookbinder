import { useTranslation } from 'react-i18next';
import Modal from '../../components/Modal';
import { useBookStore } from '../../store/useBookStore';

function ConfirmOpenModal() {
  const { t } = useTranslation();
  const confirm = useBookStore((s) => s.confirmOpen);
  const cancel = useBookStore((s) => s.cancelConfirm);
  return (
    <Modal title={t('editor.openNew')} onClose={cancel}>
      <button type="button" className="btn-secondary" onClick={cancel}>
        {t('common.cancel')}
      </button>
      <button
        data-autofocus
        type="button"
        className="btn-primary"
        onClick={() => void confirm()}
      >
        {t('editor.open')}
      </button>
    </Modal>
  );
}

export default ConfirmOpenModal;
