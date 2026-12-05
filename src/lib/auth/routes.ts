const PROTECTED = ["/belajar", "/profil"];
const AUTH_PAGES = ["/masuk", "/daftar"];
/** "Coba tanpa akun": the trial pages for visitors. Each has the same path under /belajar. */
const GUEST = "/coba";

const isUnder = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** Where the proxy sends a request for `path`, or null to let it through. */
export function authRedirect(path: string, loggedIn: boolean): string | null {
  if (loggedIn) {
    if (isUnder(path, GUEST)) return `/belajar${path.slice(GUEST.length)}`;
    if (AUTH_PAGES.some((p) => isUnder(path, p))) return "/belajar";
    return null;
  }
  return PROTECTED.some((p) => isUnder(path, p)) ? "/masuk" : null;
}
