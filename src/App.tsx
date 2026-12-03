import { useTranslation } from 'react-i18next';
import FfmpegCheck from './components/FfmpegCheck';

function App() {
  const { t } = useTranslation();
  return (
    <main className="flex h-screen flex-col items-center justify-center gap-2 px-6 text-center">
      <h1 className="text-4xl font-semibold text-accent">{t('app.name')}</h1>
      <p className="text-muted">{t('app.tagline')}</p>
      <FfmpegCheck />
    </main>
  );
}

export default App;
