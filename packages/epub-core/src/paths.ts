/** Separa "cap1.xhtml#nota" en ruta y fragmento. */
export function splitHref(href: string): { path: string; fragment: string } {
  const i = href.indexOf("#");
  return i < 0 ? { path: href, fragment: "" } : { path: href.slice(0, i), fragment: href.slice(i + 1) };
}

/** Resuelve una ruta relativa al archivo que la contiene, dentro del ZIP. Devuelve null si es externa. */
export function resolveHref(fromFile: string, href: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) return null;
  const { path } = splitHref(href);
  if (!path) return fromFile;
  let decoded = path.split("?")[0]!;
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Un "%" suelto en el nombre: se usa tal cual.
  }
  const parts = decoded.startsWith("/") ? [] : fromFile.split("/").slice(0, -1);
  for (const part of decoded.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return parts.join("/");
}
