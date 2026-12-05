/** Focuses the chapter row with the given id once React has rendered it. */
export const focusRow = (id: string): void => {
  requestAnimationFrame(() =>
    document
      .querySelector<HTMLElement>(`li[data-id="${CSS.escape(id)}"]`)
      ?.focus(),
  );
};

/** Before a row is removed: focus goes to the next row, else the previous one, else the Undo button. */
export const focusAfterRemove = (li: HTMLElement | null): void => {
  const neighbour = (li?.nextElementSibling ??
    li?.previousElementSibling) as HTMLElement | null;
  if (neighbour) neighbour.focus();
  else
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('[data-undo]')?.focus(),
    );
};
