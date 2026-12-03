import { Module } from '@nestjs/common';
import { BillController } from './bill.controller';
import { BillService } from './bill.service';
import { NfeImportController } from './nfe-import/nfe-import.controller';
import { NfeImportService } from './nfe-import/nfe-import.service';

@Module({
  controllers: [NfeImportController, BillController],
  providers: [BillService, NfeImportService],
})
export class BillModule {}
