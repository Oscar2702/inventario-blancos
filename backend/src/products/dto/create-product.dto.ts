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
} from 'class-validator';

export const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export const MAX_PRICE = 9_999_999_999.99;
export const MAX_INTEGER = 2_147_483_647;
export const SKU_PATTERN = /^[A-Za-z0-9._-]*$/;
export const SKU_MESSAGE =
  'El SKU solo puede tener letras sin acento, números, punto, guion y guion bajo';

export class CreateProductDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre del producto' })
  @MaxLength(80)
  name!: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Elige una categoría' })
  @MaxLength(80)
  category!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_PRICE)
  price!: number;

  /** Existencias iniciales; se registran como una entrada de inventario. */
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  quantity!: number;

  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  minimumStock!: number;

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
