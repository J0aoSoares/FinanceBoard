import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCardDto } from './dto/create-card.dto';
import { ListCardsQueryDto } from './dto/list-cards-query.dto';
import { UpdateCardDto } from './dto/update-card.dto';

const cardInclude = {
  company: { select: { id: true, legalName: true } },
  issuerBank: true,
} satisfies Prisma.CardInclude;

const NOT_FOUND = 'Cartão não encontrado';

@Injectable()
export class CardService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCardDto) {
    try {
      return await this.prisma.card.create({
        data: {
          nickname: dto.nickname,
          brand: dto.brand,
          lastFourDigits: dto.lastFourDigits,
          type: dto.type,
          issuerBankId: dto.issuerBankId,
          companyId: dto.companyId,
          isActive: dto.isActive ?? true,
        },
        include: cardInclude,
      });
    } catch (error) {
      throw this.translateWriteError(error);
    }
  }

  async findAll(query: ListCardsQueryDto) {
    const cards = await this.prisma.card.findMany({
      where: {
        companyId: query.companyId,
        type: query.type,
        isActive: query.activeOnly ? true : undefined,
      },
      include: { ...cardInclude, _count: { select: { bills: true } } },
      orderBy: [{ nickname: 'asc' }, { lastFourDigits: 'asc' }],
    });
    return cards.map(({ _count, ...card }) => ({
      ...card,
      paymentCount: _count.bills,
    }));
  }

  async findOne(id: string) {
    const card = await this.prisma.card.findUnique({
      where: { id },
      include: cardInclude,
    });
    if (!card) {
      throw new NotFoundException(NOT_FOUND);
    }
    return card;
  }

  async update(id: string, dto: UpdateCardDto) {
    const existing = await this.prisma.card.findUnique({
      where: { id },
      include: { _count: { select: { bills: true } } },
    });
    if (!existing) {
      throw new NotFoundException(NOT_FOUND);
    }
    const changesIdentity =
      (dto.type !== undefined && dto.type !== existing.type) ||
      (dto.companyId !== undefined && dto.companyId !== existing.companyId);
    if (changesIdentity && existing._count.bills > 0) {
      throw new ConflictException(
        'Cartão já usado em pagamentos: tipo e empresa titular não podem ser alterados',
      );
    }

    try {
      return await this.prisma.card.update({
        where: { id },
        data: {
          nickname: dto.nickname,
          brand: dto.brand,
          lastFourDigits: dto.lastFourDigits,
          type: dto.type,
          issuerBankId: dto.issuerBankId,
          companyId: dto.companyId,
          isActive: dto.isActive,
        },
        include: cardInclude,
      });
    } catch (error) {
      throw this.translateWriteError(error);
    }
  }

  async remove(id: string) {
    const existing = await this.prisma.card.findUnique({
      where: { id },
      include: { _count: { select: { bills: true } } },
    });
    if (!existing) {
      throw new NotFoundException(NOT_FOUND);
    }
    if (existing._count.bills > 0) {
      throw new ConflictException(
        'Cartão já usado em pagamentos não pode ser excluído; desative-o',
      );
    }
    await this.prisma.card.delete({ where: { id } });
  }

  private translateWriteError(error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return new ConflictException(
          'Já existe um cartão desse tipo com esses 4 últimos dígitos nesta empresa',
        );
      }
      if (error.code === 'P2003') {
        const field = String(error.meta?.field_name ?? '');
        if (field.includes('companyId')) {
          return new BadRequestException('Empresa informada não existe');
        }
        if (field.includes('issuerBankId')) {
          return new BadRequestException('Banco emissor informado não existe');
        }
        return new BadRequestException('Registro relacionado não existe');
      }
      if (error.code === 'P2025') {
        return new NotFoundException(NOT_FOUND);
      }
    }
    return error;
  }
}
