import { BadRequestException, Injectable } from '@nestjs/common';
import { Bank, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { monthRange } from '../common/period.util';
import { BankTotalsQueryDto } from './dto/bank-totals-query.dto';

type AmountField =
  'receivables' | 'projectBillings' | 'retainageReleases' | 'bills';

type BankBucket = Record<AmountField, Prisma.Decimal> & { bank: Bank };

@Injectable()
export class BankTotalsService {
  constructor(private readonly prisma: PrismaService) {}

  async build(query: BankTotalsQueryDto) {
    const range = this.range(query);
    const scope = {
      companyId: query.companyId,
      projectId: query.projectId,
      bankId: { not: null },
    };

    const [bills, receivables, billings, releases] = await Promise.all([
      this.prisma.bill.findMany({
        where: { ...scope, paymentDate: range ?? { not: null } },
        select: { amount: true, bank: true },
      }),
      this.prisma.receivable.findMany({
        where: { ...scope, receiptDate: range ?? { not: null } },
        select: { netAmount: true, bank: true },
      }),
      this.prisma.projectBilling.findMany({
        where: { ...scope, paymentDate: range ?? { not: null } },
        select: { netAmount: true, bank: true },
      }),
      this.prisma.retainageRelease.findMany({
        where: { ...scope, ...(range ? { returnDate: range } : {}) },
        select: { amount: true, bank: true },
      }),
    ]);

    const buckets = new Map<string, BankBucket>();
    const add = (
      bank: Bank | null,
      field: AmountField,
      amount: Prisma.Decimal,
    ) => {
      if (!bank) {
        return;
      }
      const bucket = buckets.get(bank.id) ?? {
        bank,
        receivables: new Prisma.Decimal(0),
        projectBillings: new Prisma.Decimal(0),
        retainageReleases: new Prisma.Decimal(0),
        bills: new Prisma.Decimal(0),
      };
      bucket[field] = bucket[field].plus(amount);
      buckets.set(bank.id, bucket);
    };

    bills.forEach((row) => add(row.bank, 'bills', row.amount));
    receivables.forEach((row) => add(row.bank, 'receivables', row.netAmount));
    billings.forEach((row) => add(row.bank, 'projectBillings', row.netAmount));
    releases.forEach((row) => add(row.bank, 'retainageReleases', row.amount));

    let totalInflow = new Prisma.Decimal(0);
    let totalOutflow = new Prisma.Decimal(0);
    const rows = [...buckets.values()]
      .sort((a, b) => a.bank.name.localeCompare(b.bank.name, 'pt-BR'))
      .map((bucket) => {
        const inflow = bucket.receivables
          .plus(bucket.projectBillings)
          .plus(bucket.retainageReleases);
        totalInflow = totalInflow.plus(inflow);
        totalOutflow = totalOutflow.plus(bucket.bills);
        return {
          bankId: bucket.bank.id,
          bankName: bucket.bank.name,
          bankCode: bucket.bank.code,
          receivables: bucket.receivables.toFixed(2),
          projectBillings: bucket.projectBillings.toFixed(2),
          retainageReleases: bucket.retainageReleases.toFixed(2),
          inflow: inflow.toFixed(2),
          outflow: bucket.bills.toFixed(2),
          balance: inflow.minus(bucket.bills).toFixed(2),
        };
      });

    return {
      banks: rows,
      totals: {
        inflow: totalInflow.toFixed(2),
        outflow: totalOutflow.toFixed(2),
        balance: totalInflow.minus(totalOutflow).toFixed(2),
      },
    };
  }

  private range(query: BankTotalsQueryDto) {
    const from = query.from ?? query.to;
    const to = query.to ?? query.from;
    if (!from || !to) {
      return null;
    }
    const start = monthRange(from).start;
    const end = monthRange(to).end;
    if (start >= end) {
      throw new BadRequestException(
        'Mês inicial não pode ser posterior ao mês final',
      );
    }
    return { gte: start, lt: end };
  }
}
