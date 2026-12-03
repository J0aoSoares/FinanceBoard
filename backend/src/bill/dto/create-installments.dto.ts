import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ACCESS_KEY_PATTERN } from '../../common/nfe-access-key.util';
import { OptionalPaymentDetailsDto } from '../../payment/payment-details.dto';
import { BillFieldsDto, MONEY_PATTERN, trimmed } from './create-bill.dto';

export const MIN_INSTALLMENTS = 1;
export const MAX_INSTALLMENTS = 60;

export class InstallmentDto extends OptionalPaymentDetailsDto {
  @Transform(trimmed)
  @IsString({ message: 'Rótulo do boleto deve ser um texto' })
  @IsNotEmpty({ message: 'Rótulo do boleto é obrigatório' })
  @MaxLength(20, { message: 'Rótulo do boleto deve ter até 20 caracteres' })
  label!: string;

  @IsDateString(
    {},
    { message: 'Vencimento do boleto deve estar no formato aaaa-mm-dd' },
  )
  dueDate!: string;

  @Matches(MONEY_PATTERN, {
    message:
      'Valor do boleto deve ser um número decimal com até 2 casas, ex: "333.34"',
  })
  amount!: string;

  @IsOptional()
  @IsString({ message: 'Número do documento deve ser um texto' })
  digitableLine?: string | null;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'Data de pagamento do boleto deve estar no formato aaaa-mm-dd' },
  )
  paymentDate?: string;
}

export class NewSupplierDto {
  @Transform(trimmed)
  @IsString({ message: 'Nome do fornecedor deve ser um texto' })
  @IsNotEmpty({ message: 'Nome do fornecedor é obrigatório' })
  @MaxLength(200, { message: 'Nome do fornecedor deve ter até 200 caracteres' })
  name!: string;

  @IsString({ message: 'Documento do fornecedor deve ser um texto' })
  @Matches(/^(\d{11}|\d{14})$/, {
    message:
      'Documento do fornecedor deve conter 11 dígitos (CPF) ou 14 dígitos (CNPJ), sem pontuação',
  })
  document!: string;
}

export class CreateInstallmentsDto extends BillFieldsDto {
  @IsOptional()
  @Matches(ACCESS_KEY_PATTERN, {
    message: 'Chave de acesso deve conter 44 dígitos',
  })
  accessKey?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => NewSupplierDto)
  newSupplier?: NewSupplierDto;

  @IsOptional()
  @Matches(MONEY_PATTERN, {
    message:
      'Valor total deve ser um número decimal com até 2 casas, ex: "1000.00"',
  })
  totalAmount?: string;

  @IsArray({ message: 'Boletos devem ser uma lista' })
  @ArrayMinSize(MIN_INSTALLMENTS, {
    message: `Informe ao menos ${MIN_INSTALLMENTS} boleto`,
  })
  @ArrayMaxSize(MAX_INSTALLMENTS, {
    message: `Informe no máximo ${MAX_INSTALLMENTS} boletos`,
  })
  @ValidateNested({ each: true })
  @Type(() => InstallmentDto)
  installments!: InstallmentDto[];
}
