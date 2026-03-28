import {
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, QueryFailedError } from 'typeorm';
import { Activation } from './activation.entity.js';
import { Promocode } from '../promocodes/promocode.entity.js';

@Injectable()
export class ActivationsService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async activate(promocodeId: string, email: string): Promise<Activation> {
    try {
      return await this.dataSource.transaction(async (em) => {
        const promocode = await em
          .createQueryBuilder(Promocode, 'p')
          .where('p.id = :id', { id: promocodeId })
          .setLock('pessimistic_write')
          .getOne();

        if (!promocode) {
          throw new NotFoundException(`Promocode ${promocodeId} not found`);
        }

        if (promocode.expiresAt && promocode.expiresAt < new Date()) {
          throw new ConflictException('Promocode has expired');
        }

        const count = await em.count(Activation, {
          where: { promocodeId },
        });

        if (count >= promocode.limit) {
          throw new ConflictException(
            'Promocode activation limit has been reached',
          );
        }

        const existing = await em.findOne(Activation, {
          where: { promocodeId, email },
        });

        if (existing) {
          throw new ConflictException(
            'This email has already activated this promocode',
          );
        }

        const activation = em.create(Activation, { promocodeId, email });

        return em.save(activation);
      });
    } catch (err) {
      if (err instanceof HttpException) throw err;
      if (
        err instanceof QueryFailedError &&
        (err as QueryFailedError & { code: string }).code === '23505'
      ) {
        throw new ConflictException(
          'This email has already activated this promocode',
        );
      }
      throw err;
    }
  }
}
