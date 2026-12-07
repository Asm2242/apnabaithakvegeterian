export function readDairyProduct(input) {
  const { name, pack, description = "", pricePaise = null, stock, published = false } = input || {};
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100) return null;
  if (typeof pack !== "string" || !pack.trim() || pack.trim().length > 40) return null;
  if (typeof description !== "string" || description.trim().length > 300) return null;
  if (pricePaise !== null && (!Number.isInteger(pricePaise) || pricePaise < 0 || pricePaise > 10000000)) return null;
  if (!Number.isInteger(stock) || stock < 0 || stock > 100000 || typeof published !== "boolean") return null;
  return { name: name.trim(), pack: pack.trim(), description: description.trim(), pricePaise, stock, published };
}

export function publicDairyProduct(row) {
  return {
    _id: String(row._id),
    name: row.name,
    pack: row.pack,
    description: row.description,
    pricePaise: row.pricePaise ?? null,
    inStock: row.stock > 0,
  };
}
