import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CreateUserData,
  IUserRepository,
} from '../domain/user.repository.interface';
import type { UserEntity } from '../domain/user.entity';

@Injectable()
export class UserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findById(id: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  create(
    data: CreateUserData,
    tx?: Prisma.TransactionClient,
  ): Promise<UserEntity> {
    return (tx ?? this.prisma).user.create({ data });
  }

  update(
    id: string,
    data: Partial<Pick<UserEntity, 'language' | 'notificationsOn'>>,
  ): Promise<UserEntity> {
    return this.prisma.user.update({ where: { id }, data });
  }
}
