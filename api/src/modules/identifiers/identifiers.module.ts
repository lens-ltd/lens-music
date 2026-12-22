import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IsrcSequence } from '../../entities/isrc-sequence.entity';
import { UpcPoolEntry } from '../../entities/upc-pool.entity';
import { IdentifiersController } from './identifiers.controller';
import { IdentifiersService } from './identifiers.service';

@Module({
  imports: [TypeOrmModule.forFeature([UpcPoolEntry, IsrcSequence])],
  controllers: [IdentifiersController],
  providers: [IdentifiersService],
  exports: [IdentifiersService],
})
export class IdentifiersModule {}
