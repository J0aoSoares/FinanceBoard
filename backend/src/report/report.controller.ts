import { Controller, Get, Query } from '@nestjs/common';
import { BankTotalsService } from './bank-totals.service';
import { CardSpendingService } from './card-spending.service';
import { CashflowService } from './cashflow.service';
import { ProjectResultService } from './project-result.service';
import { WithholdingService } from './withholding.service';
import { BankTotalsQueryDto } from './dto/bank-totals-query.dto';
import { CardSpendingQueryDto } from './dto/card-spending-query.dto';
import { CashflowQueryDto } from './dto/cashflow-query.dto';
import { ReportPeriodQueryDto } from './dto/report-period-query.dto';

@Controller('reports')
export class ReportController {
  constructor(
    private readonly cashflowService: CashflowService,
    private readonly withholdingService: WithholdingService,
    private readonly projectResultService: ProjectResultService,
    private readonly cardSpendingService: CardSpendingService,
    private readonly bankTotalsService: BankTotalsService,
  ) {}

  @Get('cashflow')
  cashflow(@Query() query: CashflowQueryDto) {
    return this.cashflowService.build(query);
  }

  @Get('withholdings')
  withholdings(@Query() query: ReportPeriodQueryDto) {
    return this.withholdingService.build(query);
  }

  @Get('project-results')
  projectResults(@Query() query: ReportPeriodQueryDto) {
    return this.projectResultService.build(query);
  }

  @Get('card-spending')
  cardSpending(@Query() query: CardSpendingQueryDto) {
    return this.cardSpendingService.build(query);
  }

  @Get('bank-totals')
  bankTotals(@Query() query: BankTotalsQueryDto) {
    return this.bankTotalsService.build(query);
  }
}
