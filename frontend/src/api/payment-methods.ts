import { request } from '../lib/http';
import type {
  AssignPaymentMethodInput,
  Card,
  CardFilters,
  CardInput,
  PaymentMethod,
  UpdatePaymentMethodInput,
} from './types';

export const listPaymentMethods = () =>
  request<PaymentMethod[]>('/payment-methods');

export const updatePaymentMethod = (
  id: string,
  input: UpdatePaymentMethodInput,
) =>
  request<PaymentMethod>(`/payment-methods/${id}`, {
    method: 'PATCH',
    body: input,
  });

export const listCards = (filters: CardFilters = {}) =>
  request<Card[]>('/cards', { params: { ...filters } });

export const createCard = (input: CardInput) =>
  request<Card>('/cards', { method: 'POST', body: input });

export const updateCard = (id: string, input: Partial<CardInput>) =>
  request<Card>(`/cards/${id}`, { method: 'PATCH', body: input });

export const deleteCard = (id: string) =>
  request<null>(`/cards/${id}`, { method: 'DELETE' });

export const assignPaymentMethod = (input: AssignPaymentMethodInput) =>
  request<{ updated: number }>('/payments/assign-method', {
    method: 'POST',
    body: input,
  });
