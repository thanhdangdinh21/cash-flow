import type { IUserRepository } from '../../users/domain/user.repository.interface';

/** Emails are stored lowercase, so A@x.com and a@x.com are one account. */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/**
 * Tries the email exactly as typed first, so accounts created before emails
 * were normalized can still sign in with their original capitalization.
 */
export async function findUserByEmail(users: IUserRepository, email: string) {
  return (
    (await users.findByEmail(email)) ??
    (await users.findByEmail(normalizeEmail(email)))
  );
}
