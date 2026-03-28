import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Promocode } from './promocodes/promocode.entity.js';
import { Activation } from './activations/activation.entity.js';
import { PromocodesModule } from './promocodes/promocodes.module.js';
import { ActivationsModule } from './activations/activations.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.getOrThrow<string>('DATABASE_URL'),
        entities: [Promocode, Activation],
        synchronize: true,
      }),
      inject: [ConfigService],
    }),
    PromocodesModule,
    ActivationsModule,
  ],
})
export class AppModule {}
