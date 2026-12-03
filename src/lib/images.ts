export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

/** True when exactly one path is given and it has an image extension. */
export const isSingleImage = (paths: string[]): boolean =>
  paths.length === 1 &&
  IMAGE_EXTENSIONS.includes(paths[0].split('.').pop()?.toLowerCase() ?? '');
