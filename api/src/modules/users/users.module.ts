import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersController } from './users.controller';
import { UserService } from './users.service';
import { EmailModule } from '../email/email.module';
import { User } from '../../entities/user.entity';
import { Label } from '../../entities/label.entity';
import { Release } from '../../entities/release.entity';

@Module({
  imports: [EmailModule, TypeOrmModule.forFeature([User, Label, Release])],
  controllers: [UsersController],
  providers: [UserService],
  exports: [UserService],
})
export class UsersModule {}