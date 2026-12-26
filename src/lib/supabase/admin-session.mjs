// O admin guarda o login num cookie só dele: assim o admin e uma clínica ficam abertos juntos no mesmo aparelho.
export const ADMIN_SESSION_OPTIONS = { cookieOptions: { name: "nexawi-admin-auth" } };

export function isAdminSessionPath(path) {
  return /^\/(dashboard-admin|admin|login)(?:[/?#]|$)/.test(String(path || ""));
}
