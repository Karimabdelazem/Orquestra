import { Injectable, NotFoundException } from '@nestjs/common';
import type { Exhibitor, Prisma } from '../generated/prisma/client';
import { AuthUser } from '../common/roles';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertExhibitorDto } from './dto/exhibitor.dto';

const toResponse = (e: Exhibitor) => ({
  id: e.id,
  userId: e.userId,
  displayName: e.displayName,
  bio: e.bio ?? null,
  website: e.website ?? null,
  logoUrl: e.logoUrl ?? null,
  contactEmail: e.contactEmail ?? null,
});

@Injectable()
export class ExhibitorsService {
  constructor(private readonly prisma: PrismaService) {}

  async upsertMine(dto: UpsertExhibitorDto, user: AuthUser) {
    // Only overwrite the fields the client sent, so a partial PUT keeps the rest of the profile.
    const update: Prisma.ExhibitorUpdateInput = { displayName: dto.displayName };
    if (dto.bio !== undefined) update.bio = dto.bio;
    if (dto.website !== undefined) update.website = dto.website;
    if (dto.logoUrl !== undefined) update.logoUrl = dto.logoUrl;
    if (dto.contactEmail !== undefined) update.contactEmail = dto.contactEmail;
    if (user.organizationId !== undefined) update.organizationId = user.organizationId;

    const doc = await this.prisma.exhibitor.upsert({
      where: { userId: user.sub },
      update,
      create: {
        userId: user.sub,
        organizationId: user.organizationId ?? null,
        displayName: dto.displayName,
        bio: dto.bio ?? null,
        website: dto.website ?? null,
        logoUrl: dto.logoUrl ?? null,
        contactEmail: dto.contactEmail ?? null,
      },
    });
    return toResponse(doc);
  }

  async getMine(user: AuthUser) {
    const doc = await this.prisma.exhibitor.findUnique({ where: { userId: user.sub } });
    if (!doc) throw new NotFoundException({ code: 'EXHIBITOR_PROFILE_MISSING', message: 'Create your exhibitor profile first' });
    return toResponse(doc);
  }

  async findOne(id: string) {
    const doc = await this.prisma.exhibitor.findUnique({ where: { id } });
    if (!doc) throw new NotFoundException({ code: 'EXHIBITOR_NOT_FOUND', message: `Exhibitor ${id} not found` });
    return toResponse(doc);
  }
}
