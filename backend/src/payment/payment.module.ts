import { Global, Module } from '@nestjs/common';
import { PaymentAssignmentService } from './payment-assignment.service';
import { PaymentController } from './payment.controller';
import { PaymentDetailsResolver } from './payment-details.resolver';

@Global()
@Module({
  controllers: [PaymentController],
  providers: [PaymentDetailsResolver, PaymentAssignmentService],
  exports: [PaymentDetailsResolver],
})
export class PaymentModule {}
