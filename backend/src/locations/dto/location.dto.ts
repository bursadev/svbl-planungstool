import { PartialType } from '@nestjs/mapped-types';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { ListPageQuery } from '../../common/list-query.js';
import { Language } from '../../database/enums.js';

export class CreateLocationDto {
  @IsString()
  @IsNotEmpty()
  code: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(Language)
  languageRegion: Language;

  @IsOptional()
  @IsBoolean()
  hostsUk?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateLocationDto extends PartialType(CreateLocationDto) {}

/** Filters of GET /locations; all optional. */
export class ListLocationsQuery extends ListPageQuery {
  /** Words matched against code and name. */
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsEnum(Language)
  languageRegion?: Language;

  @IsOptional()
  @IsIn(['true', 'false'])
  hostsUk?: 'true' | 'false';
}
