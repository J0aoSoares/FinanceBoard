import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator';
import { IntersectionType } from '@nestjs/mapped-types';
import { OptionalPaymentDetailsDto } from '../../payment/payment-details.dto';

export const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const blankToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') {
    return value;
  }
  const text = value.trim();
  return text === '' ? null : text;
};

export const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

export class BillFieldsDto {
  // A NF pode chegar depois do boleto: número e emissão são opcionais.
  @Transform(blankToNull)
  @IsOptional()
  @IsString({ message: 'Número da NF deve ser um texto' })
  documentNumber?: string | null;

  @Transform(trimmed)
  @IsString({ message: 'Descrição deve ser um texto' })
  @IsNotEmpty({ message: 'Descrição é obrigatória' })
  description!: string;

  @Transform(blankToNull)
  @IsOptional()
  @IsDateString(
    {},
    { message: 'Data de emissão da NF deve estar no formato aaaa-mm-dd' },
  )
  issueDate?: string | null;

  @IsString({ message: 'Empresa deve ser um identificador válido' })
  @IsNotEmpty({ message: 'Empresa é obrigatória' })
  companyId!: string;

  @IsOptional()
  @IsString({ message: 'Obra deve ser um identificador válido' })
  projectId?: string | null;

  @IsString({ message: 'Categoria deve ser um identificador válido' })
  @IsNotEmpty({ message: 'Categoria é obrigatória' })
  categoryId!: string;

  @ValidateIf((dto: { newSupplier?: unknown }) => dto.newSupplier === undefined)
  @IsString({ message: 'Fornecedor deve ser um identificador válido' })
  @IsNotEmpty({ message: 'Fornecedor é obrigatório' })
  supplierId!: string;

  @Transform(blankToNull)
  @IsOptional()
  @IsString({
    message: 'Forma de pagamento prevista deve ser um identificador válido',
  })
  plannedPaymentMethodId?: string | null;
}

class BillValuesDto extends BillFieldsDto {
  @Matches(MONEY_PATTERN, {
    message: 'Valor deve ser um número decimal com até 2 casas, ex: "1234.56"',
  })
  amount!: string;

  @IsDateString(
    {},
    { message: 'Data de vencimento deve estar no formato aaaa-mm-dd' },
  )
  dueDate!: string;

  @IsOptional()
  @IsString({ message: 'Número do documento deve ser um texto' })
  digitableLine?: string | null;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'Data de pagamento deve estar no formato aaaa-mm-dd' },
  )
  paymentDate?: string;
}

export class CreateBillDto extends IntersectionType(
  BillValuesDto,
  OptionalPaymentDetailsDto,
) {}
