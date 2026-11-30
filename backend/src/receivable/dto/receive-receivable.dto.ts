import { IsDateString } from 'class-validator';
import { PaymentDetailsDto } from '../../payment/payment-details.dto';

export class ReceiveReceivableDto extends PaymentDetailsDto {
  @IsDateString(
    {},
    { message: 'Data de recebimento deve estar no formato aaaa-mm-dd' },
  )
  receiptDate!: string;
}
