/** An unavailable balance is not proof of insufficient funds; wallet/RPC preflight remains authoritative. */
export function isKnownBalanceLow(balance: string | number | null | undefined, required: number): boolean {
  if (balance == null || balance === "") return false;
  const amount = Number(balance);
  return Number.isFinite(amount) && amount >= 0 && amount < required;
}
