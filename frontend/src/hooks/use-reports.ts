import { useQuery } from '@tanstack/react-query';
import {
  getBankTotalsReport,
  getCardSpendingReport,
  getCashflowReport,
  getProjectResultsReport,
  getWithholdingsReport,
} from '../api/reports';
import type {
  BankTotalsFilters,
  CardSpendingFilters,
  CashflowFilters,
  ReportPeriodFilters,
} from '../api/types';

const reportQuery = <TData, TFilters>(
  name: string,
  filters: TFilters | null,
  queryFn: (filters: TFilters) => Promise<TData>,
) => ({
  queryKey: ['reports', name, filters],
  queryFn: () => queryFn(filters as TFilters),
  enabled: filters !== null,
  placeholderData: (previous: TData | undefined) => previous,
});

export const useCashflowReport = (filters: CashflowFilters | null) =>
  useQuery(reportQuery('cashflow', filters, getCashflowReport));

export const useWithholdingsReport = (filters: ReportPeriodFilters | null) =>
  useQuery(reportQuery('withholdings', filters, getWithholdingsReport));

export const useProjectResultsReport = (filters: ReportPeriodFilters | null) =>
  useQuery(reportQuery('project-results', filters, getProjectResultsReport));

export const useCardSpendingReport = (filters: CardSpendingFilters | null) =>
  useQuery(reportQuery('card-spending', filters, getCardSpendingReport));

export const useBankTotalsReport = (filters: BankTotalsFilters) =>
  useQuery(reportQuery('bank-totals', filters, getBankTotalsReport));
