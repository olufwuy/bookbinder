import { useCallback } from 'react';
import ConfirmOpenModal from './features/import/ConfirmOpenModal';
import DropOverlay from './features/import/DropOverlay';
import StartScreen from './features/import/StartScreen';
import SubfolderModal from './features/import/SubfolderModal';
import { useWindowDrop } from './features/import/useWindowDrop';
import EditorScreen from './features/editor/EditorScreen';
import { useBookStore } from './store/useBookStore';

function App() {
  const screen = useBookStore((s) => s.screen);
  const prompt = useBookStore((s) => s.subfolderPrompt);
  const confirming = useBookStore((s) => s.confirmPaths !== null);
  const openPaths = useBookStore((s) => s.openPaths);
  const onDrop = useCallback((p: string[]) => void openPaths(p), [openPaths]);
  const dragging = useWindowDrop(onDrop);
  return (
    <>
      {screen === 'start' ? <StartScreen /> : <EditorScreen />}
      {dragging && <DropOverlay />}
      {prompt && <SubfolderModal />}
      {confirming && !prompt && <ConfirmOpenModal />}
    </>
  );
}

export default App;
