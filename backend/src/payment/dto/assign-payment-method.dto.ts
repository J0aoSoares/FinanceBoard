import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsString,
} from 'class-validator';
import { PaymentDetailsDto } from '../payment-details.dto';

export enum PaymentEntity {
  BILL = 'bill',
  RECEIVABLE = 'receivable',
  PROJECT_BILLING = 'projectBilling',
  RETAINAGE_RELEASE = 'retainageRelease',
}

export const MAX_ASSIGN_BATCH = 500;

export class AssignPaymentMethodDto extends PaymentDetailsDto {
  @IsEnum(PaymentEntity, {
    message:
      'Tipo de lançamento deve ser bill, receivable, projectBilling ou retainageRelease',
  })
  entity!: PaymentEntity;

  @IsArray({ message: 'Lançamentos devem ser uma lista' })
  @ArrayMinSize(1, { message: 'Selecione ao menos um lançamento' })
  @ArrayMaxSize(MAX_ASSIGN_BATCH, {
    message: `Selecione no máximo ${MAX_ASSIGN_BATCH} lançamentos por vez`,
  })
  @ArrayUnique({ message: 'Lançamento repetido na seleção' })
  @IsString({ each: true, message: 'Lançamento deve ser um identificador' })
  ids!: string[];
}
