import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/auth-user';
import { Roles } from '../auth/roles.decorator';
import { ParseIdPipe } from '../common/parse-id.pipe';
import { CreateMovementDto } from './dto/create-movement.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsDto } from './dto/list-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: ListProductsDto) {
    if (query.status === 'deleted' && user.role !== 'admin') {
      throw new ForbiddenException('Solo un administrador puede ver la papelera');
    }
    return this.productsService.findAll(query);
  }

  /** Totales para las tarjetas de resumen y la lista de categorías. */
  @Get('summary')
  summary() {
    return this.productsService.summary();
  }

  @Get(':id')
  findOne(@Param('id', ParseIdPipe) id: number) {
    return this.productsService.findOne(id);
  }

  @Post()
  @Roles('admin')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto) {
    return this.productsService.create(user, dto);
  }

  @Patch(':id')
  @Roles('admin')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(user, id, dto);
  }

  /** Envía el producto a la papelera; se puede restaurar. */
  @Delete(':id')
  @Roles('admin')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: number) {
    return this.productsService.remove(user, id);
  }

  @Post(':id/restore')
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  restore(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: number) {
    return this.productsService.restore(user, id);
  }

  /** Entradas, ventas y ajustes. También pueden registrarlos los empleados. */
  @Post(':id/movements')
  @Roles('admin', 'employee')
  addMovement(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: CreateMovementDto,
  ) {
    return this.productsService.addMovement(user, id, dto);
  }

  @Get(':id/movements')
  listMovements(@Param('id', ParseIdPipe) id: number) {
    return this.productsService.listMovements(id);
  }
}
