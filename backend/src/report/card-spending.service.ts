import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  monthKey,
  monthRange,
  resolveReportMonths,
} from '../common/period.util';
import { CardSpendingQueryDto } from './dto/card-spending-query.dto';

const cardSelect = {
  id: true,
  nickname: true,
  brand: true,
  lastFourDigits: true,
  type: true,
  isActive: true,
  company: { select: { id: true, legalName: true } },
  issuerBank: { select: { id: true, name: true, code: true } },
} satisfies Prisma.CardSelect;

type CardSummary = Prisma.CardGetPayload<{ select: typeof cardSelect }>;

type Entry = {
  id: string;
  description: string;
  documentNumber: string | null;
  installmentLabel: string | null;
  supplierName: string;
  projectName: string | null;
  amount: string;
  paymentDate: Date;
  cardInstallments: number | null;
  paymentNote: string | null;
};

type MonthGroup = { total: Prisma.Decimal; entries: Entry[] };

@Injectable()
export class CardSpendingService {
  constructor(private readonly prisma: PrismaService) {}

  async build(query: CardSpendingQueryDto) {
    resolveReportMonths(query.from, query.to);
    const start = monthRange(query.from).start;
    const end = monthRange(query.to).end;

    const bills = await this.prisma.bill.findMany({
      where: {
        cardId: query.cardId ?? { not: null },
        companyId: query.companyId,
        paymentDate: { gte: start, lt: end },
      },
      select: {
        id: true,
        description: true,
        documentNumber: true,
        installmentLabel: true,
        amount: true,
        paymentDate: true,
        cardInstallments: true,
        paymentNote: true,
        supplier: { select: { name: true } },
        project: { select: { name: true } },
        card: { select: cardSelect },
      },
      orderBy: [{ paymentDate: 'asc' }, { createdAt: 'asc' }],
    });

    const cards = new Map<
      string,
      { card: CardSummary; months: Map<string, MonthGroup> }
    >();
    for (const bill of bills) {
      if (!bill.card || !bill.paymentDate) {
        continue;
      }
      const cardEntry = cards.get(bill.card.id) ?? {
        card: bill.card,
        months: new Map<string, MonthGroup>(),
      };
      cards.set(bill.card.id, cardEntry);
      const month = monthKey(bill.paymentDate);
      const group = cardEntry.months.get(month) ?? {
        total: new Prisma.Decimal(0),
        entries: [],
      };
      cardEntry.months.set(month, group);
      group.total = group.total.plus(bill.amount);
      group.entries.push({
        id: bill.id,
        description: bill.description,
        documentNumber: bill.documentNumber,
        installmentLabel: bill.installmentLabel,
        supplierName: bill.supplier.name,
        projectName: bill.project?.name ?? null,
        amount: bill.amount.toFixed(2),
        paymentDate: bill.paymentDate,
        cardInstallments: bill.cardInstallments,
        paymentNote: bill.paymentNote,
      });
    }

    let grandTotal = new Prisma.Decimal(0);
    const rows = [...cards.values()]
      .sort((a, b) => a.card.nickname.localeCompare(b.card.nickname, 'pt-BR'))
      .map(({ card, months }) => {
        const monthRows = [...months.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([month, group]) => ({
            month,
            total: group.total.toFixed(2),
            count: group.entries.length,
            entries: group.entries,
          }));
        const total = [...months.values()].reduce(
          (acc, group) => acc.plus(group.total),
          new Prisma.Decimal(0),
        );
        grandTotal = grandTotal.plus(total);
        return {
          card,
          total: total.toFixed(2),
          count: monthRows.reduce((acc, row) => acc + row.count, 0),
          months: monthRows,
        };
      });

    return {
      from: query.from,
      to: query.to,
      total: grandTotal.toFixed(2),
      count: bills.length,
      cards: rows,
    };
  }
}
