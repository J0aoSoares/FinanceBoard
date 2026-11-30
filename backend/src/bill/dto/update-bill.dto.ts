import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateBillDto } from './create-bill.dto';

export class UpdateBillDto extends PartialType(
  OmitType(CreateBillDto, [
    'paymentDate',
    'paymentMethodId',
    'bankId',
    'cardId',
    'cardInstallments',
    'checkNumber',
    'paymentNote',
  ] as const),
) {}
