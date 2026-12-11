import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const MAX_INTEGER_ID = 2_147_483_647;

/**
 * Convierte un parámetro de ruta en un identificador positivo que cabe en un
 * INTEGER de PostgreSQL. Cualquier otro valor responde 400 en lugar de llegar
 * a la base de datos y provocar un 500.
 */
@Injectable()
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    if (!/^\d{1,10}$/.test(value)) {
      throw new BadRequestException('El identificador no es válido');
    }
    const id = Number(value);
    if (id < 1 || id > MAX_INTEGER_ID) {
      throw new BadRequestException('El identificador no es válido');
    }
    return id;
  }
}
