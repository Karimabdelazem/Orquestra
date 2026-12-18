import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuthUser } from '../common/roles';
import { UpsertExhibitorDto } from './dto/exhibitor.dto';
import { Exhibitor, ExhibitorDocument } from './exhibitor.schema';

type Stored = Exhibitor & { _id: unknown };
const toResponse = (e: Stored) => ({
  id: String(e._id),
  userId: e.userId,
  displayName: e.displayName,
  bio: e.bio ?? null,
  website: e.website ?? null,
  logoUrl: e.logoUrl ?? null,
  contactEmail: e.contactEmail ?? null,
});

@Injectable()
export class ExhibitorsService {
  constructor(@InjectModel(Exhibitor.name) private readonly exhibitors: Model<ExhibitorDocument>) {}

  async upsertMine(dto: UpsertExhibitorDto, user: AuthUser) {
    const doc = await this.exhibitors
      .findOneAndUpdate(
        { userId: user.sub },
        { $set: { ...dto, organizationId: user.organizationId } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      )
      .lean()
      .exec();
    return toResponse(doc as Stored);
  }

  async getMine(user: AuthUser) {
    const doc = await this.exhibitors.findOne({ userId: user.sub }).lean().exec();
    if (!doc) throw new NotFoundException({ code: 'EXHIBITOR_PROFILE_MISSING', message: 'Create your exhibitor profile first' });
    return toResponse(doc);
  }

  async findOne(id: string) {
    const doc = await this.exhibitors.findById(id).lean().exec();
    if (!doc) throw new NotFoundException({ code: 'EXHIBITOR_NOT_FOUND', message: `Exhibitor ${id} not found` });
    return toResponse(doc);
  }
}
