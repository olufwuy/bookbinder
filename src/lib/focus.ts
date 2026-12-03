/** Focuses the chapter row with the given id once React has rendered it. */
export const focusRow = (id: string): void => {
  requestAnimationFrame(() =>
    document
      .querySelector<HTMLElement>(`li[data-id="${CSS.escape(id)}"]`)
      ?.focus(),
  );
};
