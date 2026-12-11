import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { RateLimit } from '../security/rate-limit.decorator';
import { isAuthEnabled } from './auth-config';
import { AuthService, type SessionResult } from './auth.service';
import { CurrentUser, type AuthUser } from './auth-user';
import { ChangePasswordDto, LoginDto } from './login.dto';
import { Public } from './public.decorator';
import { SESSION_COOKIE, sessionCookieOptions } from './session-cookie';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @RateLimit({ bucket: 'login', limit: 5, windowMs: 60_000 })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) response: Response) {
    return this.startSession(response, await this.auth.login(dto));
  }

  /** Quién es el usuario actual. Lo usa el frontend al cargar. */
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return { user, authEnabled: isAuthEnabled() };
  }

  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(
    @CurrentUser() user: AuthUser,
    @Req() request: { sessionStartedAt?: number },
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.refresh(user, request.sessionStartedAt ?? 0);
    return this.startSession(response, result);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  logout(@Res({ passthrough: true }) response: Response) {
    const { maxAge: _maxAge, ...options } = sessionCookieOptions();
    response.clearCookie(SESSION_COOKIE, options);
    return { message: 'Sesión cerrada' };
  }

  @RateLimit({ bucket: 'password', limit: 5, windowMs: 60_000 })
  @HttpCode(HttpStatus.OK)
  @Post('password')
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.changePassword(user, dto);
    this.startSession(response, result);
    return { message: 'Contraseña actualizada' };
  }

  private startSession(response: Response, result: SessionResult) {
    response.cookie(SESSION_COOKIE, result.token, sessionCookieOptions());
    // El token solo viaja en la cookie HttpOnly; JavaScript no puede leerlo.
    return { user: result.user, expiresIn: result.expiresIn };
  }
}
