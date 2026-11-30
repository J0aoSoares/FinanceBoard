import { Prisma } from '@prisma/client';
import {
  BillDateBasis,
  CashflowRegime,
} from '../bill/dto/list-bills-query.dto';

type BillPeriodSource = {
  issueDate: Date | null;
  dueDate: Date;
  paymentDate: Date | null;
};

export function billPeriodWhere(
  start: Date,
  end: Date,
  regime?: CashflowRegime,
): Prisma.BillWhereInput {
  const range = { gte: start, lt: end };

  if (regime === CashflowRegime.CASH) {
    return { paymentDate: range };
  }

  return {
    OR: [{ issueDate: range }, { issueDate: null, dueDate: range }],
  };
}

export function billDateBasisWhere(
  start: Date,
  end: Date,
  basis: BillDateBasis,
): Prisma.BillWhereInput {
  const range = { gte: start, lt: end };

  if (basis === BillDateBasis.ISSUE) {
    return billPeriodWhere(start, end);
  }
  if (basis === BillDateBasis.PAYMENT) {
    return billPeriodWhere(start, end, CashflowRegime.CASH);
  }
  return { dueDate: range };
}

export function billEffectiveDate(
  bill: BillPeriodSource,
  regime?: CashflowRegime,
) {
  if (regime === CashflowRegime.CASH) {
    return bill.paymentDate;
  }
  return bill.issueDate ?? bill.dueDate;
}
