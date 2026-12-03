import { request } from '../lib/http';
import type {
  Bill,
  BillDuplicate,
  BillDuplicateQuery,
  BillFilters,
  CreateBillInput,
  CreateInstallmentsInput,
  NfeImportProposal,
  PaymentDetailsInput,
  PaymentMethodTotals,
  UpdateBillInput,
} from './types';

export const listBills = (filters: BillFilters) =>
  request<Bill[]>('/bills', { params: { ...filters } });

export const findBillDuplicates = (query: BillDuplicateQuery) =>
  request<BillDuplicate[]>('/bills/duplicates', { params: { ...query } });

export const createBill = (input: CreateBillInput) =>
  request<Bill>('/bills', { method: 'POST', body: input });

export const createInstallments = (input: CreateInstallmentsInput) =>
  request<Bill[]>('/bills/installments', { method: 'POST', body: input });

export const importNfe = (file: File) => {
  const body = new FormData();
  body.append('file', file);
  return request<NfeImportProposal>('/bills/import/nfe', {
    method: 'POST',
    body,
  });
};

export const deleteBillGroup = (groupId: string) =>
  request<null>(`/bills/installments/${groupId}`, { method: 'DELETE' });

export const updateBill = (id: string, input: UpdateBillInput) =>
  request<Bill>(`/bills/${id}`, { method: 'PATCH', body: input });

export const deleteBill = (id: string) =>
  request<null>(`/bills/${id}`, { method: 'DELETE' });

export const getBillPaymentMethodTotals = (filters: BillFilters) =>
  request<PaymentMethodTotals>('/bills/payment-method-totals', {
    params: { ...filters },
  });

export const payBill = (
  id: string,
  paymentDate: string,
  details: PaymentDetailsInput,
) =>
  request<Bill>(`/bills/${id}/payment`, {
    method: 'POST',
    body: { paymentDate, ...details },
  });

export const reversePayment = (id: string) =>
  request<Bill>(`/bills/${id}/payment`, { method: 'DELETE' });
