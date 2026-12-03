import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { memo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../lib/errors';
import { formatClock, splitHoursMinutes } from '../../lib/format';
import type { SortKind } from '../../lib/sortChapters';
import {
  totalDurationMs,
  useBookStore,
  type Chapter,
} from '../../store/useBookStore';

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const iconBtn = `rounded p-1 text-muted hover:text-fg ${focusRing}`;
const SORT_KINDS: SortKind[] = [
  'natural',
  'name',
  'track',
  'modified',
  'duration',
];

function TitleEditor({
  chapter,
  onDone,
}: {
  chapter: Chapter;
  /** `refocus`: return focus to the row (Enter/Esc), not after a click elsewhere. */
  onDone: (refocus: boolean) => void;
}) {
  const { t } = useTranslation();
  const rename = useBookStore((s) => s.renameChapter);
  const [draft, setDraft] = useState(chapter.title);
  // Set once the field is closed by Enter/Esc so the following blur does nothing.
  const closed = useRef(false);
  const finish = (save: boolean, refocus: boolean) => {
    if (closed.current) return;
    closed.current = true;
    if (save) rename(chapter.id, draft);
    onDone(refocus);
  };
  return (
    <input
      autoFocus
      type="text"
      className="input py-0.5"
      aria-label={t('editor.chapterTitle')}
      value={draft}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(true, false)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          if (e.nativeEvent.isComposing) return;
          finish(true, true);
        } else if (e.key === 'Escape') {
          e.stopPropagation();
          finish(false, true);
        }
      }}
    />
  );
}

const Row = memo(function Row({
  chapter,
  index,
}: {
  chapter: Chapter;
  index: number;
}) {
  const { t } = useTranslation();
  const remove = useBookStore((s) => s.removeChapter);
  const [editing, setEditing] = useState(false);
  const liRef = useRef<HTMLLIElement | null>(null);
  const onEditDone = (refocus: boolean) => {
    setEditing(false);
    if (refocus) requestAnimationFrame(() => liRef.current?.focus());
  };
  // Focus goes to the next row, else the previous one, else the Undo button.
  const removeAndFocus = () => {
    const li = liRef.current;
    const neighbour = (li?.nextElementSibling ??
      li?.previousElementSibling) as HTMLElement | null;
    if (neighbour) neighbour.focus();
    else
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[data-undo]')?.focus(),
      );
    remove(chapter.id);
  };
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: chapter.id });
  const err = chapter.probe?.error
    ? errorMessage(chapter.probe.error, t)
    : null;
  const ms = chapter.probe?.durationMs;
  return (
    <li
      ref={(el) => {
        liRef.current = el;
        setNodeRef(el);
      }}
      data-id={chapter.id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      tabIndex={0}
      onKeyDown={(e) => {
        if (
          e.target === e.currentTarget &&
          (e.key === 'Enter' || e.key === 'F2')
        ) {
          e.preventDefault();
          setEditing(true);
        }
      }}
      title={
        err ? [err.message, err.detail].filter(Boolean).join('\n') : undefined
      }
      className={`flex items-center gap-3 rounded-lg px-3 py-2 ${focusRing} ${
        isDragging ? 'relative z-10 shadow-lg' : ''
      } ${
        err
          ? 'bg-red-100 text-red-900 dark:bg-red-950/50 dark:text-red-200'
          : 'bg-surface'
      }`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={t('editor.dragHandle', { title: chapter.title })}
        className={`${iconBtn} cursor-grab touch-none`}
      >
        <span aria-hidden="true">≡</span>
      </button>
      <span className="w-8 text-right tabular-nums text-muted">
        {String(index + 1).padStart(2, '0')}
      </span>
      <div className="min-w-0 flex-1">
        {editing ? (
          <TitleEditor chapter={chapter} onDone={onEditDone} />
        ) : (
          <div className="truncate" onDoubleClick={() => setEditing(true)}>
            {chapter.title}
          </div>
        )}
        {err && (
          <div className="text-xs text-red-900 dark:text-red-200">
            {err.message}
          </div>
        )}
      </div>
      <span
        className={`tabular-nums ${
          err ? 'text-red-900 dark:text-red-200' : 'text-muted'
        }`}
      >
        {!err && ms != null ? formatClock(ms) : '–'}
      </span>
      <button
        type="button"
        className={iconBtn}
        aria-label={t('editor.remove', { title: chapter.title })}
        onClick={removeAndFocus}
      >
        <span aria-hidden="true">✕</span>
      </button>
    </li>
  );
});

function SortBar() {
  const { t } = useTranslation();
  const sort = useBookStore((s) => s.sort);
  const setSort = useBookStore((s) => s.setSort);
  const toggle = useBookStore((s) => s.toggleSortDirection);
  const manual = sort.kind === 'manual';
  return (
    <div className="mb-2 flex items-center gap-2">
      <label htmlFor="chapter-sort" className="text-sm text-muted">
        {t('editor.sort.label')}
      </label>
      <select
        id="chapter-sort"
        className="input w-auto py-1"
        value={sort.kind}
        onChange={(e) => setSort(e.target.value as SortKind)}
      >
        {manual && (
          <option value="manual" disabled>
            {t('editor.sort.manual')}
          </option>
        )}
        {SORT_KINDS.map((k) => (
          <option key={k} value={k}>
            {t(`editor.sort.${k}`)}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={`${iconBtn} disabled:opacity-50`}
        aria-label={t('editor.sort.reverse')}
        aria-pressed={sort.direction === 'desc'}
        disabled={manual}
        onClick={toggle}
      >
        <span aria-hidden="true">{sort.direction === 'asc' ? '↑' : '↓'}</span>
      </button>
    </div>
  );
}

function ChapterList() {
  const { t } = useTranslation();
  const chapters = useBookStore((s) => s.chapters);
  const reorder = useBookStore((s) => s.reorder);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const info = (id: unknown) => {
    const list = useBookStore.getState().chapters;
    const i = list.findIndex((c) => c.id === id);
    return {
      title: list[i]?.title ?? '',
      position: i + 1,
      total: list.length,
    };
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('editor.dnd.pickedUp', info(active.id)),
    onDragOver: ({ active, over }) =>
      over
        ? t('editor.dnd.movedTo', {
            ...info(active.id),
            position: info(over.id).position,
          })
        : undefined,
    onDragEnd: ({ active, over }) =>
      t('editor.dnd.dropped', {
        ...info(active.id),
        position: info(over?.id ?? active.id).position,
      }),
    onDragCancel: ({ active }) => t('editor.dnd.cancelled', info(active.id)),
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over) reorder(String(active.id), String(over.id));
  };
  const totalMs = totalDurationMs(chapters);
  const { hours, minutes } = splitHoursMinutes(totalMs);
  const duration =
    totalMs > 0 && hours === 0 && minutes === 0
      ? t('duration.lessThanMinute')
      : hours
        ? t('duration.hm', { hours, minutes })
        : t('duration.m', { minutes });
  return (
    <section
      className="flex min-h-0 flex-1 flex-col"
      aria-label={t('editor.chapters')}
    >
      <SortBar />
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: t('editor.dnd.instructions') },
        }}
      >
        <SortableContext
          items={chapters.map((c) => c.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="flex-1 space-y-1 scroll-thin overflow-y-auto p-1 pr-4">
            {chapters.map((c, i) => (
              <Row key={c.id} chapter={c} index={i} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <p className="pt-3 text-sm text-muted">
        {t('editor.total', { count: chapters.length, duration })}
      </p>
    </section>
  );
}

export default ChapterList;
