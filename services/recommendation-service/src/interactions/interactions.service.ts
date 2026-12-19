import { Injectable, NotFoundException } from '@nestjs/common';
import { isUniqueViolation } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInteractionDto } from './interactions.dto';

export interface ProjectStats {
  views24h: number;
  likes: number;
}

@Injectable()
export class InteractionsService {
  constructor(private readonly prisma: PrismaService) {}

  async record(userId: string, dto: CreateInteractionDto, now = new Date(),eventId?:string) {
    const project=await this.prisma.catalogProject.findFirst({where:{projectId:dto.projectId,eventId}});
    if(!project||await this.prisma.eventRef.findFirst({where:{eventId:project.eventId,status:"cancelled"}}))throw new NotFoundException("PROJECT_NOT_FOUND");
    if (dto.type === 'unlike') {
      await this.prisma.interaction.deleteMany({ where: { userId, projectId: dto.projectId, type: 'like' } });
      return { ok: true, liked: false };
    }
    const bucket = dto.type === 'like' ? 'like' : now.toISOString().slice(0, 13);
    try {
      await this.prisma.interaction.create({ data: { userId, projectId: dto.projectId, type: dto.type, bucket } });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err; // already counted → fine
    }
    return { ok: true, ...(dto.type === 'like' ? { liked: true } : {}) };
  }

  /** views in the last 24 h and all-time likes, per project */
  async stats(now = new Date()): Promise<Map<string, ProjectStats>> {
    const since = new Date(now.getTime() - 24 * 3600_000);
    const rows = await this.prisma.interaction.findMany({
      where: { OR: [{ type: 'like' }, { type: 'view', createdAt: { gte: since } }] },
    });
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
    const rows = await this.prisma.interaction.findMany({ where: { userId, type: 'like' } });
    return new Set(rows.map((r) => r.projectId));
  }
}
