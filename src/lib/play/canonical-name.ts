/** Agrupa variantes de impressão (Metal, Signature, …) no nome jogável. */
export function canonicalPlayCardName(name: string): string {
  let current = name.trim();
  let previous = "";
  while (current !== previous) {
    previous = current;
    current = current.replace(/\s+\([^)]*\)\s*$/u, "").trim();
  }
  return current;
}

export function uniqueCanonicalNames(names: Iterable<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of names) {
    const canonical = canonicalPlayCardName(name);
    if (!canonical) {
      continue;
    }
    const key = canonical.toLocaleLowerCase("en");
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(canonical);
  }
  return result.sort((a, b) => a.localeCompare(b, "en"));
}
