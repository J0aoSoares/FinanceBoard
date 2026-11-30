import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PaymentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AssignPaymentMethodDto,
  PaymentEntity,
} from './dto/assign-payment-method.dto';
import {
  PaymentDetailsResolver,
  ResolvedPayment,
  withoutCardFields,
} from './payment-details.resolver';

type Candidate = {
  id: string;
  companyId: string;
  paid: boolean;
  paymentMethodId: string | null;
};

@Injectable()
export class PaymentAssignmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resolver: PaymentDetailsResolver,
  ) {}

  async assign(dto: AssignPaymentMethodDto) {
    const candidates = await this.candidates(dto.entity, dto.ids);
    const found = new Set(candidates.map((candidate) => candidate.id));
    const missing = dto.ids.filter((id) => !found.has(id));
    if (missing.length > 0) {
      throw new BadRequestException(
        `${missing.length} lançamento(s) selecionado(s) não existe(m)`,
      );
    }
    if (candidates.some((candidate) => !candidate.paid)) {
      throw new ConflictException(
        'Só é possível atribuir forma a lançamentos já pagos ou recebidos',
      );
    }
    if (candidates.some((candidate) => candidate.paymentMethodId !== null)) {
      throw new ConflictException(
        'Há lançamentos que já têm forma de pagamento; estorne-os para alterar',
      );
    }

    const direction = dto.entity === PaymentEntity.BILL ? 'outflow' : 'inflow';
    const byCompany = new Map<string, ResolvedPayment>();
    for (const companyId of new Set(candidates.map((c) => c.companyId))) {
      byCompany.set(
        companyId,
        await this.resolver.resolve(dto, { companyId, direction }),
      );
    }

    await this.prisma.$transaction(
      candidates.map((candidate) => {
        const payment = byCompany.get(candidate.companyId) as ResolvedPayment;
        const where = { id: candidate.id, paymentMethodId: null };
        switch (dto.entity) {
          case PaymentEntity.BILL:
            return this.prisma.bill.updateMany({ where, data: payment });
          case PaymentEntity.RECEIVABLE:
            return this.prisma.receivable.updateMany({
              where,
              data: withoutCardFields(payment),
            });
          case PaymentEntity.PROJECT_BILLING:
            return this.prisma.projectBilling.updateMany({
              where,
              data: withoutCardFields(payment),
            });
          case PaymentEntity.RETAINAGE_RELEASE:
            return this.prisma.retainageRelease.updateMany({
              where,
              data: withoutCardFields(payment),
            });
        }
      }),
    );

    return { updated: candidates.length };
  }

  private async candidates(
    entity: PaymentEntity,
    ids: string[],
  ): Promise<Candidate[]> {
    const where = { id: { in: ids } };
    switch (entity) {
      case PaymentEntity.BILL:
        return (
          await this.prisma.bill.findMany({
            where,
            select: {
              id: true,
              companyId: true,
              status: true,
              paymentMethodId: true,
            },
          })
        ).map((row) => ({ ...row, paid: row.status === PaymentStatus.PAID }));
      case PaymentEntity.RECEIVABLE:
        return (
          await this.prisma.receivable.findMany({
            where,
            select: {
              id: true,
              companyId: true,
              status: true,
              paymentMethodId: true,
            },
          })
        ).map((row) => ({ ...row, paid: row.status === PaymentStatus.PAID }));
      case PaymentEntity.PROJECT_BILLING:
        return (
          await this.prisma.projectBilling.findMany({
            where,
            select: {
              id: true,
              companyId: true,
              paymentDate: true,
              paymentMethodId: true,
            },
          })
        ).map((row) => ({ ...row, paid: row.paymentDate !== null }));
      case PaymentEntity.RETAINAGE_RELEASE:
        return (
          await this.prisma.retainageRelease.findMany({
            where,
            select: { id: true, companyId: true, paymentMethodId: true },
          })
        ).map((row) => ({ ...row, paid: true }));
    }
  }
}
