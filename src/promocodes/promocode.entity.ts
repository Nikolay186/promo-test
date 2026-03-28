import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Activation } from '../activations/activation.entity.js';

@Entity('promocodes')
@Check('"discount" >= 1 AND "discount" <= 100')
@Check('"limit" >= 1')
export class Promocode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  code: string;

  @Column({ type: 'int' })
  discount: number;

  @Column({ type: 'int' })
  limit: number;

  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(() => Activation, (a) => a.promocode)
  activations: Activation[];
}
