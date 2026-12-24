import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

// Copies the global DefaultCategory master list into a user's own categories.
// Called at signup, and lazily from ListCategoriesUseCase for users created
// before the defaults existed.
@Injectable()
export class SeedDefaultCategoriesUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /** Pass `tx` to seed inside the caller's Prisma transaction (signup). */
  async execute(userId: string, tx?: Prisma.TransactionClient): Promise<void> {
    if (tx) return this.copyDefaults(tx, userId);
    await this.prisma.$transaction((own) => this.copyDefaults(own, userId));
  }

  private async copyDefaults(tx: Prisma.TransactionClient, userId: string) {
    const defaults = await tx.defaultCategory.findMany({
      include: { subCategories: true },
    });

    for (const d of defaults) {
      await tx.category.create({
        data: {
          userId,
          name: d.name,
          icon: d.icon,
          accountType: d.accountType,
          isDefault: true,
          subCategories: {
            create: d.subCategories.map((s) => ({
              name: s.name,
              isDefault: true,
            })),
          },
        },
      });
    }
  }
}
