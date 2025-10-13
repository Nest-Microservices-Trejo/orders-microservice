import { OrderStatus } from '@prisma/client';

export const OrderStatusList: OrderStatus[] = [
  'PENDING',
  'DELIVERED',
  'CANCELLED',
  'PAID',
];
