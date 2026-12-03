import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SystemModule } from '../system/system.module.js';
import { Location } from './location.entity.js';
import {
  LocationsController,
  RoomsController,
} from './locations.controller.js';
import { LocationsService } from './locations.service.js';
import { Room } from './room.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Location, Room]), SystemModule],
  controllers: [LocationsController, RoomsController],
  providers: [LocationsService],
  exports: [TypeOrmModule, LocationsService],
})
export class LocationsModule {}
