import { Module } from '@nestjs/common';
import { ReportController } from './report.controller';
import { CashflowService } from './cashflow.service';
import { ProjectResultService } from './project-result.service';
import { WithholdingService } from './withholding.service';
import { CardSpendingService } from './card-spending.service';
import { BankTotalsService } from './bank-totals.service';

@Module({
  controllers: [ReportController],
  providers: [
    CashflowService,
    WithholdingService,
    ProjectResultService,
    CardSpendingService,
    BankTotalsService,
  ],
})
export class ReportModule {}
