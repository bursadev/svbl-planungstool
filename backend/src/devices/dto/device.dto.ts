import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateDeviceDto {
  @IsUUID()
  deviceTypeId: string;

  @IsUUID()
  locationId: string;

  @IsOptional()
  @IsString()
  internalNumber?: string | null;

  @IsOptional()
  @IsString()
  model?: string | null;

  @IsOptional()
  @IsBoolean()
  lithiumIon?: boolean;
}

export class UpdateDeviceDto extends PartialType(CreateDeviceDto) {}

/** Filters of GET /devices; both optional. */
export class ListDevicesQuery {
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsUUID()
  deviceTypeId?: string;
}
