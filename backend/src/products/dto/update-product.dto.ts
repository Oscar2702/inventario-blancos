import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  MAX_INTEGER,
  MAX_PRICE,
  SKU_MESSAGE,
  SKU_PATTERN,
  trimString,
} from './create-product.dto';

const whenProvided = (_object: unknown, value: unknown) => value !== undefined;

export class UpdateProductDto {
  @ValidateIf(whenProvided)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre del producto' })
  @MaxLength(80)
  name?: string;

  @ValidateIf(whenProvided)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Elige una categoría' })
  @MaxLength(80)
  category?: string;

  @ValidateIf(whenProvided)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_PRICE)
  price?: number;

  /** Si cambia, se registra como un ajuste de inventario. */
  @ValidateIf(whenProvided)
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  quantity?: number;

  @ValidateIf(whenProvided)
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  minimumStock?: number;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  description?: string | null;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(40)
  @Matches(SKU_PATTERN, { message: SKU_MESSAGE })
  sku?: string | null;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(40)
  size?: string | null;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(40)
  color?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_PRICE)
  costPrice?: number | null;
}
