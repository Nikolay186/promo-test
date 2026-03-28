import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Promocode } from './promocode.entity.js';
import { CreatePromocodeDto } from './promocode.dto.js';

@Injectable()
export class PromocodesService {
  constructor(
    @InjectRepository(Promocode)
    private readonly repo: Repository<Promocode>,
  ) {}

  async create(dto: CreatePromocodeDto): Promise<Promocode> {
    const promocode = this.repo.create({
      code: dto.code,
      discount: dto.discount,
      limit: dto.limit,
      expiresAt: dto.expiresAt ?? null,
    });
    try {
      return await this.repo.save(promocode);
    } catch (err) {
      if (
        err instanceof QueryFailedError &&
        (err as QueryFailedError & { code: string }).code === '23505'
      ) {
        throw new ConflictException(
          `Promocode with code "${dto.code}" already exists`,
        );
      }
      throw err;
    }
  }

  findAll(): Promise<(Promocode & { activationsCount: number })[]> {
    return this.repo
      .createQueryBuilder('p')
      .loadRelationCountAndMap('p.activationsCount', 'p.activations')
      .getMany() as Promise<(Promocode & { activationsCount: number })[]>;
  }

  async findOne(id: string): Promise<Promocode & { activationsCount: number }> {
    const result = await this.repo
      .createQueryBuilder('p')
      .loadRelationCountAndMap('p.activationsCount', 'p.activations')
      .where('p.id = :id', { id })
      .getOne();
    if (!result) {
      throw new NotFoundException(`Promocode ${id} not found`);
    }
    return result as Promocode & { activationsCount: number };
  }
}
