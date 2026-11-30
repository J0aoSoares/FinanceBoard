import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateProjectBillingDto } from './create-project-billing.dto';

export class UpdateProjectBillingDto extends PartialType(
  OmitType(CreateProjectBillingDto, [
    'paymentDate',
    'paymentMethodId',
    'bankId',
    'cardId',
    'cardInstallments',
    'checkNumber',
    'paymentNote',
  ] as const),
) {}
