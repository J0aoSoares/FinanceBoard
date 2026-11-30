import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MAX_CARD_INSTALLMENTS, MIN_CARD_INSTALLMENTS } from './payment-rules';

const blankToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') {
    return value === null ? undefined : value;
  }
  const text = value.trim();
  return text === '' ? undefined : text;
};

export class PaymentExtrasDto {
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString({ message: 'Banco deve ser um identificador válido' })
  bankId?: string;

  @Transform(blankToUndefined)
  @IsOptional()
  @IsString({ message: 'Cartão deve ser um identificador válido' })
  cardId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Parcelas deve ser um número inteiro' })
  @Min(MIN_CARD_INSTALLMENTS, {
    message: `Parcelas deve ser no mínimo ${MIN_CARD_INSTALLMENTS}`,
  })
  @Max(MAX_CARD_INSTALLMENTS, {
    message: `Parcelas deve ser no máximo ${MAX_CARD_INSTALLMENTS}`,
  })
  cardInstallments?: number;

  @Transform(blankToUndefined)
  @IsOptional()
  @IsString({ message: 'Número do cheque deve ser um texto' })
  @MaxLength(30, { message: 'Número do cheque deve ter até 30 caracteres' })
  checkNumber?: string;

  @Transform(blankToUndefined)
  @IsOptional()
  @IsString({ message: 'Observação deve ser um texto' })
  @MaxLength(500, { message: 'Observação deve ter até 500 caracteres' })
  paymentNote?: string;
}

export class OptionalPaymentDetailsDto extends PaymentExtrasDto {
  @Transform(blankToUndefined)
  @IsOptional()
  @IsString({ message: 'Forma de pagamento deve ser um identificador válido' })
  paymentMethodId?: string;
}

export class PaymentDetailsDto extends PaymentExtrasDto {
  @IsString({ message: 'Forma de pagamento deve ser um identificador válido' })
  @IsNotEmpty({ message: 'Forma de pagamento é obrigatória' })
  paymentMethodId!: string;
}
