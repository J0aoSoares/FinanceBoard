import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ListPaymentMethodsQueryDto } from './dto/list-payment-methods-query.dto';
import { UpdatePaymentMethodDto } from './dto/update-payment-method.dto';

@Injectable()
export class PaymentMethodService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(query: ListPaymentMethodsQueryDto) {
    return this.prisma.paymentMethod.findMany({
      where: query.activeOnly ? { isActive: true } : undefined,
      orderBy: { sortOrder: 'asc' },
    });
  }

  async update(id: string, dto: UpdatePaymentMethodDto) {
    const existing = await this.prisma.paymentMethod.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Forma de pagamento não encontrada');
    }
    return this.prisma.paymentMethod.update({
      where: { id },
      data: { name: dto.name, isActive: dto.isActive },
    });
  }
}
