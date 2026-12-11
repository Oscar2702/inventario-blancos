import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { MAX_INTEGER, trimString } from './create-product.dto';

export const MOVEMENT_TYPES = ['entrada', 'venta', 'ajuste'] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export class CreateMovementDto {
  @IsIn(MOVEMENT_TYPES, { message: 'El tipo debe ser entrada, venta o ajuste' })
  type!: MovementType;

  /**
   * Entrada y venta: piezas que entran o salen (1 o más).
   * Ajuste: existencias reales después de contar (0 o más).
   */
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  quantity!: number;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  note?: string | null;
}
