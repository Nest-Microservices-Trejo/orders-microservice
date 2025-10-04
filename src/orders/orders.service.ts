import { HttpStatus, Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { CreateOrderDto } from './dto/create-order.dto';
import { Prisma, PrismaClient } from 'generated/prisma';
import { ClientProxy, RpcException } from '@nestjs/microservices';
import { ChangeOrderStatusDto, OrderPaginationDto } from './dto';

import { firstValueFrom } from 'rxjs';
import { ProductResponse } from './interfaces/product-response.interface';
import { NATS_SERVICE } from 'src/config/services';

@Injectable()
export class OrdersService extends PrismaClient implements OnModuleInit {
  constructor(
    @Inject(NATS_SERVICE) private readonly clientProduct: ClientProxy,
  ) {
    super();
  }

  async onModuleInit() {
    await this.$connect();
  }
  async create(createOrderDto: CreateOrderDto) {
    // return this.order.create({
    //   data: createOrderDto,
    // });

    const ids = createOrderDto.items.map((item) => item.productId);
    try {
      const products: ProductResponse[] = await firstValueFrom(
        this.clientProduct.send({ cmd: 'validate_product' }, ids),
      );

      if (!products)
        throw new RpcException({
          status: 404,
          message: `Products with ids ${ids.join(', ')} not found`,
        });

      console.log({ products });

      const totalAmount = createOrderDto.items.reduce((acc, orderItem) => {
        const price = products.find(
          (product) => product.id === orderItem.productId,
        )!.price;
        console.log({ orderItem });
        acc += price * orderItem.quantity;
        return acc;
      }, 0);

      const totalItems = createOrderDto.items.reduce(
        (acc, orderItem) => (acc += orderItem.quantity),
        0,
      );

      const order = await this.order.create({
        data: {
          totalAmount,
          totalItems,
          orderItem: {
            createMany: {
              data: createOrderDto.items.map((orderItem) => ({
                quantity: orderItem.quantity,
                productId: orderItem.productId,
                price: products.find(
                  (product) => product.id === orderItem.productId,
                )!.price,
              })),
            },
          },
        },
        include: {
          orderItem: true,
        },
      });

      return order;
    } catch (error) {
      throw new RpcException(error);
    }
  }

  async findAll(paginationDto: OrderPaginationDto) {
    const { page, limit, status } = paginationDto;
    const where: Prisma.OrderWhereInput = {};
    if (status) where.status = status;

    const totalPages = await this.order.count({ where });

    return {
      data: await this.order.findMany({
        skip: (page - 1) * limit,
        take: limit,
        where,
      }),
      meta: {
        total: totalPages,
        page,
        lastPage: Math.ceil(totalPages / limit),
      },
    };
  }

  async findOne(id: string) {
    const order = await this.order.findUnique({
      where: { id },
      include: {
        orderItem: true,
      },
    });

    if (!order)
      throw new RpcException({
        status: HttpStatus.NOT_FOUND,
        message: `Order by id ${id} not found`,
      });

    const productsId = Array.from(
      new Set(order.orderItem.map((item) => item.productId)),
    );

    try {
      const products: ProductResponse[] = await firstValueFrom(
        this.clientProduct.send({ cmd: 'validate_product' }, productsId),
      );

      return {
        ...order,
        orderItem: order.orderItem.map((item) => ({
          ...item,
          name: products.find((product) => product.id === item.productId)?.name,
        })),
      };
    } catch (error) {
      throw new RpcException(error);
    }
  }

  async changeOrderStatus(changeOrderStatusDto: ChangeOrderStatusDto) {
    const { id, status } = changeOrderStatusDto;
    await this.findOne(id);

    const order = await this.order.update({
      where: { id },
      data: { status: status },
    });

    if (!order) throw new RpcException({ status: 400, message: `Bad request` });
    return order;
  }
}
