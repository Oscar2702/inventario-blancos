import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import { compare, hashSync } from 'bcryptjs';
import { DatabaseService } from '../database/database.service';
import { LoginDto } from './login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const username = dto.username.trim().toLowerCase();
    const result = await this.database.query<UserRow>(
      'SELECT id, username, password_hash AS "passwordHash", role FROM users WHERE username = $1',
      [username],
    );
    const user = result.rows[0];
    // Se compara siempre contra un hash para que el tiempo de respuesta no
    // revele si el usuario existe.
    const passwordMatches = await compare(
      dto.password,
      user?.passwordHash ?? getDummyHash(),
    );
    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Usuario o contraseña incorrectos');
    }

    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      username: user.username,
      role: user.role,
    });
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 900,
      user: { id: user.id, username: user.username, role: user.role },
    };
  }
}

let dummyHash: string | undefined;
function getDummyHash(): string {
  // Mismo costo (12) que los hashes reales de usuarios.
  dummyHash ??= hashSync(randomBytes(16).toString('hex'), 12);
  return dummyHash;
}

interface UserRow extends Record<string, unknown> {
  id: number;
  username: string;
  passwordHash: string;
  role: string;
}
