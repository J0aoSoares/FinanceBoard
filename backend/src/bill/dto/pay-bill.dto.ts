import { IsDateString } from 'class-validator';
import { PaymentDetailsDto } from '../../payment/payment-details.dto';

export class PayBillDto extends PaymentDetailsDto {
  @IsDateString(
    {},
    { message: 'Data de pagamento deve estar no formato aaaa-mm-dd' },
  )
  paymentDate!: string;
}
