/** Quanti sfondi distinti ruotano sulle schede cliente. */
export const CUSTOMER_TONE_COUNT = 2;

export function customerTone(index: number): number {
  return ((index % CUSTOMER_TONE_COUNT) + CUSTOMER_TONE_COUNT) % CUSTOMER_TONE_COUNT;
}
