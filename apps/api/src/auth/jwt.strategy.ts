import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, ExtractJwt } from 'passport-jwt';
import { Request } from 'express';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor() {
        super({
            jwtFromRequest: ExtractJwt.fromExtractors([
                (request: Request) => {
                    let token = null;
                    if (request && request.cookies) {
                        token = request.cookies['accessToken'];
                    }
                    return (
                        token ||
                        ExtractJwt.fromAuthHeaderAsBearerToken()(request)
                    );
                },
            ]),
            ignoreExpiration: false,
            secretOrKey:
                process.env.JWT_SECRET ||
                (() => {
                    throw new Error(
                        'JWT_SECRET is required. Set it in the environment before starting the API.',
                    );
                })(),
        });
    }

    async validate(payload: any) {
        if (!payload || !payload.sub) {
            throw new UnauthorizedException();
        }
        return {
            userId: payload.sub,
            username: payload.username,
            email: payload.email,
        };
    }
}
