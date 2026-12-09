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
