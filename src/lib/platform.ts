export const isMac = (): boolean =>
  /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
