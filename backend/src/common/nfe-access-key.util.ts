export const ACCESS_KEY_PATTERN = /^\d{44}$/;

export function accessKeyCheckDigit(firstDigits: string): number {
  let weight = 2;
  let sum = 0;
  for (let index = firstDigits.length - 1; index >= 0; index -= 1) {
    sum += Number(firstDigits[index]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

export function isValidAccessKey(value: string): boolean {
  if (!ACCESS_KEY_PATTERN.test(value)) {
    return false;
  }
  return accessKeyCheckDigit(value.slice(0, 43)) === Number(value[43]);
}
