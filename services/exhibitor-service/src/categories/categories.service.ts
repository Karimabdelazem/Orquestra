import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { isUniqueViolation } from '../common/prisma-errors';
import { slugify } from '../common/slug';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(eventId: string) {
    const rows = await this.prisma.category.findMany({ where: { eventId }, orderBy: { name: 'asc' } });
    return rows.map((c) => ({ id: c.id, eventId: c.eventId, name: c.name, slug: c.slug, description: c.description ?? null }));
  }

  async create(dto: CreateCategoryDto) {
    try {
      const c = await this.prisma.category.create({
        data: { eventId: dto.eventId, name: dto.name, slug: slugify(dto.name), description: dto.description ?? null },
      });
      return { id: c.id, eventId: c.eventId, name: c.name, slug: c.slug, description: c.description ?? null };
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException({ code: 'CATEGORY_EXISTS', message: `"${dto.name}" already exists for this event` });
      }
      throw err;
    }
  }

  /** If the organizer defined categories for the event, a project must use one of them. */
  async assertCategoryAllowed(eventId: string, slug: string): Promise<void> {
    const count = await this.prisma.category.count({ where: { eventId } });
    if (count === 0) return; // event without categories → any category is fine
    const exists = await this.prisma.category.findFirst({ where: { eventId, slug }, select: { id: true } });
    if (!exists) {
      throw new BadRequestException({ code: 'UNKNOWN_CATEGORY', message: `Category "${slug}" is not offered by this event` });
    }
  }
}
