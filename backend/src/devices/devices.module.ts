import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Qualification } from '../instructors/qualification.entity.js';
import { Location } from '../locations/location.entity.js';
import { SystemModule } from '../system/system.module.js';
import { DeviceReservation } from './device-reservation.entity.js';
import { DeviceTypeQualification } from './device-type-qualification.entity.js';
import { DeviceType } from './device-type.entity.js';
import { DeviceTypesController } from './device-types.controller.js';
import { DeviceTypesService } from './device-types.service.js';
import { Device } from './device.entity.js';
import { DevicesController } from './devices.controller.js';
import { DevicesService } from './devices.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DeviceType,
      DeviceTypeQualification,
      Device,
      DeviceReservation,
      // Read-only here: qualifications and reference validation.
      Qualification,
      Location,
    ]),
    SystemModule,
  ],
  controllers: [DeviceTypesController, DevicesController],
  providers: [DeviceTypesService, DevicesService],
  exports: [TypeOrmModule, DeviceTypesService, DevicesService],
})
export class DevicesModule {}
