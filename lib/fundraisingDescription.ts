export type FundraisingLine = { product: string; quantity: number; project?: string };

/** Quantità effettive della consegna, senza interpretare una causale libera. */
export function fundraisingDescription(lines: FundraisingLine[], project = "") {
  const quantity = (product: string) => lines
    .filter(line => line.product === product && Number.isInteger(line.quantity) && line.quantity > 0)
    .reduce((total, line) => total + line.quantity, 0);
  const panettoni = quantity("panettone");
  const candele = quantity("candela");
  const parts = [
    panettoni ? `${panettoni} ${panettoni === 1 ? "panettone solidale" : "panettoni solidali"}` : "",
    candele ? `${candele} ${candele === 1 ? "candela solidale" : "candele solidali"}` : "",
  ].filter(Boolean);
  if (!parts.length) return "";
  const initiative = project.trim() || lines.find(line => line.project?.trim())?.project?.trim();
  return (initiative ? initiative + ": " : "") + parts.join(" + ");
}
