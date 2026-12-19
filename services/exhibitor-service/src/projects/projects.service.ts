import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '../../../../packages/transport/src/exhibition-config';
import { randomBytes } from 'crypto';
import type { Prisma } from '@orq-db/exhibitor';
import { AuthUser } from '../common/roles';
import { slugify } from '../common/slug';
import { CategoriesService } from '../categories/categories.service';
import { EventsClient } from '../events-client/events.client';
import { EventsPublisher, ProjectPublishedData } from '../messaging/events.publisher';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto, ListProjectsQueryDto, ReviewProjectDto, ReviewQueueQueryDto, UpdateProjectDto } from './dto/project.dto';
import { toProjectResponse, ProjectResponse } from './project.mapper';
import { assertCanManage, assertEditable, assertTransition, canView, isAdmin, isOwner } from './project-rules';
import { ProjectStatus } from './project-status';

const notFound = (id: string) => new NotFoundException({ code: 'PROJECT_NOT_FOUND', message: `Project ${id} not found` });

// SERVICE: all project business logic. Controllers stay thin.
@Injectable()
export class ProjectsService {
  private readonly publicBaseUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesService,
    private readonly events: EventsClient,
    private readonly publisher: EventsPublisher,
    config: ConfigService,
  ) {
    this.publicBaseUrl = (config.get<string>('PUBLIC_BASE_URL') ?? `http://localhost:4000/api/v1`).replace(/\/+$/, '');
  }

  async create(dto: CreateProjectDto, user: AuthUser): Promise<ProjectResponse> {
    if(dto.eventId!==user.eventId) throw new ForbiddenException("EVENT_SCOPE");
    const event=await this.events.requirePublishedEvent(dto.eventId);
    if(event.organizationId!==user.organizationId) throw new ForbiddenException("EVENT_SCOPE");
    const category = slugify(dto.category);
    await this.categories.assertCategoryAllowed(dto.eventId, category);
    const created = await this.prisma.project.create({
      data: {
        eventId: dto.eventId,
        organizationId:event.organizationId,
        ownerId: user.sub,
        title: dto.title,
        summary: dto.summary,
        description: dto.description ?? null,
        category,
        tags: dto.tags ?? [],
        teamMembers: (dto.teamMembers ?? []) as unknown as Prisma.InputJsonValue,
        githubRepoUrl: dto.githubRepoUrl ?? null,
        demoUrl: dto.demoUrl ?? null,
        coverImageUrl: dto.coverImageUrl ?? null,
        status: ProjectStatus.Draft,
        webhookSecret: dto.githubRepoUrl ? newSecret() : null,
      },
    });
    return toProjectResponse(created);
  }

  /** Public catalog: published projects only. */
  async findPublished(query: ListProjectsQueryDto) {
    const where: Prisma.ProjectWhereInput = { status: ProjectStatus.Published };
    if (query.eventId) {
      const event=await this.events.getEvent(query.eventId);
      where.eventId=event&&["published","completed"].includes(event.status)?event.id:{in:[]};
    } else {
      const ids=await this.events.publicEventIds();
      where.eventId={in:ids};
    }
    if (query.category) where.category = slugify(query.category);
    if (query.tag) where.tags = { has: query.tag.toLowerCase() };
    if (query.q) {
      // Case-insensitive substring on title/summary + exact tag match. PostgreSQL ILIKE handles escaping.
      const q = query.q;
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { summary: { contains: q, mode: 'insensitive' } },
        { tags: { has: q.toLowerCase() } },
      ];
    }
    const [rows, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        orderBy: { publishedAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.project.count({ where }),
    ]);
    return {
      data: rows.map((p) => toProjectResponse(p)),
      meta: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
    };
  }

  async findMine(user: AuthUser): Promise<ProjectResponse[]> {
    const rows = await this.prisma.project.findMany({ where: { ownerId: user.sub, eventId:user.eventId, organizationId:user.organizationId }, orderBy: { updatedAt: 'desc' } });
    return rows.map((p) => toProjectResponse(p));
  }

  async reviewQueue(query: ReviewQueueQueryDto, user: AuthUser): Promise<ProjectResponse[]> {
    const where: Prisma.ProjectWhereInput = { status: query.status };
    if (query.eventId) where.eventId = query.eventId;
    where.eventId=user.eventId; where.organizationId=user.organizationId ?? "__none__";
    const rows = await this.prisma.project.findMany({ where, orderBy: { submittedAt: 'asc' } });
    return rows.map((p) => toProjectResponse(p));
  }

  async findOne(id: string, user?: AuthUser): Promise<ProjectResponse> {
    const project = await this.prisma.project.findUnique({ where: { id } });
    // A project that is not visible to this user is reported as "not found" (does not leak drafts).
    if (!project || !canView(user, project)) throw notFound(id);
    if(project.status===ProjectStatus.Published){
      const event=await this.events.getEvent(project.eventId);
      if(!event||!["published","completed"].includes(event.status))throw notFound(id);
    }
    return toProjectResponse(project);
  }

  async update(id: string, dto: UpdateProjectDto, user: AuthUser): Promise<ProjectResponse> {
    const project = await this.getOwned(id, user);
    assertEditable(project.status);
    const data: Prisma.ProjectUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.summary !== undefined) data.summary = dto.summary;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.tags !== undefined) data.tags = dto.tags;
    if (dto.teamMembers !== undefined) data.teamMembers = dto.teamMembers as unknown as Prisma.InputJsonValue;
    if (dto.githubRepoUrl !== undefined) data.githubRepoUrl = dto.githubRepoUrl;
    if (dto.demoUrl !== undefined) data.demoUrl = dto.demoUrl;
    if (dto.coverImageUrl !== undefined) data.coverImageUrl = dto.coverImageUrl;
    if (dto.category !== undefined) {
      data.category = slugify(dto.category);
      await this.categories.assertCategoryAllowed(project.eventId, data.category);
    }
    if (dto.githubRepoUrl && dto.githubRepoUrl !== project.githubRepoUrl) {data.webhookSecret = newSecret();data.pushCount=0;data.lastCommit={};data.lastActivityAt=null;}
    const updated = await this.prisma.project.update({ where: { id,status:project.status }, data });
    return toProjectResponse(updated);
  }

  /** Owner sends the project for review. INTEGRATION: the event must exist and be published (Omar's service). */
  async submit(id: string, user: AuthUser): Promise<ProjectResponse> {
    const project = await this.getOwned(id, user);
    assertTransition(project.status, ProjectStatus.Submitted);
    const event = await this.events.requirePublishedEvent(project.eventId);
    if(event.organizationId!==user.organizationId) throw new ForbiddenException("EVENT_SCOPE");
    const updated = await this.prisma.project.update({
      where: { id,status:project.status },
      data: {
        status: ProjectStatus.Submitted,
        organizationId: event.organizationId,
        submittedAt: new Date(),
        reviewNote: null,
      },
    });
    return toProjectResponse(updated);
  }

  async review(id: string, dto: ReviewProjectDto, user: AuthUser): Promise<ProjectResponse> {
    const project = await this.getOrThrow(id);
    assertCanManage(user, project);
    const to = dto.decision === 'approve' ? ProjectStatus.Approved : ProjectStatus.Rejected;
    assertTransition(project.status, to);
    if (to === ProjectStatus.Rejected && !dto.note) {
      throw new ConflictException({ code: 'REVIEW_NOTE_REQUIRED', message: 'Please give the exhibitor a note when rejecting' });
    }
    const updated = await this.prisma.project.update({
      where: { id,status:project.status },
      data: { status: to, reviewNote: dto.note ?? null, reviewedBy: user.sub },
    });
    return toProjectResponse(updated);
  }

  /** Organizer makes an approved project public → emits project.published for recommendations & notifications. */
  async publish(id: string, user: AuthUser): Promise<ProjectResponse> {
    const project = await this.getOrThrow(id);
    assertCanManage(user, project);
    assertTransition(project.status, ProjectStatus.Published);
    await this.events.requirePublishedEvent(project.eventId);
    const res=await this.prisma.$transaction(async tx=>{
      const updated=await tx.project.update({where:{id,status:ProjectStatus.Approved},data:{status:ProjectStatus.Published,publishedAt:new Date()}});
      const res=toProjectResponse(updated);
      await tx.outbox.create({data:this.publisher.envelope("project.published",{
        projectId:res.id,eventId:res.eventId,organizationId:res.organizationId!,
        title:res.title,summary:res.summary,category:res.category,tags:res.tags,
        coverImageUrl:res.coverImageUrl,publishedAt:res.publishedAt!.toISOString()
      })});
      return res;
    });
    return res;
  }

  async remove(id: string, user: AuthUser): Promise<void> {
    const project = await this.getOwned(id, user);
    if (project.status !== ProjectStatus.Draft) {
      throw new ConflictException({ code: 'PROJECT_NOT_DRAFT', message: 'Only draft projects can be deleted' });
    }
    await this.prisma.project.delete({ where: { id,status:ProjectStatus.Draft } });
  }

  /** What the owner pastes into GitHub → Settings → Webhooks → Add webhook. */
  async webhookSetup(id: string, user: AuthUser) {
    const project = await this.getOrThrow(id);
    if (!isOwner(user, project)) throw notFound(id);
    if (!project.githubRepoUrl) {
      throw new ConflictException({ code: 'NO_GITHUB_REPO', message: 'Add a githubRepoUrl to the project first' });
    }
    let secret = project.webhookSecret;
    if (!secret) {
      secret = newSecret();
      await this.prisma.project.update({ where: { id }, data: { webhookSecret: secret } });
    }
    return {
      payloadUrl: `${this.publicBaseUrl}/projects/${project.id}/github-webhook`,
      contentType: 'application/json',
      secret,
      events: ['push'],
      githubSettingsUrl: `${project.githubRepoUrl.replace(/\/+$/, '')}/settings/hooks/new`,
      steps: [
        'Open the GitHub settings link → "Add webhook".',
        'Paste the Payload URL, choose content type application/json and paste the Secret.',
        'Select "Just the push event" and save. GitHub sends a ping – it should show a green tick.',
      ],
    };
  }

  private async getOrThrow(id: string) {
    const project = await this.prisma.project.findUnique({ where: { id } });
    if (!project) throw notFound(id);
    return project;
  }

  private async getOwned(id: string, user: AuthUser) {
    const project = await this.getOrThrow(id);
    if (!isOwner(user, project)) {
      throw new ForbiddenException({ code: 'NOT_PROJECT_OWNER', message: 'Only the exhibitor who created this project can do this' });
    }
    return project;
  }
}

function newSecret(): string {
  return randomBytes(24).toString('hex');
}
