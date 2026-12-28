import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createRemoteJWKSet, JWTPayload, jwtVerify } from 'jose';
import { config } from '../config';

export const ROLES = 'roles';
export const PUBLIC = 'public';

/** Rôles RescueOps (realm Keycloak « rescueops ») autorisés sur une route. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES, roles);
/** Route accessible sans jeton (ping, santé, documentation). */
export const Public = () => SetMetadata(PUBLIC, true);

export interface Utilisateur {
  id: string;
  roles: string[];
  jeton: string;
}

/** Lit les rôles dans la claim realm_access.roles, comme KeycloakRoleConverter côté Java. */
export function rolesDe(payload: JWTPayload): string[] {
  const realm = payload.realm_access as { roles?: unknown } | undefined;
  return Array.isArray(realm?.roles) ? realm.roles.filter((r): r is string => typeof r === 'string') : [];
}

/**
 * Sécurité Keycloak : chaque requête doit porter un jeton JWT valide (signature vérifiée avec les clés
 * publiques de Keycloak, émetteur contrôlé), puis l'utilisateur doit avoir un des rôles exigés.
 * Même principe que les services Spring : la Gateway authentifie, le service vérifie encore les rôles.
 */
@Injectable()
export class JwtGuard implements CanActivate {
  private readonly cles = createRemoteJWKSet(new URL(config.keycloakJwks));

  constructor(private readonly reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const cibles = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, cibles)) return true;

    const req = ctx.switchToHttp().getRequest();
    const entete: string | undefined = req.headers?.authorization;
    if (!entete?.startsWith('Bearer ')) throw new UnauthorizedException('Authentification requise : jeton absent.');
    const jeton = entete.slice(7);

    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(jeton, this.cles, { issuer: config.keycloakIssuer }));
    } catch {
      throw new UnauthorizedException('Jeton invalide ou expiré.');
    }

    const roles = rolesDe(payload);
    const exiges = this.reflector.getAllAndOverride<string[]>(ROLES, cibles) ?? [];
    if (exiges.length && !exiges.some((r) => roles.includes(r))) {
      throw new ForbiddenException('Vos droits ne permettent pas cette opération.');
    }
    req.utilisateur = { id: String(payload.sub ?? ''), roles, jeton } satisfies Utilisateur;
    return true;
  }
}
