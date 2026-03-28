import {
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  Column,
} from 'typeorm';
import { Promocode } from '../promocodes/promocode.entity.js';

@Entity('activations')
@Unique(['promocodeId', 'email'])
export class Activation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  promocodeId: string;

  @Column({ type: 'varchar' })
  email: string;

  @CreateDateColumn()
  activatedAt: Date;

  @ManyToOne(() => Promocode, (p) => p.activations, { onDelete: 'CASCADE' })
  promocode: Promocode;
}
