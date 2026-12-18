export function formatNaira(amount: number): string {
  return `₦${amount.toLocaleString('en-US')}`;
}

export function formatPrice(min: number, max?: number): string {
  if (min === 0 && (max === undefined || max === 0)) return 'Free';
  if (max !== undefined && max > min) return `From ${formatNaira(min)}`;
  return formatNaira(min);
}