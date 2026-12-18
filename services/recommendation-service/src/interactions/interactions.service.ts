import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { isDuplicateKeyError } from '../common/mongo-errors';
import { CreateInteractionDto } from './interactions.dto';
import { Interaction, InteractionDocument } from './interaction.schema';

export interface ProjectStats {
  views24h: number;
  likes: number;
}

@Injectable()
export class InteractionsService {
  constructor(@InjectModel(Interaction.name) private readonly interactions: Model<InteractionDocument>) {}

  async record(userId: string, dto: CreateInteractionDto, now = new Date()) {
    if (dto.type === 'unlike') {
      await this.interactions.deleteMany({ userId, projectId: dto.projectId, type: 'like' });
      return { ok: true, liked: false };
    }
    const bucket = dto.type === 'like' ? 'like' : now.toISOString().slice(0, 13);
    try {
      await this.interactions.create({ userId, projectId: dto.projectId, type: dto.type, bucket });
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err; // already counted → fine
    }
    return { ok: true, ...(dto.type === 'like' ? { liked: true } : {}) };
  }

  /** views in the last 24 h and all-time likes, per project */
  async stats(now = new Date()): Promise<Map<string, ProjectStats>> {
    const since = new Date(now.getTime() - 24 * 3600_000);
    const rows = await this.interactions
      .find({ $or: [{ type: 'like' }, { type: 'view', createdAt: { $gte: since } }] })
      .lean()
      .exec();
    const map = new Map<string, ProjectStats>();
    for (const r of rows) {
      const s = map.get(r.projectId) ?? { views24h: 0, likes: 0 };
      if (r.type === 'view') s.views24h++;
      else s.likes++;
      map.set(r.projectId, s);
    }
    return map;
  }

  async likedBy(userId: string): Promise<Set<string>> {
    const rows = await this.interactions.find({ userId, type: 'like' }).lean().exec();
    return new Set(rows.map((r) => r.projectId));
  }
}
