import { BadRequestException, Injectable } from '@nestjs/common';
import { CardType, PaymentMethod } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  OptionalPaymentDetailsDto,
  PaymentDetailsDto,
} from './payment-details.dto';
import { PAYMENT_METHOD_RULES, PaymentDirection } from './payment-rules';

export interface PaymentContext {
  companyId: string;
  direction: PaymentDirection;
}

export interface ResolvedPayment {
  paymentMethodId: string;
  bankId: string | null;
  cardId: string | null;
  cardInstallments: number | null;
  checkNumber: string | null;
  paymentNote: string | null;
}

export const CLEARED_PAYMENT = {
  paymentMethodId: null,
  bankId: null,
  checkNumber: null,
  paymentNote: null,
};

export const CLEARED_CARD_PAYMENT = {
  cardId: null,
  cardInstallments: null,
};

const CARD_TYPE_LABEL: Record<CardType, string> = {
  CREDIT: 'crédito',
  DEBIT: 'débito',
};

export function withoutCardFields(payment: ResolvedPayment) {
  return {
    paymentMethodId: payment.paymentMethodId,
    bankId: payment.bankId,
    checkNumber: payment.checkNumber,
    paymentNote: payment.paymentNote,
  };
}

@Injectable()
export class PaymentDetailsResolver {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(
    dto: PaymentDetailsDto,
    context: PaymentContext,
  ): Promise<ResolvedPayment> {
    const method = await this.findMethod(dto.paymentMethodId);
    const rule = PAYMENT_METHOD_RULES[method.type];

    if (!rule.directions.includes(context.direction)) {
      throw new BadRequestException(
        context.direction === 'inflow'
          ? `${method.name} não é aceito em recebimentos`
          : `${method.name} não é aceito em pagamentos`,
      );
    }

    const bankId = await this.resolveBank(dto.bankId, rule.bank, method);
    const cardId = await this.resolveCard(dto.cardId, rule.cardType, method, {
      companyId: context.companyId,
    });

    if (dto.cardInstallments !== undefined && !rule.installments) {
      throw new BadRequestException(
        `Parcelas só se aplicam a cartão de crédito, não a ${method.name}`,
      );
    }
    if (dto.checkNumber !== undefined && !rule.checkNumber) {
      throw new BadRequestException(
        `Número do cheque só se aplica a cheque, não a ${method.name}`,
      );
    }

    return {
      paymentMethodId: method.id,
      bankId,
      cardId,
      cardInstallments: rule.installments ? (dto.cardInstallments ?? 1) : null,
      checkNumber: dto.checkNumber ?? null,
      paymentNote: dto.paymentNote ?? null,
    };
  }

  async resolveOptional(
    paymentDate: string | null | undefined,
    dto: OptionalPaymentDetailsDto,
    context: PaymentContext,
    dateLabel = 'Data de pagamento',
  ): Promise<ResolvedPayment | null> {
    const hasDetails = Object.values({
      paymentMethodId: dto.paymentMethodId,
      bankId: dto.bankId,
      cardId: dto.cardId,
      cardInstallments: dto.cardInstallments,
      checkNumber: dto.checkNumber,
      paymentNote: dto.paymentNote,
    }).some((value) => value !== undefined);

    if (!paymentDate) {
      if (hasDetails) {
        throw new BadRequestException(
          `${dateLabel} é obrigatória quando a forma de pagamento é informada`,
        );
      }
      return null;
    }
    if (!dto.paymentMethodId) {
      throw new BadRequestException('Forma de pagamento é obrigatória');
    }
    return this.resolve(dto as PaymentDetailsDto, context);
  }

  async assertPlannedMethod(paymentMethodId: string) {
    const method = await this.prisma.paymentMethod.findUnique({
      where: { id: paymentMethodId },
    });
    if (!method) {
      throw new BadRequestException(
        'Forma de pagamento prevista informada não existe',
      );
    }
    if (!method.isActive) {
      throw new BadRequestException(
        `Forma de pagamento prevista inativa: ${method.name}`,
      );
    }
    if (!PAYMENT_METHOD_RULES[method.type].directions.includes('outflow')) {
      throw new BadRequestException(
        `${method.name} não é aceito em pagamentos`,
      );
    }
    return method;
  }

  private async findMethod(id: string) {
    const method = await this.prisma.paymentMethod.findUnique({
      where: { id },
    });
    if (!method) {
      throw new BadRequestException('Forma de pagamento informada não existe');
    }
    if (!method.isActive) {
      throw new BadRequestException(
        `Forma de pagamento inativa: ${method.name}`,
      );
    }
    return method;
  }

  private async resolveBank(
    bankId: string | undefined,
    rule: 'required' | 'optional' | 'forbidden',
    method: PaymentMethod,
  ) {
    if (rule === 'forbidden') {
      if (bankId !== undefined) {
        throw new BadRequestException(`Banco não se aplica a ${method.name}`);
      }
      return null;
    }
    if (bankId === undefined) {
      if (rule === 'required') {
        throw new BadRequestException(
          `Banco é obrigatório para ${method.name}`,
        );
      }
      return null;
    }
    const bank = await this.prisma.bank.findUnique({ where: { id: bankId } });
    if (!bank) {
      throw new BadRequestException('Banco informado não existe');
    }
    return bank.id;
  }

  private async resolveCard(
    cardId: string | undefined,
    cardType: CardType | null,
    method: PaymentMethod,
    context: { companyId: string },
  ) {
    if (cardType === null) {
      if (cardId !== undefined) {
        throw new BadRequestException(`Cartão não se aplica a ${method.name}`);
      }
      return null;
    }
    if (cardId === undefined) {
      throw new BadRequestException(`Cartão é obrigatório para ${method.name}`);
    }
    const card = await this.prisma.card.findUnique({ where: { id: cardId } });
    if (!card) {
      throw new BadRequestException('Cartão informado não existe');
    }
    if (card.type !== cardType) {
      throw new BadRequestException(
        `${method.name} exige um cartão de ${CARD_TYPE_LABEL[cardType]}; o cartão ${card.nickname} é de ${CARD_TYPE_LABEL[card.type]}`,
      );
    }
    if (card.companyId !== context.companyId) {
      throw new BadRequestException(
        `O cartão ${card.nickname} pertence a outra empresa`,
      );
    }
    if (!card.isActive) {
      throw new BadRequestException(`Cartão inativo: ${card.nickname}`);
    }
    return card.id;
  }
}
