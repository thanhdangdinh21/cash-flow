import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../prisma/prisma.service';
import { USER_REPOSITORY } from '../../../users/domain/user.repository.interface';
import type { IUserRepository } from '../../../users/domain/user.repository.interface';
import { SeedDefaultAccountsUseCase } from '../../../accounts/application/use-cases/seed-default-accounts.use-case';
import { SeedDefaultCategoriesUseCase } from '../../../categories/application/use-cases/seed-default-categories.use-case';
import type { RegisterDto } from '../dtos/register.dto';
import { findUserByEmail, normalizeEmail } from '../find-user-by-email';

@Injectable()
export class RegisterUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: IUserRepository,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly seedAccounts: SeedDefaultAccountsUseCase,
    private readonly seedCategories: SeedDefaultCategoriesUseCase,
  ) {}

  async execute(dto: RegisterDto) {
    const existing = await findUserByEmail(this.users, dto.email);
    if (existing) throw new ConflictException('Email already in use');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.createSeededUser(dto, passwordHash);

    return {
      accessToken: this.jwt.sign({ sub: user.id, email: user.email }),
      language: user.language,
    };
  }

  /** User, default accounts and default categories: all of them or none. */
  private async createSeededUser(dto: RegisterDto, passwordHash: string) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const user = await this.users.create(
            { email: normalizeEmail(dto.email), passwordHash, name: dto.name },
            tx,
          );
          await this.seedAccounts.execute(tx, user.id, dto.currencyCode);
          await this.seedCategories.execute(user.id, tx);
          return user;
        },
        // Many small inserts; the 5 s default is tight on a remote database
        { timeout: 20_000 },
      );
    } catch (error) {
      // Two signups with the same email at once: the unique index decides
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email already in use');
      }
      throw error;
    }
  }
}
