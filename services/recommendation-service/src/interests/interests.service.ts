import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateInterestsDto } from './interests.dto';

@Injectable()
export class InterestsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string) {
    const p = await this.prisma.interestProfile.findUnique({ where: { userId } });
    return { userId, categories: p?.categories ?? [], tags: p?.tags ?? [], updatedAt: p?.updatedAt ?? null };
  }

  async set(userId: string, dto: UpdateInterestsDto) {
    const p = await this.prisma.interestProfile.upsert({
      where: { userId },
      create: { userId, categories: dto.categories, tags: dto.tags },
      update: { categories: dto.categories, tags: dto.tags },
    });
    return { userId, categories: p.categories, tags: p.tags, updatedAt: p.updatedAt };
  }
}
