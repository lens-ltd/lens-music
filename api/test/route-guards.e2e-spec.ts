import { INestApplication, RequestMethod } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { getMetadataStorage } from 'class-validator';
import { MetadataScanner, ModulesContainer, Reflector } from '@nestjs/core';
import {
  ANY_PERMISSION_KEY,
  PERMISSIONS_KEY,
  PUBLIC_KEY,
} from '../src/common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../src/common/guards/permissions.guard';
import { PERMISSION_AREAS, PERMISSIONS } from '../src/constants/permission.constants';
import { SYSTEM_ROLES } from '../src/constants/system-roles.constants';
import { createTestApp } from './utils/create-test-app';

interface Route {
  name: string;
  permissions: string[];
  publicReason?: string;
  guards: unknown[];
  /** The class each `@Body()` parameter is declared with, as it stands at run time. */
  bodies: Array<{ field?: string; type?: new () => object }>;
}

const bodiesOf = (metatype: object, prototype: object, methodName: string): Route['bodies'] => {
  const args: Record<string, { index: number; data?: string }> =
    Reflect.getMetadata(ROUTE_ARGS_METADATA, metatype, methodName) ?? {};
  const types = Reflect.getMetadata('design:paramtypes', prototype, methodName) ?? [];
  return Object.entries(args)
    .filter(([key]) => Number(key.split(':')[0]) === RouteParamtypes.BODY)
    .map(([, { index, data }]) => ({ field: data, type: types[index] }));
};

/**
 * Walks every route the application registers (RBAC-5). An endpoint must name
 * the permission it needs, or say out loud that it needs none.
 */
describe('Route guards (e2e)', () => {
  let app: INestApplication;
  let routes: Route[];

  beforeAll(async () => {
    app = await createTestApp();
    const controllers = [...app.get(ModulesContainer).values()].flatMap((module) => [
      ...module.controllers.values(),
    ]);
    const scanner = new MetadataScanner();
    const reflector = app.get(Reflector);

    routes = controllers.flatMap(({ instance, metatype }) => {
      if (!instance || !metatype) return [];
      const prototype = Object.getPrototypeOf(instance) as Record<string, () => unknown>;
      const classGuards: unknown[] = Reflect.getMetadata(GUARDS_METADATA, metatype) ?? [];
      return scanner.getAllMethodNames(prototype).flatMap((methodName) => {
        const handler = prototype[methodName];
        const method: RequestMethod | undefined = Reflect.getMetadata(METHOD_METADATA, handler);
        if (method === undefined) return [];
        const targets = [handler, metatype];
        return [
          {
            name: `${RequestMethod[method]} ${Reflect.getMetadata(PATH_METADATA, metatype)}/${Reflect.getMetadata(PATH_METADATA, handler)} (${metatype.name}.${methodName})`,
            permissions: [
              ...(reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, targets) ?? []),
              ...(reflector.getAllAndOverride<string[]>(ANY_PERMISSION_KEY, targets) ?? []),
            ],
            publicReason: reflector.getAllAndOverride<string>(PUBLIC_KEY, targets),
            bodies: bodiesOf(metatype, prototype, methodName),
            guards: [...classGuards, ...(Reflect.getMetadata(GUARDS_METADATA, handler) ?? [])],
          },
        ];
      });
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('finds the routes', () => {
    expect(routes.length).toBeGreaterThan(100);
  });

  it('has no endpoint without a permission, unless it is marked as needing none', () => {
    const unguarded = routes
      .filter((route) => route.permissions.length === 0 && !route.publicReason)
      .map((route) => route.name);
    expect(unguarded).toEqual([]);
  });

  it('runs both guards on every endpoint that names a permission', () => {
    const unchecked = routes
      .filter(
        (route) =>
          route.permissions.length > 0 &&
          !(route.guards.includes(JwtAuthGuard) && route.guards.includes(PermissionsGuard)),
      )
      .map((route) => route.name);
    expect(unchecked).toEqual([]);
  });

  it('never marks an endpoint both ways', () => {
    const both = routes
      .filter((route) => route.permissions.length > 0 && route.publicReason)
      .map((route) => route.name);
    expect(both).toEqual([]);
  });

  it('checks every request body against a class with validation rules', () => {
    // An entity, Partial<T>, Record or inline type is `Object` at run time, and
    // the validation pipe lets everything through it.
    const storage = getMetadataStorage();
    const unchecked = routes
      .filter(({ bodies }) =>
        bodies.some(
          ({ field, type }) =>
            field !== undefined ||
            !type ||
            storage.getTargetValidationMetadatas(type, '', false, false).length === 0,
        ),
      )
      .map((route) => route.name);
    expect(unchecked).toEqual([]);
  });

  it('puts every permission in exactly one area of the role editor', () => {
    const grouped = PERMISSION_AREAS.flatMap((area) => area.permissions).sort();
    expect(grouped).toEqual(Object.values(PERMISSIONS).sort());
  });

  it('gives every permission to some role besides the one that holds everything', () => {
    const granted = new Set(
      SYSTEM_ROLES.flatMap((role) => (role.permissions === 'ALL' ? [] : role.permissions)),
    );
    const orphans = Object.values(PERMISSIONS).filter((permission) => !granted.has(permission));
    expect(orphans).toEqual([]);
  });
});
