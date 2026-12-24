import type { Prisma } from '@prisma/client';
import type { UserEntity } from './user.entity';

export const USER_REPOSITORY = 'USER_REPOSITORY';

export interface CreateUserData {
  email: string;
  passwordHash: string;
  name: string;
}

export interface IUserRepository {
  findByEmail(email: string): Promise<UserEntity | null>;
  findById(id: string): Promise<UserEntity | null>;
  /** Pass `tx` to create the user inside the caller's Prisma transaction. */
  create(
    data: CreateUserData,
    tx?: Prisma.TransactionClient,
  ): Promise<UserEntity>;
  update(
    id: string,
    data: Partial<Pick<UserEntity, 'language' | 'notificationsOn'>>,
  ): Promise<UserEntity>;
}
