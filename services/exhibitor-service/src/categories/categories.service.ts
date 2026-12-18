import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { isDuplicateKeyError } from '../common/mongo-errors';
import { slugify } from '../common/slug';
import { CreateCategoryDto } from './dto/category.dto';
import { Category, CategoryDocument } from './category.schema';

@Injectable()
export class CategoriesService {
  constructor(@InjectModel(Category.name) private readonly categories: Model<CategoryDocument>) {}

  async list(eventId: string) {
    const rows = await this.categories.find({ eventId }).sort({ name: 1 }).lean().exec();
    return rows.map((c) => ({ id: String(c._id), eventId: c.eventId, name: c.name, slug: c.slug, description: c.description ?? null }));
  }

  async create(dto: CreateCategoryDto) {
    try {
      const c = await this.categories.create({ ...dto, slug: slugify(dto.name) });
      return { id: String(c._id), eventId: c.eventId, name: c.name, slug: c.slug, description: c.description ?? null };
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ConflictException({ code: 'CATEGORY_EXISTS', message: `"${dto.name}" already exists for this event` });
      }
      throw err;
    }
  }

  /** If the organizer defined categories for the event, a project must use one of them. */
  async assertCategoryAllowed(eventId: string, slug: string): Promise<void> {
    const count = await this.categories.countDocuments({ eventId }).exec();
    if (count === 0) return; // event without categories → any category is fine
    const exists = await this.categories.exists({ eventId, slug }).exec();
    if (!exists) {
      throw new BadRequestException({ code: 'UNKNOWN_CATEGORY', message: `Category "${slug}" is not offered by this event` });
    }
  }
}
