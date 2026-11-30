export const GITES = { soum: 'Le Soum', tech: 'Le Tech', suyen: 'Le Suyen', estaing: 'L’Estaing' };
export const MAX_DAILY_SLOTS = 2;
export const HOURS = [12,13,14,15,16,17,18,19,20,21,22,23,0,1];
export function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function exceedsDailyLimit(existingCount, requestedCount) {
  return existingCount + requestedCount > MAX_DAILY_SLOTS;
}
