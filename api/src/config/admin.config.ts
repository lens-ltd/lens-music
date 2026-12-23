/** The address of the first admin. Every seed that looks the admin up uses this. */
export const adminEmail = (): string =>
  (process.env.ADMIN_EMAIL || 'info@lens.rw').trim().toLowerCase();
