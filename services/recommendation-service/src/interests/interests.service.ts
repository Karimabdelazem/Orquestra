import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UpdateInterestsDto } from './interests.dto';
import { InterestProfile, InterestProfileDocument } from './interest-profile.schema';

@Injectable()
export class InterestsService {
  constructor(@InjectModel(InterestProfile.name) private readonly profiles: Model<InterestProfileDocument>) {}

  async get(userId: string) {
    const p = await this.profiles.findOne({ userId }).lean().exec();
    return { userId, categories: p?.categories ?? [], tags: p?.tags ?? [], updatedAt: p?.updatedAt ?? null };
  }

  async set(userId: string, dto: UpdateInterestsDto) {
    const p = await this.profiles
      .findOneAndUpdate({ userId }, { $set: { userId, categories: dto.categories, tags: dto.tags } }, { upsert: true, new: true })
      .lean()
      .exec();
    return { userId, categories: p?.categories ?? [], tags: p?.tags ?? [], updatedAt: p?.updatedAt ?? null };
  }
}
