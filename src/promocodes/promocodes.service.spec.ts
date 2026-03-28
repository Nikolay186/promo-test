import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { PromocodesService } from './promocodes.service.js';
import { Promocode } from './promocode.entity.js';

const mockQb = {
  loadRelationCountAndMap: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  getMany: jest.fn(),
  getOne: jest.fn(),
};

const mockRepo = {
  create: jest.fn(),
  save: jest.fn(),
  createQueryBuilder: jest.fn(),
};

describe('PromocodesService', () => {
  let service: PromocodesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PromocodesService,
        { provide: getRepositoryToken(Promocode), useValue: mockRepo },
      ],
    }).compile();

    service = module.get(PromocodesService);
    jest.resetAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(mockQb);
    mockQb.loadRelationCountAndMap.mockReturnThis();
    mockQb.where.mockReturnThis();
  });

  describe('create', () => {
    it('creates and returns a promocode', async () => {
      const dto = {
        code: 'SAVE10',
        discount: 10,
        limit: 5,
        expiresAt: undefined,
      };
      const entity = { id: 'uuid', ...dto, expiresAt: null };
      mockRepo.create.mockReturnValue(entity);
      mockRepo.save.mockResolvedValue(entity);

      const result = await service.create(dto as any);

      expect(result).toBe(entity);
      expect(mockRepo.create).toHaveBeenCalledWith({
        code: 'SAVE10',
        discount: 10,
        limit: 5,
        expiresAt: null,
      });
    });

    it('sets expiresAt from DTO Date', async () => {
      const expiresAt = new Date('2099-01-01');
      const dto = { code: 'FUTURE', discount: 10, limit: 5, expiresAt };
      const entity = { id: 'uuid', ...dto };
      mockRepo.create.mockReturnValue(entity);
      mockRepo.save.mockResolvedValue(entity);

      await service.create(dto as any);

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ expiresAt }),
      );
    });

    it('throws ConflictException on duplicate code', async () => {
      mockRepo.create.mockReturnValue({});
      const err = Object.assign(
        new QueryFailedError('INSERT', [], new Error()),
        { code: '23505' },
      );
      mockRepo.save.mockRejectedValue(err);

      await expect(
        service.create({ code: 'DUPE', discount: 10, limit: 5 } as any),
      ).rejects.toThrow(ConflictException);
    });

    it('rethrows unknown DB errors', async () => {
      mockRepo.create.mockReturnValue({});
      mockRepo.save.mockRejectedValue(new Error('connection lost'));

      await expect(
        service.create({ code: 'X', discount: 10, limit: 1 } as any),
      ).rejects.toThrow('connection lost');
    });
  });

  describe('findAll', () => {
    it('returns all promocodes', async () => {
      const items = [
        { id: '1', activationsCount: 0 },
        { id: '2', activationsCount: 3 },
      ];
      mockQb.getMany.mockResolvedValue(items);

      const result = await service.findAll();

      expect(result).toBe(items);
      expect(mockQb.loadRelationCountAndMap).toHaveBeenCalledWith(
        'p.activationsCount',
        'p.activations',
      );
    });
  });

  describe('findOne', () => {
    it('returns the promocode when found', async () => {
      const item = { id: 'uuid', activationsCount: 2 };
      mockQb.getOne.mockResolvedValue(item);

      const result = await service.findOne('uuid');

      expect(result).toBe(item);
      expect(mockQb.where).toHaveBeenCalledWith('p.id = :id', { id: 'uuid' });
    });

    it('throws NotFoundException when not found', async () => {
      mockQb.getOne.mockResolvedValue(null);

      await expect(service.findOne('uuid')).rejects.toThrow(NotFoundException);
    });
  });
});
