import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { trimmed } from '../../bill/dto/create-bill.dto';

export class UpdatePaymentMethodDto {
  @Transform(trimmed)
  @IsOptional()
  @IsString({ message: 'Nome deve ser um texto' })
  @IsNotEmpty({ message: 'Nome é obrigatório' })
  @MaxLength(60, { message: 'Nome deve ter até 60 caracteres' })
  name?: string;

  @IsOptional()
  @IsBoolean({ message: 'Ativo deve ser verdadeiro ou falso' })
  isActive?: boolean;
}
