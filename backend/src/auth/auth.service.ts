import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcryptjs';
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
    if (!user || !(await compare(dto.password, user.passwordHash))) {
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

interface UserRow extends Record<string, unknown> {
  id: number;
  username: string;
  passwordHash: string;
  role: string;
}
