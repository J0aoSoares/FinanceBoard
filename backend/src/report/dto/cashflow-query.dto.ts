import { IsEnum, IsOptional } from 'class-validator';
import { ReportPeriodQueryDto } from './report-period-query.dto';

export enum CashflowGroupBy {
  PAYMENT_METHOD = 'paymentMethod',
}

export class CashflowQueryDto extends ReportPeriodQueryDto {
  @IsOptional()
  @IsEnum(CashflowGroupBy, { message: 'Agrupamento deve ser paymentMethod' })
  groupBy?: CashflowGroupBy;
}
