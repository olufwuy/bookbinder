import { getVersion } from '@tauri-apps/api/app';
import { open } from '@tauri-apps/plugin-dialog';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../../components/Modal';
import { openLogDir } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { SETTING_OPTIONS, type Settings } from '../../lib/settings';
import { useBookStore } from '../../store/useBookStore';
import { useSettingsStore } from '../../store/useSettingsStore';

// Language names stay in their own language in every UI language (proper names), so they are not i18n keys.
const LANGUAGE_NAMES = { en: 'English', ru: 'Русский', sl: 'Slovenščina' };

interface Option<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

function Section({
  legend,
  children,
}: {
  legend: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="space-y-2 rounded-2xl bg-surface p-4">
      <legend className="px-1 text-sm font-semibold text-muted">
        {legend}
      </legend>
      {children}
    </fieldset>
  );
}

function Radios<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <Section legend={legend}>
      {options.map((o) => (
        <label key={o.value} className="flex cursor-pointer items-start gap-3">
          <input
            type="radio"
            name={name}
            className="mt-1 accent-indigo-600"
            checked={value === o.value}
            onChange={() => onChange(o.value)}
          />
          <span>
            {o.label}
            {o.hint && (
              <span className="block text-sm text-muted">{o.hint}</span>
            )}
          </span>
        </label>
      ))}
    </Section>
  );
}

function SelectField<T extends string>({
  id,
  label,
  options,
  value,
  onChange,
}: {
  id: string;
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface p-4">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <select
        id={id}
        className="input w-auto"
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function SettingsScreen() {
  const { t } = useTranslation();
  const settings = useSettingsStore();
  const set = settings.set;
  const close = useBookStore((s) => s.closeSettings);
  const [confirmReset, setConfirmReset] = useState(false);
  const [version, setVersion] = useState('');
  const [logError, setLogError] = useState<string | null>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    backRef.current?.focus();
    return () => {
      // The screen below is un-hidden after this unmount: focus its gear then.
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[data-settings-button]')?.focus(),
      );
    };
  }, []);
  useEffect(() => {
    if (confirmReset) return; // the modal handles Esc itself
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmReset, close]);
  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => undefined);
  }, []);

  const opts = <K extends keyof typeof SETTING_OPTIONS>(
    key: K,
    label: (v: (typeof SETTING_OPTIONS)[K][number]) => string,
  ): Option<(typeof SETTING_OPTIONS)[K][number]>[] =>
    SETTING_OPTIONS[key].map((value) => ({ value, label: label(value) }));
  const bind = <K extends keyof Settings>(key: K) => ({
    value: settings[key],
    onChange: (v: Settings[K]) => set(key, v),
  });

  const chooseFolder = async () => {
    try {
      const dir = await open({
        directory: true,
        multiple: false,
        title: t('settings.output.dialogTitle'),
        defaultPath: settings.outputFolder ?? undefined,
      });
      if (typeof dir === 'string') set('outputFolder', dir);
    } catch {
      // The old folder stays.
    }
  };

  const example = settings.fileNameTemplate
    .split('{author}')
    .join(t('settings.template.exampleAuthor'))
    .split('{title}')
    .join(t('settings.template.exampleTitle'));

  return (
    <main className="flex h-screen flex-col px-6 py-4">
      <header className="mb-3 flex items-center gap-3">
        <button
          ref={backRef}
          type="button"
          className="btn-secondary"
          onClick={close}
        >
          {t('settings.back')}
        </button>
        <h1 className="text-xl font-semibold text-accent">
          {t('settings.title')}
        </h1>
      </header>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pr-3">
        <div className="mx-auto max-w-2xl space-y-4 pb-6">
          <SelectField
            id="set-language"
            label={t('settings.language.label')}
            options={opts('language', (v) =>
              v === 'system'
                ? t('settings.language.system')
                : LANGUAGE_NAMES[v],
            )}
            {...bind('language')}
          />
          <SelectField
            id="set-theme"
            label={t('settings.theme.label')}
            options={opts('theme', (v) => t(`settings.theme.${v}`))}
            {...bind('theme')}
          />

          <Section legend={t('settings.output.label')}>
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="radio"
                name="set-output"
                className="accent-indigo-600"
                checked={settings.outputFolder === null}
                onChange={() => set('outputFolder', null)}
              />
              {t('settings.output.nextToSource')}
            </label>
            <div className="flex items-center gap-3">
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name="set-output"
                  className="accent-indigo-600"
                  checked={settings.outputFolder !== null}
                  onChange={() => {
                    if (settings.outputFolder === null) void chooseFolder();
                  }}
                />
                {t('settings.output.custom')}
              </label>
              <span
                className="min-w-0 flex-1 truncate text-sm text-muted"
                title={settings.outputFolder ?? undefined}
                dir="rtl"
              >
                <bdi>{settings.outputFolder ?? t('settings.output.none')}</bdi>
              </span>
              <button
                type="button"
                className="btn-secondary shrink-0 py-1"
                onClick={() => void chooseFolder()}
              >
                {t('settings.output.choose')}
              </button>
            </div>
          </Section>

          <div className="space-y-2 rounded-2xl bg-surface p-4">
            <label htmlFor="set-template" className="font-semibold">
              {t('settings.template.label')}
            </label>
            <input
              id="set-template"
              type="text"
              className="input"
              value={settings.fileNameTemplate}
              onChange={(e) => set('fileNameTemplate', e.target.value)}
              aria-describedby="set-template-hint"
            />
            <p id="set-template-hint" className="text-sm text-muted">
              {t('settings.template.hint')}
            </p>
            <p className="break-all text-sm" aria-live="polite">
              {t('settings.template.example', { name: `${example}.m4b` })}
            </p>
          </div>

          <Radios
            name="set-quality"
            legend={t('settings.quality.label')}
            options={SETTING_OPTIONS.quality.map((v) => ({
              value: v,
              label: t(`settings.quality.${v}`),
              hint: t(`settings.quality.${v}Hint`),
            }))}
            {...bind('quality')}
          />
          <Radios
            name="set-chapters"
            legend={t('settings.chapterTitles.label')}
            options={opts('chapterTitles', (v) =>
              t(`settings.chapterTitles.${v}`),
            )}
            {...bind('chapterTitles')}
          />
          <SelectField
            id="set-sort"
            label={t('settings.defaultSort.label')}
            options={opts('defaultSort', (v) => t(`editor.sort.${v}`))}
            {...bind('defaultSort')}
          />
          <Radios
            name="set-subfolders"
            legend={t('settings.subfolders.label')}
            options={opts('includeSubfolders', (v) =>
              t(`settings.subfolders.${v}`),
            )}
            {...bind('includeSubfolders')}
          />
          <Radios
            name="set-after"
            legend={t('settings.afterFinish.label')}
            options={opts('afterFinish', (v) => t(`settings.afterFinish.${v}`))}
            {...bind('afterFinish')}
          />
          <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-surface p-4 font-semibold">
            <input
              type="checkbox"
              role="switch"
              className="h-4 w-4 accent-indigo-600"
              checked={settings.preventSleep}
              onChange={(e) => set('preventSleep', e.target.checked)}
            />
            {t('settings.preventSleep.label')}
          </label>

          <div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setConfirmReset(true)}
            >
              {t('settings.reset')}
            </button>
          </div>

          <Section legend={t('settings.about.label')}>
            <p className="font-semibold">{t('app.name')}</p>
            {version && (
              <p className="text-sm">
                {t('settings.about.version', { version })}
              </p>
            )}
            <p className="text-sm">{t('settings.about.ffmpeg')}</p>
            <p className="text-sm">{t('settings.about.license')}</p>
            {/* phase 11: link to GitHub */}
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                void openLogDir().then(
                  () => setLogError(null),
                  (e: unknown) => setLogError(errorMessage(e, t).message),
                )
              }
            >
              {t('common.openLogs')}
            </button>
            {logError && (
              <p
                role="alert"
                className="text-sm text-red-700 dark:text-red-300"
              >
                {logError}
              </p>
            )}
          </Section>
        </div>
      </div>
      {confirmReset && (
        <Modal
          title={t('settings.resetQuestion')}
          onClose={() => setConfirmReset(false)}
        >
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setConfirmReset(false)}
          >
            {t('common.cancel')}
          </button>
          <button
            data-autofocus
            type="button"
            className="btn-primary"
            onClick={() => {
              settings.reset();
              setConfirmReset(false);
            }}
          >
            {t('settings.resetConfirm')}
          </button>
        </Modal>
      )}
    </main>
  );
}

export default SettingsScreen;
