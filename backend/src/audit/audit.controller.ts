import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { PaginationQueryDto } from '../common/pagination.dto';
import { AuditService } from './audit.service';

@Controller('audit')
@Roles('admin')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.audit.list(query.page, query.pageSize);
  }
}
