import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Deal } from "../../entities/deal.entity";
import { Release } from "../../entities/release.entity";
import { Store } from "../../entities/store.entity";
import { DealsController } from "./deals.controller";
import { DealsService } from "./deals.service";
import { DealsGeneratorService } from "./deals-generator.service";

@Module({
  imports: [TypeOrmModule.forFeature([Deal, Release, Store])],
  controllers: [DealsController],
  providers: [DealsService, DealsGeneratorService],
  exports: [DealsGeneratorService],
})
export class DealsModule {}
