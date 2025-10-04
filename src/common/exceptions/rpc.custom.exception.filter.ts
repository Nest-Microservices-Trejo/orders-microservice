import { Catch, ArgumentsHost, ExceptionFilter } from '@nestjs/common';

import { RpcException } from '@nestjs/microservices';
import { Response } from 'express';
import { RpcErrorShape } from '../interfaces/rpc-error-shape.interface';
import { ExceptionsHandler } from '@nestjs/core/exceptions/exceptions-handler';

@Catch(RpcException)
export class RpcCustomExceptionFilter implements ExceptionFilter {
  catch(exception: RpcException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const rpcError = exception.getError();

    console.log('exception in orders ms', rpcError);
    if (isRpcErrorShape(rpcError)) {
      return response.status(rpcError.status).json(rpcError);
    }

    response.status(400).json({
      status: 400,
      message: rpcError,
    });
  }
}

function isRpcErrorShape(error: unknown): error is RpcErrorShape {
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof error.status === 'number' &&
    'message' in error &&
    typeof error.message === 'string'
  );
}
