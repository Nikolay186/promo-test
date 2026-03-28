import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { ActivationsService } from './activations.service.js';
import { Promocode } from '../promocodes/promocode.entity.js';
import { Activation } from './activation.entity.js';

describe('ActivationsService', () => {
  let service: ActivationsService;

  const mockQb = {
    where: jest.fn().mockReturnThis(),
    setLock: jest.fn().mockReturnThis(),
    getOne: jest.fn(),
  };

  const mockEm = {
    createQueryBuilder: jest.fn(),
    count: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };

  const mockDataSource = {
    transaction: jest.fn(),
  };

  const validPromocode: Partial<Promocode> = {
    id: 'promo-id',
    limit: 10,
    expiresAt: null,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActivationsService,
        { provide: DataSource, useValue: mockDataSource },
      ],
    }).compile();

    service = module.get(ActivationsService);
    jest.resetAllMocks();

    mockDataSource.transaction.mockImplementation(
      (cb: (em: typeof mockEm) => Promise<unknown>) => cb(mockEm),
    );
    mockEm.createQueryBuilder.mockReturnValue(mockQb);
    mockQb.where.mockReturnThis();
    mockQb.setLock.mockReturnThis();
  });

  describe('activate', () => {
    it('creates and returns an activation on success', async () => {
      mockQb.getOne.mockResolvedValue(validPromocode);
      mockEm.count.mockResolvedValue(0);
      mockEm.findOne.mockResolvedValue(null);
      const activation = { id: 'act-id', email: 'user@example.com' };
      mockEm.create.mockReturnValue(activation);
      mockEm.save.mockResolvedValue(activation);

      const result = await service.activate('promo-id', 'user@example.com');

      expect(result).toBe(activation);
      expect(mockEm.create).toHaveBeenCalledWith(Activation, {
        promocodeId: 'promo-id',
        email: 'user@example.com',
      });
    });

    it('locks the promocode row with pessimistic_write', async () => {
      mockQb.getOne.mockResolvedValue(validPromocode);
      mockEm.count.mockResolvedValue(0);
      mockEm.findOne.mockResolvedValue(null);
      mockEm.create.mockReturnValue({});
      mockEm.save.mockResolvedValue({});

      await service.activate('promo-id', 'user@example.com');

      expect(mockEm.createQueryBuilder).toHaveBeenCalledWith(Promocode, 'p');
      expect(mockQb.setLock).toHaveBeenCalledWith('pessimistic_write');
    });

    it('throws NotFoundException when promocode does not exist', async () => {
      mockQb.getOne.mockResolvedValue(null);

      await expect(service.activate('missing-id', 'a@b.com')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws ConflictException when promocode has expired', async () => {
      mockQb.getOne.mockResolvedValue({
        ...validPromocode,
        expiresAt: new Date('2000-01-01'),
      });

      await expect(service.activate('promo-id', 'a@b.com')).rejects.toThrow(
        ConflictException,
      );
    });

    it('does not throw for a promocode that has not expired yet', async () => {
      mockQb.getOne.mockResolvedValue({
        ...validPromocode,
        expiresAt: new Date('2099-01-01'),
      });
      mockEm.count.mockResolvedValue(0);
      mockEm.findOne.mockResolvedValue(null);
      mockEm.create.mockReturnValue({});
      mockEm.save.mockResolvedValue({});

      await expect(
        service.activate('promo-id', 'a@b.com'),
      ).resolves.not.toThrow();
    });

    it('throws ConflictException when activation limit is reached', async () => {
      mockQb.getOne.mockResolvedValue({ ...validPromocode, limit: 3 });
      mockEm.count.mockResolvedValue(3);

      await expect(service.activate('promo-id', 'a@b.com')).rejects.toThrow(
        ConflictException,
      );
    });

    it('allows activation when count is below limit', async () => {
      mockQb.getOne.mockResolvedValue({ ...validPromocode, limit: 3 });
      mockEm.count.mockResolvedValue(2);
      mockEm.findOne.mockResolvedValue(null);
      mockEm.create.mockReturnValue({});
      mockEm.save.mockResolvedValue({});

      await expect(
        service.activate('promo-id', 'a@b.com'),
      ).resolves.not.toThrow();
    });

    it('throws ConflictException when email already activated this promocode', async () => {
      mockQb.getOne.mockResolvedValue(validPromocode);
      mockEm.count.mockResolvedValue(0);
      mockEm.findOne.mockResolvedValue({ id: 'existing-act' });

      await expect(service.activate('promo-id', 'a@b.com')).rejects.toThrow(
        ConflictException,
      );
    });

    it('throws ConflictException on DB unique constraint violation (race condition)', async () => {
      mockQb.getOne.mockResolvedValue(validPromocode);
      mockEm.count.mockResolvedValue(0);
      mockEm.findOne.mockResolvedValue(null);
      mockEm.create.mockReturnValue({});
      const dbErr = Object.assign(
        new QueryFailedError('INSERT', [], new Error()),
        { code: '23505' },
      );
      mockEm.save.mockRejectedValue(dbErr);

      await expect(service.activate('promo-id', 'a@b.com')).rejects.toThrow(
        ConflictException,
      );
    });

    it('does not throw when expiresAt is null (no expiry)', async () => {
      mockQb.getOne.mockResolvedValue({ ...validPromocode, expiresAt: null });
      mockEm.count.mockResolvedValue(0);
      mockEm.findOne.mockResolvedValue(null);
      mockEm.create.mockReturnValue({});
      mockEm.save.mockResolvedValue({});

      await expect(
        service.activate('promo-id', 'a@b.com'),
      ).resolves.not.toThrow();
    });

    it('rethrows unknown errors', async () => {
      mockQb.getOne.mockResolvedValue(validPromocode);
      mockEm.count.mockResolvedValue(0);
      mockEm.findOne.mockResolvedValue(null);
      mockEm.create.mockReturnValue({});
      mockEm.save.mockRejectedValue(new Error('unexpected failure'));

      await expect(service.activate('promo-id', 'a@b.com')).rejects.toThrow(
        'unexpected failure',
      );
    });
  });
});
