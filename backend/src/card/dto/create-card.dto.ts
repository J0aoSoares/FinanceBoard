import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { CardBrand, CardType } from '@prisma/client';
import { trimmed } from '../../bill/dto/create-bill.dto';

export class CreateCardDto {
  @Transform(trimmed)
  @IsString({ message: 'Apelido deve ser um texto' })
  @IsNotEmpty({ message: 'Apelido é obrigatório' })
  @MaxLength(60, { message: 'Apelido deve ter até 60 caracteres' })
  nickname!: string;

  @IsEnum(CardBrand, {
    message:
      'Bandeira deve ser VISA, MASTERCARD, ELO, AMEX, HIPERCARD ou OTHER',
  })
  brand!: CardBrand;

  @IsString({ message: 'Últimos 4 dígitos devem ser um texto' })
  @Matches(/^\d{4}$/, {
    message: 'Informe exatamente os 4 últimos dígitos do cartão',
  })
  lastFourDigits!: string;

  @IsEnum(CardType, { message: 'Tipo do cartão deve ser CREDIT ou DEBIT' })
  type!: CardType;

  @IsString({ message: 'Banco emissor deve ser um identificador válido' })
  @IsNotEmpty({ message: 'Banco emissor é obrigatório' })
  issuerBankId!: string;

  @IsString({ message: 'Empresa deve ser um identificador válido' })
  @IsNotEmpty({ message: 'Empresa titular é obrigatória' })
  companyId!: string;

  @IsOptional()
  @IsBoolean({ message: 'Ativo deve ser verdadeiro ou falso' })
  isActive?: boolean;
}
