import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { CardType } from '@prisma/client';

export class ListCardsQueryDto {
  @IsOptional()
  @IsString({ message: 'Empresa deve ser um identificador válido' })
  companyId?: string;

  @IsOptional()
  @IsEnum(CardType, { message: 'Tipo do cartão deve ser CREDIT ou DEBIT' })
  type?: CardType;

  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'activeOnly deve ser true ou false' })
  activeOnly?: boolean;
}
