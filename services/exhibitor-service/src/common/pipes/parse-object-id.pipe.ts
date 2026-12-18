import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { isValidObjectId } from 'mongoose';

// CUSTOM PIPE: rejects malformed MongoDB ids before they reach the service layer.
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isValidObjectId(value) || !/^[a-f\d]{24}$/i.test(value)) {
      throw new BadRequestException({ code: 'INVALID_ID', message: `"${value}" is not a valid id` });
    }
    return value;
  }
}
