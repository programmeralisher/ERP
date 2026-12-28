import * as React from "react";

const KEY = "erp-at:admin";
const PREFIX = "#/admin/";
const read = () =>
  window.location.hash.startsWith(PREFIX) ? window.location.hash.slice(PREFIX.length) : null;

/**
 * The portal page, such as "users" or "users/ABCD2345". It is kept in the address,
 * so the back button works, and on the device, so the app reopens where it was.
 */
export function useAdminPage() {
  const [page, setPage] = React.useState(
    () => read() ?? window.localStorage.getItem(KEY) ?? "dashboard",
  );
  React.useEffect(() => {
    if (read() === null) window.history.replaceState(window.history.state, "", PREFIX + page);
    const change = () => setPage(read() ?? "dashboard");
    window.addEventListener("hashchange", change);
    return () => {
      window.removeEventListener("hashchange", change);
      window.history.replaceState(window.history.state, "", window.location.pathname);
    };
    // Only on opening the portal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  React.useEffect(() => {
    window.localStorage.setItem(KEY, page);
    window.scrollTo(0, 0);
  }, [page]);

  const go = (next: string) => {
    window.location.hash = PREFIX.slice(1) + next;
  };
  return [page, go] as const;
}
