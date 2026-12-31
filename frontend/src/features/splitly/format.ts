// Display the server's decimal strings without converting large sums to floating point.
export function formatAmount(amount: string): string {
    const [whole, decimal = ""] = amount.split(".");
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + decimal.padEnd(2, "0");
}

export function balanceLabel(amount: string): "Owed to member" | "Member owes" | "Settled" {
    if (/^[-+]?0+(\.0+)?$/.test(amount)) return "Settled";
    return amount.startsWith("-") ? "Member owes" : "Owed to member";
}
