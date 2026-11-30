import { useState } from 'react';
import { usePaymentMethods } from '../../hooks/use-payment-methods';
import {
  buildPaymentDetails,
  emptyPaymentDetails,
  findMethod,
  paymentDetailsErrors,
  type PaymentDetailsValues,
} from '../../lib/payment-methods';

export function usePaymentDetails(initialMethodId: string | null = null) {
  const { data: methods } = usePaymentMethods();
  const [state, setState] = useState<PaymentDetailsValues>(() =>
    emptyPaymentDetails(initialMethodId),
  );
  const [submitted, setSubmitted] = useState(false);

  const method = findMethod(methods, state.paymentMethodId);
  const value =
    method && !method.isActive ? { ...state, paymentMethodId: null } : state;
  const errors = paymentDetailsErrors(value, methods);
  const valid = Object.keys(errors).length === 0;

  return {
    value,
    onChange: setState,
    errors: submitted ? errors : {},
    valid,
    build: () => buildPaymentDetails(value, methods),
    attempt: () => {
      setSubmitted(true);
      return valid;
    },
  };
}
