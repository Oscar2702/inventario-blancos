
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  MaxLength,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const whenProvided = (_object: unknown, value: unknown) =>
  value !== undefined;
const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateProductDto {
  @ValidateIf(whenProvided)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @ValidateIf(whenProvided)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  category?: string;

  @ValidateIf(whenProvided)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9_999_999_999.99)
  price?: number;

  @ValidateIf(whenProvided)
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  quantity?: number;

  @ValidateIf(whenProvided)
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  minimumStock?: number;

  @ValidateIf(whenProvided)
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  description?: string;
}
