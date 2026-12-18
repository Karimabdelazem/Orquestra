import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'crypto';
import { FilterQuery, Model } from 'mongoose';
import { AuthUser } from '../common/roles';
import { slugify } from '../common/slug';
import { CategoriesService } from '../categories/categories.service';
import { EventsClient } from '../events-client/events.client';
import { EventsPublisher, ProjectPublishedData } from '../messaging/events.publisher';
import { CreateProjectDto, ListProjectsQueryDto, ReviewProjectDto, ReviewQueueQueryDto, UpdateProjectDto } from './dto/project.dto';
import { toProjectResponse, ProjectResponse } from './project.mapper';
import { assertCanManage, assertEditable, assertTransition, canView, isAdmin, isOwner } from './project-rules';
import { Project, ProjectDocument, ProjectStatus } from './schemas';

const notFound = (id: string) => new NotFoundException({ code: 'PROJECT_NOT_FOUND', message: `Project ${id} not found` });
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// SERVICE: all project business logic. Controllers stay thin.
@Injectable()
export class ProjectsService {
  private readonly logger = new Logger('ProjectsService');
  private readonly publicBaseUrl: string;

  constructor(
    @InjectModel(Project.name) private readonly projects: Model<ProjectDocument>,
    private readonly categories: CategoriesService,
    private readonly events: EventsClient,
    private readonly publisher: EventsPublisher,
    config: ConfigService,
  ) {
    const port = config.get('PORT') ?? 4009;
    this.publicBaseUrl = (config.get<string>('PUBLIC_BASE_URL') ?? `http://localhost:${port}`).replace(/\/+$/, '');
  }

  async create(dto: CreateProjectDto, user: AuthUser): Promise<ProjectResponse> {
    const category = slugify(dto.category);
    await this.categories.assertCategoryAllowed(dto.eventId, category);
    const created = await this.projects.create({
      ...dto,
      category,
      ownerId: user.sub,
      status: ProjectStatus.Draft,
      webhookSecret: dto.githubRepoUrl ? newSecret() : undefined,
    });
    return toProjectResponse(created.toObject());
  }

  /** Public catalog: published projects only. */
  async findPublished(query: ListProjectsQueryDto) {
    const filter: FilterQuery<ProjectDocument> = { status: ProjectStatus.Published };
    if (query.eventId) filter.eventId = query.eventId;
    if (query.category) filter.category = slugify(query.category);
    if (query.tag) filter.tags = query.tag.toLowerCase();
    if (query.q) {
      const rx = new RegExp(escapeRegex(query.q), 'i');
      filter.$or = [{ title: rx }, { summary: rx }, { tags: rx }];
    }
    const [rows, total] = await Promise.all([
      this.projects.find(filter).sort({ publishedAt: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).lean().exec(),
      this.projects.countDocuments(filter).exec(),
    ]);
    return {
      data: rows.map((p) => toProjectResponse(p)),
      meta: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
    };
  }

  async findMine(user: AuthUser): Promise<ProjectResponse[]> {
    const rows = await this.projects.find({ ownerId: user.sub }).sort({ updatedAt: -1 }).lean().exec();
    return rows.map((p) => toProjectResponse(p));
  }

  async reviewQueue(query: ReviewQueueQueryDto, user: AuthUser): Promise<ProjectResponse[]> {
    const filter: FilterQuery<ProjectDocument> = { status: query.status };
    if (query.eventId) filter.eventId = query.eventId;
    if (!isAdmin(user)) filter.organizationId = user.organizationId ?? '__none__';
    const rows = await this.projects.find(filter).sort({ submittedAt: 1 }).lean().exec();
    return rows.map((p) => toProjectResponse(p));
  }

  async findOne(id: string, user?: AuthUser): Promise<ProjectResponse> {
    const project = await this.projects.findById(id).lean().exec();
    // A project that is not visible to this user is reported as "not found" (does not leak drafts).
    if (!project || !canView(user, project)) throw notFound(id);
    return toProjectResponse(project);
  }

  async update(id: string, dto: UpdateProjectDto, user: AuthUser): Promise<ProjectResponse> {
    const project = await this.getOwned(id, user);
    assertEditable(project.status);
    const changes: Partial<Project> = { ...dto };
    if (dto.category) {
      changes.category = slugify(dto.category);
      await this.categories.assertCategoryAllowed(project.eventId, changes.category);
    }
    if (dto.githubRepoUrl && !project.webhookSecret) changes.webhookSecret = newSecret();
    project.set(changes);
    await project.save();
    return toProjectResponse(project.toObject());
  }

  /** Owner sends the project for review. INTEGRATION: the event must exist and be published (Omar's service). */
  async submit(id: string, user: AuthUser): Promise<ProjectResponse> {
    const project = await this.getOwned(id, user);
    assertTransition(project.status, ProjectStatus.Submitted);
    const event = await this.events.requirePublishedEvent(project.eventId);
    project.set({
      status: ProjectStatus.Submitted,
      organizationId: event.organizationId,
      submittedAt: new Date(),
      reviewNote: undefined,
    });
    await project.save();
    return toProjectResponse(project.toObject());
  }

  async review(id: string, dto: ReviewProjectDto, user: AuthUser): Promise<ProjectResponse> {
    const project = await this.getOrThrow(id);
    assertCanManage(user, project);
    const to = dto.decision === 'approve' ? ProjectStatus.Approved : ProjectStatus.Rejected;
    assertTransition(project.status, to);
    if (to === ProjectStatus.Rejected && !dto.note) {
      throw new ConflictException({ code: 'REVIEW_NOTE_REQUIRED', message: 'Please give the exhibitor a note when rejecting' });
    }
    project.set({ status: to, reviewNote: dto.note, reviewedBy: user.sub });
    await project.save();
    return toProjectResponse(project.toObject());
  }

  /** Organizer makes an approved project public → emits project.published for recommendations & notifications. */
  async publish(id: string, user: AuthUser): Promise<ProjectResponse> {
    const project = await this.getOrThrow(id);
    assertCanManage(user, project);
    assertTransition(project.status, ProjectStatus.Published);
    project.set({ status: ProjectStatus.Published, publishedAt: new Date() });
    await project.save();
    const res = toProjectResponse(project.toObject());
    await this.publisher.publish<ProjectPublishedData>('project.published', {
      projectId: res.id,
      eventId: res.eventId,
      organizationId: res.organizationId,
      title: res.title,
      summary: res.summary,
      category: res.category,
      tags: res.tags,
      coverImageUrl: res.coverImageUrl,
      publishedAt: (res.publishedAt ?? new Date()).toISOString(),
    });
    return res;
  }

  async remove(id: string, user: AuthUser): Promise<void> {
    const project = await this.getOwned(id, user);
    if (project.status !== ProjectStatus.Draft) {
      throw new ConflictException({ code: 'PROJECT_NOT_DRAFT', message: 'Only draft projects can be deleted' });
    }
    await project.deleteOne();
  }

  /** What the owner pastes into GitHub → Settings → Webhooks → Add webhook. */
  async webhookSetup(id: string, user: AuthUser) {
    const project = await this.projects.findById(id).select('+webhookSecret').exec();
    if (!project || !isOwner(user, project)) throw notFound(id);
    if (!project.githubRepoUrl) {
      throw new ConflictException({ code: 'NO_GITHUB_REPO', message: 'Add a githubRepoUrl to the project first' });
    }
    if (!project.webhookSecret) {
      project.webhookSecret = newSecret();
      await project.save();
    }
    return {
      payloadUrl: `${this.publicBaseUrl}/projects/${project.id}/github-webhook`,
      contentType: 'application/json',
      secret: project.webhookSecret,
      events: ['push'],
      githubSettingsUrl: `${project.githubRepoUrl.replace(/\/+$/, '')}/settings/hooks/new`,
      steps: [
        'Open the GitHub settings link → "Add webhook".',
        'Paste the Payload URL, choose content type application/json and paste the Secret.',
        'Select "Just the push event" and save. GitHub sends a ping – it should show a green tick.',
      ],
    };
  }

  private async getOrThrow(id: string): Promise<ProjectDocument> {
    const project = await this.projects.findById(id).exec();
    if (!project) throw notFound(id);
    return project;
  }

  private async getOwned(id: string, user: AuthUser): Promise<ProjectDocument> {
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
