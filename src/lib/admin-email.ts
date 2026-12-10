export const ADMIN_EMAIL = "yahayazaid2021@gmail.com";

export function isAllowedAdminEmail(email: unknown): boolean {
  return typeof email === "string" && email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function assertAllowedAdminEmail(email: unknown): void {
  if (!isAllowedAdminEmail(email)) {
    throw new Error(`Only ${ADMIN_EMAIL} can use administrator actions.`);
  }
}
