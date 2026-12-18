import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { AuthUser } from '../common/roles';
import { RecommendationsQueryDto, SimilarQueryDto } from './recommendations.dto';
import { RecommendationsService } from './recommendations.service';

@ApiTags('recommendations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recs: RecommendationsService) {}

  @Get()
  @ApiOperation({ summary: 'My personal "For you" list – each item has a score and readable reasons' })
  forMe(@CurrentUser() user: AuthUser, @Query() q: RecommendationsQueryDto) {
    return this.recs.forUser(user.sub, q.eventId, q.limit);
  }

  @Public()
  @Get('trending')
  @ApiOperation({ summary: 'Most viewed / liked in the last 24 h' })
  trending(@Query() q: RecommendationsQueryDto) {
    return this.recs.trending(q.eventId, q.limit);
  }

  @Public()
  @Get('similar/:projectId')
  @ApiOperation({ summary: 'Projects similar to one project (same category / shared tags)' })
  similar(@Param('projectId', ParseObjectIdPipe) projectId: string, @Query() q: SimilarQueryDto) {
    return this.recs.similar(projectId, q.limit);
  }

  @Public()
  @Get('catalog/info')
  @ApiOperation({ summary: 'How many published projects this service knows (handy to check messaging works)' })
  info() {
    return this.recs.catalogInfo();
  }
}
