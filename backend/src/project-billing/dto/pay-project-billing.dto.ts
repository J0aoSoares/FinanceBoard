import { IsDateString } from 'class-validator';
import { PaymentDetailsDto } from '../../payment/payment-details.dto';

export class PayProjectBillingDto extends PaymentDetailsDto {
  @IsDateString(
    {},
    { message: 'Data de pagamento deve estar no formato aaaa-mm-dd' },
  )
  paymentDate!: string;
}
