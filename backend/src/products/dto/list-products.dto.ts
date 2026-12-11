import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination.dto';
import { trimString } from './create-product.dto';

export const PRODUCT_SORT_FIELDS = [
  'name',
  'category',
  'price',
  'quantity',
  'createdAt',
  'updatedAt',
] as const;
export type ProductSortField = (typeof PRODUCT_SORT_FIELDS)[number];

export const PRODUCT_STATUSES = ['all', 'low', 'out', 'deleted'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export class ListProductsDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(80)
  search?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsIn(PRODUCT_STATUSES)
  status: ProductStatus = 'all';

  @IsOptional()
  @IsIn(PRODUCT_SORT_FIELDS)
  sort: ProductSortField = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';
}
