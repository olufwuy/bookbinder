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
import { isSingleImage } from './lib/images';
import { useBookStore } from './store/useBookStore';

function App() {
  const screen = useBookStore((s) => s.screen);
  const prompt = useBookStore((s) => s.subfolderPrompt);
  const confirming = useBookStore((s) => s.confirmPaths !== null);
  // On the editor a single image replaces the cover instead of opening a book.
  const onDrop = useCallback((p: string[]) => {
    const s = useBookStore.getState();
    if (s.subfolderPrompt || s.confirmPaths !== null) return; // a modal is open
    if (s.screen === 'convert' || s.screen === 'convertError') return;
    if (s.screen === 'editor' && isSingleImage(p)) void s.replaceCover(p[0]);
    else void s.openPaths(p);
  }, []);
  const dragged = useWindowDrop(onDrop);
  const droppable = screen !== 'convert' && screen !== 'convertError';
  const coverDrop =
    screen === 'editor' && dragged !== null && isSingleImage(dragged);
  return (
    <>
      {screen === 'start' && <StartScreen />}
      {screen === 'editor' && <EditorScreen coverDrop={coverDrop} />}
      {screen === 'convert' && <ConvertScreen />}
      {screen === 'done' && <DoneScreen />}
      {screen === 'convertError' && <ConvertErrorScreen />}
      {dragged !== null && !coverDrop && droppable && <DropOverlay />}
      <CloseGuard />
      {prompt && <SubfolderModal />}
      {confirming && !prompt && <ConfirmOpenModal />}
    </>
  );
}

export default App;
