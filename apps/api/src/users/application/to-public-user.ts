import type { UserEntity } from '../domain/user.entity';

/** The only user fields the API returns. Never includes passwordHash. */
export function toPublicUser(user: UserEntity) {
  const { id, email, name, avatarUrl, language, theme, notificationsOn } = user;
  return { id, email, name, avatarUrl, language, theme, notificationsOn };
}
