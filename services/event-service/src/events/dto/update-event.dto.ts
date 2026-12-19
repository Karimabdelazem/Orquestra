import { PartialType } from '@nestjs/swagger';
import { CreateEventDto } from './create-event.dto';

// All fields optional. Status is NOT editable here – use publish / cancel / complete.
export class UpdateEventDto extends PartialType(CreateEventDto) {}
