import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { AssignPaymentMethodDto } from './dto/assign-payment-method.dto';
import { PaymentAssignmentService } from './payment-assignment.service';

@Controller('payments')
export class PaymentController {
  constructor(private readonly assignmentService: PaymentAssignmentService) {}

  @Post('assign-method')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  assignMethod(@Body() dto: AssignPaymentMethodDto) {
    return this.assignmentService.assign(dto);
  }
}
