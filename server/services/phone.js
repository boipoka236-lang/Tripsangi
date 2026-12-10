export function normalizeInternationalPhone(value) {
  if (typeof value !== 'string') return '';
  const normalized = value.trim().replace(/[\s()-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : '';
}
