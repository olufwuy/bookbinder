import { useCallback } from 'react';
import ConfirmOpenModal from './features/import/ConfirmOpenModal';
import DropOverlay from './features/import/DropOverlay';
import StartScreen from './features/import/StartScreen';
import SubfolderModal from './features/import/SubfolderModal';
import { useWindowDrop } from './features/import/useWindowDrop';
import CloseGuard from './features/convert/CloseGuard';
import ConvertErrorScreen from './features/convert/ConvertErrorScreen';
import ConvertScreen from './features/convert/ConvertScreen';
import DoneScreen from './features/convert/DoneScreen';
import EditorScreen from './features/editor/EditorScreen';
import { useHotkeys } from './features/hotkeys/useHotkeys';
import SettingsScreen from './features/settings/SettingsScreen';
import { useApplySettings } from './features/settings/useApplySettings';
import { isSingleImage } from './lib/images';
import { useBookStore } from './store/useBookStore';
import { useSettingsStore } from './store/useSettingsStore';

function App() {
  const screen = useBookStore((s) => s.screen);
  const prompt = useBookStore((s) => s.subfolderPrompt);
  const settingsOpen = useBookStore((s) => s.settingsOpen);
  const loaded = useSettingsStore((s) => s.loaded);
  useApplySettings();
  useHotkeys();
  const confirming = useBookStore((s) => s.confirmPaths !== null);
  // On the editor a single image replaces the cover instead of opening a book.
  const onDrop = useCallback((p: string[]) => {
    const s = useBookStore.getState();
    if (s.subfolderPrompt || s.confirmPaths !== null || s.settingsOpen) return; // a modal or settings is open
    if (s.screen === 'convert' || s.screen === 'convertError') return;
    if (s.screen === 'editor' && isSingleImage(p)) void s.replaceCover(p[0]);
    else void s.openPaths(p);
  }, []);
  const dragged = useWindowDrop(onDrop);
  const droppable =
    screen !== 'convert' && screen !== 'convertError' && !settingsOpen;
  const coverDrop =
    screen === 'editor' && dragged !== null && isSingleImage(dragged);
  // Wait for the saved language and theme to avoid a flash of the defaults.
  if (!loaded) return null;
  return (
    <>
      {settingsOpen && <SettingsScreen />}
      <div hidden={settingsOpen}>
        {screen === 'start' && <StartScreen />}
        {screen === 'editor' && <EditorScreen coverDrop={coverDrop} />}
        {screen === 'convert' && <ConvertScreen />}
        {screen === 'done' && <DoneScreen />}
        {screen === 'convertError' && <ConvertErrorScreen />}
      </div>
      {dragged !== null && !coverDrop && droppable && <DropOverlay />}
      <CloseGuard />
      {prompt && <SubfolderModal />}
      {confirming && !prompt && <ConfirmOpenModal />}
    </>
  );
}

export default App;
