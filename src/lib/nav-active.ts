/** The URL is the only source of which area is current. */
export function isNavActive(pathname: string, href: string): boolean {
  if (href === "/collection") {
    return pathname === "/collection" || pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
