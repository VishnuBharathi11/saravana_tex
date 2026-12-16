import type { PaymentStatus } from "@/types";
import { apiRequest } from "./client";

export interface PaymentRecord {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  company: string;
  paymentStatus: PaymentStatus;
  orderStatus: string;
  createdAt: string;
  deliveryDate: string;
  employeeId: string;
  orderValue: number;
}

export interface PaymentDueCustomer {
  id: string;
  name: string;
  company: string;
}

export interface PaymentDueRecord {
  id: string;
  customerId: string;
  customerName: string;
  company: string;
  amount: number;
  promisedPaymentDate: string;
  status: PaymentStatus;
  notes: string;
  createdAt: string;
}

interface ApiDataResponse<T> { success: true; data: T; }

export async function getPayments(): Promise<PaymentRecord[]> {
  const response = await apiRequest<ApiDataResponse<PaymentRecord[]>>("/api/payments", { method: "GET" });
  return response.data;
}

export async function updatePaymentStatus(id: string, paymentStatus: PaymentStatus): Promise<PaymentRecord> {
  const response = await apiRequest<ApiDataResponse<PaymentRecord>>("/api/payments/" + id, {
    method: "PATCH",
    body: JSON.stringify({ paymentStatus }),
  });
  return response.data;
}

export async function getPaymentDues(): Promise<PaymentDueRecord[]> {
  const response = await apiRequest<ApiDataResponse<PaymentDueRecord[]>>("/api/payment-dues", { method: "GET" });
  return response.data;
}

export async function getPaymentDueCustomers(): Promise<PaymentDueCustomer[]> {
  const response = await apiRequest<ApiDataResponse<PaymentDueCustomer[]>>("/api/payment-dues/customers", { method: "GET" });
  return response.data;
}

export async function createPaymentDue(input: {
  customerId: string;
  amount: number;
  promisedPaymentDate: string;
  notes?: string;
}): Promise<PaymentDueRecord> {
  const response = await apiRequest<ApiDataResponse<PaymentDueRecord>>("/api/payment-dues", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return response.data;
}

export async function updatePaymentDueStatus(id: string, status: PaymentStatus): Promise<PaymentDueRecord> {
  const response = await apiRequest<ApiDataResponse<PaymentDueRecord>>("/api/payment-dues/" + id + "/status", {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  return response.data;
}

export async function updatePaymentDue(input: {
  id: string;
  customerId: string;
  amount: number;
  promisedPaymentDate: string;
  notes?: string;
}): Promise<PaymentDueRecord> {
  const response = await apiRequest<ApiDataResponse<PaymentDueRecord>>("/api/payment-dues/" + input.id, {
    method: "PATCH",
    body: JSON.stringify({
      customerId: input.customerId,
      amount: input.amount,
      promisedPaymentDate: input.promisedPaymentDate,
      notes: input.notes ?? "",
    }),
  });
  return response.data;
}

export async function createPaymentDueFollowUp(
  id: string,
  input: { date: string; time: string; description?: string },
): Promise<unknown> {
  const response = await apiRequest<ApiDataResponse<unknown>>("/api/payment-dues/" + id + "/follow-up", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return response.data;
}

export async function deletePaymentDue(id: string): Promise<void> {
  await apiRequest<{ success: true; message: string }>("/api/payment-dues/" + id, {
    method: "DELETE",
  });
}
