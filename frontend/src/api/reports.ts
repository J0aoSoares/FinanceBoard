import { request } from '../lib/http';
import type {
  BankTotalsFilters,
  BankTotalsReport,
  CardSpendingFilters,
  CardSpendingReport,
  CashflowFilters,
  CashflowReport,
  ProjectResultReport,
  ReportPeriodFilters,
  WithholdingReport,
} from './types';

export const getCashflowReport = (filters: CashflowFilters) =>
  request<CashflowReport>('/reports/cashflow', { params: { ...filters } });

export const getWithholdingsReport = (filters: ReportPeriodFilters) =>
  request<WithholdingReport>('/reports/withholdings', {
    params: { ...filters },
  });

export const getProjectResultsReport = (filters: ReportPeriodFilters) =>
  request<ProjectResultReport>('/reports/project-results', {
    params: { ...filters },
  });

export const getCardSpendingReport = (filters: CardSpendingFilters) =>
  request<CardSpendingReport>('/reports/card-spending', {
    params: { ...filters },
  });

export const getBankTotalsReport = (filters: BankTotalsFilters) =>
  request<BankTotalsReport>('/reports/bank-totals', {
    params: { ...filters },
  });
