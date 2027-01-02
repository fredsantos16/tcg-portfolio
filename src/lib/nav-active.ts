/** The URL is the only source of which area is current. */
export function isNavActive(pathname: string, href: string): boolean {
  if (href === "/collection") {
    return (
      pathname === "/collection" ||
      pathname === "/" ||
      pathname === "/deck" ||
      pathname.startsWith("/deck/") ||
      pathname === "/wishlist" ||
      pathname.startsWith("/wishlist/") ||
      pathname === "/copia" ||
      pathname.startsWith("/copia/")
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
